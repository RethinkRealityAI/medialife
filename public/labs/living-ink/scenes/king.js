// Crowned skull: the crown floats up set with real gems, fire lights the eyes, the jaw laughs, a ring of gems circles the arm.
import * as THREE from 'three';
import { V } from '../tattoo.js';

export const looks = {
  royal: { label: 'Royal', chip: ['#f2b21d', '#e0245e', '#6a22b8'],
    bone: '#f7ead0', tooth: '#fffdf2', socket: '#34124a', glow: '#ff4a1f', gold: '#f2b21d', gold2: '#ffd75a', gem: '#e0245e', gem2: '#1fb6ff', velvet: '#7a22c8', dark: '#4a2391', drop: '#c81f62', fire: '#ff5a1f' },
  inferno: { label: 'Inferno', chip: ['#ff3d1f', '#ffb01f', '#4a1010'],
    bone: '#ffd9a0', tooth: '#fff1cf', socket: '#5a0d12', glow: '#ffd21f', gold: '#ff7a1a', gold2: '#ffc02e', gem: '#ff2020', gem2: '#ffe45c', velvet: '#b3121f', dark: '#7a1414', drop: '#ff3d1f', fire: '#ff8a1f' },
  toxic: { label: 'Toxic', chip: ['#9be82a', '#17c9b0', '#3b1a78'],
    bone: '#d8f7d0', tooth: '#ffffff', socket: '#1d1450', glow: '#b6ff2e', gold: '#17c9b0', gold2: '#9be82a', gem: '#ff3fc0', gem2: '#ffe45c', velvet: '#5a2ae0', dark: '#2a2a9a', drop: '#9be82a', fire: '#ff3fc0' },
};

export default function scene(k) {
  const { U, byName, tinted, mesh, around, toon, setTint } = k; let laughAt = -9, laughEvery = 0;
  const laugh = (t) => { const a = k.now - laughAt; return a > 0 && a < 1.5 ? Math.max(0, Math.sin(a * 17)) * Math.min(1, (1.5 - a) * 2) : Math.max(0, Math.sin(t * 1.7)) * 0.16; };
  const skull = k.plate('S', [430, 900], { thick: 9, pose: (g, o, t, kick) => { g.position.z = 0.009 * o + kick * 0.006; g.rotation.set(-0.05 * o * laugh(t) * 2, Math.sin(t * 0.8) * 0.07 * o, 0); } });
  const jaw = k.plate('J', [430, 1060], { thick: 9, pose: (g, o, t) => { const l = laugh(t) * o; g.position.set(0, -0.0085 * l, 0.007 * o); g.rotation.set(0.16 * l, Math.sin(t * 0.8) * 0.07 * o, 0); } });
  const crown = k.plate('C', [430, 600], { thick: 13, layers: 6, pose: (g, o, t, kick) => { g.position.set(0, (0.011 + 0.0025 * Math.sin(t * 1.4)) * o + kick * 0.014, 0.02 * o); g.rotation.set(-0.16 * o, Math.sin(t * 0.9) * 0.16 * o, Math.sin(t * 1.1) * 0.05 * o + Math.sin(kick * 12) * 0.12 * kick); } });
  for (const [n, h, to] of [['SL', [240, 420], [165, 215]], ['SR', [610, 390], [690, 40]], ['FL', [825, 1010], [850, 660]], ['MED', [55, 960], [55, 650]]]) k.lift(byName[n], { h, to, kind: 'leaf', sway: 0.12 });
  // gems, cut and set into the crown
  const gem = (r) => { const g = new THREE.OctahedronGeometry(r * U, 0); g.scale(1, 1.35, 0.8); return g; }, stones = [];
  for (const [n, r] of [['GEM', 34], ['GL', 24], ['GR', 24], ['TIPL', 26], ['TIPR', 24]]) { const p = byName[n], o = mesh(gem(r), tinted(p)); crown.put(o, p.c[0], p.c[1], 0.0015); stones.push(o); }
  // and a ring of them round the arm
  const ring = Array.from({ length: 14 }, (_, i) => { const m = toon(), o = mesh(gem(26 + (i % 3) * 9), m); o.visible = false; k.group.add(o); return { o, m, s: 0, i }; });
  let ringOn = -1, fuel = 0;
  const eyes = [[295, 868], [615, 865]], p = V(0, 0, 0);
  return {
    mid: [430, 480], hint: ['Tap a tooth, eye or gem', 'Tap the skull or crown'],
    begin() {
      k.spread(420, 380, 0, 2.2);
      k.later(1.6, () => { k.setOpen(crown, 1, 1.1); k.burst(420, 420, 26, ['#ffd75a', '#fff6df']); k.emit('mandala'); });
      k.later(2.2, () => { k.setOpen(skull, 1, 0.9); k.setOpen(jaw, 1, 0.9); });
      k.later(2.4, () => { k.wave(); k.emit('wave'); });
      k.later(2.9, () => { fuel = 1; k.emit('fire'); for (const [x, y] of eyes) k.burst(x, y, 14, [k.looks[k.look].glow, '#ffd23e'], 0.05); });
      for (const L of k.lifts) k.later(2.2 + Math.random(), () => k.alive && k.setOpen(L, 1, 1.3));
      k.later(3.6, () => { laughAt = k.now; k.emit('laugh'); });
      k.later(4.4, () => { ringOn = k.now; k.emit('bloom', 'E'); });
      laughEvery = k.now + 9;
    },
    settle() { fuel = 0; ringOn = -1; },
    poke(g, part) {
      if (g === 'C') { crown.kick = 1; k.burst(420, 420, 18, ['#ffd75a', '#ffffff']); k.emit('bloom', 'B'); return; }
      laughAt = k.now; skull.kick = 1; k.emit('laugh'); if (part) k.burst(part.c[0], part.c[1], 10, [k.colourOf(part), '#ffd23e']);
    },
    update(dt, time) {
      if (k.alive && k.now > laughEvery && laughEvery) { laughEvery = k.now + 7; laughAt = k.now; k.emit('laugh'); }
      if (fuel && k.alive) for (const [x, y] of eyes) { const big = k.now - laughAt < 1.6 ? 2 : 1, n = (k.calm ? 14 : 34) * big * dt; for (let i = Math.floor(n + Math.random()); i > 0; i--) {
        p.copy(skull.point(x + (Math.random() - 0.5) * 95, y + (Math.random() - 0.3) * 40, 0.002)); k.spark(p, V((Math.random() - 0.5) * 0.012, 0.012 + Math.random() * 0.016, 0.02 + Math.random() * 0.02), [k.looks[k.look].glow, '#ffd23e', '#fff3c4'][Math.random() * 3 | 0], 0.0011 + Math.random() * 0.0019, 0.45 + Math.random() * 0.45, 0.07); } }
      stones.forEach((s, i) => { s.rotation.y = time * 1.2 + i; });
      for (const r of ring) {
        const on = ringOn >= 0 && k.alive && k.now > ringOn + r.i * 0.07; r.s += ((on ? 1 : 0) - r.s) * Math.min(1, dt * 5); r.o.visible = r.s > 0.02; if (!r.o.visible) continue;
        const a = time * 0.55 + r.i / 14 * Math.PI * 2; around(560 + Math.sin(a * 2 + 0.6) * 70, a, 0.02, r.o.position); r.o.rotation.set(0, time * 1.6 + r.i, 0.2); r.o.scale.setScalar(r.s); setTint(r.m, k.looks[k.look][['gem', 'gem2', 'gold2'][r.i % 3]]);
      }
    },
  };
}
