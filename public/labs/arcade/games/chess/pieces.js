// The chess set: chunky Staunton shapes in ivory and charcoal, a coloured band at every foot. Profiles started from the
// client's AR-Games set (games/chess/scene.ts) and were redrawn to read from 30 cm; the knight and bishop are sculpted.
// Units here are squares (1 = one square), y up, the piece facing +z. Colours live in the vertices: one mesh per piece.
import { THREE, C, mat, drawTex, mesh, roundedBox } from '../../kit.js';
import { part, bake, lathe, curve, roundRect, smin, smax, ball, limb, sculpt } from './geo.js';

export const KINDS = 'pnbrqk';
export const TALL = { p: 0.8, r: 0.88, n: 1.08, b: 1.05, q: 1.22, k: 1.42 };
export const FOOT = { p: 0.29, r: 0.33, n: 0.345, b: 0.32, q: 0.355, k: 0.37 };
export const SIDES = [{ body: C.ivory, band: C.blue, eye: C.char }, { body: 0x31373f, band: C.magenta, eye: C.ivory }];
export const TILE_L = 0xc8bca4, TILE_D = 0x5d6875, FRAME = 0x23282f;

const foot = (R) => [[0, 0], [R - 0.02, 0], [R - 0.004, 0.008], [R, 0.022], [R, 0.066], [R - 0.006, 0.078], [R - 0.03, 0.084]];
const band = (R) => lathe([[R - 0.06, 0.076], [R - 0.026, 0.08], [R - 0.014, 0.09], [R - 0.014, 0.138], [R - 0.026, 0.15], [R - 0.07, 0.154]], 32);
const collar = (r, R, y, h = 0.05) => [[r, y - 0.012], [R - 0.012, y], [R, y + h * 0.35], [R, y + h * 0.6], [R - 0.014, y + h], [r, y + h + 0.012]];
const dome = (r, y, a0, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (Math.PI / 2 - a0) * i / n; return [Math.max(0, Math.cos(a) * r), y + Math.sin(a) * r]; });

function turned(kind) {   // the lathe profile above the band
  const R = FOOT[kind], a = [R - 0.07, 0.15];
  if (kind === 'p') return [...curve([a, [0.18, 0.2], [0.128, 0.3], [0.108, 0.42]], 9), ...collar(0.108, 0.185, 0.45), ...dome(0.163, 0.64, -0.85, 13)];
  if (kind === 'r') return [...curve([a, [0.225, 0.2], [0.198, 0.32], [0.194, 0.44], [0.215, 0.55]], 10), ...collar(0.215, 0.262, 0.565, 0.035), [0.24, 0.612], [0.284, 0.64], [0.29, 0.65], [0.29, 0.75], [0.196, 0.75], [0.19, 0.745], [0.19, 0.69], [0, 0.69]];
  if (kind === 'n') return [...curve([a, [0.262, 0.175], [0.245, 0.2]], 4), [0.225, 0.222], [0, 0.235]];
  if (kind === 'b') return [...curve([a, [0.18, 0.21], [0.128, 0.33], [0.106, 0.5]], 10), ...collar(0.106, 0.186, 0.53), ...collar(0.1, 0.138, 0.6, 0.03), [0.09, 0.66], [0, 0.66]];
  if (kind === 'q') return [...curve([a, [0.205, 0.22], [0.148, 0.38], [0.118, 0.6]], 11), ...collar(0.118, 0.208, 0.64), ...collar(0.112, 0.155, 0.712, 0.03), ...curve([[0.125, 0.76], [0.14, 0.84], [0.182, 0.94], [0.232, 1.0]], 8), [0.24, 1.012], [0.24, 1.04], [0.225, 1.05], ...curve([[0.185, 1.052], [0.15, 1.1], [0.09, 1.135], [0.0, 1.145]], 7)];
  return [...curve([a, [0.215, 0.22], [0.16, 0.4], [0.128, 0.64]], 11), ...collar(0.128, 0.22, 0.68), ...collar(0.12, 0.165, 0.753, 0.03), ...curve([[0.132, 0.8], [0.15, 0.88], [0.192, 0.98], [0.232, 1.04]], 8), [0.242, 1.052], [0.242, 1.085], [0.228, 1.097], ...curve([[0.205, 1.1], [0.16, 1.142], [0.085, 1.165], [0, 1.17]], 7)];
}

// ---- the knight: a horse sculpted from blended volumes. x = across, y = up, z = the way it looks
function horse(x, y, z) {
  const ax = Math.abs(x), sx = x * 1.2;   // the whole neck is a little slimmer than it is deep
  let d = limb(sx, y, z, [0, 0.2, -0.02], [0, 0.45, -0.08], 0.21, 0.178);
  d = smin(d, limb(sx, y, z, [0, 0.45, -0.08], [0, 0.76, -0.03], 0.178, 0.112), 0.07);
  d = smin(d, ball(sx, y, z, 0, 0.32, 0.09, 0.14, 0.18, 0.12), 0.1);                    // chest
  d = smin(d, limb(x * 1.1, y, z, [0, 0.83, 0.02], [0, 0.755, 0.14], 0.1, 0.094), 0.05); // skull
  let h = limb(x * 1.08, y, z, [0, 0.745, 0.13], [0, 0.645, 0.27], 0.094, 0.076);       // nose
  h = smin(h, ball(x, y, z, 0, 0.628, 0.288, 0.075, 0.072, 0.07), 0.03);                // muzzle
  h = smin(h, ball(x, y, z, 0, 0.572, 0.245, 0.05, 0.04, 0.05), 0.025);                 // chin
  d = smin(d, h, 0.04);
  d = smin(d, ball(ax, y, z, 0.05, 0.71, 0.085, 0.056, 0.115, 0.105), 0.025);           // the round jaw
  d = smin(d, limb(ax, y, z, [0.074, 0.848, 0.075], [0.062, 0.815, 0.165], 0.026, 0.018), 0.02);   // brow
  d = smin(d, ball(ax, y, z, 0.05, 0.655, 0.325, 0.03, 0.03, 0.026), 0.015);            // nostril flare
  d = smax(d, -ball(ax, y, z, 0.066, 0.652, 0.345, 0.02, 0.017, 0.02), 0.006);
  d = smax(d, -limb(ax, y, z, [0.07, 0.585, 0.325], [0.082, 0.628, 0.2], 0.019, 0.012), 0.008);    // mouth line
  d = smax(d, -limb(ax, y, z, [0.118, 0.64, 0.0], [0.13, 0.79, -0.04], 0.03, 0.02), 0.03);         // behind the jaw
  // ears: pricked, hollow in front
  let e = limb(ax, y, z, [0.054, 0.885, 0.0], [0.07, 1.02, 0.006], 0.046, 0.019);
  e = smax(e, -limb(ax, y, z, [0.064, 0.94, 0.056], [0.078, 1.02, 0.044], 0.026, 0.014), 0.008);
  return smin(d, e, 0.025);
}
// the mane: thick locks laid down the crest, each one tucked under the lock above
const CREST = [[0.95, -0.03], [0.86, -0.1], [0.76, -0.15], [0.62, -0.205], [0.45, -0.255], [0.28, -0.245], [0.16, -0.225]];
const crest = (y) => { let i = 0; while (i < CREST.length - 2 && y < CREST[i + 1][0]) i++; const [a, za] = CREST[i], [b, zb] = CREST[i + 1]; return za + (zb - za) * (a - y) / (a - b); };
const LOCKS = []; for (let i = 0; i < 6; i++) { const y = 0.9 - i * 0.104, e = y - 0.135; LOCKS.push([[0, y, crest(y) + 0.03], [0, e, crest(e) - 0.045]]); }
function mane(x, y, z) {
  let d = 9; for (const [a, b] of LOCKS) d = smin(d, limb(x * 0.9, y, z, a, b, 0.07, 0.024), 0.006);
  return smin(d, limb(x, y, z, [0, 0.93, -0.01], [0, 0.875, 0.115], 0.052, 0.024), 0.01);   // forelock between the ears
}
// ---- the bishop's mitre, with a real cut
function mitre(x, y, z) {
  let d = smin(ball(x, y, z, 0, 0.775, 0, 0.168, 0.16, 0.168), limb(x, y, z, [0, 0.8, 0], [0, 0.955, 0], 0.12, 0.026), 0.09);
  d = smin(d, ball(x, y, z, 0, 1.0, 0, 0.05), 0.012);
  const n = (z - 0.02) * 0.8 + (y - 0.86) * -0.6, along = (z - 0.02) * 0.6 + (y - 0.86) * 0.8;   // slab leaning back from the front
  return smax(d, -Math.max(Math.abs(n) - 0.021, -along - 0.06), 0.01);
}

const cache = new Map();
/** One piece, one mesh worth of geometry. side 0 = ivory + blue, 1 = charcoal + magenta. */
export function pieceGeo(kind, side) {
  const key = kind + side; if (cache.has(key)) return cache.get(key);
  const S = SIDES[side], R = FOOT[kind], ps = [part(lathe(foot(R), 32), S.body), part(band(R), S.band), part(lathe(turned(kind), 32), S.body)];
  if (kind === 'r') for (let i = 0; i < 5; i++) {   // battlements: solid curved blocks
    const w = 0.47, s = new THREE.Shape(); s.absarc(0, 0, 0.284, -w, w, false); s.absarc(0, 0, 0.196, w, -w, true);
    ps.push(part(new THREE.ExtrudeGeometry(s, { depth: 0.125, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 6 }), S.body, { rot: [-Math.PI / 2, i * Math.PI * 0.4 + 0.3, 0], at: [0, 0.745, 0] }));
  }
  if (kind === 'n') {
    ps.push(part(sculpt(horse, [-0.24, 0.17, -0.31], [0.24, 1.08, 0.42], 0.0225), S.body), part(sculpt(mane, [-0.1, 0.12, -0.38], [0.1, 1.02, 0.17], 0.0165), S.band));
    for (const x of [-1, 1]) ps.push(part(new THREE.SphereGeometry(0.023, 12, 8), S.eye, { at: [x * 0.087, 0.797, 0.128] }));
  }
  if (kind === 'b') ps.push(part(sculpt(mitre, [-0.2, 0.58, -0.2], [0.2, 1.08, 0.2], 0.0185), S.body, { rot: [0, 0.75, 0] }));
  if (kind === 'q') { for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; ps.push(part(new THREE.SphereGeometry(0.05, 12, 9), S.body, { at: [Math.sin(a) * 0.208, 1.08, Math.cos(a) * 0.208] })); } ps.push(part(new THREE.SphereGeometry(0.058, 14, 10), S.band, { at: [0, 1.168, 0] })); }
  if (kind === 'k') {   // a flared cross, faces both players
    const s = new THREE.Shape(), a = 0.03, b = 0.062, l = 0.105, p = [[a, a], [l, b], [l, -b], [a, -a], [b, -l], [-b, -l], [-a, -a], [-l, -b], [-l, b], [-a, a], [-b, l], [b, l]];
    p.forEach((q, i) => (i ? s.lineTo(...q) : s.moveTo(...q))); s.closePath();
    ps.push(part(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }), S.body, { at: [0, 1.29, -0.025] }), part(lathe([[0.1, 1.14], [0.1, 1.176], [0.09, 1.186], [0.05, 1.2], [0, 1.2]], 24), S.band));
  }
  const g = bake(ps); cache.set(key, g); return g;
}
export const paint = () => mat(0xffffff, { vertexColors: true, roughness: 0.48 });
/** The knight and bishop stand at an angle so both players get the profile. */
export const YAW = { n: 0.95 };

// ---------------------------------------------------------------- the board
let boardGeo = null;
export const TOP = 0.05;   // table units: height of the squares
export function board(T) {
  const g = new THREE.Group();
  if (!boardGeo) {
    const ps = [], ext = (s, depth, bevel, y, c) => part(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 10 }), c, { rot: [-Math.PI / 2, 0, 0], at: [0, y, 0] });
    const b = 0.007, out = roundRect(1.36 - 2 * b, 1.36 - 2 * b, 0.05), hole = roundRect(8 * T + 2 * b + 0.002, 8 * T + 2 * b + 0.002, 0.006, THREE.Path);
    out.holes.push(new THREE.Path(hole.getPoints(4).reverse())); ps.push(ext(out, 0.058 - 2 * b, b, b, FRAME));
    ps.push(part(new THREE.BoxGeometry(8 * T, 0.03, 8 * T), 0x14171b, { at: [0, 0.02, 0] }));
    const tile = roundedBox(T - 0.003, 0.03, T - 0.003, 0.004, 1);
    for (let i = 0; i < 64; i++) ps.push(part(tile.clone(), ((i >> 3) + i) & 1 ? TILE_L : TILE_D, { at: [((i & 7) - 3.5) * T, TOP - 0.015, (3.5 - (i >> 3)) * T] }));
    tile.dispose();
    for (const s of [0, 1]) ps.push(part(roundedBox(8 * T, 0.018, 0.012, 0.005, 1), SIDES[s].band, { at: [0, 0.03, s ? -0.679 : 0.679] }));   // whose edge this is
    boardGeo = bake(ps);
  }
  g.add(mesh(boardGeo, paint()));
  const tex = drawTex(1024, 1024, (c, w) => {   // coordinates, upright for whoever sits there
    const u = w / 1.36; c.fillStyle = '#d9cfbb'; c.font = '700 34px "Space Grotesk", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const flip of [0, 1]) { c.save(); c.translate(w / 2, w / 2); if (flip) c.rotate(Math.PI);
      for (let i = 0; i < 8; i++) { const k = flip ? 7 - i : i; c.fillText('abcdefgh'[k], (i - 3.5) * T * u, 0.6385 * u + 2); c.fillText(String(k + 1), -0.6385 * u, (3.5 - i) * T * u + 2); } c.restore(); }
  });
  const m = mesh(new THREE.PlaneGeometry(1.36, 1.36), new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.35, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { cast: false });
  m.rotation.x = -Math.PI / 2; m.position.y = 0.0588; g.add(m);
  return g;
}
