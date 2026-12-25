// The toy itself: tray, walls cut from the map, holes, cup and flag, grips and rails. Shared by the view and the mini.
import { THREE, C, mat, drawTex, roundedBox } from '../../kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { K } from './sim.js';
import { LEVELS } from './levels.js';

export const PY = 0.43;                       // the floor of the tray above the table when level
export const HALF = K.size / 2 + 0.062;       // to the outside of the frame
const JOINT = -0.17;                          // the ball joint, under the floor
export { JOINT };
export const TONES = { blue: 0x1c8fd6, green: 0x23a866, orange: 0xf0702a, violet: 0x7a58e0 };
export const FLOOR = '#f1e9d8';
export const toneOf = (i) => TONES[LEVELS[i].color];

const col = new THREE.Color();
/** Get a geometry ready to be merged: no index, no uv, one flat colour per vertex. */
export function paint(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv');
  if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); g.translate(x, y, z);
  const n = g.attributes.position.count, a = new Float32Array(n * 3); col.set(color); for (let i = 0; i < n; i++) col.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
export const join = (list) => { const g = mergeGeometries(list, false); list.forEach((x) => x.dispose()); return g; };
export const painted = () => mat(0xffffff, { vertexColors: true, roughness: 0.5 });
const shape = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return s; };
function roundRect(P, w, h, r, cw = false) {
  const x = w / 2, y = h / 2; P.moveTo(-x + r, -y);
  if (!cw) { P.lineTo(x - r, -y); P.absarc(x - r, -y + r, r, -Math.PI / 2, 0); P.lineTo(x, y - r); P.absarc(x - r, y - r, r, 0, Math.PI / 2); P.lineTo(-x + r, y); P.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); P.lineTo(-x, -y + r); P.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); }
  return P;
}
const up = (g) => g.rotateX(-Math.PI / 2);    // drawn on paper (x, -z), then laid down

// ---------------------------------------------------------------- the walls: one milled piece traced around the map
export function wallGeometry(lv) {
  const N = lv.N, full = lv.full.map((a) => a.slice());
  for (let k = 1; k < N - 1; k++) { full[0][k] = full[1][k]; full[N - 1][k] = full[N - 2][k]; full[k][0] = full[k][1]; full[k][N - 1] = full[k][N - 2]; }   // tuck the ends under the frame
  const X = lv.line, on = (x, y) => x >= 0 && y >= 0 && x < N && y < N && !!full[y][x], next = new Map(), key = (x, y) => y * 100 + x;
  const edge = (a, b) => { const k = key(...a); (next.get(k) || next.set(k, []).get(k)).push(b); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (on(x, y)) {
    if (!on(x, y - 1)) edge([x + 1, y], [x, y]); if (!on(x, y + 1)) edge([x, y + 1], [x + 1, y + 1]);
    if (!on(x - 1, y)) edge([x, y], [x, y + 1]); if (!on(x + 1, y)) edge([x + 1, y + 1], [x + 1, y]);
  }
  const loops = [];
  while (next.size) {
    const [k0] = next.keys(); let p = [k0 % 100, Math.floor(k0 / 100)]; const loop = []; let dir = null;
    for (;;) {
      const k = key(...p), out = next.get(k); if (!out) break; const q = out.pop(); if (!out.length) next.delete(k);
      const d = Math.sign(q[0] - p[0]) + ',' + Math.sign(q[1] - p[1]); if (d !== dir) loop.push(p); dir = d; p = q;
    }
    const f = loop[0], l = loop[loop.length - 1], m = loop[1]; if (m && ((f[0] === l[0] && f[0] === m[0]) || (f[1] === l[1] && f[1] === m[1]))) loop.shift();
    loops.push(loop.map(([a, b]) => [X[a], -X[b]]));
  }
  const area = (L) => L.reduce((s, p, i) => { const q = L[(i + 1) % L.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const round = (P, L) => {
    const n = L.length; for (let i = 0; i < n; i++) {
      const a = L[(i + n - 1) % n], p = L[i], b = L[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), r = Math.min(0.016, la / 2.1, lb / 2.1);
      const s = [p[0] + (a[0] - p[0]) / la * r, p[1] + (a[1] - p[1]) / la * r], e = [p[0] + (b[0] - p[0]) / lb * r, p[1] + (b[1] - p[1]) / lb * r];
      if (i) P.lineTo(...s); else P.moveTo(...s); P.quadraticCurveTo(p[0], p[1], ...e);
    } P.closePath(); return P;
  };
  const hit = (L, [x, y]) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) if ((L[i][1] > y) !== (L[j][1] > y) && x < (L[j][0] - L[i][0]) * (y - L[i][1]) / (L[j][1] - L[i][1]) + L[i][0]) c = !c; return c; };
  const solid = loops.filter((L) => area(L) > 0).map((L) => ({ L, a: area(L), S: round(new THREE.Shape(), L) }));
  for (const L of loops) if (area(L) < 0) { const o = solid.filter((s) => hit(s.L, [(L[0][0] + L[1][0]) / 2, (L[0][1] + L[1][1]) / 2]) && s.a > -area(L)).sort((a, b) => a.a - b.a)[0]; if (o) o.S.holes.push(round(new THREE.Path(), L)); }
  if (!solid.length) return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)).setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3));
  const b = 0.008, g = new THREE.ExtrudeGeometry(solid.map((s) => s.S), { depth: K.wallH - b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 5 });
  return up(g);
}

// ---------------------------------------------------------------- the floor: a plate with real holes, painted once
export function floorGeometry(lv) {
  const S = roundRect(new THREE.Shape(), K.size + 0.02, K.size + 0.02, 0.02);
  const cut = (o, r) => { const p = new THREE.Path(); p.absarc(o.x, -o.z, r, 0, Math.PI * 2, true); S.holes.push(p); };
  lv.holes.forEach((o) => cut(o, K.hole)); cut(lv.goal, K.cup);
  const g = up(new THREE.ExtrudeGeometry(S, { depth: K.floorT, bevelEnabled: false, curveSegments: 28 })); g.translate(0, -K.floorT, 0); return g;
}
export function floorTexture(lv) {
  const W = 1024, k = W / K.size, u = (v) => (v + K.size / 2) * k, tone = '#' + col.set(toneOf(lv.i)).getHexString(), P = lv.pitch * k;
  const t = drawTex(W, W, (g) => {
    g.fillStyle = FLOOR; g.fillRect(0, 0, W, W);
    g.fillStyle = '#e6dcc6'; for (let r = 0; r < lv.n; r++) for (let c = 0; c < lv.n; c++) if ((r + c) % 2) g.fillRect(u(lv.at(c)) - P / 2, u(lv.at(r)) - P / 2, P, P);
    // a little grain, so it is wood and not paper
    g.strokeStyle = '#ddd1b8'; g.lineWidth = 2; for (let i = 0; i < 34; i++) { const y = (i * 137.5 + lv.i * 51) % W, x = (i * 311) % W, l = 120 + (i * 67) % 260, s = i % 2 ? 7 : -7; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + l * 0.3, y + s, x + l * 0.7, y - s, x + l, y); g.stroke(); }
    const ringAt = (o, r, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(u(o.x), u(o.z), r * k, 0, 7); g.stroke(); };
    const discAt = (o, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(u(o.x), u(o.z), r * k, 0, 7); g.fill(); };
    lv.holes.forEach((o) => ringAt(o, K.hole + 0.004, 9, '#1d2127'));
    discAt(lv.start, 0.056, tone); discAt(lv.start, 0.042, FLOOR); discAt(lv.start, 0.014, tone);
    if (lv.key) { g.setLineDash([14, 12]); ringAt(lv.key, 0.056, 6, '#c08a00'); g.setLineDash([]); }
    lv.checks.forEach((o) => { g.setLineDash([22, 12]); ringAt(o, 0.05, 8, '#1d2127'); g.setLineDash([]); const x = u(o.x), y = u(o.z); g.strokeStyle = '#1d2127'; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - 17, y + 1); g.lineTo(x - 5, y + 13); g.lineTo(x + 18, y - 13); g.stroke(); });
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / K.size, 1 / K.size); t.offset.set(0.5, 0.5); t.anisotropy = 8;   // the plate's uv is its own x, y
  return t;
}

// ---------------------------------------------------------------- the fixed parts
export function frameGeometry() {
  const S = roundRect(new THREE.Shape(), HALF * 2, HALF * 2, 0.085), h = new THREE.Path(), r = K.size / 2; h.moveTo(-r, -r); h.lineTo(-r, r); h.lineTo(r, r); h.lineTo(r, -r); h.closePath(); S.holes.push(h);
  const b = 0.012, top = 0.066, bot = -0.125, ring = up(new THREE.ExtrudeGeometry(S, { depth: top - bot - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 4, curveSegments: 10 })); ring.translate(0, bot + b, 0);
  const pan = new THREE.BoxGeometry(HALF * 2 - 0.08, 0.02, HALF * 2 - 0.08);
  return join([paint(ring, 0x2a3038), paint(pan, 0x07080a, 0, -K.pit - 0.0105, 0), paint(new THREE.CylinderGeometry(0.17, 0.1, 0.035, 32), 0x2a3038, 0, -0.14, 0)]);
}
export function baseGeometry() {
  const p = [[0, 0], [0.33, 0], [0.33, 0.022], [0.315, 0.034], [0.12, 0.05], [0.07, 0.075], [0.052, 0.12], [0.052, PY + JOINT - 0.05], [0.075, PY + JOINT - 0.03], [0.075, PY + JOINT - 0.012], [0, PY + JOINT - 0.012]].map((a) => new THREE.Vector2(...a));
  const ringY = PY + JOINT - 0.07, parts = [paint(new THREE.LatheGeometry(p, 48).toNonIndexed(), 0xf0e8d8)]; parts[0].computeVertexNormals();
  parts.push(paint(new THREE.TorusGeometry(0.056, 0.012, 10, 32), 0xffc933, 0, ringY, 0, Math.PI / 2));
  return join(parts);
}
/** Cup with a lip, and a pole behind it. Origin = the floor at the cup's centre. */
export function goalGeometry() {
  const r = K.cup, p = [[r + 0.012, 0], [r + 0.012, 0.005], [r + 0.006, 0.008], [r, 0.004], [r - 0.002, -K.cupPit], [0, -K.cupPit]].map((a) => new THREE.Vector2(...a));
  const cup = new THREE.LatheGeometry(p, 40).toNonIndexed(), pos = cup.attributes.position; cup.computeVertexNormals();
  // lathe faces the outside when the profile climbs; ours runs down into the cup, so make sure it looks up
  if (cup.attributes.normal.getY(pos.count - 1) < 0 || cup.attributes.normal.getY(pos.count - 4) < 0) flip(cup);
  return paint(cup, 0xffc933);
}
function flip(g) { const p = g.attributes.position.array; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const a = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = a; } g.computeVertexNormals(); }
export const poleGeometry = () => join([paint(new THREE.CylinderGeometry(0.0075, 0.0075, 0.25, 10), 0xffffff, 0, 0.125, 0), paint(new THREE.SphereGeometry(0.014, 12, 8), 0xffc933, 0, 0.252, 0), paint(new THREE.CylinderGeometry(0.018, 0.022, 0.012, 14), 0x2a3038, 0, 0.006, 0)]);
export function clothGeometry() { const g = new THREE.ExtrudeGeometry(shape([[0, 0], [0.135, -0.044], [0, -0.088]]), { depth: 0.008, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1, steps: 1 }); g.translate(0.006, 0.236, -0.004); return g; }
export function keyGeometry() {
  const c = 0xffc933, bow = new THREE.TorusGeometry(0.025, 0.0095, 10, 24);
  return join([paint(bow, c, -0.03, 0, 0), paint(roundedBox(0.075, 0.017, 0.017, 0.006, 1), c, 0.03, 0, 0), paint(roundedBox(0.014, 0.028, 0.015, 0.004, 1), c, 0.06, -0.015, 0), paint(roundedBox(0.012, 0.022, 0.015, 0.004, 1), c, 0.038, -0.013, 0)]);
}
/** A lid over the cup with a padlock on it: shut until the key is found. */
export function lidGeometry() {
  const lock = new THREE.TorusGeometry(0.0145, 0.005, 8, 16, Math.PI); lock.rotateX(-Math.PI / 2);
  return join([paint(new THREE.CylinderGeometry(K.cup, K.cup, 0.014, 40), 0x3a424d, 0, -0.0055, 0), paint(roundedBox(0.046, 0.012, 0.034, 0.005, 1), 0xffc933, 0, 0.005, 0.01), paint(lock, 0xffc933, 0, 0.005, -0.006), paint(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 10), 0x1d2127, 0, 0.0115, 0.01)]);
}
/** Pressure pad: a button with an arrow on it that the view turns toward the gate (+x here). Pad and gate share the gold. */
export const padGeometry = () => {
  const arrow = up(new THREE.ExtrudeGeometry(shape([[0.032, 0], [0.002, 0.029], [0.002, 0.011], [-0.027, 0.011], [-0.027, -0.011], [0.002, -0.011], [0.002, -0.029]]), { depth: 0.003, bevelEnabled: false }));
  return join([paint(new THREE.CylinderGeometry(0.056, 0.06, 0.012, 32), 0x1d2127, 0, 0.004, 0), paint(new THREE.CylinderGeometry(0.047, 0.047, 0.004, 32), 0xffc933, 0, 0.011, 0), paint(arrow, 0x1d2127, 0, 0.0125, 0)]);
};
export const checkGeometry = () => join([paint(new THREE.CylinderGeometry(0.06, 0.063, 0.006, 40), 0x35d07f, 0, 0.002, 0), paint(roundedBox(0.026, 0.004, 0.011, 0.002, 1), 0xffffff, -0.014, 0.0062, 0.0075, 0, -0.75, 0), paint(roundedBox(0.05, 0.004, 0.011, 0.002, 1), 0xffffff, 0.0115, 0.0062, 0, 0, 0.85, 0)]);
export function gateGeometry(len) {     // runs along x, sits in the wall line
  const n = 5, w = len / n, parts = []; for (let i = 0; i < n; i++) parts.push(paint(roundedBox(w * 0.98, K.wallH + 0.006, K.wall * 0.72, 0.006, 1), i % 2 ? 0x1d2127 : 0xffc933, -len / 2 + w * (i + 0.5), (K.wallH + 0.006) / 2, 0));
  return join(parts);
}
export function gemGeometry() {
  const g = new THREE.CylinderGeometry(0.02, 0.034, 0.016, 6, 1).toNonIndexed(), h = new THREE.ConeGeometry(0.034, 0.04, 6, 1).toNonIndexed(); g.translate(0, 0.028, 0); h.rotateX(Math.PI); h.translate(0, 0, 0);
  for (const x of [g, h]) x.deleteAttribute('uv'); const m = mergeGeometries([g, h]); m.computeVertexNormals(); g.dispose(); h.dispose(); return m;
}
/** A chunky D handle, pointing out along +z from the frame. White parts take the player's colour. */
export const handleGeometry = () => join([
  paint(roundedBox(0.27, 0.075, 0.03, 0.012, 2), 0x15181d, 0, -0.03, 0.008), paint(roundedBox(0.04, 0.042, 0.1, 0.012, 2), 0x15181d, -0.098, -0.03, 0.055), paint(roundedBox(0.04, 0.042, 0.1, 0.012, 2), 0x15181d, 0.098, -0.03, 0.055),
  paint(new THREE.CapsuleGeometry(0.034, 0.2, 6, 18), 0xffffff, 0, -0.03, 0.115, 0, 0, Math.PI / 2)]);
/** The post beside a grip: the notch in the middle is level. */
export const RAIL = 0.14, NOTCH = PY - 0.035;   // travel of the marker up and down, and where level is
export const railGeometry = () => { const p = [paint(new THREE.CylinderGeometry(0.05, 0.056, 0.02, 28), 0xf0e8d8, 0, 0.01, 0), paint(new THREE.CylinderGeometry(0.0115, 0.0115, NOTCH + RAIL + 0.02, 12), 0xf0e8d8, 0, (NOTCH + RAIL + 0.02) / 2, 0), paint(new THREE.CylinderGeometry(0.026, 0.026, 0.014, 20), 0x1d2127, 0, NOTCH, 0)]; for (const k of [-1, 1]) p.push(paint(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 16), 0x1d2127, 0, NOTCH + k * RAIL, 0)); return join(p); };
export const markerGeometry = () => new THREE.CylinderGeometry(0.006, 0.054, 0.1, 28, 1);
export function ballTexture() {
  return drawTex(512, 256, (g, w, h) => { g.fillStyle = '#e4e8ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#59626d'; g.fillRect(0, h / 2 - 7, w, 14); for (const x of [0, 0.25, 0.5, 0.75]) g.fillRect(x * w - 4, 0, 8, h); g.fillStyle = '#59626d'; for (const x of [0.125, 0.625]) { g.beginPath(); g.arc(x * w, h * 0.3, 15, 0, 7); g.fill(); } });
}
export const ballMaterial = () => new THREE.MeshStandardMaterial({ map: ballTexture(), metalness: 0.95, roughness: 0.17 });
