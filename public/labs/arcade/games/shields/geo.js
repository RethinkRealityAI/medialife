// Shield Down: the arena in numbers. Metres, not table units: this game is life-size (meta.arena).
// Arena space: floor at y = 0, centre at the origin. Seat i stands at angle a on a circle of radius r, facing the centre.
export const K = {
  tiles: 14, hp: 3,                        // a shield: hex tiles, and hits each one takes
  hex: 0.165, arc: 0.85, rows: [5, 4, 5], y0: 0.25,          // tile size, distance in front of the player, bottom row height
  speed: 7.5, life: 1.1, bolt: 0.03,       // a bolt: slow enough to dodge
  head: 0.17, body: 0.16,                  // how big a player is around their phone
  gap: 0.19, heat: 0.135, cool: 0.24, lock: 1.7,             // seconds between shots, heat per shot, cooling per second, overheated for
  jam: 1.6, safe: 1.8,                     // tagged: blaster off for, then can't be tagged again for
  fix: 1.0,                                // seconds to mend one tile
  round: 120, sudden: 30,                  // seconds; no mending in the last `sudden`
  zone: 0.95,                              // how far from your spot you can shoot from
  drone: 0.2, boost: 6,                    // drone size, seconds of triple shot
};
export const radius = (n) => (n > 3 ? 2.1 : n > 2 ? 1.85 : 1.6);
export const angle = (i, n) => (i / Math.max(2, n)) * Math.PI * 2;

/** Seat space (player at the origin, looking along -z, x to the right) to arena space. */
export function place(i, n, x, y, z, out = {}) {
  const a = angle(i, n), s = Math.sin(a), c = Math.cos(a), w = z + radius(n);
  out.x = x * c + w * s; out.y = y; out.z = -x * s + w * c; return out;
}
export const LOCAL = [];                   // tiles in seat space: { x, y, z, th }
{
  const w = K.hex * Math.sqrt(3), v = K.hex * 1.5;
  K.rows.forEach((m, r) => { for (let c = 0; c < m; c++) { const th = (c - (m - 1) / 2) * w / K.arc; LOCAL.push({ x: Math.sin(th) * K.arc, y: K.y0 + r * v, z: -Math.cos(th) * K.arc, th }); } });
}
const cache = new Map();
/** Every tile of every seat: [seat][tile] = { x, y, z, nx, nz } (normal points away from the player). */
export function tiles(n) {
  if (!cache.has(n)) cache.set(n, Array.from({ length: n }, (_, i) => LOCAL.map((t) => { const a = angle(i, n), p = place(i, n, t.x, t.y, t.z), nx = Math.sin(t.th), nz = -Math.cos(t.th); return { ...p, nx: nx * Math.cos(a) + nz * Math.sin(a), nz: -nx * Math.sin(a) + nz * Math.cos(a) }; })));
  return cache.get(n);
}
/** Where along p + d * t (0..max) a bolt meets seat s's shield. alive(k) says if tile k is there. Returns { t, k } or null. */
export function hitShield(n, s, p, d, max, alive, pad = K.bolt * 0.5) {
  let best = null; const list = tiles(n)[s], r = K.hex * 0.93 + pad;
  for (let k = 0; k < list.length; k++) {
    if (!alive(k)) continue; const q = list[k], dn = d.x * q.nx + d.z * q.nz; if (dn > -0.05) continue;        // only from the front
    const t = ((q.x - p.x) * q.nx + (q.z - p.z) * q.nz) / dn; if (t < 0 || t > max || (best && t > best.t)) continue;
    const x = p.x + d.x * t - q.x, y = p.y + d.y * t - q.y, z = p.z + d.z * t - q.z; if (x * x + y * y + z * z < r * r) best = { t, k };
  }
  return best;
}
/** Where a bolt meets a player whose phone is at h: the head, or the body hanging under it. Returns t or -1. */
export function hitBody(h, p, d, max) {
  let best = -1;
  for (const [dy, r] of [[0, K.head], [-0.28, K.body], [-0.45, K.body], [-0.6, K.body]]) {
    if (h.y + dy < 0.05) continue; const x = h.x - p.x, y = h.y + dy - p.y, z = h.z - p.z, t = x * d.x + y * d.y + z * d.z; if (t < 0 || t > max + r) continue;
    const e = x * x + y * y + z * z - t * t; if (e < r * r) { const q = Math.max(0, t - Math.sqrt(r * r - e)); if (q <= max && (best < 0 || q < best)) best = q; }
  }
  return best;
}
/** The directions one trigger pull sends bolts in: one, or three side by side. */
export function spread(d, x) {
  if (!x) return [d]; const out = [];
  for (const a of [0, -0.07, 0.07]) { const c = Math.cos(a), s = Math.sin(a); out.push({ x: d.x * c + d.z * s, y: d.y, z: -d.x * s + d.z * c }); }
  return out;
}
export const droneAt = (t, dir, out = {}) => { const a = dir * (t * 0.75) + dir; out.x = Math.sin(a) * 0.55; out.y = 1.72 + Math.sin(t * 1.9) * 0.14; out.z = Math.cos(a) * 0.55; return out; };
