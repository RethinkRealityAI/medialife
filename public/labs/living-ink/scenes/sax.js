// Saxophone: the sax swings off the arm, its keys turn like gears, notes spiral out of the bell and the skull nods along.
import * as THREE from 'three';
import { V } from '../tattoo.js';

export const looks = {
  brass: { label: 'Brass', chip: ['#ffb51f', '#e0302a', '#14606e'],
    brass: '#ffb51f', brass2: '#ffd75a', brass3: '#f09a14', gear: '#fff0b8', ground: '#123f4c', red: '#e0302a', red2: '#f0523a', orange: '#ff8a1f', blue: '#1c5fd6', wheat: '#ffd75a', bone: '#fff0d4', socket: '#4a1230', berry: '#8a1f6a' },
  bluenote: { label: 'Blue note', chip: ['#35c9f0', '#7a4bf0', '#ffd75a'],
    brass: '#35c9f0', brass2: '#b4f0ff', brass3: '#1f9ae0', gear: '#ffd75a', ground: '#141f5e', red: '#7a4bf0', red2: '#a37bff', orange: '#ff5fc8', blue: '#1c5fd6', wheat: '#b4f0ff', bone: '#e6f4ff', socket: '#2a1a78', berry: '#ff5fc8' },
  velvet: { label: 'Velvet', chip: ['#ff5f8a', '#ffd0a0', '#5a1f4a'],
    brass: '#ff9a6b', brass2: '#ffd0a0', brass3: '#ff7a6a', gear: '#fff3dc', ground: '#4a1440', red: '#c81f5a', red2: '#ff5f8a', orange: '#ffb36b', blue: '#8f3f8a', wheat: '#ffd0a0', bone: '#ffeee6', socket: '#5a1f4a', berry: '#7a2fb0' },
};

export default function scene(k) {
  const { U, byName, parts, tinted, mesh, extrude, around, toon, setTint, group } = k; let playAt = -9, next = 0;
  const beat = () => (k.now - playAt < 4 ? Math.abs(Math.sin((k.now - playAt) * Math.PI / 0.36)) : 0);
  const sax = k.plate('X', [470, 800], { thick: 20, layers: 6, pose: (g, o, t, kick) => { const s = k.now - playAt < 4 ? 1 : 0.35; g.position.set(0, 0.002 * Math.sin(t * 2.2) * o, (0.02 + 0.004 * beat()) * o + kick * 0.008); g.rotation.set(-0.03 * o, Math.sin(t * 1.1) * 0.2 * o, Math.sin(t * 2.2) * 0.045 * s * o); } });
  const face = k.plate('K', [690, 800], { thick: 12, pose: (g, o, t, kick) => { g.position.z = (0.009 + 0.003 * beat()) * o + kick * 0.008; g.rotation.set(0.12 * beat() * o, 0, 0.06 * Math.sin(t * 2.2) * o); } });
  for (const [n, h, to] of [['W1', [280, 865], [215, 715]], ['W2', [332, 780], [315, 632]]]) k.lift(byName[n], { h, to, kind: 'leaf', sway: 0.12 });
  // keys that turn
  const cog = (r, teeth, d) => { const s = new THREE.Shape(), n = teeth * 4; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, q = r * (i % 4 < 2 ? 1 : 0.8); i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(q, 0); } const h = new THREE.Path(); h.absarc(0, 0, r * 0.3, 0, Math.PI * 2); s.holes.push(h); return extrude(s, d, r * 0.05); };
  const gears = parts.filter((p) => p.kind === 'gear').map((p, i) => { const r = Math.min(p.box[2] - p.box[0], p.box[3] - p.box[1]) / 2 * U * 1.06, o = new THREE.Group(), m = tinted(p); o.add(mesh(cog(r, i % 2 ? 9 : 12, 0.0016), m)); const hub = mesh(new THREE.SphereGeometry(r * 0.36, 14, 10), m, [0.8, 0.66, 0.5]); hub.position.z = 0.0014; o.add(hub); sax.put(o, p.c[0], p.c[1], 0.0006); return o; });
  // the berry, ripe
  const berry = [], bm = tinted(byName.BER); { const p = byName.BER, n = 34, g = new THREE.SphereGeometry(22 * U, 12, 9); for (let i = 0; i < n; i++) { const q = Math.sqrt((i + 0.5) / n), a = i * 2.39996, f = k.frame(p.c[0] + Math.cos(a) * q * 84, p.c[1] + Math.sin(a) * q * 112), o = mesh(g.clone(), bm); o.position.z = 16 * U * (1 - q * q); o.visible = false; f.add(o); berry.push({ o, i, s: 0 }); } }
  // notes
  const note = (two) => { const g = new THREE.Group(), m = toon(), r = 0.0031; const head = (x, y) => { const h = mesh(new THREE.SphereGeometry(r, 14, 10).scale(1.25, 0.9, 0.6).rotateZ(0.35), m); h.position.set(x, y, 0); g.add(h); const st = mesh(new THREE.BoxGeometry(0.0011, 0.013, 0.0014), m); st.position.set(x + r * 1.02, y + 0.0065, 0); g.add(st); };
    head(-0.003, -0.006); if (two) { head(0.0052, -0.0048); const b = mesh(new THREE.BoxGeometry(0.0092, 0.0024, 0.0014), m); b.position.set(0.0044, 0.0076, 0); b.rotation.z = 0.14; g.add(b); } else { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.001, -0.004, 0.0052, -0.0058); s.quadraticCurveTo(0.0048, -0.0026, 0, -0.0034); const f = mesh(extrude(s, 0.0012), m); f.position.set(0.0004, 0.007, -0.0006); g.add(f); } g.visible = false; group.add(g); return { g, m }; };
  const notes = Array.from({ length: 10 }, (_, i) => ({ ...note(i % 2), i, t: -1 })), from = V(0, 0, 0), to = V(0, 0, 0); let puff = 0, ni = 0;
  function play() { playAt = k.now; next = k.now + 11; k.emit('tune'); [0, 0.36, 0.72, 0.9, 1.26, 1.8, 2.16, 2.52].forEach((t) => k.later(t, () => { notes[ni++ % 10].t = 0; })); }
  return {
    mid: [470, 760], hint: ['Tap a key, panel or petal', 'Tap the sax to play'],
    begin() {
      k.spread(470, 700, 0, 2); k.later(1.5, () => { k.setOpen(sax, 1, 1.2); k.emit('mandala'); }); k.later(1.9, () => { k.wave(); k.emit('wave'); }); k.later(2.3, () => k.setOpen(face, 1, 0.9));
      for (const L of k.lifts) k.later(2.2, () => k.alive && k.setOpen(L, 1, 1.2)); k.later(2.4, () => { for (const b of berry) b.to = 1; }); k.later(3.2, play);
    },
    settle() { for (const b of berry) b.to = 0; for (const n of notes) n.t = -1; playAt = -9; },
    poke(g, p) { if (g === 'K') { face.kick = 1; k.emit('laugh'); } else if (g === 'X') { sax.kick = 1; if (k.now - playAt > 1.2) play(); } else { k.emit('bloom', 'E'); } k.burst(p.c[0], p.c[1], 12, [k.colourOf(p), '#fff6df']); },
    update(dt, time) {
      if (k.alive && next && k.now > next) play();
      gears.forEach((g, i) => { g.rotation.z = (i % 2 ? -1 : 1) * time * (k.now - playAt < 4 ? 2.2 : 0.7) * (k.calm ? 0.4 : 1); });
      for (const b of berry) { b.s += ((b.to || 0) - b.s) * Math.min(1, dt * (3 + b.i * 0.12)); b.o.visible = b.s > 0.03; b.o.scale.setScalar(Math.max(0.001, b.s)); }
      from.copy(sax.point(620, 985, 0.006));
      for (const n of notes) {
        if (n.t < 0) { n.g.visible = false; continue; } n.t += dt / 4.2; if (n.t >= 1) { n.t = -1; continue; }
        const u = n.t, a = 0.55 + u * 6.4 + n.i * 0.15; around(960 - u * 1010 + Math.sin(u * 18) * 26, a, 0.016 + 0.014 * Math.sin(u * Math.PI), to); n.g.visible = true; n.g.position.copy(from).lerp(to, Math.min(1, u * 6)); n.g.rotation.set(0, Math.sin(time * 2 + n.i) * 0.5, Math.sin(time * 3 + n.i) * 0.25); n.g.scale.setScalar(Math.min(1, u * 9) * Math.min(1, (1 - u) * 6) * 1.1); setTint(n.m, k.looks[k.look].chip[n.i % 3]);
      }
      if (k.alive && k.now - playAt < 3 && (puff += dt) > 0.09) { puff = 0; k.spark(from, V(0.012 + Math.random() * 0.02, 0.012 + Math.random() * 0.02, 0.02), Math.random() < 0.5 ? '#fff6df' : k.looks[k.look].chip[0], 0.0013, 0.9, 0.01); }
    },
  };
}
