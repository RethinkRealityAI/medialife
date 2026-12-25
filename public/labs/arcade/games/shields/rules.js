// Shield Down, host side. Everyone stands across from each other behind a shield of hex tiles. Break theirs, keep yours.
// Bolts fly for real here (tiles, drone, the house robot). A person decides on their own phone whether a bolt got them,
// so what you dodge on your screen is dodged.
//
//   g = { phase: 'ready' | 'count' | 'fight' | 'end', n, seats, turn: null, ps: [{ hp: '333..', left, jam, out, up }], t, sudden,
//         drone: null | { id, kind, dir }, over }
// Intents: { k: 'ready' }, { k: 'p', c: [x y z qx qy qz qw], a: aiming, f: tile being mended or -1 } (lossy),
//          { k: 's', i, o, d } a shot, { k: 'hit', s, i, j } a bolt of seat s got me.
import { K, radius, place, tiles, hitShield, hitBody, spread, droneAt } from './geo.js';

export const meta = {
  id: 'shields', name: 'Shield Down', tagline: 'Life-size blaster duel. Break their shield', min: 1, max: 4, kind: 'brawl', bot: true, arena: true,
  how: ['<b>Shoot their shield.</b> Point your phone, hold Fire. Break every tile to win.', '<b>Move to dodge.</b> Step aside or duck behind your shield. A hit jams your blaster.', '<b>Mend yours.</b> Look down at a cracked tile and hold it.'],
};
const M = 1e3, D = 1e4, FULL = String(K.hp).repeat(K.tiles);
const ints = (v, k) => [Math.round(v.x * k), Math.round(v.y * k), Math.round(v.z * k)];
const nums = (a, n, lim) => Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v) && Math.abs(v) <= lim);
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.75;

export function createRules(api) {
  let g = null, P = [], bolts = [], spent = new Map(), clock = 0, phaseT = 0, droneT = 0, nextDrone = 16, drones = 0, shotId = 0, told = false;
  const lvl = () => Math.min(4, Math.max(0, ...g.seats.map((s) => (s === 'bot' || !api.wins ? 0 : api.wins(s)))));      // the house learns every time you win
  const left = (hp) => { let n = 0; for (const c of hp) if (c !== '0') n++; return n; };
  const isBot = (i) => g.seats[i] === 'bot';
  /** What only the host keeps for each seat. */
  const body = (i) => ({ h: place(i, g.n, 0, 1.32, 0), q: [0, Math.round(Math.sin(i / g.n * Math.PI) * M), 0, Math.round(Math.cos(i / g.n * Math.PI) * M)], a: 0, f: -1, ready: false, tokens: 9, jamT: 0, safeT: 0, upT: 0, fixT: 0, fixK: -1, bot: null });
  const setHp = (i, k, v) => { const p = g.ps[i]; p.hp = p.hp.slice(0, k) + v + p.hp.slice(k + 1); p.left = left(p.hp); };
  const phase = (p) => { g.phase = p; phaseT = 0; api.changed(); };

  // ---------------------------------------------------------------- shots
  function shoot(s, i, o, d) {
    const x = g.ps[s].up ? 1 : 0; api.fx('shot', { s, i, o: ints(o, M), d: ints(d, D), x });
    spread(d, x).forEach((v, j) => bolts.push({ s, i, j, o, d: v, t: 0 }));
  }
  function tileHit(b, s, k) {
    const hp = +g.ps[s].hp[k] - 1; setHp(s, k, hp); if (P[s].fixK === k) P[s].fixT = 0;
    api.fx('tile', { s, k, hp, by: b.s, i: b.i, j: b.j }); if (!g.ps[s].left) down(s, b.s); api.changed();
  }
  function tag(s, by, at) {
    if (g.ps[s].out || P[s].safeT > 0 || g.phase !== 'fight') return; P[s].jamT = K.jam; P[s].safeT = K.jam + K.safe; g.ps[s].jam = true; g.ps[by] && g.ps[by].tags++; if (P[s].bot) P[s].bot.mode = 'rest', P[s].bot.t = 0.4;
    api.fx('tag', { s, by, p: ints(at, M) }); api.changed();
  }
  function down(s, by) { g.ps[s].out = true; g.ps[s].jam = g.ps[s].up = false; api.fx('down', { s, by }); }
  function mend(i) {
    const p = P[i], S = g.ps[i], k = p.f; if (k < 0 || S.jam || S.out || g.sudden || !S.hp[k] || +S.hp[k] >= K.hp) { p.fixT = 0; p.fixK = -1; return false; }
    if (p.fixK !== k) { p.fixK = k; p.fixT = 0; } return true;
  }
  function gift(s) {
    const kind = g.drone.kind, at = droneAt(droneT, g.drone.dir); g.drone = null; nextDrone = 15;
    if (kind === 'triple') { P[s].upT = K.boost; g.ps[s].up = true; } else for (let n = 0; n < 4; n++) { let k = -1; for (let j = 0; j < K.tiles; j++) if (+g.ps[s].hp[j] < K.hp && (k < 0 || g.ps[s].hp[j] < g.ps[s].hp[k])) k = j; if (k >= 0) setHp(s, k, K.hp); }
    api.fx('gift', { s, kind, p: ints(at, M) }); api.changed();
  }
  function fly(dt) {
    const at = {}, step = K.speed * dt, dr = g.drone && droneAt(droneT, g.drone.dir);
    bolts = bolts.filter((b) => {
      at.x = b.o.x + b.d.x * K.speed * b.t; at.y = b.o.y + b.d.y * K.speed * b.t; at.z = b.o.z + b.d.z * K.speed * b.t; let best = step, what = null;
      for (let s = 0; s < g.n; s++) { if (s === b.s || g.ps[s].out) continue; const h = hitShield(g.n, s, at, b.d, best, (k) => g.ps[s].hp[k] !== '0'); if (h) { best = h.t; what = [s, h.k]; } if (isBot(s)) { const t = hitBody(P[s].h, at, b.d, best); if (t >= 0) { best = t; what = [s, -1]; } } }
      if (g.drone && dr) { const x = dr.x - at.x, y = dr.y - at.y, z = dr.z - at.z, t = x * b.d.x + y * b.d.y + z * b.d.z; if (t >= 0 && t <= best && x * x + y * y + z * z - t * t < K.drone * K.drone) what = [-1]; }
      b.t += dt;
      if (what) { if (what[0] < 0) { if (g.drone) gift(b.s); } else if (what[1] >= 0) tileHit(b, what[0], what[1]); else tag(what[0], b.s, { x: at.x + b.d.x * best, y: at.y + b.d.y * best, z: at.z + b.d.z * best }); spent.set(`${b.s}.${b.i}.${b.j}`, { at: clock, gone: true }); return false; }
      if (b.t > K.life || at.y < 0) { spent.set(`${b.s}.${b.i}.${b.j}`, { at: clock, gone: false, o: b.o, d: b.d }); return false; }
      return true;
    });
    for (const [k, v] of spent) if (clock - v.at > 1.6) spent.delete(k);
  }

  // ---------------------------------------------------------------- the house robot
  function think(i, dt) {
    const p = P[i], S = g.ps[i], b = p.bot || (p.bot = { x: 0, y: 1.32, z: 0, tx: 0, moveT: 0, duck: 0, mode: 'rest', t: rnd(0.8, 1.6), n: 0, at: null, seen: new Set(), look: null });
    if (S.out) { p.a = 0; p.f = -1; return; }
    if ((b.moveT -= dt) < 0) { b.moveT = rnd(0.9, 2.1); b.tx = rnd(-0.5, 0.5); }
    for (const o of bolts) {                                                         // see one coming: sometimes get out of the way
      if (o.s === i || o.t < 0.08) continue; const k = `${o.s}.${o.i}.${o.j}`; if (b.seen.has(k)) continue;
      const at = { x: o.o.x + o.d.x * K.speed * o.t, y: o.o.y + o.d.y * K.speed * o.t, z: o.o.z + o.d.z * K.speed * o.t }; b.seen.add(k); if (b.seen.size > 60) b.seen.clear();
      if (hitBody(p.h, at, o.d, 6) >= 0 && Math.random() < 0.45 + lvl() * 0.08) { if (Math.random() < 0.5) b.duck = 0.6; else { b.tx = Math.max(-0.6, Math.min(0.6, b.x + (Math.random() < 0.5 ? -0.45 : 0.45))); b.moveT = 0.8; } }
    }
    b.duck -= dt; const fixing = b.mode === 'fix', vx = Math.max(-1.1, Math.min(1.1, (b.tx - b.x) * 5)); if (!fixing) b.x += vx * dt; b.y += ((b.duck > 0 || fixing ? 0.86 : 1.32) - b.y) * (1 - Math.exp(-9 * dt)); place(i, g.n, b.x, b.y, b.z, p.h);
    b.t -= dt; p.a = b.mode === 'aim' || b.mode === 'fire' ? 1 : 0; p.f = -1;
    const foes = g.ps.map((q, s) => s).filter((s) => s !== i && !g.ps[s].out);
    if (!foes.length || S.jam) { if (S.jam) b.mode = 'rest', b.t = Math.max(b.t, 0.5); }
    else if (b.mode === 'rest' && b.t <= 0) {
      if (S.left < 10 && !g.sudden && Math.random() < 0.38) { b.mode = 'fix'; b.t = K.fix * 2 + 0.15; } else { b.mode = 'aim'; b.t = rnd(0.45, 0.7); b.foe = foes[(Math.random() * foes.length) | 0]; b.n = 2 + ((Math.random() * 4) | 0); b.head = Math.random() < 0.3; b.tile = -1; }
    } else if (b.mode === 'aim' && b.t <= 0) { b.mode = 'fire'; b.t = 0; }
    else if (b.mode === 'fix') { let k = -1; for (let j = 0; j < K.tiles; j++) if (+S.hp[j] < K.hp && (k < 0 || +S.hp[j] < +S.hp[k])) k = j; p.f = p.fixK >= 0 && +S.hp[p.fixK] < K.hp ? p.fixK : k; if (b.t <= 0 || k < 0) { b.mode = 'rest'; b.t = rnd(0.4, 0.9); } }
    if (b.mode === 'aim' || b.mode === 'fire') {
      if (!g.ps[b.foe] || g.ps[b.foe].out) { b.mode = 'rest'; b.t = 0.3; return; }
      if (!b.head && (b.tile < 0 || g.ps[b.foe].hp[b.tile] === '0')) { const live = [...g.ps[b.foe].hp].map((c, k) => (c === '0' ? -1 : k)).filter((k) => k >= 0), weak = live.filter((k) => +g.ps[b.foe].hp[k] < K.hp), from = weak.length && Math.random() < 0.55 ? weak : live; b.tile = from[(Math.random() * from.length) | 0]; }
      const T = b.head ? P[b.foe].h : tiles(g.n)[b.foe][b.tile]; b.look = b.look || { ...T }; const e = 1 - Math.exp(-9 * dt); for (const c of ['x', 'y', 'z']) b.look[c] += (T[c] - b.look[c]) * e;
      if (b.mode === 'fire' && b.t <= 0) {
        const er = (b.head ? 0.15 : 0.115) * (1 - lvl() * 0.1), to = { x: T.x + gauss() * er - p.h.x, y: T.y + gauss() * er - p.h.y, z: T.z + gauss() * er - p.h.z }, l = Math.hypot(to.x, to.y, to.z); shoot(i, ++shotId, { ...p.h }, { x: to.x / l, y: to.y / l, z: to.z / l });
        b.t = 0.24; if (--b.n <= 0) { b.mode = 'rest'; b.t = rnd(0.75, 1.7) * (1 - lvl() * 0.13); }
      }
    }
    const L = b.look || { x: 0, y: 1.1, z: 0 }, dx = L.x - p.h.x, dy = L.y - p.h.y, dz = L.z - p.h.z, yaw = Math.atan2(-dx, -dz), pit = Math.atan2(dy, Math.hypot(dx, dz)), cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cx = Math.cos(pit / 2), sx = Math.sin(pit / 2);
    p.q = [cy * sx, sy * cx, -sy * sx, cy * cx].map((v) => Math.round(v * M));
  }

  // ---------------------------------------------------------------- the end
  function check() {
    if (g.phase !== 'fight') return; const up = g.ps.map((p, i) => i).filter((i) => !g.ps[i].out);
    if (up.length < 2 || g.t <= 0) {
      const best = Math.max(...g.ps.map((p) => (p.out ? 0 : p.left))), top = g.ps.map((p, i) => i).filter((i) => !g.ps[i].out && g.ps[i].left === best), w = top.length === 1 ? top[0] : -1;
      g.over = { w, best, time: up.length > 1 }; g.drone = null; for (const p of g.ps) p.jam = p.up = false; phase('end');
    }
  }
  const fighting = () => g && g.phase === 'fight';

  return {
    get g() { return g; },
    start(seats, saved) {
      bolts = []; spent.clear(); told = false;
      if (saved && saved.g && saved.g.ps) { g = JSON.parse(JSON.stringify(saved.g)); g.seats = [...seats]; for (const p of g.ps) p.jam = p.up = false; clock = K.round - g.t; if (g.phase === 'count') g.phase = 'ready'; g.drone = null; nextDrone = 8; }
      else { g = { phase: 'ready', n: seats.length, seats: [...seats], turn: null, ps: seats.map(() => ({ hp: FULL, left: K.tiles, jam: false, out: false, up: false, tags: 0 })), t: K.round, sudden: false, drone: null, over: null }; clock = 0; nextDrone = 16; }
      P = g.seats.map((_, i) => body(i)); phaseT = 0; api.changed();
    },
    setSeats(seats) { if (!g) return; seats.forEach((s, i) => { if (g.seats[i] !== s) { P[i] = { ...body(i), h: P[i].h, ready: true }; } }); g.seats = [...seats]; api.changed(); },
    intent(pid, m) {
      if (!g || !m || typeof m !== 'object' || pid === 'bot') return; const i = g.seats.indexOf(pid), p = P[i]; if (i < 0) return;
      if (m.k === 'ready') { p.ready = true; return; }
      if (m.k === 'p') { if (!nums(m.c, 7, 2e4)) return; p.h = { x: m.c[0] / M, y: m.c[1] / M, z: m.c[2] / M }; p.q = m.c.slice(3).map(Math.round); p.a = m.a ? 1 : 0; p.f = Number.isInteger(m.f) && m.f >= 0 && m.f < K.tiles ? m.f : -1; return; }
      if (!fighting() || g.ps[i].out) return;
      if (m.k === 's') {
        if (g.ps[i].jam || p.tokens < 1 || !Number.isInteger(m.i) || !nums(m.o, 3, 6e3) || !nums(m.d, 3, 1.1e4)) return;
        const o = { x: m.o[0] / M, y: m.o[1] / M, z: m.o[2] / M }, l = Math.hypot(...m.d), hm = place(i, g.n, 0, 0, 0); if (l < 9e3 || Math.hypot(o.x - hm.x, o.z - hm.z) > K.zone + 0.3) return;
        p.tokens--; shoot(i, m.i, o, { x: m.d[0] / l, y: m.d[1] / l, z: m.d[2] / l }); return;
      }
      if (m.k === 'hit') {                                                           // my phone says that bolt got me: it must have been flying
        const key = `${m.s}.${m.i}.${m.j}`, b = bolts.findIndex((x) => x.s === m.s && x.i === m.i && x.j === m.j), old = spent.get(key); if (m.s === i || !g.ps[m.s] || (b < 0 && (!old || old.gone))) return;
        if (b >= 0) bolts.splice(b, 1); spent.set(key, { at: clock, gone: true }); tag(i, m.s, p.h);
      }
    },
    tick(dt) {
      if (!g) return; phaseT += dt;
      if (g.phase === 'ready') { g.seats.forEach((s, i) => { if (s === 'bot') P[i].ready = true; }); if (P.every((p) => p.ready) || phaseT > 20) phase('count'); return; }
      if (g.phase === 'count') { if (phaseT > 3) phase('fight'); return; }
      if (g.phase === 'end') { if (phaseT > 2.6 && !told) { told = true; const { w, best, time } = g.over; api.over({ winners: w >= 0 ? [g.seats[w]] : [], text: w < 0 ? 'Time. Both shields held the same.' : `${time ? 'Time. ' : ''}${api.name(g.seats[w])} had ${best} ${best === 1 ? 'tile' : 'tiles'} left.` }); } return; }
      clock += dt; const t = Math.max(0, Math.ceil(K.round - clock)); if (t !== g.t) { g.t = t; if (!g.sudden && t <= K.sudden) { g.sudden = true; api.fx('sudden', {}); } api.changed(); }
      g.ps.forEach((S, i) => {
        const p = P[i]; p.tokens = Math.min(9, p.tokens + dt * 5.5); p.safeT -= dt;
        if (S.jam && (p.jamT -= dt) <= 0) { S.jam = false; api.changed(); } if (S.up && (p.upT -= dt) <= 0) { S.up = false; api.changed(); }
        if (isBot(i)) think(i, dt);
        if (mend(i) && (p.fixT += dt) >= K.fix) { p.fixT = 0; setHp(i, p.fixK, K.hp); api.fx('mend', { s: i, k: p.fixK }); p.fixK = -1; api.changed(); }
      });
      if (g.drone) { droneT += dt; if (droneT > 11) { g.drone = null; nextDrone = 10; api.changed(); } } else if ((nextDrone -= dt) <= 0 && !g.sudden) { g.drone = { id: ++drones, kind: drones % 2 ? 'triple' : 'patch', dir: Math.random() < 0.5 ? -1 : 1 }; droneT = 0; api.changed(); }
      for (let k = Math.max(1, Math.ceil(dt / 0.034)), i = 0; i < k; i++) fly(dt / k);
      check();
    },
    snap() { return this.snapFull(); },
    snapFull() { return g && P.length ? { p: P.map((p) => [...ints(p.h, M), ...p.q, p.a, p.f]), d: g.drone ? ints(droneAt(droneT, g.drone.dir), M) : 0 } : null; },
    dispose() { g = null; bolts = []; },
    debug: { get P() { return P; }, get bolts() { return bolts; } },
  };
}
