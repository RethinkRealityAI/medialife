// Four in a Row, every phone's side: a standing charcoal board with ivory rim and feet, embossed discs, and at the end
// the bottom bar pulls out and everything pours onto the table. Started from the client's AR-Games board.
import { THREE, C, PLAYER_COLORS, mat, mesh, tween, ease, clamp, sfx, buzz, roundedBox } from '../../kit.js';
import { part, bake, lathe } from '../chess/geo.js';
import { COLS, ROWS, cell, dropRow } from './logic.js';

const S = 0.18, Y0 = 0.17, R = S * 0.461, H = S * 0.106, GAP = S * 0.128;     // cell, bottom of the cells, disc radius / half thickness, slot half depth
const FACE = GAP + S * 0.122, TOP_Y = Y0 + ROWS * S + 0.012, HOVER = TOP_Y + R + 0.03, G = 7.5;
const colX = (c) => (c - 3) * S, rowY = (r) => Y0 + (r + 0.5) * S;
const PLATE = 0x363d47, HOUSE = '#8a94a0';

// ------------------------------------------------------------ geometry (shared by the game and the mini)
const cache = {};
function boardGeo(cols, rows, s, y0, reach) {
  const w = cols * s, u = s / 0.18, ps = [], b = 0.004 * u, y1 = y0 + rows * s, thick = s * 0.122;
  const shape = new THREE.Shape(), X = w / 2 + 0.004 * u; shape.moveTo(-X, y0 - 0.006 * u); shape.lineTo(X, y0 - 0.006 * u); shape.lineTo(X, y1); shape.lineTo(-X, y1); shape.closePath();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const h = new THREE.Path(); h.absarc((c - (cols - 1) / 2) * s, y0 + (r + 0.5) * s, s * 0.412, 0, Math.PI * 2, true); shape.holes.push(h); }
  const plate = new THREE.ExtrudeGeometry(shape, { depth: thick - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 15 });
  const g = s * 0.128, back = plate.clone(); ps.push(part(plate, PLATE, { at: [0, 0, g + b] }), part(back, PLATE, { at: [0, 0, -g - thick + b] }));
  for (const z of [-1, 1]) for (const y of [y0 - 0.014 * u, y1 + 0.006 * u]) ps.push(part(roundedBox(w + 0.03 * u, 0.03 * u, thick + 0.012 * u, 0.008 * u, 2), C.ivory, { at: [0, y, z * (g + thick / 2)] }));   // rim, open along the top and bottom
  for (const x of [-1, 1]) {
    const px = x * (w / 2 + 0.03 * u), ph = y1 + 0.03 * u;
    ps.push(part(roundedBox(0.056 * u, ph, 0.15 * u, 0.016 * u, 2), C.ivory, { at: [px, ph / 2, 0] }));
    ps.push(part(roundedBox(0.084 * u, 0.056 * u, reach * 2, 0.02 * u, 2), C.ivory, { at: [px, 0.034 * u, 0] }));
    ps.push(part(roundedBox(0.074 * u, 0.012 * u, reach * 2 - 0.012 * u, 0.005 * u, 1), PLATE, { at: [px, 0.006 * u, 0] }));
  }
  return bake(ps);
}
/** A chunky disc, face to +-z: raised rim, sunken floor, raised mark (ring for side 0, star for side 1) on both faces. */
function discGeo(side) {
  const r = R, h = H, lo = 0xb4b4b4, ps = [], floor = h * 0.62;
  ps.push(part(lathe([[r * 0.8, -h], [r * 0.94, -h], [r, -h * 0.72], [r, h * 0.72], [r * 0.94, h], [r * 0.8, h], [r * 0.775, h * 0.94]].concat([[r * 0.755, floor]]), 36), 0xffffff, { rot: [Math.PI / 2, 0, 0] }));
  ps.push(part(lathe([[r * 0.755, -floor], [r * 0.775, -h * 0.94], [r * 0.8, -h]], 36), 0xffffff, { rot: [Math.PI / 2, 0, 0] }));
  for (const f of [0, 1]) {
    const flip = [0, f * Math.PI, 0];
    ps.push(part(new THREE.CircleGeometry(r * 0.76, 36), lo, { at: [0, 0, floor] }).rotateY(flip[1]));
    if (side) {
      const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, q = r * (i & 1 ? 0.27 : 0.56); if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q); else s.moveTo(Math.cos(a) * q, Math.sin(a) * q); } s.closePath();
      ps.push(part(new THREE.ExtrudeGeometry(s, { depth: h * 0.3, bevelEnabled: true, bevelSize: r * 0.025, bevelThickness: h * 0.1, bevelSegments: 1 }), 0xffffff, { at: [0, 0, floor - h * 0.05] }).rotateY(flip[1]));
    } else ps.push(part(lathe([[r * 0.56, 0], [r * 0.54, h * 0.32], [r * 0.51, h * 0.38], [r * 0.33, h * 0.38], [r * 0.3, h * 0.32], [r * 0.28, 0]], 32), 0xffffff, { rot: [Math.PI / 2, 0, 0], at: [0, 0, floor] }).rotateY(flip[1]));
  }
  return bake(ps);
}
const geos = (id, f) => cache[id] || (cache[id] = f());
const discs = (side) => geos('d' + side, () => discGeo(side));
export async function load() { geos('board', () => boardGeo(COLS, ROWS, S, Y0, 0.2)); discs(0); discs(1); }

export function createMini() {
  const g = new THREE.Group(), s = 0.118, y0 = 0.062, k = s / S;
  g.add(mesh(geos('mini', () => boardGeo(4, 3, s, y0, 0.1)), mat(0xffffff, { vertexColors: true, roughness: 0.5 })));
  const fill = [[0, 0, 0], [1, 0, 1], [2, 0, 0], [3, 0, 1], [1, 1, 0], [2, 1, 1], [2, 2, 0], [0, 1, 1]], m4 = new THREE.Matrix4();
  for (const side of [0, 1]) {
    const mine = fill.filter((f) => f[2] === side), m = new THREE.InstancedMesh(discs(side), mat(side ? C.magenta : C.blue, { vertexColors: true, roughness: 0.42 }), mine.length);
    mine.forEach(([c, r], i) => m.setMatrixAt(i, m4.makeScale(k, k, k).setPosition((c - 1.5) * s, y0 + (r + 0.5) * s, 0))); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); g.add(m);
  }
  return g;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

export function createView(ctx) {
  const root = new THREE.Group(), paint = mat(0xffffff, { vertexColors: true, roughness: 0.5 });
  root.add(mesh(geos('board', () => boardGeo(COLS, ROWS, S, Y0, 0.2)), paint));
  const W = COLS * S, bar = mesh(geos('bar', () => bake([part(roundedBox(W, 0.024, GAP * 2 - 0.006, 0.006, 1), C.ivory, { at: [-W / 2, 0, 0] })])), paint); bar.position.set(W / 2, Y0 - 0.013, 0); root.add(bar);
  const knob = mesh(geos('knob', () => bake([part(new THREE.CylinderGeometry(0.011, 0.011, 0.09, 14).rotateZ(Math.PI / 2), PLATE), part(new THREE.CylinderGeometry(0.026, 0.026, 0.022, 24).rotateZ(Math.PI / 2), C.gold, { at: [0.05, 0, 0] })])), paint); knob.position.set(W / 2 + 0.018, Y0 - 0.013, 0); root.add(knob);
  const mats = [0, 1].map((s) => mat(s ? C.magenta : C.blue, { own: true, vertexColors: true, roughness: 0.42 }));
  const sets = [0, 1].map((s) => { const m = new THREE.InstancedMesh(discs(s), mats[s], 23); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.raycast = () => {}; root.add(m); return m; });
  // thin hoops around a hole: where your disc will land (your colour), and the last disc played (ivory)
  const hoops = new THREE.InstancedMesh(new THREE.TorusGeometry(S * 0.435, 0.0065, 8, 40), mat(0xffffff, { roughness: 0.6 }), 4); hoops.frustumCulled = false; hoops.count = 0; hoops.raycast = () => {}; for (let i = 0; i < 4; i++) hoops.setColorAt(i, _c.set(0xffffff)); root.add(hoops);

  let g = null, b = [], list = [], colors = ['', ''], dirty = true, clock = 0;
  let myCol = -1, sent = -1, sentAt = 0, pend = 0, press = false, pop = 0, pour = null, scrap = [], barAt = 0, barTo = 0;
  const float = { side: 0, col: 3, x: 0, k: 0, wait: 0 };
  const run = new Set();
  const go = (ms, fn, o = {}) => { const t = tween(ms, (k) => { fn(k); dirty = true; }, { ...o, done: () => { run.delete(t); o.done && o.done(); } }); run.add(t); return t; };
  const later = (ms, fn) => go(1, () => {}, { delay: ms, done: fn });

  const myTurn = () => !!g && !g.over && g.turn === ctx.me && !pend;
  function tint() {   // each side in its player's colour; the house and look-alikes fall back to blue / magenta
    const want = g.seats.map((p) => { const c = p === 'bot' ? null : ctx.player(p)?.color; return c && c.toLowerCase() !== HOUSE ? c.toLowerCase() : null; });
    for (const s of [0, 1]) if (!want[s]) want[s] = [PLAYER_COLORS[s], ...PLAYER_COLORS].find((c) => c !== want[s ^ 1]);
    if (want[0] === want[1]) want[1] = PLAYER_COLORS.find((c, i) => i && c !== want[0]);
    for (const s of [0, 1]) if (want[s] !== colors[s]) { colors[s] = want[s]; mats[s].color.set(want[s]); }
  }
  const add = (i, side) => { const d = { i, side, x: colX(i % 7), y: rowY(Math.floor(i / 7)), z: 0, vx: 0, vy: 0, vz: 0, tilt: 0, yaw: 0, spin: 0, sc: 1, win: false, st: 'rest', to: 0, dir: 1, wait: 0 }; d.to = d.y; list.push(d); return d; };
  function hoop() {
    let n = 0; const put = (i, col, k = 1) => { for (const z of [1, -1]) { hoops.setMatrixAt(n, _m.compose(_p.set(colX(i % 7), rowY(Math.floor(i / 7)), z * (FACE + 0.001)), _q.identity(), _s.setScalar(k))); hoops.setColorAt(n++, _c.set(col)); } };
    if (g && !pour) {
      if (g.last && !g.win && list.every((d) => d.st === 'rest')) put(cell(g.last.row, g.last.col), C.ivory);
      if (myTurn() && myCol >= 0) { const r = dropRow(b, myCol); if (r >= 0) put(cell(r, myCol), colors[g.side]); }
    }
    hoops.count = n; hoops.visible = n > 0; hoops.instanceMatrix.needsUpdate = true; hoops.instanceColor.needsUpdate = true;
  }

  // ------------------------------------------------------------ the end: pulse, confetti, then the pour
  function celebrate(now) {
    const line = g.win || []; list.forEach((d) => { d.win = line.includes(d.i); });
    if (now) { pop = 1; return; }
    if (line.length) {
      go(420, (k) => { pop = k; }, { ease: ease.back }); sfx.clack(1); buzz([20, 60, 20]);
      const mid = line.reduce((v, i) => v.add(_p.set(colX(i % 7), rowY(Math.floor(i / 7)), 0)), new THREE.Vector3()).divideScalar(line.length);
      for (const z of [0.12, -0.12]) ctx.confetti.burst(new THREE.Vector3(mid.x, mid.y, z), [colors[g.over.winner], '#f3efe6'], 45);
    }
    later(1500, () => { if (g && g.over) startPour(); });
  }
  function startPour() {
    pour = { t: 0, hits: 0 }; barTo = 1; sfx.wood(0.8); hoop();
    for (const d of list) { d.st = 'pour'; d.wait = 0.16 + Math.floor(d.i / 7) * 0.05 + (6 - (d.i % 7)) * 0.035; d.dir = Math.random() < 0.5 ? -1 : 1; d.vy = 0; d.out = false; }
    if (pop) go(200, (k) => { pop = 1 - k; });
  }
  function stepPour(dt) {
    pour.t += dt; if (pour.t > 5) return; dirty = true;
    for (const d of list) {
      if (d.st !== 'pour') continue; if ((d.wait -= dt) > 0) continue;
      d.vy -= G * dt; d.y += d.vy * dt;
      if (!d.out && d.y < Y0 - 0.005) { d.out = true; d.vz = d.dir * (0.55 + Math.random() * 1.15); d.vx = (Math.random() - 0.5) * 0.7; d.vy *= 0.55; d.turn = (Math.random() - 0.5) * 3; }
      if (!d.out) continue;
      const want = d.dir * Math.PI / 2; d.tilt += (want - d.tilt) * (1 - Math.exp(-dt * 9)); d.x += d.vx * dt; d.z += d.vz * dt; d.yaw += d.turn * dt; d.spin += d.vx * dt * 6;
      const low = R * Math.abs(Math.cos(d.tilt)) + H * Math.abs(Math.sin(d.tilt));
      if (d.y < low) { d.y = low; if (d.vy < -0.5) { sfx.clack(clamp(-d.vy / 5, 0.1, 0.5)); d.vy *= -0.3; } else d.vy = 0; const f = Math.exp(-dt * 2.6); d.vx *= f; d.vz *= f; d.turn *= f; d.floor = true; }
    }
    for (let it = 0; it < 2; it++) for (let i = 0; i < list.length; i++) {   // discs on the table push each other apart
      const a = list[i]; if (!a.floor) continue;
      for (let j = i + 1; j < list.length; j++) {
        const c = list[j]; if (!c.floor) continue; const dx = c.x - a.x, dz = c.z - a.z, q = dx * dx + dz * dz, m = R * 2.02; if (q >= m * m) continue;
        const l = Math.sqrt(q) || 0.001, k = (m - l) / l * 0.22, ux = dx * k, uz = (q ? dz : 0.001) * k; a.x -= ux; a.z -= uz; c.x += ux; c.z += uz;
        a.vx -= ux * 1.5; a.vz -= uz * 1.5; c.vx += ux * 1.5; c.vz += uz * 1.5;
      }
      if (Math.abs(a.z) < 0.2 + R && Math.abs(a.x) > 0.535) { if (Math.abs(a.z) > 0.2 + R * 0.4) a.z = Math.sign(a.z) * (0.2 + R); else a.x = Math.sign(a.x) * 0.535; }   // the feet
      const r = Math.hypot(a.x, a.z); if (r > 0.86) { a.x *= 0.86 / r; a.z *= 0.86 / r; a.vx *= 0.6; a.vz *= 0.6; }
    }
  }
  function clear() {   // the old discs shrink away, the bar slides home
    run.forEach((t) => t.stop()); run.clear(); const old = [...scrap, ...list]; scrap = old; list = []; pop = 0; pour = null; barTo = 0;
    if (old.length) go(240, (k) => { for (const d of old) d.sc = 1 - k; }, { ease: ease.in, done: () => { scrap = []; } });
  }
  function rebuild() { run.forEach((t) => t.stop()); run.clear(); list = []; scrap = []; pour = null; pop = 0; barTo = barAt = 0; b.forEach((s, i) => { if (s >= 0) add(i, s); }); if (g.over) celebrate(true); }

  // ------------------------------------------------------------ pointing at a column
  function column(ray) {
    const face = Math.sign(ray.origin.z) * FACE || FACE, dz = ray.direction.z; if (Math.abs(dz) < 1e-4) return -1;
    const t = (face - ray.origin.z) / dz; if (t <= 0) return -1; const x = ray.origin.x + ray.direction.x * t, y = ray.origin.y + ray.direction.y * t;
    if (Math.abs(x) > W / 2 + 0.07 || y < 0 || y > 1.58) return -1;
    _p.set(x, y, face); return clamp(Math.floor(x / S + 3.5), 0, 6);
  }
  const hint = () => ctx.hud.hint(myTurn() ? 'Tap a column to drop' : '');
  function aimCol(c) { if (c !== myCol) { if (c >= 0 && myTurn()) sfx.tap(); myCol = c; hoop(); } }
  function drop(c) {
    if (dropRow(b, c) < 0) { sfx.no(); buzz([10, 40, 10]); ctx.hud.toast('That column is full'); return; }
    float.col = c; ctx.send({ t: 'drop', col: c, ply: g.ply }); pend = 0.001; hoop(); hint();
  }

  return {
    root,
    state(next, prev) {
      const was = g; g = next; b = Array.from(g.cells, (c) => (c === '.' ? -1 : +c)); tint();
      const fresh = !was || g.ply !== was.ply || g.turn !== was.turn || g.cells !== was.cells;
      if (fresh) { pend = 0; sent = -1; press = false; }
      const l0 = g.last, next1 = was && g.ply === was.ply + 1 && [...g.cells].every((c, i) => c === was.cells[i] || i === cell(l0.row, l0.col));   // exactly one new disc
      if (!was || !prev || (g.ply !== 0 && !next1 && g.cells !== was.cells)) rebuild();
      else if (g.ply === 0 && was.ply) clear();
      else if (next1) {
        const l = g.last, d = add(cell(l.row, l.col), l.side); d.y = HOVER; d.x = colX(l.col); d.st = 'fall';
        if (float.side === l.side && float.k > 0.2) { const x = float.x; if (Math.abs(x - d.x) > 0.01) { const X = d.x; d.x = x; d.st = 'wait'; go(90, (k) => { d.x = x + (X - x) * k; }, { done: () => { d.st = 'fall'; } }); } }
        float.k = 0; float.wait = 0.45;
        if (g.over) { let done = false; d.land = () => { if (!done) { done = true; celebrate(false); } }; }
      }
      if (fresh) { float.side = g.side; if (!g.over && !(g.turn === ctx.me && myCol >= 0)) float.col = clamp(float.col, 0, 6); }
      dirty = true; hoop(); hint();
    },
    fx(name, d) { if (name === 'hover' && g && d.ply === g.ply && g.turn !== ctx.me) float.col = d.col; },
    update(dt) {
      if (!g) return; clock += dt;
      if (pend && (pend += dt) > 3) { pend = 0; hoop(); hint(); }
      if (g.turn === ctx.me && myCol >= 0) {
        if (!pend) float.col = myCol;
        if ((myCol !== sent && clock - sentAt > 0.07) || clock - sentAt > 1) { sent = myCol; sentAt = clock; ctx.sendFast({ t: 'hover', col: myCol }); }
      }
      if (!g.over) {   // the disc waiting above the board
        if (float.wait > 0) { float.wait -= dt; if (float.wait <= 0) float.x = colX(float.col); }
        else { if (float.k < 1) float.k = Math.min(1, float.k + dt * 6); float.x += (colX(float.col) - float.x) * (1 - Math.exp(-dt * 18)); }
        dirty = true;
      } else if (float.k) { float.k = 0; dirty = true; }
      if (barAt !== barTo) { barAt = barTo > barAt ? Math.min(1, barAt + dt * 3.2) : Math.max(0, barAt - dt * 3.2); const k = ease.inOut(barAt); bar.scale.x = Math.max(0.02, 1 - k); knob.position.x = W / 2 + 0.018 + 0.06 * k; }
      for (const d of list) {
        if (d.st !== 'fall') continue; dirty = true; d.vy -= G * dt; d.y += d.vy * dt;
        if (d.y <= d.to) { d.y = d.to; const v = -d.vy; sfx.clack(clamp(v / 4, 0.12, 1)); if (v > 2) { sfx.place(0.7); buzz(10); } if (v > 0.55 && !ctx.reduced) d.vy = v * 0.3; else { d.vy = 0; d.st = 'rest'; hoop(); } if (d.land && d.st === 'rest') { d.land(); d.land = null; } }
      }
      if (pour) stepPour(dt);
      if (pop) dirty = true;
      if (!dirty) return; dirty = false;
      const n = [0, 0], pulse = 1 + (ctx.reduced ? 0 : 0.5 * (0.5 + 0.5 * Math.sin(clock * 9)));
      const draw = (d) => {
        const m = sets[d.side], i = n[d.side]; if (i >= 23) return; n[d.side]++;
        const k = d.win ? pop : 0, xy = d.sc * (1 - 0.17 * k), z = d.sc * (1 + (1.9 + 0.55 * pulse) * k);   // winners swell out through both faces
        _q.setFromEuler(_e.set(d.tilt, d.yaw, d.spin)); m.setMatrixAt(i, _m.compose(_p.set(d.x, d.y, d.z), _q, _s.set(Math.max(0.001, xy), Math.max(0.001, xy), Math.max(0.001, z))));
      };
      list.forEach(draw); scrap.forEach(draw);
      if (float.k > 0 && n[g.side] < 23) sets[float.side].setMatrixAt(n[float.side]++, _m.compose(_p.set(float.x, HOVER + (ctx.reduced ? 0 : Math.sin(clock * 3) * 0.006), 0), _q.identity(), _s.setScalar(Math.max(0.001, ease.back(float.k)))));
      for (const s of [0, 1]) { sets[s].count = n[s]; sets[s].visible = n[s] > 0; sets[s].instanceMatrix.needsUpdate = true; }
    },
    pointer(e) {
      if (!g) return false;
      if (e.type === 'hover') { const c = column(e.ray); ctx.aim(c >= 0 ? _p : null); aimCol(myTurn() ? (c >= 0 ? c : ctx.ar ? myCol : -1) : -1); return false; }
      if (e.type === 'down') { const c = column(e.ray); press = myTurn() && c >= 0; if (press) aimCol(c); return press; }
      if (e.type === 'move' && press) { const c = column(e.ray); if (c >= 0) { ctx.aim(_p); aimCol(c); } return true; }
      if (e.type === 'up' && press) { press = false; const c = column(e.ray); if (c >= 0 && myTurn()) drop(c); return true; }
      if (e.type === 'cancel') press = false;
      return false;
    },
    action() {},
    dispose() { run.forEach((t) => t.stop()); run.clear(); ctx.hud.hint(''); ctx.aim(null); },
  };
}
