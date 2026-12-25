// The board and the ball, with no three.js in it (rules, view and node tests all read this file).
// Everything is in the board's own frame: x right, z toward seat 0, y up from the floor. The board never moves here;
// gravity leans instead. Lengths are table units.
import { LEVELS } from './levels.js';

export const K = {
  size: 1.2,          // the playing floor, side to side
  wall: 0.036,        // thickness of the thin walls
  wallH: 0.045,       // a little over the ball's middle: low enough to see behind
  ball: 0.042,        // radius
  hole: 0.054,        // radius
  cup: 0.066,         // radius of the goal cup
  floorT: 0.02,       // thickness of the floor plate
  pit: 0.112,         // how deep a hole goes
  cupPit: 0.052,
  maxTilt: 13 * Math.PI / 180,
  g: 7.5,             // pull along the board at full lean = g * sin(maxTilt) * 5/7
  gDown: 13,          // straight down (falls, tipping over a rim)
  roll: 0.045,        // rolling friction, as a constant braking (table units / s^2): the ball rests on a nearly level board
  drag: 0.42,         // and a little that grows with speed
  bounce: 0.3,
  weight: 8.5,        // how fast the tray follows the hands (rad/s, critically damped): lower = heavier
  letGo: 3.2,         // how fast an unheld grip settles back to level (1/s)
  gemR: 0.078, padR: 0.07, checkR: 0.075,
};
const STEP = 1 / 240;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Turn a level's map into numbers. */
export function compile(i) {
  const L = LEVELS[i], rows = L.map.trim().split('\n'), n = (rows.length - 1) / 2, t = K.wall, pitch = (K.size + t) / n, W0 = -n * pitch / 2;
  const at = (c) => W0 + (c + 0.5) * pitch;                                  // centre of a column or row
  const ch = (x, y) => (rows[y] && rows[y][x]) || ' ';
  const line = [];                                                          // the fine grid's edges: wall, cell, wall, cell ...
  for (let k = 0; k <= n; k++) line.push(W0 + k * pitch - t / 2, W0 + k * pitch + t / 2);
  const N = 2 * n + 1, full = Array.from({ length: N }, () => new Uint8Array(N));
  const lv = { i, n, pitch, at, line, N, full, holes: [], gems: [], gates: [], checks: [], start: null, goal: null, key: null, pad: null, rects: [], open: L.open || 0 };
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const s = ch(2 * c + 1, 2 * r + 1), p = { x: at(c), z: at(r), c, r };
    if (s === '#') { for (let y = 2 * r; y <= 2 * r + 2; y++) for (let x = 2 * c; x <= 2 * c + 2; x++) full[y][x] = 1; }
    else if (s === 'O') lv.holes.push(p); else if (s === '*') lv.gems.push(p); else if (s === 'S') lv.start = p; else if (s === 'G') lv.goal = p;
    else if (s === 'K') lv.key = p; else if (s === 'P') lv.pad = p; else if (s === 'C') lv.checks.push(p);
  }
  const rect = (x0, y0, x1, y1) => ({ x0: line[x0], z0: line[y0], x1: line[x1 + 1], z1: line[y1 + 1] });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if ((x + y) % 2 === 0) continue;                                         // edges sit between a cell and a cell
    const s = ch(x, y);
    if (s === 'A') lv.gates.push({ ...rect(x, y, x, y), tall: x % 2 === 0 });
    else if (s !== ' ' && s !== '+') full[y][x] = 1;
  }
  // the frame is the outer wall: nothing of ours lives on the border unless something inside touches it
  const inside = (x, y) => x > 0 && y > 0 && x < N - 1 && y < N - 1;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!inside(x, y)) full[y][x] = 0;
  for (let y = 2; y < N - 1; y += 2) for (let x = 2; x < N - 1; x += 2) if (full[y - 1][x] || full[y + 1][x] || full[y][x - 1] || full[y][x + 1]) full[y][x] = 1;
  // merge into few rectangles for the solver
  const used = full.map((a) => a.slice().fill(0));
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    if (!full[y][x] || used[y][x]) continue;
    const free = (a, b) => full[b][a] && !used[b][a];
    let x1 = x, y1 = y; while (x1 + 1 < N - 1 && free(x1 + 1, y)) x1++;
    grow: while (y1 + 1 < N - 1) { for (let a = x; a <= x1; a++) if (!free(a, y1 + 1)) break grow; y1++; }
    for (let b = y; b <= y1; b++) for (let a = x; a <= x1; a++) used[b][a] = 1;
    lv.rects.push(rect(x, y, x1, y1));
  }
  return lv;
}

// ---------------------------------------------------------------- hands to tilt
/** Where the grips sit, as angles around the tray (0 = +z, a quarter turn = +x). */
export function gripAngles(n) {
  if (n <= 1) return [0];
  if (n === 2) return [0, Math.PI / 2];
  return Array.from({ length: n }, (_, i) => i * 2 * Math.PI / n);
}
/** The plane y = a + b x + c z that best fits the held heights (least squares over the grips on a unit circle).
 *  With one or two grips there is not enough to go on, so the plane is pinned at the middle (a = 0). out = [a, b, c]. */
export function planeOf(angles, h, out = [0, 0, 0]) {
  const n = angles.length, pin = n < 3 ? 1e4 : 1e-6;
  let S = pin, Sx = 0, Sz = 0, Sxx = 1e-6, Szz = 1e-6, Sxz = 0, Y = 0, Yx = 0, Yz = 0;
  for (let i = 0; i < n; i++) {
    const x = Math.sin(angles[i]), z = Math.cos(angles[i]), y = h[i] || 0;
    S += 1; Sx += x; Sz += z; Sxx += x * x; Szz += z * z; Sxz += x * z; Y += y; Yx += y * x; Yz += y * z;
  }
  const c1 = Sxx * Szz - Sxz * Sxz, c2 = Sx * Szz - Sxz * Sz, c3 = Sx * Sxz - Sxx * Sz, D = S * c1 - Sx * c2 + Sz * c3;
  out[0] = (Y * c1 - Sx * (Yx * Szz - Sxz * Yz) + Sz * (Yx * Sxz - Sxx * Yz)) / D;
  out[1] = (S * (Yx * Szz - Yz * Sxz) - Y * c2 + Sz * (Sx * Yz - Yx * Sz)) / D;
  out[2] = (S * (Sxx * Yz - Sxz * Yx) - Sx * (Sx * Yz - Yx * Sz) + Y * c3) / D;
  const l = Math.hypot(out[1], out[2]); if (l > 1) { out[1] /= l; out[2] /= l; }
  return out;
}
/** A heavy tray following a target: critically damped, exact for any dt. s = { a, b, c, va, vb, vc }. */
export function follow(s, target, dt, w = K.weight) {
  const e = Math.exp(-w * dt);
  for (let i = 0; i < 3; i++) {
    const k = 'abc'[i], v = 'v' + k, d = s[k] - target[i], q = (s[v] + w * d) * dt;
    s[k] = target[i] + (d + q) * e; s[v] = (s[v] - w * q) * e;
  }
  return s;
}

// ---------------------------------------------------------------- the ball
export class Ball {
  constructor(lv) { this.lv = lv; this.p = [0, K.ball, 0]; this.v = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.w = [0, 0, 0]; this.gate = false; this.goal = !lv.key; this.left = 0; this.hits = 0; this.hit = 0; this.inGate = false; this.fell = null; }
  put(x, z, y = K.ball) { this.p = [x, y, z]; this.v = [0, 0, 0]; this.w = [0, 0, 0]; this.fell = null; this.left = 0; return this; }
  /** Advance by dt under the tilt (b, c in -1..1). gate = open? goal = open? Returns 'hole' or 'goal' once it is in. */
  step(dt, b, c) {
    this.left += dt; let r = null;
    while (this.left >= STEP) { this.left -= STEP; const x = this.sub(STEP, b, c); if (x && !this.fell) { this.fell = x; r = x; } }
    return r;
  }
  sub(dt, b, c) {
    const p = this.p, v = this.v, R = K.ball, lv = this.lv, sin = Math.sin(K.maxTilt);
    // over a hole?
    let hole = null, hr = 0, goal = false, d;
    for (const h of lv.holes) { const q = Math.hypot(p[0] - h.x, p[2] - h.z); if (q < K.hole) { hole = h; hr = K.hole; } }
    if (!hole && this.goal) { const h = lv.goal, q = Math.hypot(p[0] - h.x, p[2] - h.z); if (q < K.cup) { hole = h; hr = K.cup; goal = true; } }
    const down = p[1] <= R + 0.002, floor = !hole && down, f = floor ? 5 / 7 : 1;
    v[0] -= b * sin * K.g * f * dt; v[2] -= c * sin * K.g * f * dt; v[1] -= K.gDown * dt;
    if (floor) {
      const s = Math.hypot(v[0], v[2]), brake = (K.roll + K.drag * s) * dt, k = s > brake ? 1 - brake / s : 0;
      v[0] *= k; v[2] *= k;
    }
    p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
    let res = null;
    if (!hole) {
      if (p[1] < R) { if (p[1] > -R * 0.5) { p[1] = R; } if (v[1] < 0) v[1] = v[1] < -0.35 ? -v[1] * 0.28 : 0; }
    } else {
      d = Math.hypot(p[0] - hole.x, p[2] - hole.z); const ux = d > 1e-6 ? (p[0] - hole.x) / d : 1, uz = d > 1e-6 ? (p[2] - hole.z) / d : 0;
      // nearest point of the rim (above the floor) or of the shaft (below it)
      const gap = hr - d, up = Math.max(0, p[1]), l = Math.hypot(gap, up);
      if (up === 0) {
        if (gap < R) { p[0] -= ux * (R - gap); p[2] -= uz * (R - gap); const vn = v[0] * ux + v[2] * uz; if (vn > 0) { v[0] -= ux * vn * 1.2; v[2] -= uz * vn * 1.2; } }
      } else if (l < R && l > 1e-6) {
        const nx = -ux * gap / l, ny = up / l, nz = -uz * gap / l, push = R - l;
        p[0] += nx * push; p[1] += ny * push; p[2] += nz * push;
        const vn = v[0] * nx + v[1] * ny + v[2] * nz; if (vn < 0) { const j = vn * 1.12; v[0] -= nx * j; v[1] -= ny * j; v[2] -= nz * j; }
      }
      const base = -(goal ? K.cupPit : K.pit) + R;
      if (p[1] < base) { p[1] = base; v[1] = v[1] < -0.35 ? -v[1] * 0.3 : 0; v[0] *= 0.97; v[2] *= 0.97; }
      if (p[1] < (goal ? 0.012 : -0.03)) res = goal ? 'goal' : 'hole';
    }
    // walls
    if (p[1] > 0 && p[1] < R + K.wallH) {
      const E = K.size / 2 - R;
      if (p[0] > E) this.bump(E - p[0], -1, 0); else if (p[0] < -E) this.bump(-E - p[0], 1, 0);
      if (p[2] > E) this.bump(E - p[2], 0, -1); else if (p[2] < -E) this.bump(-E - p[2], 0, 1);
      for (const a of lv.rects) this.box(a);
      this.inGate = false;
      for (const a of lv.gates) { if (this.gate) { if (p[0] > a.x0 - R && p[0] < a.x1 + R && p[2] > a.z0 - R && p[2] < a.z1 + R) this.inGate = true; } else this.box(a); }
    }
    // spin: rolling without slipping on the floor, carried on in the air
    const w = this.w; if (floor) { w[0] = v[2] / R; w[1] *= 0.98; w[2] = -v[0] / R; }
    const [x, y, z, q] = this.q, hx = w[0] * dt / 2, hy = w[1] * dt / 2, hz = w[2] * dt / 2;
    const Q = [x + hx * q + hy * z - hz * y, y + hy * q + hz * x - hx * z, z + hz * q + hx * y - hy * x, q - hx * x - hy * y - hz * z], l = Math.hypot(...Q);
    this.q[0] = Q[0] / l; this.q[1] = Q[1] / l; this.q[2] = Q[2] / l; this.q[3] = Q[3] / l;
    return res;
  }
  box(a) {
    const p = this.p, R = K.ball, cx = clamp(p[0], a.x0, a.x1), cz = clamp(p[2], a.z0, a.z1), dx = p[0] - cx, dz = p[2] - cz, l = Math.hypot(dx, dz);
    if (l >= R) return;
    if (l > 1e-6) return this.bump(R - l, dx / l, dz / l);
    const o = [p[0] - a.x0, a.x1 - p[0], p[2] - a.z0, a.z1 - p[2]], m = Math.min(...o), i = o.indexOf(m);   // centre inside: leave by the nearest side
    this.bump(m + R, [-1, 1, 0, 0][i], [0, 0, -1, 1][i]);
  }
  bump(push, nx, nz) {
    const p = this.p, v = this.v; push = Math.abs(push);
    p[0] += nx * push; p[2] += nz * push;
    const vn = v[0] * nx + v[2] * nz; if (vn >= 0) return;
    const e = vn < -0.06 ? K.bounce : 0; v[0] -= nx * vn * (1 + e); v[2] -= nz * vn * (1 + e);
    if (vn < -0.08) { this.hits = (this.hits + 1) & 255; this.hit = Math.min(1, -vn / 0.9); }
  }
}
