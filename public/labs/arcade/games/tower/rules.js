// Teeter, host side: a wooden tower everybody takes blocks out of. Real physics (Rapier) runs here and nowhere else.
import { T, N, createSim } from './physics.js';

export const meta = { id: 'tower', name: 'Teeter', tagline: 'Pull a block. Keep it standing.', min: 1, max: 6, kind: 'turns', bot: false,
  how: ['<b>Tap a block</b> below the top rows. Loose ones come out easier.', '<b>Pull it slowly</b> the way the arrow points: drag, or move your phone.', '<b>Drop it on top.</b> Take turns. Whoever makes it fall loses.'] };

export const RULE = {
  commit: 0.34,        // out by more than this share of its length: the block is yours
  settle: 2, settleMax: 8, calm: 0.12,   // seconds after a drop, and how still the tower must be before the turn passes
  limit: 45, warn: 10, // soft turn limit (only with company)
  collapse: 3.5,       // seconds of falling before the result
  hover: 1.3, dropFrom: 0.1,             // sim units above the resting place (high enough to see the place under it)
  firm: [6, 10, 2],    // a block that must come out: after 6 s the hand firms up, over 10 s, to twice the force (nobody gets stuck)
  leash: 1.6,          // sim units the hand can run ahead of the block
};
const P = 1e4, Q = 2e3;                  // pose ints: table units * 1e4, quaternion * 2000

/** Which layer a block is in, or -1. */
export const layerOf = (layers, i) => layers.findIndex((l) => l.includes(i));
/** Why block i may not be taken: '' (fine), 'top' (top full layer or above). */
export function blocked(layers, i) {
  const l = layerOf(layers, i), n = layers.length, full = layers[n - 1].every((x) => x != null);
  return l < 0 || l >= n - (full ? 1 : 2) ? 'top' : '';
}

let R = null;
export async function load() { if (R) return; const m = (await import('../../vendor/rapier/rapier.mjs')).default; await m.init(); R = m; }

export function createRules(api) {
  let S = null, seats = [], clock = 0, phaseT = 0, calmT = 0, clearN = 0, ref = [], sent = [], linger = null, seq = 0, bucketT = 0, resume = -1, autoDrop = false, wantDrop = false, overDone = false, slotPoses = null;
  const epoch = Math.floor(Math.random() * 1e6);
  const g = { turn: null, seats: [], phase: 'pick', held: null, holder: null, mine: false, levels: T.LAYERS, moves: 0, strain: 0, left: null, slots: null, slot: 0, layers: [], seed: 0, rest: null, loser: null, who: '' };
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const pose = (i) => { const p = S.bodies[i].translation(), q = S.bodies[i].rotation(); return S.gone[i] ? [i, 0, -P, 0, 0, 0, 0, Q] : [i, Math.round(p.x / T.U * P), Math.round(p.y / T.U * P), Math.round(p.z / T.U * P), Math.round(q.x * Q), Math.round(q.y * Q), Math.round(q.z * Q), Math.round(q.w * Q)]; };
  const unpose = (a) => { const l = Math.hypot(a[4], a[5], a[6], a[7]) || 1; return { p: { x: a[1] / P * T.U, y: a[2] / P * T.U, z: a[3] / P * T.U }, q: { x: a[4] / l, y: a[5] / l, z: a[6] / l, w: a[7] / l }, gone: a[2] <= -P }; };
  const every = () => Array.from({ length: N }, (_, i) => pose(i));
  const setPhase = (p) => { g.phase = p; phaseT = 0; calmT = 0; clearN = 0; };
  const mark = () => { for (let i = 0; i < N; i++) { const p = S.bodies[i].translation(); ref[i] = { p: { ...p }, q: { ...S.bodies[i].rotation() } }; } };

  function beginTurn(pid) {
    g.turn = pid; g.who = pid ? api.name(pid) : ''; g.held = null; g.holder = null; g.mine = false; g.strain = 0; g.left = null; g.slots = null;
    clock = 0; resume = -1; autoDrop = wantDrop = false; setPhase('pick'); mark(); g.rest = every(); api.changed();
  }
  function pass() {
    if (!seats.length) return beginTurn(null);
    const at = resume >= 0 ? resume : seats.indexOf(g.turn) + 1;
    beginTurn(seats[at % seats.length]);
  }
  function settle() { g.held = null; g.holder = null; g.mine = false; g.strain = 0; g.left = null; g.slots = null; setPhase('settle'); api.changed(); }

  /** Where the held block can go: the free places of the top layer, or a new layer. */
  function toPlace() {
    const n = g.layers.length; let below;
    if (g.layers[n - 1].every((x) => x != null)) { below = g.layers[n - 1]; g.layers.push([null, null, null]); } else below = g.layers[n - 2];
    const from = layerOf(g.layers, g.held); if (from >= 0) g.layers[from][g.layers[from].indexOf(g.held)] = null;
    slotPoses = S.slots(below, 0); const lay = g.layers[g.layers.length - 1];
    g.slots = slotPoses.map((s, k) => (lay[k] == null ? [s.x, s.y, s.z].map((v) => Math.round(v / T.U * P)).concat(Math.round(s.q.y * Q), Math.round(s.q.w * Q)) : null));
    g.slot = lay[1] == null && lay[0] == null && lay[2] == null ? 1 : lay.findIndex((x) => x == null);
    g.mine = true; g.strain = 0; S.hover(); aimSlot(RULE.hover); setPhase('place'); wantDrop = false; api.changed();
  }
  const aimSlot = (lift) => { const s = slotPoses[g.slot]; S.held.slot = { x: s.x, y: s.y + lift, z: s.z, q: s.q }; };
  function letGo() {        // the held block falls into place, for real
    const id = g.held; g.layers[g.layers.length - 1][g.slot] = id; g.levels = g.layers.length; g.moves++;
    ref[id] = { p: { x: slotPoses[g.slot].x, y: slotPoses[g.slot].y, z: slotPoses[g.slot].z }, q: slotPoses[g.slot].q };
    S.drop(); api.fx('drop', { i: id }); settle();
  }
  function knocked() {
    for (let i = 0; i < N; i++) {
      if (i === g.held && g.phase !== 'settle') continue;
      if (S.gone[i]) { if (ref[i] && ref[i].p.y > -1) return true; continue; }
      const y = S.bodies[i].translation().y, y0 = ref[i].p.y; if (y0 - y > 2 * T.H || (y < T.H * 0.92 && y0 > T.H)) return true;
    }
    return false;
  }
  function crash() {
    if (S.held) { if (S.held.mode === 'pull') S.release(); else { S.held.slot = slotPoses[g.slot]; const p = S.bodies[g.held].translation(); S.held.slot = { x: p.x, y: p.y, z: p.z, q: S.bodies[g.held].rotation() }; S.drop(); } }
    g.loser = g.turn; g.held = null; g.holder = null; g.slots = null; g.left = null; g.strain = 0; setPhase('fallen'); api.fx('crash', { who: g.who, levels: g.levels }); api.changed();
  }
  function finish() {
    overDone = true; api.over({ winners: seats.filter((p) => p !== g.loser), text: `${g.who || 'Someone'} toppled it at ${g.levels} levels.`, score: g.levels });
  }
  /** The player is gone or out of time: get their block somewhere safe, then the turn passes. */
  function wrapUp() {
    if (g.phase === 'pick') return pass();
    if (g.phase === 'pull') { if (!g.mine) { S.release(); return settle(); } toPlace(); autoDrop = true; } else if (g.phase === 'place') autoDrop = true;
  }

  return {
    get g() { return g; },
    get sim() { return S; },
    start(list, saved) {
      seats = list.filter((p) => p && p !== 'bot'); g.seats = seats; if (S) S.free();
      const sg = saved && saved.g, live = sg && saved.snap && saved.snap.b && saved.snap.b.length === N && saved.snap.m === sg.moves ? saved.snap : null, poses = live ? live.b : sg && sg.rest;
      sent = new Array(N).fill(null); linger = new Uint8Array(N);
      if (!poses) {
        g.seed = Math.floor(Math.random() * 1e9); g.layers = Array.from({ length: T.LAYERS }, (_, l) => [l * 3, l * 3 + 1, l * 3 + 2]);
        S = createSim(R, g.seed); S.step(Math.round(1.6 / T.dt)); S.sleep(); beginTurn(seats[0] || null); return;
      }
      Object.assign(g, JSON.parse(JSON.stringify(sg)), { seats }); const at = poses.slice().sort((a, b) => a[0] - b[0]).map(unpose);
      S = createSim(R, g.seed, at); ref = g.rest.slice().sort((a, b) => a[0] - b[0]).map(unpose); clock = g.left != null ? RULE.limit - g.left : 0; phaseT = 0;
      if (g.phase === 'pull') {     // carry on holding, unless we don't know where the hand was
        const h = live && live.h; if (h && h[0] === g.held) S.grab(g.held, { x: h[1] / P * T.U, y: h[2] / P * T.U, z: h[3] / P * T.U }, ref[g.held]); else { g.held = null; g.holder = null; g.mine = false; g.strain = 0; g.phase = 'pick'; }
      } else if (g.phase === 'place') {
        S.grab(g.held, S.bodies[g.held].translation()); S.hover(); slotPoses = S.slots(g.layers[g.layers.length - 2], 0); aimSlot(RULE.hover);
      } else if (g.phase === 'pick' || !g.phase) S.sleep();
      this.setSeats(list); api.changed();
    },
    setSeats(list) {
      const old = seats, next = list.filter((p) => p && p !== 'bot'), was = old.indexOf(g.turn); seats = next; g.seats = seats;
      if (g.phase === 'fallen') return api.changed();
      if (!g.turn) { if (seats.length) beginTurn(seats[0]); return; }
      if (!seats.includes(g.turn)) { resume = Math.max(0, was); wrapUp(); } else resume = -1;
      if (seats.length < 2) { clock = 0; g.left = null; }
      api.changed();
    },
    intent(pid, m) {
      if (!S || !m || typeof m !== 'object' || pid !== g.turn || !seats.includes(pid)) return;
      const at = Array.isArray(m.p) && m.p.length === 3 && m.p.every(num) ? { x: Math.max(-P * 1.5, Math.min(P * 1.5, m.p[0])) / P * T.U, y: Math.max(0, Math.min(P * 2.2, m.p[1])) / P * T.U, z: Math.max(-P * 1.5, Math.min(P * 1.5, m.p[2])) / P * T.U } : null;
      if (m.k === 'grab' && g.phase === 'pick') {
        const i = m.i; if (!Number.isInteger(i) || i < 0 || i >= N || S.gone[i] || blocked(g.layers, i)) return;
        S.grab(i, at || S.bodies[i].translation(), ref[i]); g.held = i; g.holder = pid; g.mine = S.out() > RULE.commit; g.strain = 0; setPhase('pull'); api.fx('grab', { i, by: pid }); api.changed();
      } else if (m.k === 't' && g.phase === 'pull' && at) {
        const p = S.point(), dx = at.x - p.x, dy = at.y - p.y, dz = at.z - p.z, d = Math.hypot(dx, dy, dz), c = d > RULE.leash ? RULE.leash / d : 1;
        S.held.goal = { x: p.x + dx * c, y: p.y + dy * c, z: p.z + dz * c }; S.awake = true;
      } else if (m.k === 'rel' && g.phase === 'pull') {
        if (g.mine) return; const i = g.held; S.release(); g.held = null; g.holder = null; g.strain = 0; setPhase('pick'); api.fx('release', { i }); api.changed();
      } else if ((m.k === 'slot' || m.k === 'drop') && g.phase === 'place' && !wantDrop) {
        if (Number.isInteger(m.s) && g.slots[m.s] && m.s !== g.slot) { g.slot = m.s; aimSlot(RULE.hover); S.held.ready = false; if (m.k === 'slot') api.changed(); }
        if (m.k === 'drop') { wantDrop = true; api.changed(); }
      }
    },
    tick(dt) {
      if (!S) return; dt = Math.min(0.1, dt); S.tick(dt); phaseT += dt;
      if (g.phase === 'fallen') { if (phaseT > RULE.collapse && !overDone) finish(); return; }
      if (!g.turn && !S.awake) return;
      if (S.awake && knocked()) return crash();
      if (!S.held && S.awake) { calmT = S.speed < 0.05 ? calmT + dt : 0; if (calmT > 1) S.sleep(); }
      if (g.phase === 'pull') {
        const o = S.out(); if (!g.mine && o > RULE.commit) { g.mine = true; phaseT = 0; api.changed(); }
        if (g.mine) S.held.firm = 1 + Math.max(0, Math.min(1, (phaseT - RULE.firm[0]) / RULE.firm[1])) * (RULE.firm[2] - 1);
        const b = S.strain > 0.78 ? 3 : S.strain > 0.45 ? 2 : S.strain > 0.12 ? 1 : 0; bucketT += dt; if (b !== g.strain && bucketT > 0.35) { bucketT = 0; g.strain = b; api.changed(); }
        clearN = o > 0.3 && S.clear() ? clearN + 1 : 0; if (clearN > 2) toPlace();
      } else if (g.phase === 'place') {
        if ((wantDrop || autoDrop) && S.held.mode === 'hover' && S.held.ready) { S.held.mode = 'drop'; S.held.ready = false; aimSlot(RULE.dropFrom); } else if (S.held.mode === 'drop' && S.held.ready) return letGo();
      } else if (g.phase === 'settle') {
        if (phaseT > RULE.settle && (!S.awake || S.speed < RULE.calm || phaseT > RULE.settleMax)) return pass();
      }
      if (seats.length > 1 && g.phase !== 'settle' && !autoDrop) {
        clock += dt; const left = RULE.limit - clock, show = left <= RULE.warn ? Math.max(0, Math.ceil(left)) : null;
        if (left <= 0) { g.left = null; api.fx('time', { who: g.who }); wrapUp(); api.changed(); } else if (show !== g.left) { g.left = show; api.changed(); }
      }
    },
    snap() {
      if (!S) return null; const b = [];
      for (let i = 0; i < N; i++) {     // moved blocks, repeated for a while after they stop (snapshots can get lost)
        if (S.gone[i] && sent[i] && sent[i][2] === -P && !linger[i]) continue; if (!S.awake && !linger[i] && sent[i]) continue;
        const a = pose(i), o = sent[i]; let far = !o; if (o) for (let k = 1; k < 8; k++) if (a[k] !== o[k]) { far = true; break; }
        if (far) { sent[i] = a; linger[i] = 8; } else if (linger[i]) linger[i]--; else continue;
        b.push(sent[i]);
      }
      const h = hand(); if (!b.length && !h) return null;
      return { e: epoch, n: ++seq, t: Math.round(S.time * 1000), m: g.moves, b, h };
    },
    snapFull() { return S && { e: epoch, n: ++seq, t: Math.round(S.time * 1000), m: g.moves, b: every(), h: hand() }; },
    dispose() { if (S) S.free(); S = null; },
  };
  /** [block, grab point x y z, wanted point x y z, strain %, out %] while someone holds a block. */
  function hand() {
    if (!S.held || S.held.mode !== 'pull') return null;
    const p = S.point(), t = S.held.target, f = (v) => Math.round(v / T.U * P); return [S.held.id, f(p.x), f(p.y), f(p.z), f(t.x), f(t.y), f(t.z), Math.round(S.strain * 100), Math.round(S.out() * 100)];
  }
}
