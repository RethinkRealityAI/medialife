// Triangle: the lines light up and close round the arm, the chevrons rise into floating storeys, a pyramid turns above them.
import * as THREE from 'three';
import { V, backOut, clamp, smooth } from '../tattoo.js';

export const looks = {
  prism: { label: 'Prism', chip: ['#24d8ff', '#ff3fa0', '#ffe45c'], line: '#24d8ff', field: '#ff3fa0', line2: '#ffe45c', field2: '#7a4bf0', core: '#ff8a1f', line3: '#ffffff', dot: '#ffe45c' },
  ember: { label: 'Ember', chip: ['#ff5a1f', '#ffc02e', '#8a1230'], line: '#ffc02e', field: '#ff5a1f', line2: '#fff0c4', field2: '#c81f3a', core: '#ffc02e', line3: '#8a1230', dot: '#ff5a1f' },
  aurora: { label: 'Aurora', chip: ['#35f0a0', '#3a6bff', '#c95bff'], line: '#35f0a0', field: '#1fb0c9', line2: '#c95bff', field2: '#3a6bff', core: '#35f0a0', line3: '#ffffff', dot: '#c95bff' },
};

export default function scene(k) {
  const { U, H, byName, tinted, mesh, around, toon, setTint, group } = k, c = [547, 560];
  const level = (names, z, i, thick = 9) => k.plate(names, c, { thick, layers: 5, bend: names[0] === 'L1' || names[0] === 'L2' ? 1 : 0, pose: (g, o, t, kick) => { g.position.z = (z + (names[0] === 'L1' ? 0 : 0.0016 * Math.sin(t * 1.6 - i * 0.7))) * o + kick * 0.012 * (i / 4); } });
  const levels = [level(['L1'], 0.004, 0), level(['G1'], 0.012, 1), level(['L2'], 0.02, 2), level(['G2'], 0.028, 3), level(['T', 'AR'], 0.036, 4, 12)];
  // the line, carried on round the back of the arm until it meets itself
  const N = 90, pts = Array.from({ length: N + 1 }, (_, i) => { const f = i / N, a = -Math.PI / 2 * 0.98 - f * Math.PI * 1.02; return around(612 + (526 - 612) * smooth(0, 1, f), a, 0.001).clone(); });
  const loopM = tinted(byName.L1), loop = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 7.5 * U, 8), loopM); loop.visible = false; group.add(loop); const all = loop.geometry.index.count; let loopT = -1;
  // rings of light that run along the arm
  const rings = [0, 1, 2, 3].map((i) => { const m = toon(), p = Array.from({ length: 48 }, (_, j) => around(500, j / 48 * Math.PI * 2, 0.004).clone()); const o = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, true), 96, 0.0011, 6, true), m); o.visible = false; group.add(o); return { o, m, i }; });
  // the pyramid: solid heart, bright edges
  const pyr = new THREE.Group(), heart = tinted(byName.T), edge = tinted(byName.L2), R = 0.0165, HH = 0.027; pyr.visible = false; group.add(pyr);
  { const g = new THREE.ConeGeometry(R * 0.8, HH * 0.8, 4, 1).toNonIndexed(); g.computeVertexNormals(); pyr.add(mesh(g, heart));
    const v = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, z]) => V(x * R, -HH / 2, z * R)), top = V(0, HH / 2, 0), bar = (a, b) => { const l = a.distanceTo(b), m = mesh(new THREE.CylinderGeometry(0.0008, 0.0008, l, 8), edge); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); pyr.add(m); };
    v.forEach((a, i) => { bar(a, v[(i + 1) % 4]); bar(a, top); const s = mesh(new THREE.SphereGeometry(0.0013, 10, 8), edge); s.position.copy(a); pyr.add(s); }); const s = mesh(new THREE.SphereGeometry(0.0015, 10, 8), edge); s.position.copy(top); pyr.add(s); }
  const orb = mesh(new THREE.SphereGeometry(0.0042, 20, 14), tinted(byName.DOT)); orb.visible = false; group.add(orb);
  let pyrAt = -1, orbAt = -1, ps = 0, os = 0, spin = 0, ringAt = -1, trail = 0; const top = k.surf(547, 470).p, dot = k.surf(byName.DOT.c[0], byName.DOT.c[1]).p, tmp = V(0, 0, 0);
  return {
    mid: [547, 560], hint: ['Tap a line or a triangle', 'Tap the triangle'],
    begin() {
      k.spread(20, 620, 0, 1.3); k.later(0.9, () => { loopT = k.now; k.emit('wave'); });
      levels.forEach((L, i) => k.later(1.5 + i * 0.24, () => { if (!k.alive) return; k.setOpen(L, 1, 1.1); k.emit('bloom', 'BEADC'[i]); }));
      k.later(2.9, () => { pyrAt = k.now; k.emit('mandala'); k.burst(547, 480, 26, k.looks[k.look].chip); }); k.later(3.6, () => { orbAt = k.now; k.emit('bird'); }); k.later(4.1, () => { ringAt = k.now; k.wave(); });
    },
    settle() { pyrAt = orbAt = ringAt = loopT = -1; },
    poke() { for (const L of levels) L.kick = 1; spin = 9; ringAt = k.now; k.burst(547, 520, 22, k.looks[k.look].chip); k.emit('bloom', 'G'); },
    update(dt, time) {
      const grow = loopT < 0 ? 0 : smooth(0, 1, clamp((k.now - loopT) / 1.8, 0, 1)); loop.visible = grow > 0.002; loop.geometry.setDrawRange(0, Math.floor(all * grow / 48) * 48);
      ps = pyrAt < 0 ? ps * (1 - Math.min(1, dt * 9)) : backOut(clamp((k.now - pyrAt) / 1.1, 0, 1)); pyr.visible = ps > 0.02; spin += (0.9 - spin) * Math.min(1, dt * 0.9);
      pyr.rotation.y += dt * spin * (k.calm ? 0.4 : 1); pyr.position.set(top.x, top.y + 0.013 + 0.0225 * ps + 0.0018 * Math.sin(time * 1.5), top.z + 0.03 * ps); pyr.rotation.x = 0.14; pyr.scale.setScalar(Math.max(0.001, ps));
      os = orbAt < 0 ? os * (1 - Math.min(1, dt * 9)) : clamp((k.now - orbAt) / 0.8, 0, 1); orb.visible = os > 0.02;
      if (orb.visible) { const a = time * 1.7; tmp.set(pyr.position.x + Math.cos(a) * 0.031, pyr.position.y - 0.004 + Math.sin(a * 2) * 0.004, pyr.position.z + Math.sin(a) * 0.026); orb.position.copy(dot).lerp(tmp, smooth(0, 1, os)); orb.scale.setScalar(0.4 + 0.6 * os); if (k.alive && (trail += dt) > 0.035) { trail = 0; k.spark(orb.position, V(0, -0.002, 0), k.looks[k.look].dot, 0.0017, 0.55); } }
      for (const r of rings) {
        const a = ringAt < 0 ? 9 : k.now - ringAt - r.i * 0.42, loopA = ringAt < 0 ? 9 : a % 6.5, u = loopA / 2.2; r.o.visible = a > 0 && u > 0 && u < 1; if (!r.o.visible) continue;
        const up = r.i % 2 ? 1 : -1; r.o.position.y = up * (u * (H / 2 + 60)) * U; r.o.scale.set(1, 1 + 0.6 * (1 - u), 1); setTint(r.m, k.looks[k.look].chip[r.i % 3]);
      }
    },
  };
}
