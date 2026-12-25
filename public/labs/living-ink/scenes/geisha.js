// The geisha sleeve: the portrait wakes up and her garden with it.
// 1 colour spreads from her lips, her hair swells into combed, glossy locks, comb and hairpins settle in and the gold pendants start to swing; 2 she closes
// her eyes, takes a breath, and opens them: from now on she looks at whoever is looking; 3 a big paper parasol opens behind the arm and turns like a halo;
// 4 the moon gate turns into a real window in the arm, with the sun coming up over a small garden; 5 the cherry branch grows on round the back of the arm and
// blossoms, petals drift round it, and paper cranes fly out of the gate.
// Then: she breathes, blinks and follows you, the pendants swing with her, the parasol turns, the cranes keep circling.
// Everything on the drawing is modelled in Blender (scripts/build-living-ink/blender/geisha.py) and bent here to the roundness of the arm.
import * as THREE from 'three';
import { V, clamp, smooth, backOut, hex } from '../tattoo.js';
import { wrapper } from './wrap.js';

export const model = true;
export const looks = {
  sakura: { label: 'Sakura', chip: ['#e3213f', '#ffb3c9', '#2a2140'],
    ground: '#4a2f6b', mist: '#f6b9c4', stone: '#e0bfa4', leaf: '#3c8a58', petal: '#ffa9c4', petal2: '#ffd9e4', moss: '#6aa04e', gate: '#d8283c', sky: '#ffcf8f', maple: '#ff6a2a', hair: '#1e1832', hair2: '#281f45', skin: '#ffe0cf', blush: '#ffc2b6', liner: '#2a1430', white: '#fffaf2',
    iris: '#8a4a22', lip: '#d8122f', lip2: '#f0304a', lining: '#7a3fb0', collar: '#ffe9c9', robe: '#c81f3e', crest: '#ffe1ea', comb: '#c4183a', ribbon: '#ee2238', gold: '#ffc53a', gem: '#ff8fb0', bark: '#7d4a3a',
    pupil: '#1b0c14', pollen: '#ffd23e', pearl: '#fff4e2', jade: '#2fb58a', coral: '#ff4a4a', sky0: '#ffd79a', fuji: '#7f6bb8', snow: '#fff6ee', hill1: '#b06aa0', hill2: '#6d9a5a', wall: '#fff0dc', roof: '#b8263c', lamp: '#ffdf6a', lamp2: '#e8502a', bloom: '#ff9dbb', bloom2: '#ffd3df', bush: '#4c8a50',
    dusk: ['#fff2a8', '#ffc765', '#ff9a5e', '#f56f7a'], sun: '#ff4236', shade: ['#e3213f', '#fff3e4', '#ffc53a', '#8f1230'], paper: ['#fff6ea', '#ff5a5a', '#ffc53a'] },
  moon: { label: 'Moonlight', chip: ['#28c3d6', '#7a5cf0', '#f2f0ff'],
    ground: '#16205c', mist: '#6f8fe8', stone: '#93a4dc', leaf: '#1f8a94', petal: '#c9a4ff', petal2: '#eee2ff', moss: '#2c9c8c', gate: '#2456c8', sky: '#22307e', maple: '#ff7ab8', hair: '#151b54', hair2: '#20297a', skin: '#e4ddfc', blush: '#d7b2ff', liner: '#191347', white: '#ffffff',
    iris: '#1fb8d8', lip: '#c21f86', lip2: '#e84aa8', lining: '#2fc7cf', collar: '#e2e9ff', robe: '#3a35b8', crest: '#a9f0ff', comb: '#5a3fd0', ribbon: '#19b8c9', gold: '#d9e6ff', gem: '#7ff0f0', bark: '#4b4a94',
    pupil: '#0b0a2a', pollen: '#fff3a0', pearl: '#ffffff', jade: '#ff7ad0', coral: '#5af0e0', sky0: '#22307e', fuji: '#4a5cc4', snow: '#e8f0ff', hill1: '#34409c', hill2: '#1f6f8a', wall: '#c9d2ff', roof: '#4a2fb0', lamp: '#fff0a0', lamp2: '#ff9a5a', bloom: '#c79bff', bloom2: '#ecdcff', bush: '#1f7a86',
    dusk: ['#8f9ef8', '#5e6fe0', '#3b49b4', '#27327f'], sun: '#fff6cf', shade: ['#3a4fd8', '#eef0ff', '#5af0e0', '#1b2270'], paper: ['#f4f6ff', '#8ff0f0', '#c79bff'] },
  maple: { label: 'Maple', chip: ['#ff7a1f', '#1f8f8a', '#ffe3b8'],
    ground: '#5a1f34', mist: '#ffc684', stone: '#d8a878', leaf: '#d9822a', petal: '#ffb84a', petal2: '#ffe2a0', moss: '#b8a02e', gate: '#138a86', sky: '#ffe0a0', maple: '#e8321f', hair: '#431729', hair2: '#5c2030', skin: '#ffe2c2', blush: '#ff9f7a', liner: '#3a1020', white: '#fffaf0',
    iris: '#2f8f5a', lip: '#c2301a', lip2: '#e84c26', lining: '#f0a020', collar: '#fff0d0', robe: '#117a7c', crest: '#ffd98a', comb: '#8f2a18', ribbon: '#16a096', gold: '#ffb93a', gem: '#ff7a3a', bark: '#6e3a2a',
    pupil: '#1c0a12', pollen: '#fff0b0', pearl: '#fff2d8', jade: '#e8321f', coral: '#16b0a0', sky0: '#ffe0a0', fuji: '#b0607a', snow: '#fff4e0', hill1: '#e0803a', hill2: '#a8542a', wall: '#fff0d8', roof: '#17706e', lamp: '#ffe27a', lamp2: '#d8401f', bloom: '#ff8a2a', bloom2: '#ffc64a', bush: '#c8641f',
    dusk: ['#fff6c0', '#ffe08a', '#ffc060', '#f79a4a'], sun: '#ff5a2a', shade: ['#ff7a1f', '#fff1d2', '#138a86', '#8f2a18'], paper: ['#fff4dc', '#ff8a3a', '#1fa89c'] },
};

const TAU = Math.PI * 2, LIPS = [278, 1124], SPAN = 1.55, HEAD = [400, 900];
const EYES = [[334, 885, 1, 'WHT1', 'IR1', [339, 868], [62, 0.03, 0.2]], [130, 954, 0.82, 'WHT2', 'IR2', [133, 940], [48, 0.42, 0.27]]];                                                   // iris, its size, the parts it may show in, where the lid hangs, and the height and slope of the eyeball there
const HANG = [[694, 742, 0.72], [728, 740, 0.98], [754, 742, 1.06], [780, 740, 1.06], [804, 738, 1.02], [830, 728, 1.04]];                                 // the six pendants, and their length

export default function scene(k) {
  const { U, W, group, calm, looks: LK, byName } = k, soft = calm ? 0.45 : 1, L = () => LK[k.look], all = [], LIGHT = V(0.35, 0.55, 0.78).normalize(), piece = wrapper(k, all), tmp = V(0, 0, 0), tmp2 = V(0, 0, 0), tmp3 = V(0, 0, 0), M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), S3 = V(1, 1, 1);
  const rgb = (c) => new THREE.Color().setRGB(...hex(c)), set = (c, h) => c.setRGB(...hex(h)), ang = (x) => (x / W - 0.5) * 2 * SPAN;

  // ---- she moves as one: hair, face, comb and pins all turn round the same point in her neck
  const headM = new THREE.Matrix4(), pivot = k.surf(520, 1180).p.clone().setZ(0), tilt = new THREE.Euler(); let nod = 0, wake = 0, wind = 0, bow = 0;
  function moveHead(t, dt) {
    const a = wake * soft; tilt.set(0.012 * Math.sin(t * 1.25) * a + bow * 0.05, 0.03 * Math.sin(t * 0.62) * a, 0.014 * Math.sin(t * 0.62 + 0.7) * a); headM.makeRotationFromEuler(tilt); headM.setPosition(tmp.copy(pivot).applyMatrix4(headM).negate().add(pivot)); headM.elements[14] += 0.0009 * a * (0.5 + 0.5 * Math.sin(t * 1.25));
    const v = Math.cos(t * 0.62 + 0.7) * 0.014 * 0.62 * a; wind = (v - nod) / Math.max(dt, 0.004); nod = v;
  }
  /** pose for a piece that belongs to the head; own() may add to it. F is the piece's frame */
  const headed = (name, at, opts = {}, own) => {
    let F, Fi; const P = piece(name, at, { ...opts, pose: (g, o, t, q) => { if (!F) { F = P.frame.matrix; Fi = F.clone().invert(); } M4.multiplyMatrices(Fi, headM).multiply(F); M4.decompose(g.position, g.quaternion, S3); g.position.multiplyScalar(clamp(o, 0, 1)); g.quaternion.slerp(Q4.identity(), 1 - clamp(o, 0, 1)); if (own) own(g, o, t, q); } }); return P;
  };
  const arc = (h) => (g, o, t, q) => { g.position.z += Math.sin(Math.PI * clamp(o, 0, 1)) * h * U + q * 0.002 * Math.abs(Math.sin(q * 14)); };
  // hair shines in its own colour, and the gold is warm where it is dark
  const tune = (P, a, b) => { for (const m of P.body.children) m.material.fragmentShader = m.material.fragmentShader.replace(a, b); return P; }, warm = (P) => tune(tune(tune(P, 'c * 1.22 + .06', 'c * vec3(1.2, 1.08, 1.) + .02'), 'c * c * .5', 'c * vec3(.66, .47, .42)'), 'c * .6, smoothstep(.02', 'c * vec3(.8, .62, .52), smoothstep(.02');
  /** small things stay bright where they sit deep between others */
  const bright = (P, all) => { for (const m of P.body.children) if (all === true || m.material.uniforms.uPart.value < 0) { const a = m.geometry.attributes.aAO; for (let i = 0; i < a.count; i++) a.setX(i, Math.max(a.getX(i), 0.8)); } };
  const hair = ['HTOP', 'HM', 'HB', 'HF', 'HN', 'HS', 'NAPE'].map((n) => headed('H' + n, HEAD, { parts: [n], ink: 0.55 }));
  for (const P of hair) tune(P, 'lit += vec3(1.) * uFin.x', 'lit += (c * .9 + vec3(.1, .09, .16)) * uFin.x');
  const face = headed('FACE', HEAD, { parts: ['FACE', 'EAR'], ink: 0.75 }), make = headed('MAKE', HEAD, { parts: ['CHEEK', 'SHD1', 'SHD2', 'EYE1', 'EYE2', 'BRO1', 'BRO2'], ink: 0 }), lips = headed('LIPS', HEAD, { parts: ['LIPU', 'LIPL'], ink: 0 }), eyes = headed('EYES', HEAD, { parts: ['WHT1', 'WHT2', 'IR1', 'IR2'], ink: 0 });
  const neck = piece('NECK', [560, 1220], { parts: ['NECK'], ink: 0.8 }), robe = piece('KIM', [260, 1330], { parts: 'K', ink: 0.4, pose: (g, o, t) => { g.position.z = 0.0006 * soft * wake * (1 + Math.sin(t * 1.25 - 0.5)) * clamp(o, 0, 1); } });
  const comb = headed('COMB', HEAD, { parts: ['COMB'], ink: 0.5 }, arc(60)), ribbon = headed('RIB', HEAD, { parts: ['RB1', 'RB2', 'RB3'], ink: 0 }, arc(40)), pins = [['PIN1', ['PIN1', 'TIP1']], ['PIN2', ['PIN2', 'BD1', 'BD2']], ['PIN3', ['PIN3', 'ORN', 'KAN']]].map(([n, parts], i) => headed(n, HEAD, { parts, ink: 0 }, arc(90 + i * 20))); [robe, comb, ribbon, ...pins].forEach(warm); for (const m of face.body.children) m.material.uniforms.uFin.value.set(0.05, 260, 0.16, m.material.uniforms.uFin.value.w);   // porcelain: one small, soft highlight
  [comb, ribbon, ...pins].forEach((P) => bright(P)); bright(robe, true);

  // ---- lids: they shut downwards from their upper edge. shut[i]: 0 = away, 1 = closed
  const shut = [0, 0], shutTo = [0, 0]; const lids = EYES.map(([, , , , , at], i) => headed('LID' + (i + 1), at, { ink: 0 }, (g, o) => { g.scale.set(1, Math.max(0.02, shut[i]), 1); g.visible = shut[i] > 0.04 && o > 0.5; }));
  // a shut eye reads by its lash line: the lower part of the lid is painted in the liner's colour, in a soft downward curve
  const uLash = { value: new THREE.Color() }; lids.forEach((P, i) => { const [xs, ys, r] = [[339, 886, 46], [133, 955, 34]][i]; for (const m of P.body.children) m.material.uniforms.uLash = uLash; tune(P, 'float o = clamp(uOpen', `float ex = (vArt.x - ${xs}.) / ${r}., ey = vArt.y - ${ys}. + 9. * ex * ex; c = mix(c * vec3(.86, .74, .78), uLash, smoothstep(-.8, .8, ey - 3.)); float o = clamp(uOpen`); tune(P, 'uniform float uOpen', 'uniform vec3 uLash; uniform float uOpen'); });
  // ---- her eyes turn to whoever looks: the camera is read while drawing and used on the next frame
  const inv = face.frame.matrix.clone().invert(), gaze = new THREE.Vector2(), look = new THREE.Vector2(), cam = V(0, 0, 0), seen = V(0, 0, 0.4); face.body.children[0].onBeforeRender = (r, s, c) => { group.worldToLocal(seen.copy(cam.setFromMatrixPosition(c.matrixWorld))); };
  const iris = EYES.map(([x, y, size, w, ir, , slope]) => {
    const o = k.prop('IRIS'), h = new THREE.Group(), uOff = { value: new THREE.Vector2(x, y) }, uIn = { value: new THREE.Vector2(byName[w].id, byName[ir].id) }; h.add(o); face.inner.add(h); h.visible = false;
    o.traverse((m) => { if (!m.isMesh) return; const M = m.material = m.material.clone(); M.uniforms.uTint = { value: new THREE.Color() }; M.userData.key = Object.keys({ iris: 0, pupil: 0, white: 0 })[o.children.indexOf(m)]; Object.assign(M.uniforms, { uOff, uIn, uSize: { value: size } }); m.renderOrder = 1;
      M.fragmentShader = 'uniform vec2 uOff, uIn; uniform float uSize;' + M.fragmentShader.replace(/void main\(\)\s*\{/, (a) => a + ' float in0 = idAt(uOff + vArt * uSize); if (in0 > .5 && abs(in0 - uIn.x) > .5 && abs(in0 - uIn.y) > .5) discard;'); });
    return { h, o, x, y, size, uOff, slope };
  });
  function moveEyes(t, dt) {
    const s = k.surf(230, 915); tmp.copy(seen).sub(s.p); const sx = tmp.x * s.n.z - tmp.z * s.n.x, sz = tmp.x * s.n.x + tmp.z * s.n.z, d = Math.max(0.04, sz); look.set(clamp(sx / d * 26 + 5 * Math.sin(Math.floor(t * 0.45) * 2.4), -20, 20), clamp(-tmp.y / d * 9, -4, 4)); gaze.lerp(look, Math.min(1, dt * 8));
    for (const e of iris) { const x = e.x + gaze.x * e.size, y = e.y + gaze.y * e.size, q = k.surf(x, y), [z0, zx, zy] = e.slope, z = z0 + zx * (x - e.x) + zy * (y - e.y); e.h.visible = eyes.open > 0.4; e.uOff.value.set(x, y); e.h.position.copy(q.p).addScaledVector(q.n, z * U * eyes.open).applyMatrix4(inv); tmp.set(q.n.z, 0, -q.n.x).addScaledVector(q.n, zx).normalize(); tmp2.set(0, 1, 0).addScaledVector(q.n, -zy).addScaledVector(tmp, zx * zy).normalize(); e.h.quaternion.setFromRotationMatrix(M4.makeBasis(tmp, tmp2, tmp3.crossVectors(tmp, tmp2)).premultiply(inv)); e.h.scale.set(e.size, e.size, Math.max(0.01, eyes.open) * e.size); for (const m of e.o.children) set(m.material.uniforms.uTint.value, L()[m.material.userData.key]); if (byName.IR1.fill) set(e.o.children[0].material.uniforms.uTint.value, byName.IR1.fill); }
  }

  /** many copies of one modelled thing, one draw call per material. put(i, matrix) places a copy in the tattoo's space */
  const many = (name, n) => { const ms = k.prop(name).children.map((m) => { const M = m.material; M.vertexShader = M.vertexShader.replace('modelViewMatrix * vec4', 'modelViewMatrix * instanceMatrix * vec4').replace('normalMatrix * n', 'normalMatrix * mat3(instanceMatrix) * n'); const I = new THREE.InstancedMesh(m.geometry, M, n); I.frustumCulled = false; I.visible = false; group.add(I); return I; }); return { ms, put: (i, m) => { for (const I of ms) I.setMatrixAt(i, m); }, done(on) { for (const I of ms) { I.visible = on; I.instanceMatrix.needsUpdate = true; } } }; };

  // ---- the pendants: six loose swings, driven by her head, by taps and by a little wind
  const gold = many('DANG', HANG.length + 3); warm({ body: { children: gold.ms } }); bright({ body: { children: gold.ms } });
  const drops = [...HANG, [642, 726, 0.62], [838, 446, 0.66], [866, 446, 0.55]].map(([x, y, len], i) => { const q = k.surf(x, y), at = new THREE.Matrix4().makeBasis(V(q.n.z, 0, -q.n.x), V(0, 1, 0), q.n); at.setPosition(q.p.addScaledVector(q.n, (i < 6 ? 112 : 110) * U)); return { at, len, a: 0, v: 0, b: 0, w: 0, s: 0, to: 0, at0: 9e9 }; });
  const pend = { open: 0 }; for (let i = 1; i <= 6; i++) byName['TS' + i].plate = pend;
  const jingle = (f) => { drops.forEach((d, i) => k.later(i * 0.03, () => { d.v += f * (i % 2 ? 1 : -0.8) * (0.8 + Math.random() * 0.5) * soft; d.w += f * 0.7 * Math.random() * soft; })); k.emit('tick'); };
  function swingAll(t, dt) {
    const now = k.now, g = 95; for (let n = 0; n < 2; n++) { const h = Math.min(dt, 0.05) / 2; drops.forEach((d, i) => { d.v += (-g / d.len * Math.sin(d.a) - d.v * 1.5 - wind * 60 + 4 * soft * wake * Math.sin(t * 1.1 + i * 0.5)) * h; d.a = clamp(d.a + d.v * h, -1.1, 1.1); d.w += (-g / d.len * d.b - d.w * 2.2) * h; d.b = clamp(d.b + d.w * h, -0.1, 0.8); }); }
    drops.forEach((d, i) => { if (now >= d.at0) d.s = clamp(d.s + (d.to > d.s ? dt / 0.5 : -dt / 0.4), 0, 1); const s = Math.max(1e-5, d.to ? backOut(d.s) : smooth(0, 1, d.s)); tilt.set(-Math.max(d.b, 0), 0, d.a); M4.compose(tmp.set(0, 0, 0), Q4.setFromEuler(tilt), S3.set(s, s * d.len, s)).premultiply(d.at).premultiply(headM); gold.put(i, M4); }); gold.done(drops.some((d) => d.s > 0.01)); pend.open = drops[2].s;
  }

  // ---- the garden above her, and the branch
  const tree = piece('TREE', [260, 150], { parts: ['TREE', 'MOSS', 'PATH'], ink: 0.35, pose: (g, o, t) => { g.position.z = 0.0007 * soft * Math.sin(t * 0.9) * clamp(o, 0, 1); } }), leaf = piece('MAPLE', [60, 236], { parts: 'M', ink: 0.8, pose: (g, o, t, q) => { const a = clamp(o, 0, 1); g.rotation.set(0.1 * Math.sin(t * 1.3) * a * soft, 0.12 * Math.sin(t * 1.7) * a * soft + q * 0.3 * Math.sin(q * 15), 0.04 * Math.sin(t * 1.1) * a); } });
  const puff = (at) => (g, o, t, q) => { const s = 1 + 0.02 * soft * Math.sin(t * 1.4 + at) + q * 0.1 * Math.sin(q * 15); g.scale.set(s, s, 1); }, blossoms = [piece('FLT', [290, 90], { parts: ['B1', 'B2', 'B3', 'B4', 'B5', 'B6'], ink: 0, pose: puff(0) }), piece('FLA', [860, 1190], { parts: ['F1', 'F2', 'F3', 'F4', 'F5'], ink: 0, pose: puff(1) }), piece('FLB', [860, 1240], { parts: ['F6', 'F7', 'F8', 'F9', 'F10'], ink: 0, pose: puff(2) })], bark = piece('BRA', [880, 1200], { parts: ['BRA'], ink: 0 }); for (const P of blossoms) bright(P);

  // ---- the moon gate: its two panes open on a garden behind the skin
  const hole = k.hole(['SKY', 'GARD']), gate = piece('GATE', [800, 220], { parts: ['GATE'], ink: 0 }), sky = piece('SKYB', [780, 220], {}), garden = piece('GARDEN', [780, 260], { hug: 0 }); garden.body.scale.set(0.66, 0.66, 1.2); garden.body.position.x = -10 * U; [gate, garden].forEach(warm); [gate, garden].forEach((P) => bright(P)); const uSun = { value: V(690, 380, 0) }, uDusk = { value: [0, 1, 2, 3].map(() => new THREE.Color()) }, uDisc = { value: new THREE.Color() };
  for (const m of sky.body.children) { const M = m.material; M.vertexShader = 'varying vec2 vQ;' + M.vertexShader.replace('vArt = aArt;', `vArt = aArt; vQ = vec2(position.x, -position.y) / ${U.toFixed(9)};`); Object.assign(M.uniforms, { uSun, uDusk, uDisc }); M.fragmentShader = `uniform vec3 uSun, uDusk[4], uDisc; varying vec2 vQ; void main(){ float l = length(vQ - uSun.xy), r = l - 70. * uSun.z, w = fwidth(l) + .01;
      vec3 c = mix(uDusk[0], uDusk[1], smoothstep(-w, w, r - 82.)); c = mix(c, uDusk[2], smoothstep(-w, w, r - 135.)); c = mix(c, uDusk[3], smoothstep(-w, w, r - 200.)); gl_FragColor = vec4(mix(uDisc, c, smoothstep(-w, w, l - 48. - 8. * uSun.z)), 1.); }`; }
  const lampF = k.frame(812, 62), lamp = k.prop('LAMP'); lampF.add(lamp); warm({ body: lamp }); bright({ body: lamp }); lamp.position.z = 30 * U; lampF.visible = false; let lampA = 0, lampV = 0, lampS = 0, open = 0, openTo = 0, sun = 0, burst = 0;

  // ---- the parasol: paper folded over 26 ribs. uO 0 = folded behind the arm, 1 = open
  const RIBS = 26, RINGS = 7, uO = { value: 0 }, uShade = { value: [0, 1, 2, 3].map(() => new THREE.Color()) }, pg = new THREE.BufferGeometry(), pp = [], pi = []; for (let j = 0; j <= RINGS; j++) for (let i = 0; i <= RIBS * 2; i++) { pp.push(j / RINGS, i / RIBS / 2 * TAU, i % 2); if (j < RINGS && i < RIBS * 2) { const a = j * (RIBS * 2 + 1) + i, b = a + 1, c = a + RIBS * 2 + 1; pi.push(a, c, b, b, c, c + 1); } } pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); pg.setIndex(pi);
  const shade = new THREE.Mesh(pg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uO, uShade, uL: { value: LIGHT } },
    vertexShader: `uniform float uO; varying vec2 v; varying vec3 vP; void main(){ v = position.xy; float t = position.x, o = clamp(uO, 0., 1.1), phi = mix(.12, 1.2, o), l = .118 * smoothstep(0., .35, uO) * t, fold = 1. - position.z * mix(.62, .055, clamp(o, 0., 1.)) * smoothstep(0., .25, t), r = l * sin(phi) * fold; r *= 1. - .035 * position.z * step(.99, t);
      vec4 p = modelViewMatrix * vec4(r * cos(position.y), r * sin(position.y), -l * cos(phi) - .004 * position.z * t, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform vec3 uShade[4], uL; varying vec2 v; varying vec3 vP; void main(){ float t = v.x, a = v.y, w = fwidth(t) + .001; vec3 c = uShade[3]; c = mix(c, uShade[2], smoothstep(-w, w, t - .3)); c = mix(c, uShade[0], smoothstep(-w, w, t - .325)); c = mix(c, uShade[1], smoothstep(-w, w, t - .62)); 
        float n = 9., s = (fract(a / 6.28318 * n) - .5) * 6.28318 / n * .735; vec2 q = vec2(s, t - .745); float r = length(q), f = atan(q.x, q.y), e = .052 + .03 * abs(cos(f * 2.5)) - .012 * smoothstep(.93, 1., abs(cos(f * 2.5))), rw = fwidth(r) + .001; c = mix(uShade[0], c, smoothstep(-rw, rw, r - e)); c = mix(uShade[2], c, smoothstep(-rw, rw, r - .018));
        c = mix(c, uShade[0], smoothstep(-w, w, t - .87)); c = mix(c, uShade[2], smoothstep(-w, w, t - .965)); float rib = abs(fract(a / 6.28318 * 26. + .5) - .5) / 26. * 6.28318 * t; c = mix(uShade[3], c, smoothstep(.0045, .0045 + fwidth(rib), rib));
        vec3 N = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(N, vP) > 0.) N = -N; float d = dot(N, uL) * .5 + .5; c *= d > .8 ? 1.03 : d > .62 ? .93 : .78; if (!gl_FrontFacing) c *= .92; gl_FragColor = vec4(c, 1.); }` }));
  const shadeF = new THREE.Group(); shadeF.add(shade); shadeF.position.set(0.004, (700 - 640) * U, -0.05); shadeF.rotation.set(-0.12, 0.05, 0); shade.frustumCulled = false; shadeF.visible = false; group.add(shadeF); let oV = 0, oTo = 0, whirl = 0;

  // ---- the branch grows on, out of the drawing and round the back of the arm
  const N = 90, SIDES = 7, uG = { value: 0 }, uBark = { value: new THREE.Color() };
  const boughs = [[ang(990), TAU + ang(215), 1284, 1262, 0.009, 0.0024, 0], [ang(990), TAU + ang(10), 1100, 930, 0.012, 0.0017, 2]].map(([a0, a1, y0, y1, off, r, seed]) => {
    const path = (t, out) => k.around(y0 + (y1 - y0) * smooth(0, 1, t) + (38 * Math.sin(t * 9 + seed) + 12 * Math.sin(t * 23)) * smooth(0, 0.1, t), a0 + (a1 - a0) * t, 0.001 + off * smooth(0, 0.1, t) + 0.0012 * Math.sin(t * 19 + seed), out);
    const pos = [], nor = [], at = [], idx = [], c = V(0, 0, 0), q = V(0, 0, 0), T = V(0, 0, 0), B = V(0, 0, 0), M = V(0, 0, 0), up = V(0, 1, 0);
    for (let i = 0; i <= N; i++) { const t = i / N; path(t, c); path(Math.min(1, t + 0.006), q); path(Math.max(0, t - 0.006), T); T.subVectors(q, T).normalize(); B.crossVectors(T, up).normalize(); M.crossVectors(B, T); const R = r * (1 - 0.72 * t) * (1 + 0.16 * Math.sin(t * 60)); for (let j = 0; j <= SIDES; j++) { const a = j / SIDES * TAU, x = Math.cos(a), y = Math.sin(a); nor.push(B.x * x + M.x * y, B.y * x + M.y * y, B.z * x + M.z * y); pos.push(c.x, c.y, c.z); at.push(t, R); if (i < N && j < SIDES) { const n = i * (SIDES + 1) + j; idx.push(n, n + 1, n + SIDES + 1, n + 1, n + SIDES + 2, n + SIDES + 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uG, uBark, uL: { value: LIGHT } }, vertexShader: 'attribute vec2 aT; uniform float uG; varying float t; varying vec3 vN, vP; void main(){ t = aT.x; vec4 p = modelViewMatrix * vec4(position + normal * aT.y * smoothstep(0., .12, uG - t), 1.); vP = p.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform float uG; uniform vec3 uBark, uL; varying float t; varying vec3 vN, vP; void main(){ if (t > uG) discard; vec3 n = normalize(vN), v = normalize(-vP); if (dot(n, v) < 0.) n = -n; float d = dot(n, uL) * .5 + .5; gl_FragColor = vec4(uBark * (d > .78 ? 1.25 : d > .5 ? 1. : .66), 1.); }' })); m.visible = false; m.frustumCulled = false; group.add(m);
    const buds = (seed ? [0.3, 0.62, 0.8, 0.9, 0.99] : [0.16, 0.5, 0.74, 0.83, 0.91, 0.99]).map((t, i) => { const o = new THREE.Object3D(), a = a0 + (a1 - a0) * t; path(t, o.position); const n = V(Math.sin(a), 0.35 * Math.sin(i * 2.6 + seed), Math.cos(a)).normalize(); o.position.addScaledVector(n, r * 0.7); o.quaternion.setFromUnitVectors(V(0, 0, 1), n); o.rotateZ(i * 1.3); return { o, t, s: 0.9 + 0.35 * Math.abs(Math.sin(i * 2.1 + seed)) }; });
    return { m, buds };
  }), flowers = many('FLW', boughs[0].buds.length + boughs[1].buds.length); bright({ body: { children: flowers.ms } }); let grow = 0, growTo = 0;

  // ---- petals on the wind and paper cranes: one draw call each
  const paperMat = (extra) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uL: { value: LIGHT }, uC: { value: [0, 1, 2].map(() => new THREE.Color()) }, uTime: { value: 0 } }, vertexShader: `attribute float aSeed; uniform float uTime; uniform vec3 uC[3]; varying vec3 vP, vC; ${extra} void main(){ vec3 q = position; float s = mod(aSeed, 3.); vC = s < .5 ? uC[0] : s < 1.5 ? uC[1] : uC[2]; shape(q); vec4 p = modelViewMatrix * instanceMatrix * vec4(q, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: 'uniform vec3 uL; varying vec3 vP, vC; void main(){ vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(n, vP) > 0.) n = -n; float d = dot(n, uL) * .5 + .5; gl_FragColor = vec4(vC * (d > .8 ? 1.05 : d > .55 ? .92 : .74), 1.); }' });
  const flock = (verts, tris, n, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(verts.flat(), 3)); g.setIndex(tris.flat()); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(n).map((_, i) => i), 1)); const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; m.visible = false; group.add(m); return m; };
  const PN = calm ? 24 : 64, petals = flock([[0, 0, 0], [0.42, 0.5, 0.16], [0.34, 1, 0.2], [0, 0.84, 0.02], [-0.34, 1, 0.2], [-0.42, 0.5, 0.16], [0, 0.5, 0]], [[0, 1, 6], [1, 2, 6], [2, 3, 6], [3, 4, 6], [4, 5, 6], [5, 0, 6]], PN, paperMat('void shape(inout vec3 q){}')), PS = Array.from({ length: PN }, (_, i) => ({ a: i * 2.4, y: (i * 0.618) % 1, r: 0.006 + 0.03 * ((i * 0.381) % 1), w: 0.5 + ((i * 0.27) % 0.6), s: 0.0034 + 0.003 * ((i * 0.733) % 1), e: V(i, i * 2.1, i * 3.7) })); let storm = 0, stormTo = 0, gust = 0;
  const CN = 5, cranes = flock([[0.4, 0, 0], [-0.4, 0, 0], [0, -0.2, 0], [0, 0.14, 0.13], [0, 0.14, -0.13], [1, 0.62, 0], [1.28, 0.44, 0], [0.62, 0.2, 0.045], [-1.1, 0.7, 0], [0.34, 0.1, 0.1], [-0.34, 0.1, 0.1], [-0.3, 0.16, 1.2], [0.34, 0.1, -0.1], [-0.34, 0.1, -0.1], [-0.3, 0.16, -1.2], [0.62, 0.2, -0.045]],
    [[0, 3, 2], [0, 2, 4], [1, 2, 3], [1, 4, 2], [0, 5, 7], [0, 15, 5], [7, 5, 3], [15, 4, 5], [5, 6, 7], [5, 15, 6], [1, 3, 8], [1, 8, 4], [9, 11, 10], [12, 13, 14], [9, 10, 3], [12, 4, 13]], CN, paperMat('void shape(inout vec3 q){ float f = sin(uTime * (6. + aSeed * .4) + aSeed * 2.) * .75 + .15, z = abs(q.z); if (z > .5) { q.y += sin(f) * z; q.z *= cos(f); } }'));
  const flight = Array(CN).fill(0), start = Array(CN).fill(9e9); let hurry = 0;
  function moveAir(t, dt) {
    storm += (stormTo - storm) * Math.min(1, dt * (stormTo ? 1.1 : 5)); gust = Math.max(0, gust - dt * 0.55); petals.visible = storm > 0.02; petals.material.uniforms.uC.value.forEach((c, i) => set(c, [L().petal, L().petal2, L().bloom][i]));
    if (petals.visible) { PS.forEach((p, i) => { p.a += dt * p.w * (0.55 + 2.6 * gust); p.y = (p.y + dt * (0.035 + 0.02 * p.w - 0.1 * gust) + 1) % 1; k.around(-120 + 1640 * p.y, p.a, p.r * (0.5 + 0.5 * storm + 0.7 * gust) + 0.012 + 0.004 * Math.sin(t * 1.3 + i), tmp); tilt.set(p.e.x + t * p.w * 1.6, p.e.y + t * p.w, p.e.z + p.a); petals.setMatrixAt(i, M4.compose(tmp, Q4.setFromEuler(tilt), S3.setScalar(Math.max(1e-6, p.s * storm * smooth(0, 0.08, p.y) * smooth(1, 0.92, p.y))))); }); petals.instanceMatrix.needsUpdate = true; }
    hurry = Math.max(0, hurry - dt * 0.4); cranes.material.uniforms.uTime.value = t; cranes.material.uniforms.uC.value.forEach((c, i) => set(c, L().paper[i])); let any = false;
    for (let i = 0; i < CN; i++) {
      const on = k.now >= start[i] && k.alive; if (on) flight[i] += dt * (0.52 + 0.05 * i) * (1 + 1.5 * hurry); const u = flight[i], s = (on ? smooth(0, 0.6, u) : 0) * 0.013 * (1 - 0.09 * i); if (s < 1e-5) { cranes.setMatrixAt(i, M4.makeScale(1e-6, 1e-6, 1e-6)); continue; } any = true;
      const at = (u, out) => k.around(170 + (i % 2 ? 1 : 0.7) * (330 - 330 * Math.cos(u * 0.62 + i * 0.9 * smooth(0, 3, u))) - 60 * Math.sin(u * 1.7 + i), 0.72 + u * (i % 2 ? -1 : 1), -0.012 + 0.047 * smooth(0, 1.2, u) + 0.004 * Math.sin(u * 2.3 + i), out);
      at(u, tmp); at(u + 0.03, tmp2); tmp2.sub(tmp).normalize(); const X = tmp2, Z = V(0, 0, 0).crossVectors(X, V(tmp.x * -9 * (1 - 0.4 * hurry), 1, tmp.z * -9)).normalize(), Y = V(0, 0, 0).crossVectors(Z, X); Q4.setFromRotationMatrix(M4.makeBasis(X, Y, Z)); cranes.setMatrixAt(i, M4.compose(tmp, Q4, S3.setScalar(s)));
    }
    cranes.visible = any; cranes.instanceMatrix.needsUpdate = true;
  }

  const setAll = (Ps, to, dur, delay = 0) => { for (const P of Ps) k.setOpen(P, to, dur, delay); };
  let nextBlink = 9e9, winkAt = [9e9, 9e9], eyesOpen = 0;
  const wink = (i, t = 0) => { winkAt[i] = k.now + t; };
  return {
    mid: [420, 780], hint: ['Tap her face, pins or gate', 'Tap her hair or the blossoms'],
    begin() {
      const A = (t, f) => k.later(t, () => k.alive && f()); k.spread(...LIPS, 0, 2.3);
      A(0.55, () => { setAll([lips, face, make, eyes], 1, 1); k.emit('bloom', 'F'); shutTo.fill(1); }); A(0.75, () => { k.setOpen(neck, 1, 0.9); k.setOpen(robe, 1, 0.9, 0.1); }); hair.forEach((P, i) => A(0.8 + [5, 4, 2, 1, 3, 0, 3][i] * 0.12, () => k.setOpen(P, 1, 0.95))); A(1.1, () => k.emit('bloom', 'H'));
      A(1.55, () => { k.setOpen(tree, 1, 0.9); k.setOpen(leaf, 1, 0.9, 0.1); k.setOpen(bark, 1, 0.8, 0.1); setAll(blossoms, 1, 0.9, 0.25); }); A(1.75, () => { k.setOpen(comb, 1, 0.7); k.setOpen(ribbon, 1, 0.7, 0.12); }); pins.forEach((P, i) => A(2 + i * 0.16, () => { k.setOpen(P, 1, 0.6); k.emit('tick'); })); drops.forEach((d, i) => { d.to = 1; d.at0 = k.now + 2.45 + i * 0.05; }); A(2.75, () => jingle(5));
      setAll(lids, 1, 0.1, 0.5); A(2.9, () => { bow = 1; wake = 0.001; }); A(3.35, () => { shutTo.fill(0); eyesOpen = 1; nextBlink = k.now + 2.6; k.emit('bird'); });
      A(3.7, () => { oTo = 1; whirl = 1; k.emit('wave'); }); A(3.9, () => { stormTo = 1; gust = 1; }); A(4.7, () => { setAll([gate], 1, 0.7); setAll([sky, garden], 1, 0.2); openTo = 1; k.emit('doors'); }); A(5.4, () => { growTo = 1; k.emit('bloom', 'B'); }); start.forEach((_, i) => { start[i] = k.now + 5.7 + i * 0.75; flight[i] = 0; });
    },
    settle() { shutTo.fill(0); eyesOpen = 0; oTo = 0; stormTo = 0; openTo = 0; growTo = 0; whirl = gust = hurry = burst = 0; nextBlink = 9e9; winkAt.fill(9e9); for (const d of drops) { d.to = 0; d.at0 = k.now; } start.fill(9e9); },
    poke(g, p) {
      if (g === 'F' || g === 'E') { wink(0); gust = Math.max(gust, 0.8); bow = 0.8; k.emit('bird'); } else if (g === 'P') { jingle(11); for (const P of [comb, ribbon, ...pins]) P.kick = 1; } else if (g === 'A') { burst = 1; hurry = 1; lampV += 7 * soft; k.emit('doors'); }
      else if (g === 'H') { whirl = 1.6; jingle(4); k.emit('wave'); } else { gust = 1; for (const P of blossoms) P.kick = 1; leaf.kick = 1; if (p) k.burst(p.c[0], p.c[1], calm ? 8 : 22, [L().petal, L().petal2, L().bloom], 0.05); k.emit('bloom', 'B'); }
    },
    update(dt, t) {
      const now = k.now, S = L(), alive = k.alive, run = (v, to, s) => v + (to - v) * Math.min(1, dt * s);
      for (const P of all) for (const [f, w] of P.ink) f.w = w * (1 + (P.soft - 1) * smooth(0.1, 0.9, P.open));
      bow = Math.max(0, bow - dt * 0.9); wake = run(wake, alive && wake > 0 ? 1 : 0, alive ? 1.2 : 10); moveHead(t, dt);
      if (now > nextBlink) { wink(0); wink(1); nextBlink = now + 2.4 + Math.random() * 3.6; }
      for (let i = 0; i < 2; i++) { const b = now - winkAt[i], q = b >= 0 && b < 0.34 && eyesOpen ? Math.sin(b / 0.34 * Math.PI) ** 0.6 : 0; shut[i] = Math.max(run(shut[i], shutTo[i], shutTo[i] ? 7 : eyesOpen ? 5 : 14), q); } set(uLash.value, byName.EYE1.fill || S.liner); moveEyes(t, dt); swingAll(t, dt);
      open = run(open, openTo, 5); hole.open = sky.open > 0.3; burst = Math.max(0, burst - dt * 0.7); sun = openTo ? Math.min(1, sun + dt / 2.6) : 0; uSun.value.set(-52 + 6 * Math.sin(t * 0.4), 170 - 240 * backOut(sun), burst); uDusk.value.forEach((c, i) => set(c, S.dusk[i])); set(uDisc.value, S.sun);
      lampS = run(lampS, openTo, openTo ? 4 : 12); lampF.visible = lampS > 0.02; lampV += (-30 * lampA - 1.1 * lampV + 1.2 * soft * Math.sin(t * 1.2)) * dt; lampA += lampV * dt; lamp.rotation.z = lampA; lamp.scale.setScalar(Math.max(0.01, 0.78 * lampS));
      oV += ((oTo - uO.value) * (oTo ? 42 : 60) - oV * (oTo ? 8.5 : 16)) * Math.min(dt, 0.04); uO.value = Math.max(0, uO.value + oV * Math.min(dt, 0.04)); shadeF.visible = uO.value > 0.015; whirl = Math.max(0, whirl - dt * 0.45); shade.rotation.z += dt * (0.16 * soft + 2.6 * whirl * whirl * soft); uShade.value.forEach((c, i) => set(c, S.shade[i]));
      grow = growTo ? Math.min(1.12, grow + dt / 1.9) : Math.max(0, grow - dt / 0.5); uG.value = grow; set(uBark.value, byName.BRA.fill || S.bark); let n = 0; for (const b of boughs) { b.m.visible = grow > 0.005; for (const f of b.buds) { f.o.scale.setScalar(Math.max(1e-5, backOut(clamp((grow - f.t) / 0.12, 0, 1)) * f.s)); f.o.updateMatrix(); flowers.put(n++, f.o.matrix); } } flowers.done(grow > 0.1);
      moveAir(t, dt);
    },
  };
}
