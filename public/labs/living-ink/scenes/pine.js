// Pineapple skull: leaves fan out, the scales pop up in 3D, the jaw chatters, sunglasses drop on, a hummingbird visits.
import * as THREE from 'three';

import { makeBird, makeButterflies } from './critters.js';

export const looks = {
  tropical: { label: 'Tropical', chip: ['#ffb01f', '#2fae5a', '#f5265e'],
    leaf: '#2fae5a', leaf2: '#8fd14b', ground: '#d9691a', scale: '#ffc02e', bone: '#fff3dc', socket: '#173b5c', glow: '#1fd0c4', tooth: '#ffffff', EYEL: '#f5265e', EYER: '#f5265e', NOSE: '#7a2350', CHL: '#ff8a5c', CHR: '#ff8a5c' },
  neon: { label: 'Neon', chip: ['#ff3fc0', '#24d8ff', '#ffe45c'],
    leaf: '#24d8ff', leaf2: '#7a4bf0', ground: '#b01f9a', scale: '#ff5fc8', bone: '#e6e4ff', socket: '#2a1a78', glow: '#ffe45c', tooth: '#ffffff', NOSE: '#5a22b8', CHL: '#ff9ae0', CHR: '#ff9ae0' },
  sorbet: { label: 'Sorbet', chip: ['#ff8a8a', '#ffe08a', '#6fd0ff'],
    leaf: '#4fbfa0', leaf2: '#a8dc9a', ground: '#f0625c', scale: '#ffd76a', bone: '#fff0ea', socket: '#a83a6a', glow: '#ffd0e0', tooth: '#ffffff', NOSE: '#8a2f5e', CHL: '#ffb0a0', CHR: '#ffb0a0' },
};

const HINGE = { P1: [405, 262], P2: [372, 250], P3: [380, 285], P4: [425, 292], P10: [462, 382], P5: [448, 380], P11: [440, 472], P6: [428, 478], P12: [425, 562], P7: [420, 562], P8: [380, 655], P9: [370, 702] };

export default function scene(k) {
  const { U, byName, parts, tinted, mesh, extrude, frame, mat, toon, setTint } = k; let chatAt = -9;
  const chat = (t) => { const a = k.now - chatAt; return a > 0 && a < 1.3 ? Math.max(0, Math.sin(a * 26)) * Math.min(1, (1.3 - a) * 3) : Math.max(0, Math.sin(t * 2.1)) * 0.12; };
  for (const [n, h] of Object.entries(HINGE)) k.lift(byName[n], { h, kind: 'leaf', sway: 0.08 });
  const skull = k.plate('S', [480, 1250], { thick: 9, pose: (g, o, t, kick) => { g.position.z = 0.008 * o; g.rotation.set(kick * Math.sin(kick * 14) * 0.12, Math.sin(t * 0.9) * 0.08 * o, Math.sin(t * 1.8) * 0.02 * o); } });
  const jaw = k.plate('J', [465, 1500], { thick: 9, pose: (g, o, t) => { const l = chat(t) * o; g.position.set(0, -0.0065 * l, 0.0065 * o); g.rotation.set(0.14 * l, Math.sin(t * 0.9) * 0.08 * o, 0); } });
  // every scale of the pineapple becomes a stud with a little thorn
  const studs = parts.filter((p) => p.kind === 'scale').map((p) => {
    const f = frame(p.c[0], p.c[1]), g = new THREE.Group(), m = tinted(p), rx = (p.box[2] - p.box[0]) / 2 * U, ry = (p.box[3] - p.box[1]) / 2 * U; f.add(g); g.visible = false;
    const dome = new THREE.CylinderGeometry(0.42, 1, 0.55, 6, 1); dome.rotateX(Math.PI / 2); dome.rotateZ(Math.PI / 6); const d = mesh(dome, m); d.scale.set(rx * 1.02, ry * 1.02, 0.0055); d.position.z = 0.0014; g.add(d);
    const th = new THREE.ConeGeometry(0.26, 1, 6); th.rotateX(Math.PI / 2 - 0.5); const c = mesh(th, m, [0.72, 0.6, 0.45]); c.scale.set(rx, rx, 0.0045); c.position.z = 0.0042; g.add(c);
    return { g, s: 0, to: 0, t0: 0, p, v: 0 };
  });
  // the shades
  const glasses = frame(490, 1180), shades = new THREE.Group(), frameM = toon(); glasses.add(shades); shades.visible = false; let shadesAt = -1, gs = 0;
  { const lens = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w * 0.5, h * 0.5); s.lineTo(w * 0.5, h * 0.5); s.quadraticCurveTo(w * 0.56, -h * 0.15, w * 0.2, -h * 0.5); s.quadraticCurveTo(0, -h * 0.58, -w * 0.24, -h * 0.48); s.quadraticCurveTo(-w * 0.56, -h * 0.1, -w * 0.5, h * 0.5); return s; };
    for (const [x, w] of [[-150, 270], [150, 285]]) {
      const f = mesh(extrude(lens(w * U, 200 * U), 0.0022, 0.0009), frameM); f.position.set(x * U, 0, 0); shades.add(f);
      const l = mesh(extrude(lens(w * 0.84 * U, 158 * U), 0.0012, 0), mat, '#14252c'); l.position.set(x * U, 4 * U, 0.0026); shades.add(l);
      for (const [dx, ww] of [[-46, 24], [-10, 10]]) { const s = new THREE.Shape(); s.moveTo((dx + 26) * U, 62 * U); s.lineTo((dx + 26 + ww) * U, 62 * U); s.lineTo((dx - 22 + ww) * U, -52 * U); s.lineTo((dx - 22) * U, -52 * U); const q = mesh(new THREE.ShapeGeometry(s), mat, '#e9fbff'); q.position.set(x * U, 0, 0.0043); shades.add(q); } }
    const bridge = mesh(new THREE.CapsuleGeometry(12 * U, 40 * U, 4, 8).rotateZ(Math.PI / 2), frameM); bridge.position.set(0, 62 * U, 0.001); shades.add(bridge);
    for (const s of [-1, 1]) { const arm = mesh(new THREE.BoxGeometry(0.0022, 0.003, 0.034), frameM); arm.position.set(s * 292 * U, 70 * U, -0.016); arm.rotation.y = s * 0.1; shades.add(arm); } }
  const flies = makeButterflies(k, [0.07, 0.02, -0.07]), bird = makeBird(k, [[402, 170, 0.75, 0.45], [310, 840, -0.85, 0.35], [700, 480, 0.6, 0.3], [650, 770, 0.8, 0.2]]);
  return {
    mid: [470, 860], hint: ['Tap a leaf or scale', 'Tap the skull or pineapple'],
    begin() {
      const wait = k.spread(470, 860, 0, 2);
      for (const s of studs) k.later(1.1 + wait(s.p.c[0], s.p.c[1]), () => { s.to = 1; s.v = 0; });
      k.later(1.5, () => k.emit('mandala')); k.later(1.9, () => { k.wave(); k.emit('wave'); });
      Object.keys(HINGE).reverse().forEach((n, i) => k.later(1.9 + i * 0.11, () => { if (!k.alive) return; k.setOpen(byName[n].lift, 1, 1.3); if (i % 3 === 0) k.emit('bloom', 'BEADCGHI'[i / 3 | 0]); }));
      k.later(2.6, () => { k.setOpen(skull, 1, 0.9); k.setOpen(jaw, 1, 0.9); });
      k.later(3.6, () => { shadesAt = k.now; }); k.later(4.25, () => { skull.kick = 1; chatAt = k.now; k.emit('laugh'); k.burst(490, 1180, 20, ['#ffffff', k.looks[k.look].chip[0]]); });
      k.later(5.2, () => { flies.fly(); k.emit('butterflies'); }); k.later(5.8, () => { bird.fly(); k.emit('bird'); });
    },
    settle() { for (const s of studs) s.to = 0; shadesAt = -1; flies.leave(); bird.leave(); },
    poke(g, part) {
      if (g === 'L' && part.lift) { part.lift.open = 0.2; k.setOpen(part.lift, 1, 1.1); k.emit('bloom', 'G'); }
      else if (g === 'P') { for (const s of studs) { const d = Math.hypot(s.p.c[0] - part.c[0], s.p.c[1] - part.c[1]); k.later(d / 900, () => { s.v = 9; }); } k.burst(part.c[0], part.c[1], 16, ['#ffd75a', '#ffffff']); k.emit('bloom', 'A'); }
      else { chatAt = k.now; skull.kick = 1; k.emit('laugh'); }
    },
    update(dt, time) {
      for (const s of studs) { s.v += ((s.to - s.s) * 190 - s.v * 15) * dt; s.s = Math.max(0, s.s + s.v * dt); if (!k.alive) { s.s *= 1 - Math.min(1, dt * 9); s.v = 0; } s.g.visible = s.s > 0.02; s.g.scale.setScalar(Math.max(0.001, s.s)); }
      setTint(frameM, k.looks[k.look].chip[2]);
      gs += ((shadesAt >= 0 ? 1 : 0) - gs) * Math.min(1, dt * 10); shades.visible = gs > 0.02;
      if (shades.visible) { const a = shadesAt < 0 ? 1 : Math.min(1, (k.now - shadesAt) / 0.65), fall = 1 - a * a, bump = a >= 1 ? Math.max(0, 1 - (k.now - shadesAt - 0.65) * 2.2) : 0; skull.inner.updateMatrix(); shades.position.set(Math.sin(time * 0.9) * 0.0012, 0.085 * fall + Math.abs(Math.sin(bump * 7)) * 0.004 * bump, 0.0155 + 0.03 * fall); shades.rotation.set(0.05 - fall * 1.4, skull.inner.rotation.y, 0.04 * Math.sin(time * 1.1) + fall * 0.5); shades.scale.setScalar(gs); }
      flies.update(dt, time); bird.update(dt, time);
    },
  };
}
