// Geometry helpers for the board games: parts with a flat vertex colour baked into one mesh (one draw call), and a small
// sculptor that turns a distance function into a smooth mesh (the knight's head, the bishop's mitre).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const _c = new THREE.Color();
/** Paint a geometry one flat colour and strip what we do not use, ready for bake(). */
export function part(geo, color, { at, rot, scale } = {}) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  if (scale) g.scale(...scale); if (rot) { if (rot[0]) g.rotateX(rot[0]); if (rot[2]) g.rotateZ(rot[2]); if (rot[1]) g.rotateY(rot[1]); } if (at) g.translate(...at);
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
  if (color !== null) {
    _c.set(color); const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  g.clearGroups(); return g;
}
/** Merge painted parts into one indexed geometry, kept for the whole session (marked shared). */
export function bake(parts) {
  const m = mergeGeometries(parts.flat(), false); parts.flat().forEach((p) => p.dispose());
  const g = mergeVertices(m, 1e-5); m.dispose(); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.shared = true; return g;
}
export const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
/** Catmull-Rom through [r, y] points: turned curves instead of stacked cones. */
export function curve(pts, n) {
  return new THREE.CatmullRomCurve3(pts.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'catmullrom', 0.5).getPoints(n).map((v) => [Math.max(0, v.x), v.y]);
}
export function roundRect(w, h, r, P = THREE.Shape) {
  const s = new P(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return s;
}

// ---------------------------------------------------------------- distance functions
export const smin = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export function ball(x, y, z, cx, cy, cz, rx, ry = rx, rz = rx) {   // ellipsoid (close enough near the surface)
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k0 = Math.sqrt(a * a + b * b + c * c), k1 = Math.sqrt((a / rx) ** 2 + (b / ry) ** 2 + (c / rz) ** 2);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}
export function limb(x, y, z, a, b, ra, rb) {   // a capsule that changes thickness from a to b
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
  return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t);
}
/** Surface nets: a smooth closed mesh of f = 0 inside the box, normals from the field itself. */
export function sculpt(f, lo, hi, s) {
  const nx = Math.ceil((hi[0] - lo[0]) / s) + 1, ny = Math.ceil((hi[1] - lo[1]) / s) + 1, nz = Math.ceil((hi[2] - lo[2]) / s) + 1;
  const v = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[id(i, j, k)] = f(lo[0] + i * s, lo[1] + j * s, lo[2] + k * s);
  const cellV = new Int32Array(v.length).fill(-1), pos = [], nor = [], idx = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { c[q] = v[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q; }
    if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of E) { if ((c[a] < 0) === (c[b] < 0)) continue; const t = c[a] / (c[a] - c[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    x = lo[0] + (i + x / n) * s; y = lo[1] + (j + y / n) * s; z = lo[2] + (k + z / n) * s;
    const e = s * 0.35, gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1;
    cellV[id(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(gx / l, gy / l, gz / l);
  }
  const quad = (a, b, d, e, flip) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; if (flip) idx.push(a, d, b, a, e, d); else idx.push(a, b, d, a, d, e); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = v[id(i, j, k)] < 0;
    if (a !== v[id(i + 1, j, k)] < 0) quad(cellV[id(i, j - 1, k - 1)], cellV[id(i, j, k - 1)], cellV[id(i, j, k)], cellV[id(i, j - 1, k)], !a);
    if (a !== v[id(i, j + 1, k)] < 0) quad(cellV[id(i - 1, j, k - 1)], cellV[id(i - 1, j, k)], cellV[id(i, j, k)], cellV[id(i, j, k - 1)], !a);
    if (a !== v[id(i, j, k + 1)] < 0) quad(cellV[id(i - 1, j - 1, k)], cellV[id(i, j - 1, k)], cellV[id(i, j, k)], cellV[id(i - 1, j, k)], !a);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
