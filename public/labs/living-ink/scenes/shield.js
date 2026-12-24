// The shield and its four guardians: the shield steps forward, the wings beat, the dragon breathes fire, the bull snorts, the northern lights come out.
import * as THREE from 'three';
import { V } from '../tattoo.js';

export const looks = {
  saga: { label: 'Saga', chip: ['#1c4fb8', '#e0302a', '#ffd75a'],
    ground: '#3f6a5e', field: '#1c4fb8', white: '#ffffff', red: '#e0302a', frame: '#ffc93e', EWING: '#e9eef2', EAG: '#8a5a34', EBODY: '#b98652', DWING: '#e0523a', DSPK: '#ffb01f', DBODY: '#a82a2a', DARM: '#c93a2f', DRAG: '#c93a2f', horn: '#fff0cf', BULL: '#c98a5a', BNECK: '#9a6238', robe: '#2f7f8a', robe2: '#e8d8b8', belt: '#8a4a1f', skin: '#f0bf98', hair: '#f2efe6', spear: '#c9d6dc' },
  volcano: { label: 'Volcano', chip: ['#ff5a1f', '#ffc02e', '#4a1420'],
    ground: '#6a1f1f', field: '#7a1430', white: '#ffe9c4', red: '#ff5a1f', frame: '#ffc02e', EWING: '#ffb36b', EAG: '#b3401f', EBODY: '#e0702a', DWING: '#ff7a1a', DSPK: '#ffe45c', DBODY: '#8a1220', DARM: '#c8241f', DRAG: '#c8241f', horn: '#ffe0a8', BULL: '#a8402f', BNECK: '#7a241f', robe: '#c8502a', robe2: '#ffc98a', belt: '#4a1420', skin: '#ffc9a0', hair: '#fff0d4', spear: '#ffc02e' },
  lights: { label: 'Aurora', chip: ['#35f0a0', '#3a6bff', '#c95bff'],
    ground: '#1f2f78', field: '#2a3fc0', white: '#eafcff', red: '#ff4fa8', frame: '#9ff0ff', EWING: '#d8f0ff', EAG: '#4a6be0', EBODY: '#7a96ff', DWING: '#2fd08a', DSPK: '#b6ff8a', DBODY: '#1f8a78', DARM: '#25b894', DRAG: '#25b894', horn: '#ffffff', BULL: '#8f6bff', BNECK: '#6a48d8', robe: '#5a3ac8', robe2: '#c4b4ff', belt: '#35f0a0', skin: '#e0d4ff', hair: '#ffffff', spear: '#9ff0ff' },
};

export default function scene(k) {
  const { byName, group, around, looks: L } = k; let fireAt = -9, snortAt = -9, stampAt = -9, next = 0;
  const pulse = (at, s) => { const a = k.now - at; return a > 0 && a < s ? Math.sin(a / s * Math.PI) : 0; };
  const shield = k.plate('S', [690, 890], { thick: 26, layers: 6, pose: (g, o, t, kick) => { g.position.z = 0.017 * o + kick * 0.012; g.rotation.set(-0.05 * o + Math.sin(kick * 10) * kick * 0.12, Math.sin(t * 0.8) * 0.13 * o, 0); } });
  const eagle = k.plate(['EAG', 'EBODY'], [440, 640], { thick: 14, pose: (g, o, t, kick) => { g.position.z = 0.009 * o; g.position.y = 0.003 * kick; g.rotation.set(0, 0, 0.05 * Math.sin(t * 1.7) * o - 0.22 * Math.sin(kick * 9) * kick); } });
  const dragon = k.plate(['DRAG', 'DARM', 'DBODY', 'DSPK'], [820, 600], { thick: 16, pose: (g, o, t) => { const f = pulse(fireAt, 1.5); g.position.z = (0.012 + 0.005 * f) * o; g.rotation.set(0, 0, (0.045 * Math.sin(t * 1.3) - 0.1 * f) * o); } });
  const man = k.plate('M', [1090, 1080], { thick: 16, pose: (g, o, t) => { const a = k.now - stampAt, s = a > 0 && a < 0.9 ? Math.abs(Math.sin(a / 0.45 * Math.PI)) : 0; g.position.set(0, 0.006 * s * o, 0.011 * o); g.rotation.z = 0.02 * Math.sin(t * 1.2) * o; } });
  const bull = k.plate('B', [360, 1050], { thick: 16, pose: (g, o, t) => { const s = pulse(snortAt, 0.8); g.position.z = (0.01 + 0.004 * s) * o; g.rotation.z = (0.035 * Math.sin(t * 1.1) - 0.1 * Math.sin(s * 5)) * o; } });
  k.lift(byName.EWING, { h: [575, 590], to: [575, 100], kind: 'wing', sway: 0.3, speed: 2.4 }); k.lift(byName.DWING, { h: [735, 600], to: [745, 100], kind: 'wing', sway: 0.24, speed: 1.9 });
  // three flat ribbons of light over the arm
  const time = { value: 0 }, ribbons = [0, 1, 2].map((i) => {
    const N = 90, pos = [], v = [], idx = [], p = V(0, 0, 0); for (let j = 0; j <= N; j++) { const a = (j / N - 0.5) * 4.2; for (const e of [0, 1]) { around(20 + i * 46, a, 0.02 + i * 0.011, p); pos.push(p.x, p.y, p.z); v.push(j / N, e); } if (j < N) { const q = j * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(v, 2)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uT: time, uC: { value: new THREE.Color() }, uS: { value: 0 }, uI: { value: i * 2.1 } },
      vertexShader: `uniform float uT, uS, uI; varying vec2 v; void main(){ v = uv; vec3 p = position; float w = sin(uv.x * 14. + uT * 1.3 + uI) + .6 * sin(uv.x * 25. - uT * 1.9 + uI); p.xz *= 1. + .07 * w * uS; p.y += .004 * w + uv.y * (.02 + .009 * sin(uv.x * 9. - uT + uI)) * uS; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: 'uniform vec3 uC; uniform float uS; varying vec2 v; void main(){ float in_ = step(abs(v.x - .5), .5 * uS); if (in_ < .5) discard; gl_FragColor = vec4(mix(uC, vec3(1.), v.y < .14 ? .55 : 0.), (v.y > .62 ? .34 : .72)); }' });
    const o = new THREE.Mesh(g, m); o.visible = false; o.renderOrder = 4; o.frustumCulled = false; group.add(o); return { o, m };
  });
  let lightsOn = 0, ls = 0; const v = V(0, 0, 0), out = V(0, 0, 0);
  const roar = () => { fireAt = k.now; k.emit('fire'); }, snort = () => { snortAt = k.now; k.emit('laugh'); }, stamp = () => { stampAt = k.now; k.later(0.45, () => k.burst(1175, 1060, 14, ['#fff6df', L[k.look].chip[2]])); k.emit('bloom', 'I'); };
  return {
    mid: [690, 880], hint: ['Tap a wing, horn or field', 'Tap a guardian'],
    begin() {
      k.spread(690, 880, 0, 2.4); k.later(1.2, () => { k.setOpen(shield, 1, 1.2); k.emit('mandala'); k.burst(690, 880, 24, ['#fff6df', L[k.look].chip[2]]); }); k.later(1.7, () => { k.wave(); k.emit('wave'); });
      [[eagle, 2.1, 'B'], [bull, 2.4, 'E'], [dragon, 2.7, 'A'], [man, 3, 'D']].forEach(([P, t, n]) => k.later(t, () => { if (!k.alive) return; k.setOpen(P, 1, 1); k.emit('bloom', n); }));
      k.later(2.3, () => k.alive && k.setOpen(byName.EWING.lift, 1, 1.3)); k.later(2.8, () => k.alive && k.setOpen(byName.DWING.lift, 1, 1.3));
      k.later(3.9, roar); k.later(4.3, () => { lightsOn = 1; }); k.later(5.4, stamp); k.later(6, snort); next = k.now + 9.5;
    },
    settle() { lightsOn = 0; fireAt = -9; },
    poke(g) { if (g === 'D') roar(); else if (g === 'B') snort(); else if (g === 'M') stamp(); else if (g === 'E') { eagle.kick = 1; k.emit('bird'); } else { shield.kick = 1; k.burst(690, 880, 18, ['#ffffff', L[k.look].chip[2]]); k.emit('bloom', 'G'); } },
    update(dt, t) {
      time.value = t; if (k.alive && next && k.now > next) { next = k.now + 6; [roar, snort, stamp][Math.random() * 3 | 0](); }
      const fa = k.now - fireAt; if (k.alive && fa > 0.35 && fa < 1.6) { const n = (k.calm ? 50 : 130) * dt; v.copy(dragon.point(1132, 480, 0.003)); out.set(1, -0.12, 0).applyQuaternion(dragon.frame.quaternion);
        for (let i = Math.floor(n + Math.random()); i > 0; i--) { const s = 0.05 + Math.random() * 0.045; k.spark(v, V(out.x * s + (Math.random() - 0.5) * 0.014, out.y * s + (Math.random() - 0.5) * 0.016, out.z * s + Math.random() * 0.02), ['#ff4a1f', '#ff8a1f', '#ffd23e', '#fff3c4'][Math.random() * 4 | 0], 0.0014 + Math.random() * 0.0028, 0.4 + Math.random() * 0.4, 0.05); } }
      const sa = k.now - snortAt; if (k.alive && sa > 0.15 && sa < 0.5) { v.copy(bull.point(248, 1010, 0.004)); for (let i = 0; i < 2; i++) k.spark(v, V(-0.02 - Math.random() * 0.025, -0.008 + Math.random() * 0.01, 0.02 + Math.random() * 0.02), '#f4f8fa', 0.0014 + Math.random() * 0.002, 0.8, 0.012); }
      ls += (lightsOn - ls) * Math.min(1, dt * (lightsOn ? 1.6 : 8)); ribbons.forEach((r, i) => { r.o.visible = ls > 0.02; r.m.uniforms.uS.value = ls; r.m.uniforms.uC.value.setRGB(...hex3(L[k.look === 'saga' ? 'lights' : k.look].chip[i])); });
    },
  };
}
const hex3 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
