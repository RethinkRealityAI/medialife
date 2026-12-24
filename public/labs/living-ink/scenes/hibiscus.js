// Hibiscus sleeve: the mandala lifts and spins, petals and leaves open off the skin, butterflies and a hummingbird come.
import * as THREE from 'three';
import { V, clamp, smooth, backOut, paintGeo } from '../tattoo.js';
import { makeBird, makeButterflies } from './critters.js';

// ---------------------------------------------------------------- looks ("Bring to life" colours in whatever is still ink)
// keys: a group (A, B, G flowers...), a part name, or a kind. First match wins: name, group, kind.
export const looks = {
  tropical: { label: 'Tropical', chip: ['#f5265e', '#ffb01f', '#0e9c74'],
    A: '#f5265e', B: '#ff7a1a', G: '#ee2f8b', stamen: '#ffd23e', CP: '#fff0c2', DP: '#8fdcff', EP: '#ffc928', HP: '#ffc928', IP: '#8fdcff', core: '#ff9a1f',
    leaf: '#35b85c', L2: '#1fa57f', L7: '#1fa57f', M2: '#1fa57f', L4: '#8fd14b', L8: '#8fd14b', M1: '#5cc24a', fern: '#14a05c', ground: '#0a4c63',
    MR: '#e8245c', MP: '#0b7f8c', MD: '#f0463a', MC: '#ffdf5a', ML: '#ffbf2e' },
  sunset: { label: 'Sunset', chip: ['#ff5a36', '#ffc15e', '#6b2a7a'],
    A: '#ff8a3d', B: '#ffc04a', G: '#ff4f57', stamen: '#fff0b8', CP: '#ff9fb2', DP: '#ffe3a3', EP: '#ff7f93', HP: '#ffe3a3', IP: '#ff9fb2', core: '#c93a4b',
    leaf: '#b8497a', L2: '#8f3f8a', L7: '#8f3f8a', M2: '#8f3f8a', L4: '#ffb36b', L8: '#ffb36b', M1: '#d8566f', fern: '#c2416b', ground: '#43205f',
    MR: '#ffd36b', MP: '#8c2f86', MD: '#ff6b4a', MC: '#fff0b8', ML: '#ff9a4d' },
  midnight: { label: 'Midnight', chip: ['#7d5cff', '#35d6e8', '#10245c'],
    A: '#8f6bff', B: '#35c9f0', G: '#c95bff', stamen: '#e9fbff', CP: '#d8f3ff', DP: '#ff8fdc', EP: '#a9b8ff', HP: '#ff8fdc', IP: '#d8f3ff', core: '#4b6bff',
    leaf: '#25b8a6', L2: '#2f8fd8', L7: '#2f8fd8', M2: '#2f8fd8', L4: '#7be0d0', L8: '#7be0d0', M1: '#1fcab0', fern: '#1fb8c9', ground: '#131f5e',
    MR: '#ff7be0', MP: '#3a3ad0', MD: '#35d6e8', MC: '#ffffff', ML: '#9fd8ff' },
};
// where a part is held when it lifts off the skin, and which way it points (art pixels)
const HINGE = {
  A: { h: [306, 446], kind: 'petal' }, B: { h: [440, 602], kind: 'petal' }, G: { h: [410, 1240], kind: 'petal' },
  CP: { h: [546, 420], kind: 'bloom' }, DP: { h: [628, 482], kind: 'bloom' }, EP: { h: [268, 688], kind: 'bloom' }, HP: { h: [185, 1318], kind: 'bloom' }, IP: { h: [533, 1518], kind: 'bloom' },
  L1: { h: [182, 540], kind: 'leaf' }, L2: { h: [196, 605], kind: 'leaf' }, L6: { h: [616, 636], kind: 'leaf' }, L7: { h: [612, 672], kind: 'leaf' },
  M1: { h: [205, 1470], to: [235, 1600], kind: 'leaf' }, M2: { h: [352, 1492], kind: 'leaf' }, M3: { h: [400, 1455], kind: 'leaf' },
  F1: { h: [320, 322], kind: 'fern' }, F2: { h: [648, 398], kind: 'fern' }, F3: { h: [545, 1604], kind: 'fern' }, F4: { h: [168, 1596], kind: 'fern' },
};
export default function scene(k) {
  const { parts, byName, U, frame, tinted, lifts, setOpen, burst, later, autofill, colourOf, calm, emit } = k;
  for (const p of parts) { const h = HINGE[p.name] || (p.kind === 'petal' && HINGE[p.group]); if (h && p.name !== 'A5' && p.name !== 'B5') k.lift(p, h); }

  // stamens and flower hearts, in 3D
  const sprouts = [];
  function stamen(name, hx, hy, tx, ty, len) {
    const f = frame(hx, hy, tx - hx, ty - hy), L = len * U, part = byName[name], m = tinted(part), inner = new THREE.Group(); f.add(inner);
    const curve = new THREE.CatmullRomCurve3([V(0, 0, 0), V(L * 0.16, 0, L * 0.42), V(L * 0.46, 0, L * 0.72), V(L * 0.86, 0, L * 0.84)]);
    inner.add(new THREE.Mesh(paintGeo(new THREE.TubeGeometry(curve, 20, 0.0008, 7), [1, 1, 1]), m));
    const ball = paintGeo(new THREE.SphereGeometry(0.0011, 8, 6), [1, 1, 1]), hair = paintGeo(new THREE.CylinderGeometry(0.00022, 0.00022, 0.0032, 5), [0.9, 0.9, 0.9]);
    for (let i = 0; i < 16; i++) { const k = 0.6 + 0.4 * i / 15, c = curve.getPoint(k), a = i * 2.4, d = V(0.1, Math.cos(a), Math.sin(a)).normalize(); const h = new THREE.Mesh(hair, m); h.position.copy(c).addScaledVector(d, 0.0016); h.quaternion.setFromUnitVectors(V(0, 1, 0), d); inner.add(h); const b = new THREE.Mesh(ball, m); b.position.copy(c).addScaledVector(d, 0.0033); inner.add(b); }
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283, b = new THREE.Mesh(ball, m); b.scale.setScalar(1.15); b.position.copy(curve.getPoint(1)).add(V(0.0014, Math.cos(a) * 0.0018, Math.sin(a) * 0.0018)); inner.add(b); }
    inner.scale.setScalar(0.001); inner.visible = false; sprouts.push({ g: inner, group: name[0], s: 0, seed: hx }); return f;
  }
  const flowers = { A: { x: 306, y: 446 }, B: { x: 440, y: 602 }, G: { x: 410, y: 1240 }, C: { x: 546, y: 420 }, D: { x: 628, y: 482 }, E: { x: 268, y: 688 }, H: { x: 185, y: 1318 }, I: { x: 533, y: 1518 } };
  stamen('AS', 306, 446, 105, 428, 175); stamen('BS', 440, 602, 510, 440, 165); stamen('GS', 410, 1240, 372, 1410, 205);
  for (const [k, r] of [['C', 24], ['D', 22], ['E', 34], ['H', 22], ['I', 32]]) {
    const f = frame(flowers[k].x, flowers[k].y), m = tinted(byName[k + 'C']), inner = new THREE.Group(); f.add(inner);
    const n = 19, ball = paintGeo(new THREE.SphereGeometry(r * U * 0.24, 8, 6), [1, 1, 1]);
    for (let i = 0; i < n; i++) { const q = Math.sqrt((i + 0.5) / n), a = i * 2.39996, b = new THREE.Mesh(ball, m); b.position.set(Math.cos(a) * q * r * U * 0.8, Math.sin(a) * q * r * U * 0.8, r * U * (0.25 + 0.55 * Math.sqrt(1 - q * q))); inner.add(b); }
    inner.scale.setScalar(0.001); inner.visible = false; sprouts.push({ g: inner, group: k, s: 0, seed: r });
  }

  // ---- the mandala, completed: on the arm it is cropped by the band, in the air it is whole
  const mandala = frame(428, 930); mandala.visible = false; const rings = [];
  {
    const petalShape = (r0, r1, w) => { const s = new THREE.Shape(); s.moveTo(r0, 0); s.quadraticCurveTo((r0 + r1) / 2 - (r1 - r0) * 0.05, w, r1, 0); s.quadraticCurveTo((r0 + r1) / 2 - (r1 - r0) * 0.05, -w, r0, 0); return s; };
    const diamond = (r, a) => { const s = new THREE.Shape(); s.moveTo(r - a, 0); s.lineTo(r, a * 0.72); s.lineTo(r + a, 0); s.lineTo(r, -a * 0.72); return s; };
    const ex = (shape, d, bev) => paintGeo(new THREE.ExtrudeGeometry(shape, { depth: d * U, bevelEnabled: true, bevelSize: bev * U, bevelThickness: bev * U, bevelSegments: 2, curveSegments: 10 }), [1, 1, 1]);
    const ring = (z, part, dir) => { const g = new THREE.Group(); mandala.add(g); const m = tinted(byName[part]); rings.push({ g, z, dir }); return (geo, n, off = 0) => { for (let i = 0; i < n; i++) { const o = new THREE.Mesh(geo, m); o.rotation.z = (i + off) / n * Math.PI * 2; g.add(o); } return g; }; };
    ring(9, 'MC', 0)(paintGeo(new THREE.SphereGeometry(40 * U, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.45), [1, 1, 1]), 1);
    const r1 = ring(6, 'MR', 1); r1(ex(petalShape(52 * U, 92 * U, 11 * U), 3, 1.4), 22);
    const r2 = ring(2.5, 'MP', -1); r2(ex(petalShape(106 * U, 232 * U, 27 * U), 4, 2), 18);
    const r3 = ring(0, 'MD', 1); r3(ex(diamond(258 * U, 21 * U), 4, 2), 18, 0.5);
    const lace = ring(1, 'ML', 1); for (const r of [98, 240, 288]) lace(paintGeo(new THREE.TorusGeometry(r * U, 3 * U, 8, 72), [1, 1, 1]), 1);
  }

  const flies = makeButterflies(k, [0.075, -0.03, 0.035, -0.085]);
  const bird = makeBird(k, [['A', 0.6, 0.35], ['G', -0.55, 0.3], ['B', 0.7, 0.1], ['I', 0.5, 0.4]].map(([n, sx, sy]) => [flowers[n].x, flowers[n].y, sx, sy]));

  function bloom(key, delay) {
    later(delay, () => { if (!k.alive) return; for (const L of lifts) if (L.p.group === key) setOpen(L, 1, L.kind === 'bloom' ? 0.9 : 1.25, (L.p.id % 5) * 0.09); const s = sprouts.find((q) => q.group === key); if (s) { s.to = 1; s.t0 = k.now + 0.45; }
      const f = flowers[key]; if (f) { const p = byName[key + 'S'] || byName[key + 'C']; burst(f.x, f.y, key.match(/[ABG]/) ? 14 : 6, [colourOf(p), '#fff6df']); } emit('bloom', key); });
  }
  let lifeT = 0;
  function begin() {
    lifeT = k.now;
    // the mandala wakes first
    autofill(byName.MC, 0, 0.35, 428, 930); autofill(byName.MR, 0.2, 0.5, 428, 930); autofill(byName.ML, 0.4, 1.1, 428, 930); autofill(byName.MP, 0.55, 1.1, 428, 930); autofill(byName.MD, 1.1, 1.0, 428, 930);
    later(1.0, () => { mandala.visible = true; emit('mandala'); });
    later(1.9, () => { k.wave(); emit('wave'); });
    // then colour runs up and down the arm from it
    const T = (y) => 2.0 + Math.abs(y - 930) / 1100 * 2.0;
    for (const p of parts) { if (p.name[0] === 'M' && p.group === 'M') continue; const f = flowers[p.group], h = HINGE[p.name]; const from = f && p.kind !== 'ground' ? [f.x, f.y] : h ? h.h : [p.c[0], p.name === 'K1' ? 760 : 1130]; autofill(p, T(from[1]) - (p.kind === 'ground' ? 0.25 : 0), p.kind === 'ground' ? 1.5 : 1.0, ...from); }
    for (const k of ['B', 'E', 'A', 'D', 'C', 'G', 'H', 'I']) bloom(k, T(flowers[k].y) + 0.75);
    for (const L of lifts) if (L.kind === 'leaf' || L.kind === 'fern') { const y = HINGE[L.p.name].h[1]; later(T(y) + 0.9, () => k.alive && setOpen(L, 1, 1.5)); }
    later(4.6, () => { flies.fly(); emit('butterflies'); });
    later(5.4, () => { bird.fly(); emit('bird'); });
  }
  function settle() { for (const s of sprouts) { s.to = 0; s.t0 = k.now; } flies.leave(); bird.leave(); }
  function poke(key) { const f = flowers[key]; if (!f) return false; for (const L of lifts) if (L.p.group === key && L.to === 1) { L.open = 0.25; setOpen(L, 1, 1.0, (L.p.id % 5) * 0.05); } const p = byName[key + 'S'] || byName[key + 'C']; burst(f.x, f.y, 16, [p.fill || '#ffd23e', '#fff6df']); emit('bloom', key); return true; }
  function update(dt, time) {
    const now = k.now, alive = k.alive;
    for (const s of sprouts) { const to = s.to || 0; if (now >= (s.t0 || 0)) s.s += (to - s.s) * Math.min(1, dt * (to ? 4 : 9)); s.g.visible = s.s > 0.02; s.g.scale.setScalar(Math.max(0.001, s.s)); s.g.rotation.set(Math.sin(time * 1.6 + s.seed) * 0.06, Math.cos(time * 1.3 + s.seed) * 0.06, 0); }
    // mandala: bursts up turning, then hovers low over its own drawing
    if (mandala.visible) {
      const age = now - lifeT - 1.0, up = alive ? backOut(clamp(age / 0.9, 0, 1)) : 0, down = smooth(2.4, 4.2, age);
      mandala.userData.s = (mandala.userData.s || 0) + (up - (mandala.userData.s || 0)) * Math.min(1, dt * 10); const s = mandala.userData.s;
      if (!alive && s < 0.02) { mandala.visible = false; mandala.userData.s = 0; }
      const lift = (0.026 * (1 - down) + 0.005) * s, size = s * (1 - 0.42 * down); mandala.userData.spin = (mandala.userData.spin || 0) + dt * (3.2 * (1 - down) + 0.35) * (calm ? 0.4 : 1);
      for (const r of rings) { r.g.position.z = lift + r.z * 0.001 * s * (1 - 0.5 * down) * (1 + 0.25 * Math.sin(time * 1.3 + r.z)); r.g.rotation.z = r.dir * mandala.userData.spin; r.g.scale.setScalar(Math.max(0.001, size)); }
    }
    flies.update(dt, time); bird.update(dt, time);
  }
  return { mid: [428, 930], hint: ['Tap a petal or leaf', 'Tap a flower'], begin, settle, poke, update };
}
