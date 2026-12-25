// Live AR Arcade: the app around the games. Splash, joining, the lobby on the table, HUD, sheets, other players' phones,
// photos. The table itself is core.js, the camera and 3D are stage.js, the phones talk through net.js.
import { THREE, C, REDUCED, Confetti, sfx, buzz, store, stepTweens, tween, ease, clamp, label, mesh, mat, flat, ring, roundedBox } from './kit.js';
import { createStage } from './stage.js';
import { createHero } from './hero.js';
import { createTable, soloSession, EMOTES } from './core.js';
import { openRoom, joinRoom, peek, CODE_RE } from './net.js';
import { RULES, ORDER, meta, loadView } from './games/index.js';

const $ = (id) => document.getElementById(id), params = new URLSearchParams(location.search);
const PHONE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || params.has('desktop');
const LIVE_SITE = /(^|\.)medialife\.ai$/.test(location.hostname);
const FLAT = params.has('flat') || !PHONE;
let CODE = (params.get('room') || '').trim().toUpperCase(); if (!CODE_RE.test(CODE)) CODE = '';
const text = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const show = (el, on) => { if (el.hidden === on) el.hidden = !on; };

const stage = createStage({ canvas: $('cam'), page: 'arcade' });
const V = {};                       // view modules by game
let table = null, linking = null, entered = false, loaded = false;

// ================================================================= splash
$('name').value = store.get('name', '');
const load = (k) => { $('load').firstElementChild.style.width = `${Math.round(k * 100)}%`; $('load').setAttribute('aria-valuenow', Math.round(k * 100)); if (k >= 1) $('load').classList.add('done'); };
function qrInto(el, url) { try { window.QRCode && window.QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }, (e, svg) => { if (!e) el.innerHTML = svg; }); } catch (e) { /* no QR */ } }
function linkFor(code) { const u = new URL(location.origin + location.pathname); if (code) u.searchParams.set('room', code); for (const k of ['relay', 'nop2p']) if (params.has(k)) u.searchParams.set(k, ''); return u.href; }
const startText = () => (table ? 'Back to the table' : CODE || !$('code-f').hidden ? 'Join the table' : 'Start a table');
function splashCopy() {
  if (CODE) { text($('b-code'), 'Start my own table instead'); text($('kicker'), 'You\'re invited'); text($('lead'), 'A live game table is waiting. Place it in your room and play together.'); }
  else { text($('kicker'), 'MEDIALIFE Labs · Multiplayer AR'); text($('lead'), 'Put a game table in your room. Friends scan in and you play it together, live.'); text($('b-code'), $('code-f').hidden ? 'Have a table code?' : 'Start my own table instead'); }
  if (loaded) text($('b-start'), startText());
}
splashCopy();
async function lookUp() {
  if (!CODE || table) return; const p = await peek(CODE); if (!CODE || table) return;
  if (p.ok) text($('lead'), p.players ? `${p.hostName || 'A friend'}'s table is live with ${p.players} ${p.players === 1 ? 'player' : 'players'}. Place it in your room and play together.` : 'This table is empty right now. Join and it\'s yours.');
  else if (p.error === 'gone') { CODE = ''; history.replaceState(null, '', linkFor('')); splashCopy(); text($('kicker'), 'That table has closed'); }
}
lookUp();
if (!PHONE) { $('desk').hidden = false; addEventListener('load', () => qrInto($('qr'), linkFor(CODE))); if (document.readyState === 'complete') qrInto($('qr'), linkFor(CODE)); }
$('b-code').onclick = () => {
  if (CODE) { CODE = ''; history.replaceState(null, '', linkFor('')); } else { $('code-f').hidden = !$('code-f').hidden; if (!$('code-f').hidden) $('code').focus(); }
  splashCopy();
};

// ================================================================= what stands on the table
const confetti = new Confetti(); stage.table.add(confetti.mesh);
const lobbyG = new THREE.Group(), phonesG = new THREE.Group(); stage.table.add(lobbyG, phonesG); let phonesOn = store.get('phones', '1') !== '0'; phonesG.visible = phonesOn;
const spots = [];                    // the games in the lobby
let sel = store.get('game', ORDER[0]); if (!ORDER.includes(sel)) sel = ORDER[0];
let hero = null;
async function boot() {
  let k = 0; const total = ORDER.length + 1, step = () => load(++k / total * 0.98);
  const mods = await Promise.all(ORDER.map(async (id) => { const m = await loadView(id); if (m.load) await m.load(); V[id] = m; step(); return m; }));
  document.fonts && await Promise.race([document.fonts.load('700 20px "Space Grotesk"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
  const minis = [];
  mods.forEach((m, i) => {
    const id = ORDER[i], g = new THREE.Group(), mini = m.createMini(), a = Math.PI / 5 + i * Math.PI * 2 / ORDER.length; minis.push(mini.clone());
    g.position.set(Math.sin(a) * 0.59, 0, Math.cos(a) * 0.59);
    const halo = ring(0.3, 0.335, flat(i % 2 ? C.magenta : C.blue), 56); halo.position.y = 0.004; halo.visible = false;
    const tag = label(meta(id).name, { h: 0.085 }); tag.position.y = 0.6;
    const spin = new THREE.Group(); spin.add(mini); g.add(spin, halo, tag); lobbyG.add(g); spots.push({ id, g, spin, halo, tag, k: 1 });
  });
  try { hero = createHero($('hero'), stage.table.getObjectByName('table-top'), minis, { onReady: () => document.querySelector('.hero').classList.add('live') }); } catch (e) { console.warn('hero', e); }
  step(); loaded = true; load(1); $('b-start').disabled = false; text($('b-start'), startText());
  RULES.tower.load().catch((e) => console.warn('physics', e));                       // the big one: fetched while you read the splash
}
boot().catch((e) => { console.error(e); text($('b-start'), 'Reload the page'); $('b-start').disabled = false; $('join').onsubmit = (ev) => { ev.preventDefault(); location.reload(); }; });

// ================================================================= sitting down
const myName = () => ($('name').value || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 14) || 'Player';
async function connect() {
  const name = myName(); let session;
  for (let i = 0; !session; i++) try { session = CODE ? await joinRoom(CODE, { name }) : await openRoom({ name }); }   // one bad request must not leave you playing alone
  catch (e) {
    if (e.code === 'gone' || e.code === 'full') throw e;
    if (i < 3) { await new Promise((r) => setTimeout(r, 700 * (i + 1))); continue; }
    if (CODE) throw e;
    console.warn('no server', e); session = soloSession(name); toast('Offline: you can play solo', 3500);
  }
  if (!session.solo) { CODE = session.code; history.replaceState(null, '', (() => { const u = new URL(location.href); u.searchParams.set('room', CODE); return u.href; })()); }
  table = createTable({ session, name, on: handlers });
  splashCopy(); ui(); return table;
}
function link() {
  linking = linking || connect().catch((e) => { linking = null; throw e; });
  return linking;
}
// the page was reloaded in the middle of a table: take the seat back at once (the host has only seconds before someone takes over)
try { if (CODE && sessionStorage.getItem(`arcade:${CODE}`)) link().catch(() => {}); } catch (e) { /* private mode */ }

$('join').onsubmit = (ev) => {
  ev.preventDefault(); if (!loaded || entered) return;
  if (!CODE && !$('code-f').hidden) { const c = $('code').value.trim().toUpperCase(); if (!CODE_RE.test(c)) { $('code').focus(); text($('kicker'), 'Codes are 5 letters and numbers'); return; } CODE = c; }
  document.activeElement && document.activeElement.blur(); store.set('name', $('name').value.trim()); sfx.init();
  enter(FLAT);
};
async function enter(flatView) {                                      // everything that needs the tap happens before the first await
  entered = true; $('b-start').disabled = true; text($('b-start'), flatView ? 'Setting the table…' : 'Opening the camera…');
  if (hero) { hero.stop(); hero = null; document.querySelector('.hero').classList.remove('live'); }
  const view = flatView ? stage.startFlat() : stage.startAR(), seatP = link();
  seatP.catch(() => {});
  try { await view; } catch (e) { diag('start ' + e.code + ' ' + e.message); entered = false; $('b-start').disabled = false; text($('b-start'), startText()); return noCamera(e); }
  try { await seatP; } catch (e) { return noTable(e); }
  $('splash').classList.add('gone'); setTimeout(() => { $('splash').hidden = true; }, 460); $('hud').hidden = false;
  startRecorder(); platform('scan', { what: flatView ? '3d' : 'ar' }); mount(); ui();
}
function noCamera(e) {
  const T = { camera: ['The camera didn\'t start', 'Allow camera access for this site and close other apps that use the camera, then try again. You can also play the same live game in 3D, no camera needed.'], motion: ['Motion access is needed', 'The table stays put using your phone\'s motion sensors. Reload and tap Allow, or play the same live game in 3D.'], timeout: ['The camera sent no picture', 'Close other apps or tabs that use the camera, then try again. You can also play the same live game in 3D.'] }[e.code] || ['No AR on this device', 'You can still sit at the same live table in 3D.'];
  ask(T[0], T[1], 'Play in 3D', () => enter(true), 'Try again', () => (e.code === 'motion' ? location.reload() : null));
}
function noTable(e) {
  const T = e.code === 'full' ? ['That table is full', 'Eight people are already sitting there. You can start your own.'] : e.code === 'gone' ? ['That table has closed', 'Nobody has used it for a while. Start a new one and invite your friends.'] : ['Can\'t reach the table', 'Check your connection and try again.'];
  const own = e.code === 'full' || e.code === 'gone';
  ask(T[0], T[1], own ? 'Start my own table' : 'Try again', () => { location.href = own ? linkFor('') : location.href; if (!own) location.reload(); }, null);
}

// ================================================================= the game on the table
const H = { hint: '', score: '', acts: [], cross: false };             // what the running game put on the HUD
let view = null, vGame = null, vN = -1, vRoot = null, lastG = null, aimV = null, lastTurn = null, stageHint = '';
const aimHold = new THREE.Vector3();
function ctxFor(mine) {                                               // each view gets its own ctx: a disposed one can't touch the HUD any more
  const live = (f) => (...a) => { if (mine.on) return f(...a); };
  return {
    get me() { return table.me; }, seat: () => table.mySeat(), seats: () => table.S.seats, players: () => table.S.players.map((p) => table.player(p.id)), player: (p) => table.player(p),
    send: live((m) => table.send(m)), sendFast: live((m) => table.sendFast(m)), get ar() { return stage.mode === 'ar'; }, cam: () => stage.cam(),
    aim: live((v) => { aimV = v ? aimHold.copy(v) : null; }), reduced: REDUCED, confetti, get placed() { return stage.state === 'placed'; }, get busy() { return !$('how').hidden || !!document.querySelector('dialog[open]'); }, eye: (p, l, f) => stage.eye(p, l, f),
    hud: {
      hint: live((t) => { H.hint = t || ''; hints(); }), toast: live((t) => toast(t)), actions: live((a) => { H.acts = a || []; acts(); }), crosshair: live((b) => { H.cross = !!b; $('cross').className = typeof b === 'string' ? b : ''; ui(); }), hurt: live((k) => hurt(k)),
      meter: live((v, t) => meter(v, t)), score: live((t) => { H.score = t || ''; banner(); }),
    },
  };
}
function clearView() {
  if (vGame && meta(vGame).arena) stage.table.add(confetti.mesh);
  if (!view) return; const old = view, root = vRoot, token = vToken; view = null; vGame = null; vRoot = null; lastG = null; aimV = null;
  try { old.dispose(); } catch (e) { console.error(e); } token.on = false; root.removeFromParent();
  Object.assign(H, { hint: '', score: '', acts: [], cross: false }); acts(); meter(null); hints();
}
let vToken = null;
/** Make what stands on the table match the state (called on every change, and once the stage runs). */
function mount() {
  if (!table || !stage.mode) return; const S = table.S, id = S.phase === 'lobby' ? null : S.game;
  if (vGame && vGame !== id) clearView();
  if (id && !vGame && V[id]) {
    vToken = { on: true }; view = V[id].createView(ctxFor(vToken)); vGame = id; vRoot = view.root; const big = !!meta(id).arena; (big ? stage.arena : stage.table).add(vRoot); if (big) stage.arena.add(confetti.mesh); vN = S.n; lastG = null;
    if (!REDUCED && !big) { vRoot.scale.setScalar(0.6); const r = vRoot; tween(420, (k) => r.scale.setScalar(0.6 + 0.4 * k), { ease: ease.back }); }
    if (table.g) { feed(table.g, null); if (table.full) view.snap && view.snap(table.full, true); }
    stage.warm();
  }
  if (id && vN !== S.n) { vN = S.n; }
  lobbyG.visible = !id; stage.setHeight(id === 'tower' ? 1.6 : 0.6); seatYaw(); arena(); phonesG.visible = phonesOn && !inArena(); }
const inArena = () => !!(vGame && meta(vGame).arena);
function arena() { stage.setArena(inArena() && view.home ? view.home : null); }
function feed(g, prev) { if (!view) return; try { view.state(g, prev); } catch (e) { console.error('[arcade] view.state', e); diag('state ' + e.message); } lastG = g; }

// which side of the table is mine: seats in a game, else a fixed place by colour so nobody's table turns when someone joins
const PLACES = [0, Math.PI, Math.PI / 2, -Math.PI / 2, Math.PI / 4, -Math.PI * 3 / 4, -Math.PI / 4, Math.PI * 3 / 4];
let yawSet = null;
function seatYaw() {
  const S = table.S, i = table.mySeat(); let a = PLACES[(S.players.find((p) => p.id === table.me) || { c: 0 }).c % 8] || 0;
  if (S.phase !== 'lobby' && i >= 0) { if (meta(S.game).kind === 'versus') a = i * Math.PI; else if (view && view.seatYaw != null) a = view.seatYaw; }
  if (yawSet === null || Math.abs(yawSet - a) > 1e-3) { stage.setSeatYaw(a, yawSet !== null); yawSet = a; }
}

const handlers = {
  state(S, prev) {
    mount();
    if (S.phase !== prev.phase || S.n !== prev.n) {
      if (S.phase === 'play') { howTo(S.game); sfx.place(1); lastTurn = null; const i = table.mySeat(); if (i < 0 && prev.n) toast('You\'re watching this round'); }
      if (S.phase === 'over' && S.result && prev.phase === 'play') { const r = S.result, me = r.winners.includes(table.me), any = r.winners.some((w) => w !== 'bot'); if (me || (any && table.mySeat() < 0)) { sfx.win(); buzz([20, 50, 20, 50, 40]); const k = inArena() ? 2.4 : 1; for (const x of [-0.4, 0, 0.4]) confetti.burst(new THREE.Vector3(x * k, 0.5 * k, 0), undefined, 45, { speed: k, up: 1 + k / 2, size: 0.022 * k }); } else if (table.mySeat() >= 0 && r.winners.length) sfx.lose(); }
    }
    ui();
  },
  game(g, prev) { mount(); if (g && view) { if (g !== lastG) feed(g, prev || (lastG && vN === table.S.n ? lastG : null)); seatYaw(); arena(); } turn(); ui(); },
  snap(s, full) { if (view && view.snap) view.snap(s, full); },
  fx(a, d) { if (view && view.fx) view.fx(a, d || {}); },
  aims(a) { phones(a); },
  emote(pid, i) { emote(pid, i); },
  notice(t, kind) { if (kind === 'join') sfx.join(); toast(t); },
  link() { ui(); },
  closed() { if (entered) noTable({ code: 'gone' }); },
};
function turn() {
  const g = table.g, t = g && table.S.phase === 'play' ? g.turn : null;
  if (t !== lastTurn) { if (t === table.me && lastTurn !== null && table.S.game !== 'tower') { sfx.turn(); buzz(18); } lastTurn = t; }
}

// ================================================================= HUD
let toastT = 0;
function toast(t, ms = 2300) { if (!t) return; text($('toast'), t); $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), ms); }
function hints() {
  const S = table && table.S; let t = stageHint;
  if (!t && S && stage.state === 'placed') {
    if (table.session.link === 'lost' || (table.session.link === 'connecting' && !S.v)) t = 'Reconnecting to the table…';
    else if (S.phase === 'play') t = H.hint || (view && table.mySeat() < 0 ? 'Watching this round' : '');
  }
  text($('hint'), t || '');
}
stage.onHint = (t) => { stageHint = t; hints(); };
function meter(v, t) { show($('meter'), v != null); if (v == null) return; const b = $('meter').lastElementChild.firstElementChild; b.style.transform = `scaleX(${clamp(v, 0, 1)})`; b.style.background = v > 0.8 ? '#ff4b4b' : v > 0.5 ? '#ffc933' : '#ffffff'; text($('meter-t'), t || ''); }
const actEls = new Map();
function acts() {
  const box = $('acts'), want = H.acts, ids = new Set(want.map((a) => a.id));
  for (const [id, el] of actEls) if (!ids.has(id)) { if (el.held) { el.held = false; } el.remove(); actEls.delete(id); }
  for (const a of want) {
    let el = actEls.get(a.id);
    if (!el) {
      el = document.createElement('button'); el.type = 'button'; el.id = `act-${a.id}`; actEls.set(a.id, el);
      const act = (p) => { if (view) try { view.action(a.id, p); } catch (e) { console.error(e); } };
      const up = (tap) => { if (!el.held) return; el.held = false; el.classList.remove('down'); act('up'); if (tap) act('tap'); };
      el.addEventListener('pointerdown', (e) => { if (el.disabled || e.button > 0) return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (er) { /* old */ } el.held = true; el.classList.add('down'); act('down'); });
      el.addEventListener('pointerup', () => up(true)); el.addEventListener('pointercancel', () => up(false)); el.addEventListener('lostpointercapture', () => up(false)); el.addEventListener('contextmenu', (e) => e.preventDefault());
      el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && !el.disabled) { e.preventDefault(); el.held = true; act('down'); } });
      el.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); up(true); } });
    }
    text(el, a.label); el.disabled = !!a.disabled; el.classList.toggle('primary', !!a.primary); el.classList.toggle('hold', !!a.hold); box.append(el);
  }
  show(box, stage.state === 'placed' && !!table && table.S.phase === 'play' && $('how').hidden);
}
let hurtT = 0; function hurt(k) { const e = $('hurt'); e.className = k || 'hit'; clearTimeout(hurtT); hurtT = setTimeout(() => { e.className = ''; }, k === 'jam' ? 420 : 130); }
function banner() {
  const S = table && table.S, on = !!S && S.phase === 'play' && !!view, g = table && table.g; let t = '', me = false, col = '#8a94a0';
  if (on && g && g.turn) { const p = table.player(g.turn); me = g.turn === table.me; t = me ? 'Your turn' : g.turn === 'bot' ? 'The house is thinking' : `${p.name}'s turn`; col = p.color; }
  const b = $('banner'); show(b, on && !!(t || H.score) && stage.state === 'placed'); b.classList.toggle('me', me); b.style.setProperty('--who', col); text($('turn-t'), t); text($('score-t'), H.score); b.firstElementChild.hidden = !t;
}
const dots = (list) => list.map((p) => { const i = document.createElement('i'), c = table.player(p.id).color; i.style.background = i.style.color = c; if (!p.on) i.className = 'off'; return i; });
function lobbyLine() {
  const m = meta(sel), n = table.S.players.filter((p) => p.on).length;
  if (m.kind === 'versus') return n < 2 ? 'Play the house while you wait' : n > 2 ? `You start. ${n - 2} watching, winner stays on` : `You against ${table.S.players.find((p) => p.on && p.id !== table.me)?.name || 'a friend'}`;
  if (m.kind === 'brawl') return n < 2 ? 'Fight the house robot' : n > m.max ? `${m.max} fight, the rest watch` : n === 2 ? `You against ${table.S.players.find((p) => p.on && p.id !== table.me)?.name || 'a friend'}` : 'Last shield standing wins';
  if (n < 2) return m.kind === 'coop' ? 'Solo works, better with friends' : 'Solo: how high can you go?';
  return m.kind === 'coop' ? `Together, up to ${m.max} hands` : 'Take turns. Don\'t be the one';
}
function ui() {
  if (!table || !entered) return; const S = table.S, placed = stage.state === 'placed', ar = stage.mode === 'ar', here = S.players.filter((p) => p.on);
  const key = S.players.map((p) => p.id + p.c + p.on).join(); if ($('room-dots').dataset.k !== key) { $('room-dots').dataset.k = key; $('room-dots').replaceChildren(...dots(S.players)); }
  const ln = table.session.link;
  text($('room-t'), table.session.solo ? 'Offline' : ln === 'lost' || (ln === 'connecting' && !S.v) ? 'Connecting…' : here.length < 2 ? 'Just you' : `${here.length} here`);
  show($('b-place'), ar && stage.state === 'placing'); show($('b-move'), ar && placed); show($('b-invite'), !table.session.solo); show($('b-emo'), placed && here.length > 1);
  if (here.length < 2) show($('emos'), false);
  show($('lobby'), placed && S.phase === 'lobby' && S.v > 0); show($('result'), placed && S.phase === 'over' && !!S.result); if (S.phase !== 'play') show($('how'), false); const how = !$('how').hidden;
  show($('b-shutter'), placed && !how); show($('o-play'), S.phase === 'play' && !!meta(S.game).how);
  show($('b-sit'), placed && S.phase === 'play' && table.mySeat() < 0 && S.seats.includes('bot'));
  show($('cross'), placed && ar && S.phase === 'play' && H.cross);
  if (S.phase === 'lobby') lobbyCard(); if (S.phase === 'over' && S.result) resultCard(S);
  show($('o-end'), S.phase === 'play' && (table.mySeat() >= 0 || table.isHost));
  if ($('d-invite').open) inviteList(); banner(); hints(); show($('acts'), placed && S.phase === 'play' && H.acts.length > 0 && !how);
  if (stage.mode === 'flat') { const card = $('lobby').hidden ? ($('result').hidden ? null : $('result')) : $('lobby'); stage.setInset(card ? innerHeight - card.getBoundingClientRect().top - 40 : 0); }
}
const SHORT = { shields: 'Shields', tower: 'Teeter', hold: 'Hold It', chess: 'Chess', four: 'Four' };
for (const id of ORDER) { const b = document.createElement('button'); b.type = 'button'; b.role = 'radio'; b.dataset.id = id; b.textContent = SHORT[id]; b.setAttribute('aria-label', meta(id).name); b.onclick = () => choose(id); $('games').append(b); }
function choose(id) { if (id !== sel) { sel = id; store.set('game', id); sfx.tap(); buzz(6); } ui(); }
function lobbyCard() { for (const b of $('games').children) b.setAttribute('aria-checked', String(b.dataset.id === sel)); text($('g-name'), meta(sel).name); text($('g-line'), `${meta(sel).tagline.replace(/[.\s]*$/, '')}. ${lobbyLine().replace(/[^?!]$/, '$&.')}`); }
function resultCard(S) {
  const r = S.result, m = meta(S.game), me = r.winners.includes(table.me), sat = r.seats.includes(table.me);
  const title = m.kind === 'coop' ? (r.winners.length ? 'You did it together' : 'So close') : !r.winners.length ? (r.seats.length < 2 ? 'Down it comes' : 'A draw') : me ? 'You win' : m.kind === 'turns' && sat ? 'It fell on you' : m.kind === 'turns' ? 'Down it comes' : `${table.player(r.winners[0]).name} ${r.winners[0] === 'bot' ? 'wins this one' : 'wins'}`;
  text($('r-title'), title); text($('r-text'), r.text + (r.record && S.best[S.game] ? ' Best at this table.' : ''));
  const wins = S.players.filter((p) => S.tally[p.id]), key = wins.map((p) => p.id + S.tally[p.id] + p.name).join(); if ($('r-tally').dataset.k !== key) { $('r-tally').dataset.k = key; $('r-tally').replaceChildren(...wins.map((p) => { const s = document.createElement('span'), i = document.createElement('i'); i.style.background = table.player(p.id).color; s.append(i, `${p.name} ${S.tally[p.id]}`); return s; })); }
}
/** The first time you play a game: three short steps over the shutter. Later it's in the menu. */
function howTo(id, again) {
  const m = meta(id); if (!m.how || (!again && (store.get('how-' + id, '') || table.mySeat() < 0))) return;
  text($('how-t'), m.name); $('how-l').innerHTML = m.how.map((x) => `<li>${x}</li>`).join(''); show($('how'), true); ui();
}
$('how-ok').onclick = () => { show($('how'), false); sfx.init(); sfx.tap(); if (table.S.game) store.set('how-' + table.S.game, '1'); ui(); };
const once = (el, f) => { el.onclick = () => { if (el.busy) return; el.busy = true; setTimeout(() => { el.busy = false; }, 700); sfx.tap(); f(); }; };
once($('b-play'), () => table.pick(sel)); once($('b-again'), () => table.again()); once($('b-other'), () => table.lobby()); once($('b-sit'), () => table.sit());
$('b-place').onclick = () => { if (stage.place()) { sfx.place(1); buzz(20); } };
$('b-move').onclick = () => { stage.move(); sfx.lift(); };
stage.onState = (s) => { if (s === 'placed') { sfx.place(1); buzz(20); } ui(); acts(); };

// ================================================================= every frame
const _v = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), scr = {};
let aimT = 0;
stage.onFrame = (dt, t) => {
  if (table) table.tick();
  stepTweens(dt); confetti.step(dt);
  if (view) { try { view.update(dt, t); } catch (e) { if (!view.bad) { view.bad = true; console.error('[arcade] update', e); diag('update ' + e.message); } } if (view.seatYaw != null) seatYaw(); }
  if (lobbyG.visible) for (const s of spots) {
    const on = s.id === sel; s.halo.visible = on; s.k += ((on ? 1.16 : 0.92) - s.k) * (1 - Math.exp(-9 * dt)); s.spin.scale.setScalar(s.k);
    if (on && !REDUCED) { s.spin.rotation.y += dt * 0.6; s.spin.position.y = 0.012 + Math.sin(t * 2.2) * 0.012; } else { s.spin.rotation.y += (Math.round(s.spin.rotation.y / (Math.PI * 2)) * Math.PI * 2 - s.spin.rotation.y) * (1 - Math.exp(-5 * dt)); s.spin.position.y *= Math.exp(-9 * dt); }
  }
  if (stage.state === 'placing') $('b-place').disabled = !stage.canPlace;
  if (table && (aimT += dt) > 0.11) {                                 // where my phone is and what it points at
    aimT = 0; const S = table.S; if (S.players.length > 1 && stage.state === 'placed' && !inArena()) {
      const c = stage.cam(); _c.copy(c.pos); if (stage.mode === 'flat') { _c.y *= 0.55; _c.clampLength(0, 1.75); }
      const k = (v) => Math.round(v * 1000); table.aim([k(_c.x), k(_c.y), k(_c.z), k(c.quat.x), k(c.quat.y), k(c.quat.z), k(c.quat.w)], aimV ? [k(aimV.x), k(aimV.y), k(aimV.z)] : 0);
    }
  }
  movePhones(dt); recTick();
};
stage.onRendered = () => { if (capture) capture.frame(); };
stage.onPointer = (e) => {
  if (!table) return false; const S = table.S;
  if (S.phase === 'lobby') {
    if (e.type === 'tap') { let best = null, d = 0.34; for (const s of spots) { _v.copy(s.g.position); _v.y = 0.2; const q = Math.sqrt(e.ray.distanceSqToPoint(_v)); if (q < d) { d = q; best = s; } } if (best) choose(best.id); }
    return false;
  }
  if (S.phase !== 'play' || !view) return false;
  return !!view.pointer(e);
};

// ================================================================= the others: a little phone where theirs is, a dot where they point
const others = new Map(), bodyG = roundedBox(0.085, 0.165, 0.014, 0.012), faceG = new THREE.PlaneGeometry(0.073, 0.148), dotG = new THREE.SphereGeometry(0.014, 16, 12);
function phoneFor(pid) {
  const p = table.player(pid), g = new THREE.Group(), body = mesh(bodyG, mat(C.char), { cast: false }), face = new THREE.Mesh(faceG, flat(p.color)), tag = label(p.name, { h: 0.105, color: '#0b0d10', bg: p.color }), dot = new THREE.Mesh(dotG, flat(p.color));
  face.position.z = 0.0085; tag.position.y = 0.165; g.add(body, face, tag); g.visible = dot.visible = false; phonesG.add(g, dot);
  const o = { g, face, tag, dot, to: new THREE.Vector3(), q: new THREE.Quaternion(), at: new THREE.Vector3(), seen: 0, fresh: true, name: p.name }; others.set(pid, o); return o;
}
function phones(a) {
  if (!table || !stage.mode) return; const now = performance.now();
  for (const pid in a) {
    if (pid === table.me) continue; const v = a[pid], pl = table.S.players.find((p) => p.id === pid); if (!pl || !pl.on || !v || !v[0]) continue;
    const o = others.get(pid) || phoneFor(pid), c = v[0], nm = table.player(pid); if (o.name !== nm.name) { o.name = nm.name; o.tag.set(nm.name, '#0b0d10', nm.color); }
    o.to.set(c[0] / 1000, c[1] / 1000, c[2] / 1000); o.q.set(c[3] / 1000, c[4] / 1000, c[5] / 1000, c[6] / 1000).normalize(); o.seen = now;
    if (v[1]) { o.at.set(v[1][0] / 1000, v[1][1] / 1000, v[1][2] / 1000); if (!o.dot.visible) o.dot.position.copy(o.at); o.dot.visible = true; } else o.dot.visible = false;
  }
}
function movePhones(dt) {
  if (!others.size) return; const now = performance.now(), k = 1 - Math.exp(-11 * dt), me = stage.cam().pos;
  for (const [pid, o] of others) {
    if (!table.S.players.some((p) => p.id === pid && p.on) || now - o.seen > 6000) { o.g.visible = o.dot.visible = false; o.fresh = true; if (!table.S.players.some((p) => p.id === pid)) { o.g.removeFromParent(); o.dot.removeFromParent(); others.delete(pid); } continue; }
    if (o.fresh) { o.fresh = false; o.g.position.copy(o.to); o.g.quaternion.copy(o.q); } else { o.g.position.lerp(o.to, k); o.g.quaternion.slerp(o.q, k); }
    o.dot.position.lerp(o.at, k); o.g.visible = o.g.position.distanceToSquared(me) > 0.25;                  // not in my face when we stand side by side
  }
}
function emote(pid, i) {
  if (!EMOTES[i] || !entered) return; const o = others.get(pid), s = document.createElement('span'), e = document.createElement('em'); e.textContent = EMOTES[i]; s.append(e, pid === table.me ? 'You' : table.player(pid).name);
  let x = innerWidth / 2, y = innerHeight * 0.42; if (o && o.g.visible && phonesG.visible) { stage.toScreen(o.g.position, scr); if (!scr.behind) { x = scr.x; y = scr.y; } }
  s.style.left = `${clamp(x, 60, innerWidth - 60)}px`; s.style.top = `${clamp(y, 150, innerHeight - 220)}px`; $('bubbles').append(s); setTimeout(() => s.remove(), 2000); if (pid !== table.me) sfx.tap();
}
EMOTES.forEach((x, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = x; b.setAttribute('aria-label', ['Clap', 'Laugh', 'Fire', 'Shock', 'Thinking', 'Heart'][i]); b.onclick = () => { table.emote(i); emos(false); buzz(8); }; $('emos').append(b); });
const emos = (on) => { show($('emos'), on); $('b-emo').setAttribute('aria-expanded', String(on)); };
$('b-emo').onclick = () => emos($('emos').hidden);

// ================================================================= sheets
const open = (id) => { const d = $(id); if (!d.open) d.showModal(); };
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
function ask(h, p, yes, onYes, no = 'Cancel', onNo) {
  text($('ask-h'), h); text($('ask-p'), p); text($('ask-yes'), yes); show($('ask-no'), !!no); if (no) text($('ask-no'), no);
  $('ask-yes').onclick = () => { $('d-ask').close(); sfx.init(); onYes(); }; $('ask-no').onclick = () => { if (onNo) onNo(); }; open('d-ask');
}
function inviteList() { const S = table.S, key = S.players.map((p) => p.id + p.name + p.on).join(); if ($('inv-list').dataset.k === key) return; $('inv-list').dataset.k = key; $('inv-list').replaceChildren(...S.players.map((p) => { const li = document.createElement('li'), i = document.createElement('i'); i.style.background = table.player(p.id).color; li.append(i, p.id === table.me ? `${p.name} (you)` : p.on ? p.name : `${p.name} (away)`); return li; })); }
function invite() { if (!table) return; if (table.session.solo) return ask('You\'re playing offline', 'The server couldn\'t be reached, so nobody can join this table. Check your connection and start again.', 'Try again', () => location.reload()); const url = linkFor(CODE); if ($('inv-qr').dataset.u !== url) { $('inv-qr').dataset.u = url; qrInto($('inv-qr'), url); } text($('inv-code'), CODE); inviteList(); text($('inv-share'), navigator.share ? 'Share the link' : 'Copy the link'); open('d-invite'); }
$('b-invite').onclick = $('b-room').onclick = invite;
$('inv-share').onclick = async () => {
  const url = linkFor(CODE);
  if (navigator.share) { try { await navigator.share({ title: 'Live AR Arcade', text: 'Come and play at my table, live in AR.', url }); } catch (e) { /* closed */ } return; }
  try { await navigator.clipboard.writeText(url); text($('inv-share'), 'Copied'); } catch (e) { text($('inv-share'), url); }
};
const sw = (el, on) => el.setAttribute('aria-checked', String(on));
$('b-menu').onclick = () => { sw($('o-sound'), sfx.on); sw($('o-phones'), phonesOn); emos(false); open('d-menu'); };
$('o-sound').onclick = () => { sfx.setOn(!sfx.on); sw($('o-sound'), sfx.on); sfx.tap(); };
$('o-phones').onclick = () => { phonesOn = !phonesOn; phonesG.visible = phonesOn && !inArena(); store.set('phones', phonesOn ? '1' : '0'); sw($('o-phones'), phonesOn); };
$('o-play').onclick = () => { $('d-menu').close(); howTo(table.S.game, true); };
$('o-how').onclick = () => { $('d-menu').close(); open('d-how'); };
$('o-lic').onclick = () => { $('d-menu').close(); open('d-lic'); };
$('o-end').onclick = () => { $('d-menu').close(); const n = table.S.seats.filter((s) => s !== 'bot').length; if (n < 2) table.lobby(); else ask('End this game?', 'It ends for everyone at the table.', 'End the game', () => table.lobby()); };
$('o-leave').onclick = () => { $('d-menu').close(); ask('Leave the table?', table.S.players.length > 1 ? 'The others keep playing. You can scan back in any time.' : 'The table closes when the last player leaves.', 'Leave', async () => { await Promise.race([table.leave(), new Promise((r) => setTimeout(r, 1200))]); location.href = linkFor(''); }); };

// ================================================================= photo and film
const LOGO = { ml: new Image(), act: new Image() }; LOGO.ml.src = '/brand/medialife-wordmark.webp'; LOGO.act.src = '/activated-merch/media/ar/activated-by.webp';
function watermark(c, W, Hh) {
  const u = Math.min(W, Hh) / 720, pad = 26 * u, put = (im, h, right) => { if (!im.complete || !im.naturalWidth) return; const w = h * im.naturalWidth / im.naturalHeight; c.drawImage(im, right ? W - pad - w : pad, right ? Hh - pad - h : pad, w, h); };
  put(LOGO.ml, 26 * u, false); put(LOGO.act, 50 * u, true);
}
let capture = null, recFrom = 0, shots = 0;
async function startRecorder() {
  if (capture) return;
  try {
    const { ColaCapture } = await import('/evade/cola-run-lab/assets/capture-core.js');
    capture = new ColaCapture({
      canvas: stage.canvas, host: document.body, endpoint: location.origin, globeUrl: '/labs/arcade/', source: 'arcade', audioContext: null,
      connectAudio: (dest) => { const o = sfx.out; if (!o) return () => {}; o.connect(dest); return () => { try { o.disconnect(dest); } catch (e) { /* gone */ } }; },
      overlay: (c, W, Hh) => watermark(c, W, Hh), on: (n) => { if (n === 'recordStart') { buzz(25); recUi(true); } if (n === 'recordStop' || n === 'error') recUi(false); },
    });
    Object.assign(capture.settings, { corner: 'topRight', accent: '#19affe', maxSeconds: 30, sendEnabled: false, brandTitle: 'LIVE AR ARCADE', brandTagline: 'MEDIALIFE', hintText: 'Film your game', keepTitle: 'Keep your clip?', clipTitle: 'Live AR Arcade clip', filePrefix: 'ar-arcade', backLabel: 'Back to the table' });
    capture.apply(); capture.setVisible(false);
  } catch (e) { console.warn('recorder', e); capture = null; }
}
function recUi(on) { $('b-shutter').classList.toggle('rec', on); show($('rec-time'), on); $('b-shutter').setAttribute('aria-label', on ? 'Stop filming' : 'Take a photo. Press and hold to film'); recFrom = on ? performance.now() : 0; if (!on) $('rec-prog').style.strokeDashoffset = '207'; }
function recTick() { if (!recFrom) return; const s = (performance.now() - recFrom) / 1000; $('rec-prog').style.strokeDashoffset = String(207 * (1 - Math.min(s / 30, 1))); text($('rec-time'), `0:${String(Math.floor(s)).padStart(2, '0')}`); }
async function takePhoto() {
  try {
    buzz(20); $('flashw').classList.add('on'); setTimeout(() => $('flashw').classList.remove('on'), 60);
    const c = await stage.photo(); watermark(c.getContext('2d'), c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92)), file = new File([blob], `ar-arcade-${++shots}.jpg`, { type: 'image/jpeg' }), url = URL.createObjectURL(blob);
    if ($('shot-img').src.startsWith('blob:')) URL.revokeObjectURL($('shot-img').src);
    $('shot-img').src = url; $('shot-save').href = url; $('shot-save').download = file.name; const can = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    show($('shot-share'), can); $('shot-share').onclick = () => navigator.share({ files: [file], title: 'Live AR Arcade' }).catch(() => {}); open('d-shot'); platform('share', { what: 'arcade-photo' });
  } catch (e) { console.error(e); toast('That photo didn\'t work'); }
}
let holding = false, holdT = 0; const sh = $('b-shutter'), filming = () => !!capture && capture.status === 'recording';
sh.addEventListener('contextmenu', (e) => e.preventDefault());
sh.addEventListener('pointerdown', (e) => { if (e.button > 0) return; if (filming()) { holding = false; return; } holding = true; try { sh.setPointerCapture(e.pointerId); } catch (er) { /* old */ } clearTimeout(holdT); holdT = setTimeout(() => { if (holding && capture) capture.start(); }, 320); });
sh.addEventListener('pointerup', () => { clearTimeout(holdT); if (filming()) { holding = false; capture.stop(); return; } if (!holding) return; holding = false; takePhoto(); });
sh.addEventListener('pointercancel', () => { holding = false; clearTimeout(holdT); if (filming()) capture.stop(); });
sh.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); takePhoto(); } });

// ================================================================= platform events and the phone test log (previews only)
const SID = 'arc-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
function platform(type, props) { if (params.has('nolog')) return; try { fetch('/api/bobo/events', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type, source: 'arcade', sessionId: SID, props }) }).catch(() => {}); } catch (e) { /* offline */ } }
const errors = []; function diag(m) { if (errors.length < 30) errors.push(String(m).slice(0, 200)); }
function flush() {
  if (!entered || params.has('nolog') || (LIVE_SITE && !params.has('diag')) || /localhost|127\.0/.test(location.hostname)) return;
  const st = table ? table.session.stats() : {}, peers = Object.values(st.peers || {}).map((p) => [p.link, p.rtt]);
  const body = JSON.stringify({ page: 'arcade-table', sid: SID, mode: stage.mode, state: stage.state, fps: stage.fps, scale: +stage.scale.toFixed(3), game: table && table.S.game, phase: table && table.S.phase, round: table && table.S.n, host: !!(table && table.isHost), players: table ? table.S.players.length : 0, link: st.link, handovers: st.handovers, drops: st.drops, peers, errors, screen: [innerWidth, innerHeight, devicePixelRatio], ua: navigator.userAgent });
  try { navigator.sendBeacon('/api/ar/kc-diag', new Blob([body], { type: 'application/json' })); } catch (e) { /* offline */ }
}
setInterval(flush, 20000); addEventListener('pagehide', flush); addEventListener('error', (e) => diag(e.message)); addEventListener('unhandledrejection', (e) => diag('promise ' + (e.reason && e.reason.message || e.reason)));
window.__arcade = { stage, H, get table() { return table; }, get view() { return view; }, others, choose };
