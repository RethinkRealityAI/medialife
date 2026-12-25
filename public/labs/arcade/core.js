// Live AR Arcade: the table. Who is here, who sits where, which game is on, who won.
//
// One phone is the host. It owns S (the table state) and runs the game's rules; everybody, the host included, sends
// what they want to it and draws what comes back. Every phone keeps the newest S, g and motion, so any of them can
// take over as host in the middle of a game (net.js decides who and when).
//
//   S = { v, phase: 'lobby' | 'play' | 'over', n (round number), game, seats: [pid | 'bot'], owners (who first sat there),
//         players: [{ id, name, c (colour index), on }], result, tally: { pid: wins }, best: { game: score }, waits: { pid: rounds } }
//
// Messages. To the host: in / fast (a game move), aim, pick, sit, again, lobby, emo.
//           From the host: S, g, fx, full, keep, snap, aims, emo.
import { PLAYER_COLORS } from './kit.js';
import { RULES, meta } from './games/index.js';

const HOUSE = { id: 'bot', name: 'The house', color: '#8a94a0', on: true, bot: true };
const AWAY = 25;                 // seconds off the table before the game goes on without someone
const SNAP = 0.05, SLOW_SNAP = 0.4, KEEP = 2.5, AIMS = 0.11;
const EMOTES = ['👏', '😂', '🔥', '😱', '🤔', '❤️'];
export { EMOTES };
const copy = (o) => JSON.parse(JSON.stringify(o));
const keeps = (m) => m.kind === 'versus' || m.kind === 'brawl';     // seats that stay when someone leaves: the house plays on
const finite = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v) && Math.abs(v) < 1e5);

/** A table with nobody to call: used when the server can't be reached, so you can still play the house. */
export function soloSession(name) {
  const subs = {};
  return {
    code: '', me: 'me', isHost: true, hostPid: 'me', epoch: 1, link: 'host', solo: true, peers: new Map(), succession: [], name,
    on(t, f) { (subs[t] = subs[t] || []).push(f); return () => {}; },
    send(to, d) { if (to !== 'host' && to !== 'me') return true; const c = copy(d); queueMicrotask(() => (subs.msg || []).forEach((f) => f('me', c))); return true; },
    setName() {}, leave() { return Promise.resolve(); }, stats() { return {}; },
  };
}

/**
 * createTable({ session, name, on }) -> table. `on` is { state(S, prev), game(g, prev), snap(s, full), fx(name, data),
 * aims(map), emote(pid, i), notice(text), link(state), closed(reason) }.
 */
export function createTable({ session, name, on }) {
  const me = session.me, call = (k, ...a) => { if (on[k]) try { on[k](...a); } catch (e) { console.error(`[arcade] ${k}`, e); } };
  let S = { v: 0, phase: 'lobby', n: 0, game: null, seats: [], owners: [], players: [], result: null, tally: {}, best: {}, waits: {} };
  let g = null, full = null;                       // the newest public state and whole motion snapshot of round S.n
  let rules = null, starting = 0, clock = 0, snapT = 0, slowT = 0, keepT = 0, aimT = 0, moved = false;
  const aims = {}, awayAt = {}, saveKey = `arcade-table:${session.code}`;
  let gDirty = false, saveT = 0;

  // ---------------------------------------------------------------- everybody
  const player = (pid) => { if (pid === 'bot') return HOUSE; const p = S.players.find((x) => x.id === pid); return p ? { ...p, color: PLAYER_COLORS[p.c % PLAYER_COLORS.length] } : { id: pid, name: 'Guest', color: '#8a94a0', on: false }; };
  const save = () => { if (session.solo) return; try { sessionStorage.setItem(saveKey, JSON.stringify({ S, g, full, at: Date.now() })); } catch (e) { /* private mode */ } };
  let seen = { phase: S.phase, n: S.n };             // what the app last heard: the host changes S in place before it is announced
  function setS(next) { const prev = { ...S, ...seen }; S = next; seen = { phase: S.phase, n: S.n }; session.succession = S.players.filter((p) => p.on).map((p) => p.id); call('state', S, prev); }
  function setG(next, first) { const prev = first ? null : g; g = next; call('game', g, prev); }

  // ---------------------------------------------------------------- the host
  const host = () => session.isHost;
  const push = () => { S.v++; const c = copy(S); session.send('all', { t: 'S', S: c }); setS(c); saveT = 0; };
  const live = () => S.players.filter((p) => p.on).map((p) => p.id);
  const isIn = (pid) => S.players.some((p) => p.id === pid);
  function freeColor() { for (let c = 0; ; c++) if (!S.players.some((p) => p.c === c)) return c; }
  function arrive(pid, nm) {
    delete awayAt[pid];
    const p = S.players.find((x) => x.id === pid), fresh = !p;
    if (p) { p.on = true; if (nm) p.name = nm; } else S.players.push({ id: pid, name: nm || 'Guest', c: freeColor(), on: true });
    if (fresh) { S.waits[pid] = 99; if (pid !== me) say(`${nm || 'A guest'} is at the table`, 'join'); }
    if (S.phase === 'play' && rules) {
      const m = meta(S.game), i = S.owners.indexOf(pid);
      if (keeps(m)) { if (i >= 0 && S.seats[i] === 'bot') seat(S.seats.map((s, k) => (k === i ? pid : s))); }      // back from a break: your seat is yours
      else if (m.kind === 'coop' && !S.seats.includes(pid) && S.seats.length < m.max) seat([...S.seats, pid]);
    }
    push();
    if (pid !== me) greet(pid);
  }
  function greet(pid) {                                                              // everything someone needs to draw the table as it is
    if (g && S.phase !== 'lobby') { session.send(pid, { t: 'g', n: S.n, g, first: 1 }); const f = (rules && rules.snapFull && rules.snapFull()) || full; if (f) session.send(pid, { t: 'full', n: S.n, s: f }); }
  }
  const say = (text, kind) => { session.send('all', { t: 'say', text, kind }); call('notice', text, kind); };
  function seat(seats) { S.seats = seats; rules && rules.setSeats(seats.slice()); }
  function depart(pid, forGood) {                                                    // off the table: the game goes on
    const p = S.players.find((x) => x.id === pid); if (!p) return;
    if (S.phase === 'play' && S.seats.includes(pid)) {
      const m = meta(S.game), others = S.seats.some((s) => s !== 'bot' && s !== pid);
      if (!others) toLobby();
      else if (keeps(m)) { seat(S.seats.map((s) => (s === pid ? 'bot' : s))); say(`${p.name} stepped away. The house plays on`); }
      else { seat(S.seats.filter((s) => s !== pid)); say(`${p.name} stepped away`); }
    }
    if (forGood) { S.players = S.players.filter((x) => x.id !== pid); delete S.waits[pid]; delete aims[pid]; } else p.on = false;
    push();
  }
  function toLobby() { stopRules(); S.phase = 'lobby'; S.game = null; S.seats = []; S.owners = []; S.result = null; g = full = null; }
  function stopRules() { starting++; if (rules) { try { rules.dispose && rules.dispose(); } catch (e) { console.error(e); } rules = null; } }

  /** Who plays next: the winner stays on, then whoever has waited longest. `first` = the person who picked. */
  function line(m, first, last) {
    const q = live().sort((a, b) => (S.waits[b] || 0) - (S.waits[a] || 0)), one = q.length === 1;
    if (m.kind === 'versus') {
      if (one) return m.bot ? (last && last.seats[0] === q[0] ? ['bot', q[0]] : [q[0], 'bot']) : [q[0]];
      if (last && q.length === 2) return last.seats.includes('bot') ? q : [last.seats[1], last.seats[0]].every((p) => q.includes(p)) ? [last.seats[1], last.seats[0]] : q;     // the same two: swap sides
      const stay = last && last.winners.length === 1 && q.includes(last.winners[0]) ? last.winners[0] : null;
      if (stay) return [q.find((p) => p !== stay), stay];
      return first && q.includes(first) ? [first, q.find((p) => p !== first)] : q.slice(0, 2);
    }
    if (m.kind === 'brawl' && one) return [q[0], 'bot'];
    const all = q.slice(0, m.max); all.sort((a, b) => S.players.findIndex((p) => p.id === a) - S.players.findIndex((p) => p.id === b));
    const at = Math.max(0, first && all.includes(first) ? all.indexOf(first) : m.kind === 'turns' ? S.n % all.length : 0);
    return m.kind === 'coop' || m.kind === 'brawl' ? all : [...all.slice(at), ...all.slice(0, at)];
  }
  function begin(game, first, last) {
    const m = meta(game), seats = line(m, first, last); if (!seats.length) return;
    stopRules(); g = full = null;
    Object.assign(S, { phase: 'play', game, seats, owners: seats.slice(), result: null, n: S.n + 1 });
    for (const p of S.players) S.waits[p.id] = seats.includes(p.id) ? 0 : (S.waits[p.id] || 0) + 1;
    push(); run(null);
  }
  /** Start (or, with `saved`, carry on) the rules of S.game on this phone. */
  async function run(saved) {
    const id = ++starting, R = RULES[S.game], n = S.n; clock = 0; moved = false;
    if (R.load) try { await R.load(); } catch (e) { console.error(e); if (id === starting) { say('That game would not load'); toLobby(); push(); } return; }
    if (id !== starting || !host() || S.phase !== 'play') return;
    const api = {
      changed() { gDirty = true; },
      fx(a, d) { sendG(); if (S.n !== n) return; session.send('all', { t: 'fx', n, a, d }); call('fx', a, d); },
      over(r) { if (id !== starting || S.phase !== 'play') return; sendG(); finish(r); },
      players: () => S.players.map((p) => ({ ...player(p.id), bot: false })), name: (p) => player(p).name, now: () => performance.now(), wins: (p) => S.tally[p] || 0,
    };
    rules = R.createRules(api); let failed = null;
    try { rules.start(S.seats.slice(), saved); } catch (e) { failed = e; console.error('[arcade] start', e); }
    if (failed && saved) { try { rules.dispose(); } catch (e) { /* half built */ } rules = R.createRules(api); try { rules.start(S.seats.slice(), null); failed = null; saved = null; say('Starting that round again'); } catch (e) { failed = e; } }
    if (failed) { say('That game would not start'); toLobby(); push(); return; }
    gDirty = true; sendG(!saved); sendFull();
  }
  function sendG(first) { if (!rules || !gDirty) return; gDirty = false; const c = copy(rules.g); session.send('all', { t: 'g', n: S.n, g: c, ...(first ? { first: 1 } : {}) }); setG(c, first); }
  function sendFull() { if (!rules || !rules.snapFull) return; const s = rules.snapFull(); if (!s) return; full = copy(s); session.send('all', { t: 'full', n: S.n, s: full }); call('snap', full, true); }
  function finish(r) {
    const winners = (r.winners || []).filter((p) => p === 'bot' || isIn(p)), m = meta(S.game);
    if (Number.isFinite(r.score) && r.score > (S.best[S.game] || 0)) { S.best[S.game] = r.score; r = { ...r, record: true }; }
    if (m.kind !== 'coop' && S.seats.length > 1) for (const w of winners) if (w !== 'bot') S.tally[w] = (S.tally[w] || 0) + 1;
    S.phase = 'over'; S.result = { winners, text: String(r.text || ''), score: Number.isFinite(r.score) ? r.score : null, record: !!r.record, seats: S.seats.slice() };
    push();
  }
  const seated = (pid) => S.seats.includes(pid);
  function hear(pid, m) {                                                            // host: a phone wants something
    if (!m || typeof m !== 'object') return;
    if (m.t === 'in' || m.t === 'fast') { if (rules && S.phase === 'play' && m.n === S.n && seated(pid)) try { rules.intent(pid, m.m); } catch (e) { console.error('[arcade] intent', e); } return; }
    if (m.t === 'aim') { if (finite(m.c, 7)) aims[pid] = [m.c.map(Math.round), finite(m.p, 3) ? m.p.map(Math.round) : 0]; return; }
    if (!isIn(pid)) return;
    if (m.t === 'emo') { if (EMOTES[m.i]) { session.send('all', { t: 'emo', p: pid, i: m.i }); call('emote', pid, m.i); } return; }
    if (m.t === 'pick') { if (Object.hasOwn(RULES, m.game) && (S.phase === 'lobby' || (S.phase === 'over' && m.v === S.n))) begin(m.game, pid, null); return; }
    if (m.t === 'again') { if (S.phase === 'over' && m.v === S.n) begin(S.game, null, S.result); return; }
    if (m.t === 'lobby') { if (m.v === S.n && (S.phase === 'over' || (S.phase === 'play' && (seated(pid) || pid === me)))) { if (S.phase === 'play') say(`${player(pid).name} ended the game`); toLobby(); push(); } return; }
    if (m.t === 'sit') {                                                             // take the house's place
      const i = S.seats.indexOf('bot'); if (S.phase !== 'play' || !rules || i < 0 || seated(pid)) return;
      S.owners[i] = pid; seat(S.seats.map((s, k) => (k === i ? pid : s))); S.waits[pid] = 0; say(`${player(pid).name} takes over from the house`); push();
    }
  }
  /** Every frame (and from a timer when frames stop). */
  let last = performance.now();
  function tick() {
    const now = performance.now(); let dt = Math.min(1.2, (now - last) / 1000); last = now; if (dt <= 0) return;
    clock += dt;
    if ((saveT -= dt) <= 0) { saveT = 1.5; save(); }
    if (!host()) return;
    for (const pid in awayAt) if (now - awayAt[pid] > AWAY * 1000) { delete awayAt[pid]; depart(pid, false); }
    if ((aimT += dt) > AIMS) { aimT = 0; const many = [...session.peers.values()].some((l) => l.on); if (many) session.send('all', { t: 'aims', a: aims }, { fast: true, key: 'aims' }); call('aims', aims); }
    if (!rules || S.phase === 'lobby') return;
    while (dt > 0 && rules) { rules.tick(Math.min(dt, 0.1)); dt -= 0.1; }
    if (!rules) return;
    sendG(false);
    if (rules.snap && (snapT += now - tick.at) >= SNAP * 1000) {
      snapT = 0; const s = rules.snap();
      if (s) { moved = true; const c = copy(s); for (const [pid, l] of session.peers) if (l.on && l.link !== 'relay') session.send(pid, { t: 'snap', n: S.n, s: c }, { fast: true, key: 'snap' }); call('snap', c, false); }
    }
    if (rules.snapFull && moved) {
      if ((slowT += now - tick.at) >= SLOW_SNAP * 1000) {                            // over the server only the newest message survives: send whole ones
        slowT = 0; let s = null; for (const [pid, l] of session.peers) if (l.on && l.link === 'relay') { s = s || rules.snapFull(); session.send(pid, { t: 'snap', n: S.n, s }, { fast: true, key: 'snap' }); }
      }
      if ((keepT += now - tick.at) >= KEEP * 1000) { keepT = 0; moved = false; full = copy(rules.snapFull()); session.send('all', { t: 'keep', n: S.n, s: full }); }   // so anyone can take over
    }
    tick.at = now;
  }
  tick.at = last;

  // ---------------------------------------------------------------- guests: what the host says
  function listen(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'S') { if (m.S.n !== S.n || m.S.phase === 'lobby') g = full = null; setS(m.S); }
    else if (m.t === 'g') { if (m.n === S.n) setG(m.g, !!m.first || !g); }
    else if (m.t === 'snap') { if (m.n === S.n) call('snap', m.s, false); }
    else if (m.t === 'full') { if (m.n === S.n) { full = m.s; call('snap', m.s, true); } }
    else if (m.t === 'keep') { if (m.n === S.n) full = m.s; }
    else if (m.t === 'fx') { if (m.n === S.n) call('fx', m.a, m.d || {}); }
    else if (m.t === 'aims') call('aims', m.a || {});
    else if (m.t === 'emo') call('emote', m.p, m.i);
    else if (m.t === 'say') call('notice', String(m.text), m.kind);
  }
  function takeOver() {                                                              // this phone is the host now
    last = tick.at = performance.now(); S = copy(S);
    if (!isIn(me)) S.players.push({ id: me, name: name || 'Guest', c: freeColor(), on: true });
    for (const p of S.players) {
      if (p.id === me) { p.on = true; continue; }
      const l = session.peers.get(p.id); if (!l || !l.on) awayAt[p.id] = performance.now();
    }
    push();
    if (S.phase === 'play') { if (g) run({ g: copy(g), snap: full }); else run(null); }
  }

  session.on('msg', (from, m) => { if (host()) { if (m && (from === me || session.peers.has(from))) hear(from, m); } else if (from === session.hostPid) listen(m); });
  session.on('peer', ({ pid, name: nm }) => { if (host()) arrive(pid, nm); });
  session.on('gone', ({ pid }) => { if (!host()) return; const p = S.players.find((x) => x.id === pid); if (p && p.on) { p.on = false; awayAt[pid] = performance.now(); push(); if (S.phase === 'play' && seated(pid)) say(`Waiting for ${p.name}`); } else if (p) awayAt[pid] = awayAt[pid] || performance.now(); });
  session.on('left', ({ pid }) => { if (host()) { delete awayAt[pid]; const nm = player(pid).name; if (isIn(pid)) { depart(pid, true); say(`${nm} left`); } } });
  session.on('name', ({ pid, name: nm }) => { if (host()) { const p = S.players.find((x) => x.id === pid); if (p && nm) { p.name = nm; push(); } } });
  session.on('role', ({ isHost }) => { if (isHost) { takeOver(); say(`${player(me).name} keeps the table going`); } else { stopRules(); } call('link', session.link); });
  session.on('link', (s) => call('link', s));
  session.on('closed', (why) => { stopRules(); call('closed', why); });

  if (host()) {                                                                      // a new table, or the host's page was reloaded
    let kept = null; try { kept = JSON.parse(sessionStorage.getItem(saveKey)); } catch (e) { /* none */ }
    if (kept && kept.S && Date.now() - kept.at < 60000) { S = kept.S; g = kept.g; full = kept.full; queueMicrotask(() => { takeOver(); if (g) setG(g, true); if (full) call('snap', full, true); }); }
    else { S.players.push({ id: me, name: name || 'Host', c: 0, on: true }); S.waits[me] = 99; queueMicrotask(push); }
  }
  const timer = setInterval(() => { if (performance.now() - last > 120) tick(); }, 60);  // no frames (camera question, hidden tab): the game still goes on

  return {
    session, me, player, tick,
    get S() { return S; }, get g() { return g; }, get full() { return full; }, get isHost() { return host(); },
    mySeat: () => S.seats.indexOf(me),
    send: (m) => session.send('host', { t: 'in', n: S.n, m }),
    sendFast: (m) => session.send('host', { t: 'fast', n: S.n, m }, { fast: true, key: 'in' }),
    aim: (c, p) => { if (host()) hear(me, { t: 'aim', c, p }); else session.send('host', { t: 'aim', c, p }, { fast: true, key: 'aim' }); },
    pick: (game) => session.send('host', { t: 'pick', game, v: S.n }),
    again: () => session.send('host', { t: 'again', v: S.n }),
    lobby: () => session.send('host', { t: 'lobby', v: S.n }),
    sit: () => session.send('host', { t: 'sit' }),
    emote: (i) => session.send('host', { t: 'emo', i }),
    rename(nm) { name = nm; session.setName(nm); if (host()) { const p = S.players.find((x) => x.id === me); if (p) { p.name = nm; push(); } } },
    leave() { clearInterval(timer); stopRules(); try { sessionStorage.removeItem(saveKey); } catch (e) { /* none */ } return session.leave(); },
    debug: { get rules() { return rules; }, aims },
  };
}
