// Celtic cross: it rises off the arm, its ring closes behind it and turns while the runes light one by one, the boss becomes a gem.
import * as THREE from 'three';
import { V } from '../tattoo.js';

export const looks = {
  emerald: { label: 'Emerald', chip: ['#1fc97a', '#f2c23e', '#0e5a4a'], stone: '#cfe0cf', stone2: '#8fb8a4', ring: '#1a8a63', boss: '#f2c23e', gem: '#1fdc84', rune: '#0f7a5a', gem2: '#ffe08a', lit: '#e8ff9a' },
  forge: { label: 'Forge', chip: ['#ff7a1a', '#ffd23e', '#5a2030'], stone: '#f0c9a0', stone2: '#c98a5e', ring: '#8a2f2a', boss: '#ffd23e', gem: '#ff4a1f', rune: '#b3301f', gem2: '#ffd23e', lit: '#fff3a0' },
  moon: { label: 'Moonlight', chip: ['#9fc4ff', '#ffffff', '#33408f'], stone: '#e6eeff', stone2: '#a4b6e6', ring: '#3f56b8', boss: '#ffffff', gem: '#5fd8ff', rune: '#5a6be0', gem2: '#ffffff', lit: '#ffffff' },
};
// a few runes, as strokes in a 2 x 3 box
const RUNES = [[[0, 0, 0, 3], [0, 2.9, 1.4, 2.2], [0, 1.8, 1.4, 1.1]], [[0, 0, 0, 3], [0, 3, 1.4, 1.9], [1.4, 1.9, 1.4, 0]], [[0, 0, 0, 3], [0, 2.3, 1.2, 1.5], [1.2, 1.5, 0, 0.7]], [[0, 0, 0, 3], [0, 3, 1.2, 2.3], [1.2, 2.3, 0, 1.6], [0, 1.6, 1.3, 0]], [[0, 0, 1.5, 3], [1.5, 0, 0, 3]], [[0, 0, 0, 3], [1.4, 0, 1.4, 3], [0, 2, 1.4, 1]], [[0.7, 0, 0.7, 3], [0, 2.2, 0.7, 3], [0.7, 3, 1.4, 2.2]], [[0, 0, 0, 3], [0, 3, 1.3, 1.5], [1.3, 1.5, 0, 0]]];

export default function scene(k) {
  const { U, byName, tinted, mesh, extrude, around, toon, setTint, frame, group } = k;
  const rune = (n, h) => { const g = new THREE.Group(), m = toon(); for (const [x0, y0, x1, y1] of RUNES[n % 8]) { const q = h / 3, l = Math.hypot(x1 - x0, y1 - y0) * q, b = mesh(new THREE.BoxGeometry(l + q * 0.34, q * 0.4, q * 0.4), m); b.position.set(((x0 + x1) / 2 - 0.7) * q, ((y0 + y1) / 2 - 1.5) * q, 0); b.rotation.z = Math.atan2(y1 - y0, x1 - x0); g.add(b); } return { g, m }; };
  const cross = k.plate('C', [505, 530], { thick: 26, layers: 6, pose: (g, o, t, kick) => { g.position.z = (0.02 + 0.0015 * Math.sin(t * 1.3)) * o + kick * 0.006; g.rotation.set(-0.04 * o, Math.sin(t * 0.8) * 0.3 * o + kick * kick * Math.PI * 2, 0); } });
  const gemP = byName.BO, gem = mesh(new THREE.IcosahedronGeometry(1, 1).toNonIndexed(), tinted(gemP)); gem.geometry.computeVertexNormals(); gem.scale.set(100 * U, 92 * U, 0.006); cross.put(gem, gemP.c[0], gemP.c[1], 0);
  // the ring, whole again, with its runes
  const ring = frame(500, 530), band = new THREE.Group(), glyphs = []; ring.add(band); band.visible = false; let rs = 0, rTo = 0;
  { const s = new THREE.Shape(); s.absarc(0, 0, 312 * U, 0, Math.PI * 2); const h = new THREE.Path(); h.absarc(0, 0, 226 * U, 0, Math.PI * 2); s.holes.push(h); const g = extrude(s, 0.0026, 0.0006); g.translate(0, 0, -0.0013); band.add(mesh(g, tinted(byName.R1)));
    for (const r of [312, 226]) band.add(mesh(new THREE.TorusGeometry(r * U, 0.0011, 8, 80), tinted(byName.BR)));
    for (let i = 0; i < 16; i++) { const q = rune(i * 3 + (i >> 2), 48 * U), a = i / 16 * Math.PI * 2; q.g.position.set(Math.cos(a) * 269 * U, Math.sin(a) * 269 * U, 0.0024); q.g.rotation.z = a - Math.PI / 2; band.add(q.g); glyphs.push(q); } }
  // the two signs below it
  const sign = (n, at, dir) => k.plate(n, at, { thick: 18, layers: 7, pose: (g, o, t, kick) => { g.position.z = (0.013 + 0.0015 * Math.sin(t * 1.5 + dir)) * o; g.rotation.y = (Math.sin(t * 0.9 * dir) * 0.55 + kick * kick * Math.PI * 4 * dir) * o; } });
  const signs = [sign('A', [455, 1388], 1), sign('G', [438, 1690], -1)];
  // runes that circle the arm between them
  const loop = Array.from({ length: 12 }, (_, i) => { const q = rune(i * 5 + 1, 0.0085); q.g.visible = false; group.add(q.g); return { ...q, i, s: 0 }; }); let loopOn = -1, dust = 0; const p = V(0, 0, 0);
  return {
    mid: [505, 530], hint: ['Tap a stone or the ring', 'Tap the cross or a rune'],
    begin() {
      k.spread(505, 530, 0, 2.2); k.later(1.3, () => { k.setOpen(cross, 1, 1.3); k.emit('mandala'); }); k.later(1.7, () => { rTo = 1; band.visible = true; k.burst(505, 530, 26, [k.looks[k.look].gem, k.looks[k.look].boss]); });
      k.later(2.1, () => { k.wave(); k.emit('wave'); }); signs.forEach((s, i) => k.later(2.7 + i * 0.4, () => { if (!k.alive) return; k.setOpen(s, 1, 1); s.kick = 1; k.emit('bloom', 'GH'[i]); }));
      k.later(3.7, () => { loopOn = k.now; k.emit('bird'); });
    },
    settle() { rTo = 0; loopOn = -1; },
    poke(g, part) { const s = g === 'A' ? signs[0] : g === 'G' ? signs[1] : cross; s.kick = 1; k.burst(part.c[0], part.c[1], 16, [k.looks[k.look].gem, k.looks[k.look].boss]); k.emit('bloom', g === 'A' ? 'D' : g === 'G' ? 'C' : 'B'); },
    update(dt, time) {
      const L = k.looks[k.look]; rs += (rTo - rs) * Math.min(1, dt * (rTo ? 3 : 9)); band.visible = rs > 0.02;
      if (band.visible) { band.scale.setScalar(rs); band.position.z = 0.0115 * rs; band.rotation.z += dt * 0.22 * (k.calm ? 0.5 : 1) + dt * (1 - rs) * 3; const at = (time * 5) % 16; glyphs.forEach((q, i) => { const d = Math.min(Math.abs(i - at), 16 - Math.abs(i - at)); setTint(q.m, d < 2.4 ? L.lit : L.boss); q.g.scale.setScalar(1 + 0.3 * Math.max(0, 1 - d / 2.4)); }); }
      gem.rotation.z = time * 0.4;
      for (const q of loop) { const on = loopOn >= 0 && k.now > loopOn + q.i * 0.08; q.s += ((on ? 1 : 0) - q.s) * Math.min(1, dt * 5); q.g.visible = q.s > 0.02; if (!q.g.visible) continue; const a = time * 0.5 + q.i / 12 * Math.PI * 2; around(1235 + Math.sin(a * 2) * 28, a, 0.012, q.g.position); q.g.rotation.y = a; q.g.scale.setScalar(q.s); setTint(q.m, q.i % 3 ? L.gem : L.boss); }
      if (loopOn >= 0 && (dust += dt) > (k.calm ? 0.3 : 0.11)) { dust = 0; around(1700 * Math.random() + 60, (Math.random() - 0.5) * 2.6, 0.003, p); k.spark(p, V(0, 0.006, 0.004), Math.random() < 0.5 ? L.gem : L.lit, 0.0009, 1.8, 0.006); }
    },
  };
}
