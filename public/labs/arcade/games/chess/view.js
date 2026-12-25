// Chess, every phone's side: the set, picking, animation.
import { THREE, C, mat, mesh, tween, ease, clamp, sfx, buzz, roundedBox } from '../../kit.js';
import { unpack, legal, mFrom, mTo, mPromo } from './logic.js';
import { KINDS, TALL, FOOT, YAW, TOP, SIDES, TILE_L, TILE_D, FRAME, pieceGeo, paint, board } from './pieces.js';
import { part, bake } from './geo.js';

const T = 0.15;                                            // one square, table units
const sqX = (s) => ((s & 7) - 3.5) * T, sqZ = (s) => (3.5 - (s >> 3)) * T;
const LAST = 0xe0a92e, CHECK = 0xe5383b;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _y = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _ax = new THREE.Vector3(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), FLAT = new THREE.Quaternion();

export async function load() { for (const k of KINDS) { pieceGeo(k, 0); pieceGeo(k, 1); await 0; } }

let miniBase = null;
export function createMini() {
  const g = new THREE.Group(), t = 0.19;
  if (!miniBase) {
    const ps = [part(roundedBox(t * 2 + 0.036, 0.04, t * 2 + 0.036, 0.01, 2), FRAME, { at: [0, 0.02, 0] })];
    for (let i = 0; i < 4; i++) ps.push(part(roundedBox(t - 0.004, 0.02, t - 0.004, 0.004, 1), (i ^ (i >> 1)) & 1 ? TILE_D : TILE_L, { at: [((i & 1) - 0.5) * t, 0.036, ((i >> 1) - 0.5) * t] }));
    miniBase = bake(ps);
  }
  g.add(mesh(miniBase, paint()));
  for (const [k, side, x, z, a] of [['k', 0, -1, -1, 0], ['q', 1, 1, -1, 0], ['n', 0, 1, 1, -0.75], ['p', 1, -1, 1, 0]]) {
    const m = mesh(pieceGeo(k, side), paint()); m.position.set(x * t / 2, 0.046, z * t / 2); m.scale.setScalar(t * 1.12); m.rotation.y = a; g.add(m);
  }
  return g;
}

export function createView(ctx) {
  const root = new THREE.Group(); root.add(board(T));
  const sets = {};
  for (const k of KINDS) for (const s of [0, 1]) {
    const m = new THREE.InstancedMesh(pieceGeo(k, s), paint(), k === 'p' ? 8 : k === 'k' ? 1 : 10);
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.raycast = () => {}; sets[k + s] = m; root.add(m);
  }
  // markers: flat plates, dots and rings. Always in the scene, just empty
  const marks = (geo, material, n) => { const m = new THREE.InstancedMesh(geo, material, n); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.raycast = () => {}; for (let i = 0; i < n; i++) m.setColorAt(i, _c.set(0xffffff)); root.add(m); return m; };
  const white = mat(0xffffff, { roughness: 0.7 });
  const square = (o, i) => { const s = new THREE.Shape(); s.moveTo(-o, -o); s.lineTo(o, -o); s.lineTo(o, o); s.lineTo(-o, o); const h = new THREE.Path(); h.moveTo(-i, -i); h.lineTo(-i, i); h.lineTo(i, i); h.lineTo(i, -i); s.holes.push(h); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); };
  const plates = marks(new THREE.PlaneGeometry(T * 0.955, T * 0.955).rotateX(-Math.PI / 2), white, 4);
  const frames = marks(square(T * 0.485, T * 0.39), white, 3);
  const dots = marks(new THREE.CylinderGeometry(T * 0.145, T * 0.165, 0.009, 24).translate(0, 0.0045, 0), white, 28);
  const rings = marks(new THREE.TorusGeometry(T * 0.425, T * 0.045, 6, 36).rotateX(Math.PI / 2).scale(1, 0.7, 1), white, 16);

  let g = null, at = new Array(64).fill(null), all = [], moves = [], dirty = true, dead = false;
  let sel = -1, other = -1, promo = null, drag = null, pend = null, hov = -1, sentSel = -1, resend = 0, dotK = 0, dotTw = null, downPick = null;
  const run = new Set();
  const go = (ms, fn, o = {}) => { const t = tween(ms, (k) => { fn(k); dirty = true; }, { ...o, done: () => { run.delete(t); o.done && o.done(); } }); run.add(t); return t; };
  const stopAll = () => { run.forEach((t) => t.stop()); run.clear(); };

  const myTurn = () => !!g && !g.over && g.turn === ctx.me && !pend;
  const isMine = (s) => s >= 0 && at[s] && at[s].side === g.side;
  const targets = (s) => moves.filter((m) => mFrom(m) === s);
  const isTarget = (s) => sel >= 0 && moves.some((m) => mFrom(m) === sel && mTo(m) === s);

  // ------------------------------------------------------------ pieces
  const make = (k, side, s) => { const p = { k, side, sq: s, x: sqX(s), y: TOP, z: sqZ(s), arc: 0, lift: 0, tilt: 0, ax: 1, az: 0, sc: 1, shake: 0, goal: null, tw: null }; all.push(p); return p; };
  const home = (side, n) => ({ x: (side ? -1 : 1) * ((n % 8) - 3.5) * 0.078, z: (side ? -1 : 1) * (0.762 + (n >> 3) * 0.078) });
  function rebuild(animate) {
    stopAll(); all = []; at.fill(null);
    for (let s = 0; s < 64; s++) { const c = g.board[s]; if (c === '.') continue; const k = c.toLowerCase(), p = at[s] = make(k, c === k ? 1 : 0, s); if (animate) { p.sc = 0; go(420, (e) => { p.sc = e; }, { ease: ease.back, delay: (s & 7) * 30 + (p.side ? 7 - (s >> 3) : s >> 3) * 70 }); } }
    g.taken.forEach((t, side) => [...t].forEach((k, n) => { const p = make(k, side ^ 1, 0), h = home(side, n); Object.assign(p, { sq: -1, x: h.x, z: h.z, y: 0, sc: 0.62 }); }));
    if (g.over && g.over.kind === 'mate') { const k = at[g.check]; if (k) { lean(k, 0.6, g.over.winner ? 1 : -1); k.tilt = FALLEN; } }
    dirty = true;
  }
  const FALLEN = Math.PI / 2 + 0.1;
  const lean = (p, dx, dz) => { const l = Math.hypot(dx, dz) || 1; p.ax = dz / l; p.az = -dx / l; };
  const kindAt = (s) => { const c = g.board[s]; return c === '.' ? '' : c.toLowerCase(); };

  function take(p, side, n, dx, dz, wait) {   // knocked over, then off to the capturer's row
    const h = home(side, n); if (p.tw) p.tw.stop(); p.sq = -1; p.goal = null; lean(p, dx, dz);
    const x = p.x, z = p.z, l = Math.hypot(dx, dz) || 1, px = x + dx / l * 0.05, pz = z + dz / l * 0.05;
    p.tw = go(230, (k) => { p.tilt = 1.45 * k; p.x = x + (px - x) * k; p.z = z + (pz - z) * k; }, { delay: wait, ease: ease.in, done: () => {
      sfx.capture(); if (myTurn()) buzz(20);
      p.tw = go(ctx.reduced ? 260 : 520, (k) => { p.tilt = 1.45 * (1 - k); p.x = px + (h.x - px) * k; p.z = pz + (h.z - pz) * k; p.y = TOP * (1 - k); p.arc = Math.sin(k * Math.PI) * (ctx.reduced ? 0.08 : 0.3); p.sc = 1 - 0.38 * k; }, { ease: ease.inOut, delay: 90, done: () => { p.arc = 0; sfx.place(0.4); } });
    } });
  }
  function slide(p, to, { hop = 0, ms = 430, delay = 0, done } = {}) {
    if (p.tw) p.tw.stop(); p.goal = null; p.sq = to;
    const x = p.x, z = p.z, X = sqX(to), Z = sqZ(to);
    p.tw = go(ms, (k) => { p.x = x + (X - x) * k; p.z = z + (Z - z) * k; p.arc = Math.sin(k * Math.PI) * hop; }, { ease: ease.inOut, delay, done: () => { p.arc = 0; sfx.place(); done && done(); } });
  }
  function animate() {
    const m = g.last, p = at[m.from], v = m.cap >= 0 ? at[m.cap] : null; if (!p) return rebuild(false);
    const X = sqX(m.to), Z = sqZ(m.to), far = Math.hypot(X - p.x, Z - p.z), near = far < T * 0.35, knight = p.k === 'n';
    const ms = near ? 130 : (ctx.reduced ? 260 : 300) + far * 260 + (knight ? 80 : 0);
    at[m.from] = null; if (v) { at[m.cap] = null; take(v, p.side, g.taken[p.side].length - 1, near ? X - sqX(m.from) : X - p.x, near ? Z - sqZ(m.from) : Z - p.z, near ? 0 : ms * 0.5); }
    at[m.to] = p;
    slide(p, m.to, { ms, hop: near ? 0 : knight ? (ctx.reduced ? 0.1 : 0.24) : v ? 0.05 : 0.012, done: () => {
      if (m.promo) { p.k = m.promo; sfx.gem(); ctx.confetti.burst(_p.set(p.x, TOP + 0.15, p.z).clone(), '#' + new THREE.Color(SIDES[p.side].band).getHexString(), 18, { speed: 0.5, up: 0.8 }); go(380, (k) => { p.sc = 0.4 + 0.6 * k; }, { ease: ease.back }); }
      if (g.over && g.over.kind === 'mate') fell();
    } });
    if (m.castle) { const h = m.to & 56, r = at[h + (m.castle === 1 ? 7 : 0)], to = h + (m.castle === 1 ? 5 : 3); if (r) { at[r.sq] = null; at[to] = r; slide(r, to, { hop: 0.2, delay: 160 }); } }
    for (let s = 0; s < 64; s++) { const k = kindAt(s), q = at[s]; if ((q ? (s === m.to && m.promo ? m.promo : q.k) + q.side : '') !== (k ? k + (g.board[s] === k ? 1 : 0) : '')) return rebuild(false); }   // never drift from the real board
  }
  function fell() {
    const k = at[g.check]; if (!k) return; lean(k, 0.6, g.over.winner ? 1 : -1);
    k.tw = go(ctx.reduced ? 500 : 950, (e) => { k.tilt = FALLEN * e; }, { delay: 260, ease: (x) => (x < 0.72 ? Math.pow(x / 0.72, 3) : 1 - 0.06 * Math.sin((x - 0.72) / 0.28 * Math.PI)), done: () => { sfx.wood(1); } });
    go(1, () => {}, { delay: 260 + (ctx.reduced ? 360 : 690), done: () => { sfx.place(1); sfx.wood(0.7); } });
  }

  // ------------------------------------------------------------ markers
  const put = (m, i, s, color, y, k = 1) => { m.setMatrixAt(i, _m.compose(_p.set(sqX(s), y, sqZ(s)), FLAT, _s.setScalar(k))); m.setColorAt(i, _c.set(color)); };
  const flush = (m, n) => { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; };
  function refresh() {
    if (!g) return; let n = 0, f = 0, d = 0, r = 0; const y = TOP + 0.0016;
    if (g.last) { put(plates, n++, g.last.from, LAST, y); put(plates, n++, g.last.to, LAST, y); }
    if (g.check >= 0) { if (g.last && g.last.to === g.check) n--; put(plates, n++, g.check, CHECK, y + 0.0006); put(frames, f++, g.check, C.ivory, y + 0.0014); }
    const s = sel >= 0 ? sel : other, col = SIDES[g.side].band;
    if (s >= 0) put(frames, f++, s, col, y + 0.002);
    if (sel >= 0 && !promo) for (const m of targets(sel)) { if (mPromo(m) && mPromo(m) !== 5) continue; const t = mTo(m); if (at[t]) { if (r < 16) put(rings, r++, t, col, TOP + 0.004, dotK || 0.001); } else if (d < 28) put(dots, d++, t, col, TOP + 0.0005, (t === hov ? 1.6 : 1) * dotK || 0.001); }
    if (hov >= 0 && hov !== s && f < 3 && myTurn() && (isTarget(hov) || (sel < 0 && isMine(hov)))) put(frames, f++, hov, C.ivory, y + 0.003);
    flush(plates, n); flush(frames, f); flush(dots, d); flush(rings, r);
  }
  function choose(s, quiet) {
    if (s !== sel) { sel = s; if (s >= 0) { if (!quiet) { sfx.lift(); buzz(8); } dotTw && dotTw.stop(); dotK = 0; dotTw = go(200, (k) => { dotK = k; refresh(); }, { ease: ease.back }); } }
    refresh(); hint();
  }
  const hint = () => ctx.hud.hint(!g || g.over || !myTurn() ? '' : promo ? 'Choose a piece' : sel >= 0 ? 'Tap a marked square' : g.check >= 0 ? 'Get out of check' : 'Tap or drag a piece');
  function refuse(s) { sfx.no(); buzz([10, 40, 10]); const p = at[s >= 0 && at[s] ? s : sel]; if (p) go(320, (k) => { p.shake = k >= 1 ? 0 : Math.sin(k * Math.PI * 5) * (1 - k) * (ctx.reduced ? 0.005 : 0.014); }, { ease: ease.linear }); }
  function send(from, to, pr) { ctx.send({ t: 'move', from, to, promo: pr || 'q', ply: g.ply }); pend = { t: 0 }; const p = at[from]; if (p && p.goal) p.goal = { x: sqX(to), z: sqZ(to) }; sel = -1; sentSel = -1; if (promo) { promo = null; ctx.hud.actions([]); } refresh(); hint(); }
  function tryMove(to, dragged) {
    const from = sel, ms = targets(from).filter((m) => mTo(m) === to); if (!ms.length) return false;
    const p = at[from]; if (dragged) p.goal = { x: sqX(to), z: sqZ(to) };
    if (mPromo(ms[0])) { promo = { from, to }; p.goal = { x: sqX(to), z: sqZ(to) }; ctx.hud.actions([{ id: 'q', label: 'Queen', primary: true }, { id: 'n', label: 'Knight' }]); refresh(); hint(); } else send(from, to);
    return true;
  }
  const letGo = (s) => { const p = at[s]; if (p) { p.goal = null; const x = p.x, z = p.z; p.tw = go(200, (k) => { p.x = x + (sqX(s) - x) * k; p.z = z + (sqZ(s) - z) * k; }); } };
  function cancelPromo() { if (!promo) return; letGo(promo.from); promo = null; ctx.hud.actions([]); }

  // ------------------------------------------------------------ picking: the piece itself, then its square, then near it
  const hit = new THREE.Vector3(), seg = new THREE.Vector3(), base = new THREE.Vector3(), aimAt = new THREE.Vector3();
  function plane(ray, y, out) { const d = ray.direction.y; if (d > -1e-4) return null; const t = (y - ray.origin.y) / d; return t > 0 ? out.copy(ray.origin).addScaledVector(ray.direction, t) : null; }
  const under = (v) => { if (!v) return -1; const f = Math.floor(v.x / T + 4), r = Math.floor(4 - v.z / T); return f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1; };
  function pick(ray) {
    let tight = -1, loose = -1, td = 1e9, ld = 1e9;
    for (let s = 0; s < 64; s++) {
      const p = at[s]; if (!p) continue; const h = TALL[p.k] * T;
      base.set(p.x, TOP + p.lift, p.z); seg.set(p.x, TOP + p.lift + h, p.z);
      const d = Math.sqrt(ray.distanceSqToSegment(base, seg, hit)), far = hit.distanceTo(ray.origin);
      if (d < 0.031 && far < td) { td = far; tight = s; } if (d < 0.062 && d < ld) { ld = d; loose = s; }
    }
    const sq = under(plane(ray, TOP, hit)), cand = [tight, sq, loose];
    for (const s of cand) if (isTarget(s)) return s;
    for (const s of cand) if (isMine(s)) return s;
    return tight >= 0 ? tight : sq >= 0 ? sq : loose;
  }

  function pointer(e) {
    if (!g || dead) return false;
    if (e.type === 'hover') {
      const v = plane(e.ray, TOP, hit); ctx.aim(v && v.x * v.x + v.z * v.z < 0.9 ? aimAt.copy(v) : null);
      const h = myTurn() ? pick(e.ray) : -1; if (h !== hov) { hov = h; refresh(); } return false;
    }
    if (e.type === 'down') {
      downPick = null; if (!myTurn()) return false;
      const s = pick(e.ray); if (s < 0) return false;
      if (promo) { downPick = { s }; return false; }
      if (isTarget(s)) { downPick = { s, target: true }; return true; }
      if (isMine(s)) { downPick = { s, again: sel === s }; if (targets(s).length) { choose(s); drag = { s, on: false }; } return true; }
      downPick = { s }; return false;
    }
    if (e.type === 'move' && drag && myTurn()) {
      if (!drag.on && Math.hypot(e.dx, e.dy) > 12) { drag.on = true; const p = at[drag.s]; if (p.tw) p.tw.stop(); }
      if (drag.on && at[drag.s]) { const v = plane(e.ray, TOP, hit); if (v) { const p = at[drag.s]; p.goal = p.goal || { x: 0, z: 0 }; p.goal.x = clamp(v.x, -0.75, 0.75); p.goal.z = clamp(v.z, -0.75, 0.75); ctx.aim(aimAt.copy(v)); const h = under(v); if (h !== hov) { hov = h; refresh(); } } }
      return true;
    }
    if (e.type === 'up' && drag) {
      const d = drag; drag = null;
      if (d.on) { const to = under(plane(e.ray, TOP, hit)); downPick = null; if (!myTurn()) letGo(d.s); else if (!tryMove(to, true)) { letGo(d.s); if (to !== d.s && to >= 0) refuse(d.s); choose(sel, true); } }
      return true;
    }
    if (e.type === 'cancel') { if (drag && drag.on) letGo(drag.s); drag = null; downPick = null; return false; }
    if (e.type === 'tap' && downPick) {
      const d = downPick; downPick = null; if (!myTurn()) return false;
      if (promo) { if (d.s >= 0) send(promo.from, promo.to, 'q'); return true; }
      if (d.target) tryMove(d.s);
      else if (d.again) { choose(-1); sfx.tap(); }
      else if (isMine(d.s)) { if (!targets(d.s).length) { choose(-1); refuse(d.s); ctx.hud.toast(g.check >= 0 ? 'That does not stop the check' : 'That piece cannot move'); } }
      else if (sel >= 0 || at[d.s]) refuse(d.s);
      return true;
    }
    return false;
  }

  return {
    root,
    state(next, prev) {
      const was = g; g = next; const jump = !was || !prev || (g.ply !== was.ply + 1 && (g.ply !== was.ply || g.board !== was.board));
      if (!was || g.ply !== was.ply || g.turn !== was.turn || jump) {
        drag = null; sel = other = -1; sentSel = -1; if (promo) { promo = null; ctx.hud.actions([]); } pend = null;
        moves = g.over ? [] : legal(unpack(g, g.side));
      }
      if (jump) rebuild(!!prev && g.ply === 0); else if (g.ply === was.ply + 1) { animate(); if (g.check >= 0 && !g.over) { ctx.hud.toast('Check'); buzz([20, 40, 20]); } }
      refresh(); hint();
    },
    fx(name, d) { if (name === 'sel' && g && d.ply === g.ply) { const o = g.turn === ctx.me ? -1 : d.sq; if (o !== other) { other = o; if (o >= 0) sfx.lift(); refresh(); } } },
    update(dt) {
      if (!g) return;
      if (pend && (pend.t += dt) > 3) { pend = null; all.forEach((p) => { if (p.goal && p.sq >= 0) letGo(p.sq); }); refresh(); hint(); }   // the host never answered
      if (g.turn === ctx.me) { resend += dt; if (!pend && (sel !== sentSel || (resend > 1 && sel >= 0))) { resend = 0; sentSel = sel; ctx.sendFast({ t: 'sel', sq: sel }); } }
      const k = 1 - Math.exp(-dt * 16), kd = 1 - Math.exp(-dt * 28);
      for (const p of all) {
        const want = p.sq < 0 ? 0 : p.goal ? (pend ? 0.02 : promo && at[promo.to] ? 0.19 : 0.07) : p.sq === sel ? 0.045 : p.sq === other ? 0.03 : 0;
        if (Math.abs(p.lift - want) > 1e-4) { p.lift += (want - p.lift) * k; dirty = true; }
        if (p.goal) { p.x += (p.goal.x - p.x) * kd; p.z += (p.goal.z - p.z) * kd; dirty = true; }
      }
      if (!dirty) return; dirty = false;
      for (const key in sets) sets[key].count = 0;
      for (const p of all) {
        const m = sets[p.k + p.side], i = m.count; if (i >= m.instanceMatrix.count) continue; m.count = i + 1;
        _q.setFromAxisAngle(_ax.set(p.ax, 0, p.az), p.tilt); _y.setFromAxisAngle(UP, (p.side ? 0 : Math.PI) + (YAW[p.k] || 0)); _q.multiply(_y);
        const rest = Math.sin(Math.min(p.tilt, Math.PI / 2)) * FOOT[p.k] * T * p.sc;   // lying down, it rests on its foot's rim
        m.setMatrixAt(i, _m.compose(_p.set(p.x + p.shake, p.y + p.arc + p.lift + rest, p.z), _q, _s.setScalar(Math.max(0.001, p.sc) * T)));
      }
      for (const key in sets) { const m = sets[key]; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; }
    },
    pointer,
    action(id, phase) { if (phase !== 'tap' || !promo || !myTurn()) return; send(promo.from, promo.to, id === 'n' ? 'n' : 'q'); },
    dispose() { dead = true; stopAll(); ctx.hud.actions([]); ctx.hud.hint(''); ctx.aim(null); },
  };
}
