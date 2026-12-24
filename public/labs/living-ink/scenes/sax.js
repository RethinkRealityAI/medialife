// Saxophone: the arm plays a solo.
// The gears pop up and start to turn, the panels swell like stitched leather, the sax rises out of the skin and swings, its keys run down
// and then play the tune note by note. A five-line stave streams out of the bell, winds round the arm and carries the notes of that tune;
// a treble clef lands on it. The hose pumps, the chain runs, the little skull nods and clacks, the raspberry ripens, the wheat sways.
// Tap the sax = a phrase, with a pulse running through the stave; a gear = it spins up; the skull = clack; the berry = it ripples.
// Everything is modelled in Blender: scripts/build-living-ink/blender/sax.py (GEARS and CUPS there and here must agree).
import * as THREE from 'three';
import { V, clamp, smooth, backOut, hex } from '../tattoo.js';

export const model = true;
export const looks = {
  brass: { label: 'Brass', chip: ['#ffb51f', '#e0302a', '#14606e'],
    brass: '#fba81c', brass2: '#ffd268', brass3: '#f39a1a', gear: '#ffe9ae', ground: '#14566a', red: '#d92b2b', red2: '#f0523a', orange: '#ff8a1f', blue: '#1c5fd6', wheat: '#ffcf4a', bone: '#fff0d4', socket: '#4a1230', berry: '#d3194c',
    ebony: '#22262e', inner: '#3a1408', line: '#a85408', pearl: '#fffaf0', stud: '#ffcf4a', steel: '#9fc4cf', stem: '#c98a1c', tooth: '#fffdf6', eye: '#ffcf4a', leaf: '#35a85c', shine: '#ffe9d0', stave: '#fff3d0', clef: '#ffb51f', notes: ['#e0302a', '#ffb51f', '#19a0b0', '#fff3d0'] },
  bluenote: { label: 'Blue note', chip: ['#35c9f0', '#7a4bf0', '#ffd75a'],
    brass: '#35c9f0', brass2: '#b4f0ff', brass3: '#24a8ea', gear: '#ffd75a', ground: '#1f2f8a', red: '#6a3fe0', red2: '#a37bff', orange: '#ff5fc8', blue: '#1c5fd6', wheat: '#ffd75a', bone: '#e6f4ff', socket: '#2a1a78', berry: '#ff4fb8',
    ebony: '#1b2250', inner: '#0c1c55', line: '#0f5fae', pearl: '#ffffff', stud: '#ffd75a', steel: '#8fa8ff', stem: '#d9a534', tooth: '#ffffff', eye: '#7df0ff', leaf: '#22c0a4', shine: '#d5e6ff', stave: '#d9f6ff', clef: '#ffd75a', notes: ['#ffd75a', '#ff5fc8', '#8f6bff', '#d9f6ff'] },
  velvet: { label: 'Velvet', chip: ['#ff5f8a', '#ffd0a0', '#5a1f4a'],
    brass: '#ff9a6b', brass2: '#ffd8b0', brass3: '#ff8468', gear: '#fff3dc', ground: '#6a2560', red: '#c81f5a', red2: '#ff5f8a', orange: '#ffb36b', blue: '#8f3f8a', wheat: '#ffd0a0', bone: '#ffeee6', socket: '#5a1f4a', berry: '#8a35c8',
    ebony: '#3a1238', inner: '#5a1430', line: '#b8385a', pearl: '#fffaf4', stud: '#ffd8b0', steel: '#e0b8e8', stem: '#d98a5a', tooth: '#ffffff', eye: '#ffd0a0', leaf: '#4fae86', shine: '#ffe2ea', stave: '#ffe6d0', clef: '#ff5f8a', notes: ['#ff5f8a', '#ffd0a0', '#b06be8', '#fff3dc'] },
};
// x, y, pitch radius, teeth, how high it sits on the sax (art pixels)
const GEARS = { GR1: [488, 428, 45, 15, 91], GR2: [454, 656, 39, 13, 94], GR3: [441, 735, 27, 9, 95], GR4: [492, 742, 24, 8, 95], GR5: [433, 826, 36, 12, 96], GR6: [430, 910, 33, 11, 100], GR7: [450, 1120, 39, 13, 115] };
// key cups: x, y, z of their seat, which way they face, radius
const CUPS = { B1: [419, 410, 55, [-0.93, 0, 0.36], 50], B2: [406, 532, 56, [-0.93, 0, 0.36], 45], B3: [379, 715, 67, [-0.9, 0, 0.43], 32], L1: [419, 1200, 122, [-0.08, 0, 1], 36], L2: [420, 1302, 128, [-0.08, 0, 1], 33], BK: [620, 1197, 96, [0.72, 0.05, 0.69], 31] };
// the tune in main.js: when each note starts, how long, where it sits on the stave (-2..2), which keys go down
const TUNE = [[0, 0.3, -1, ['GR1', 'B1', 'GR2']], [0.36, 0.3, 0, ['GR1', 'B2']], [0.72, 0.16, 0.5, ['GR2', 'GR4', 'B3']], [0.9, 0.3, 1, ['GR3', 'L1']], [1.26, 0.5, 1.5, ['GR1', 'GR2', 'GR3', 'GR5', 'BK']], [1.8, 0.3, 0.5, ['GR5', 'GR6', 'B2']], [2.16, 0.3, 0, ['GR1', 'B1', 'L2']], [2.52, 1, -1, ['GR1', 'GR2', 'GR5', 'GR7', 'L1', 'L2']]], TUNE_LEN = 3.6;

export default function scene(k) {
  const { U, byName, group, surf, around, calm } = k, Z1 = V(0, 0, 1), m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), base = new THREE.Matrix4(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), e0 = new THREE.Euler(), v0 = V(0, 0, 0), v1 = V(0, 0, 0), v2 = V(0, 0, 0), v3 = V(0, 0, 0), ONE = V(1, 1, 1);
  let playAt = -99, next = 0, pulseAt = -99, spin = 0, turn = 0, clackAt = -99, rippleAt = -99, rise = -99, runAt = -99;
  const playing = () => k.now - playAt < TUNE_LEN;
  /** 0..1, jumps on every note of the tune and dies away; between tunes a slow foot tap */
  let beat = 0; const beatNow = () => { const t = k.now - playAt; if (t > TUNE_LEN) { const u = ((k.now * 1.39) % 1); return 0.35 * Math.exp(-u * 4); } let b = 0; for (const [at] of TUNE) if (t >= at) b = Math.exp(-(t - at) * 6.5); return b; };
  const mid = (y) => [k.tube(y)[0], y];
  /** turn a piece about a point of its own (art pixels, z in art pixels) instead of the point it is held at */
  const about = (g, hold, x, y, z, rx, ry, rz) => { g.rotation.set(rx, ry, rz); v0.set((x - hold[0]) * U, (hold[1] - y) * U, z * U); v1.copy(v0).applyEuler(g.rotation); g.position.add(v0).sub(v1); };

  /** n copies of a modelled prop in one draw call per material; tint = each copy has its own colour */
  const many = (name, n, tint = false) => {
    const g = new THREE.Group(), list = k.prop(name).children.map((c) => { const m = c.material, i = new THREE.InstancedMesh(c.geometry, new THREE.ShaderMaterial({ side: m.side, uniforms: m.uniforms,
      vertexShader: `attribute float aAO; attribute vec2 aArt; varying vec2 vArt; varying vec3 vN, vP, vI; varying float vAO, vFront;
        void main(){ vArt = aArt; vAO = aAO; vFront = 0.; vI = vec3(1.);
        #ifdef USE_INSTANCING_COLOR
          vI = instanceColor;
        #endif
          vN = normalMatrix * (mat3(instanceMatrix) * normal); vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }`,
      fragmentShader: m.fragmentShader.replace('void main(){', 'varying vec3 vI; void main(){').replace('float o = clamp(uOpen', 'c *= vI; float o = clamp(uOpen') }), n);
      i.frustumCulled = false; m4.makeScale(0, 0, 0); for (let j = 0; j < n; j++) { i.setMatrixAt(j, m4); if (tint) i.setColorAt(j, new THREE.Color(1, 1, 1)); } g.add(i); return i; });
    group.add(g); return { g, n, list, set(j, m) { for (const i of list) i.setMatrixAt(j, m); }, colour(j, r, gg, b) { for (const i of list) { i.instanceColor.setXYZ(j, r, gg, b); i.instanceColor.needsUpdate = true; } }, done() { for (const i of list) i.instanceMatrix.needsUpdate = true; } };
  };

  // ---- the saxophone, and the keys that ride on it
  const sax = k.solid('SAX', [470, 800], { parts: 'X', pose: (g, o, t, kick) => {
    const s = playing() ? 1 : 0.4, w = Math.exp(-Math.max(0, k.now - rise) * 1.7) * Math.sin(Math.max(0, k.now - rise) * 6.5), c = calm ? 0.35 : 1;
    g.position.set(0, 0, (-0.001 + 0.0009 * beat * c + 0.002 * kick) * o); about(g, [470, 800], 470, 1300, 0, 0.012 * beat * c * o, (0.035 * Math.sin(t * 1.15) + 0.05 * w) * c * o, (0.02 * Math.sin(t * 2.2) * s + 0.045 * w + 0.03 * kick * Math.sin(kick * 14)) * c * o); } });
  const keys = {}, press = (n) => { const q = keys[n]; return q ? q.d : 0; };
  for (const [n, [x, y, z, d, r]] of Object.entries(CUPS)) { const o = k.prop(n), h = new THREE.Group(); h.add(o); sax.put(h, x, y, z * U); const dir = V(...d).normalize(); o.quaternion.setFromUnitVectors(Z1, dir); keys[n] = { o, dir, r: r * 0.36, d: 0, cup: true, h }; }
  const gears = Object.entries(GEARS).map(([n, [x, y, r, teeth, z]], i) => {
    const G = { n, x, y, r, teeth, i, a: 0, own: 0 }; keys[n] = { d: 0, r: r * 0.27, G };
    G.S = k.solid(n, [x, y], { parts: [n], pose: (g, o, t, kick) => {                 // on the skin first; when the sax rises it takes its gears along
      const w = clamp(sax.open, 0, 1.15); m4.copy(G.toSax).multiply(sax.inner.matrix).multiply(G.seat); m4.decompose(v0, q0, v1); g.position.set(0, 0, 3 * U * o).lerp(v0, w); q1.identity().slerp(q0, Math.min(w, 1)); g.quaternion.copy(q1);
      v1.set(0, 0, (-5 * press(n) + 14 * kick * (sax.open > 0.5 ? 1 : 0.4)) * U).applyQuaternion(q1); g.position.add(v1); g.quaternion.multiply(q0.setFromAxisAngle(Z1, G.a + G.own)); } });
    G.S.frame.updateMatrix(); G.toSax = G.S.frame.matrix.clone().invert().multiply(sax.frame.matrix); G.seat = new THREE.Matrix4().makeTranslation((x - 470) * U, (800 - y) * U, z * U); return G; });
  sax.frame.updateMatrix(); const gear = Object.fromEntries(gears.map((g) => [g.n, g]));
  // small steel gears close the gaps, so the middle row really meshes
  const idlers = [['GR2', 'GR3', -1], ['GR3', 'GR5', 1], ['GR5', 'GR6', -1]].map(([a, b, side]) => { const A = gear[a], B = gear[b], ra = A.r + 18, rb = B.r + 18, dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy), p = (ra * ra - rb * rb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, ra * ra - p * p)) * side, x = A.x + (dx * p + dy * h) / d, y = A.y + (dy * p - dx * h) / d, o = k.prop('IDL'); sax.put(o, x, y, GEARS[a][4] * U); return { x, y, r: 18, teeth: 6, a: 0, o }; });
  /** angle of B so that its teeth sit in the gaps of A */
  const mesh = (A, B) => { const f = Math.atan2(A.y - B.y, B.x - A.x); B.a = -(A.a - f) * A.teeth / B.teeth + f + Math.PI + Math.PI / B.teeth; };
  const pearls = many('PEARL', 16), PALM = [[586, 676, 14, 31], [541, 678, 13, 31], [514, 664, 12, 31]];

  // ---- the panels behind, each with its own way out of the skin
  const panels = {}, order = [];
  const panel = (n, y, delay, pose, piece = n, mine = [n]) => { const H = mid(y), p = byName[n], s = surf(...p.c), out = V(s.n.x, 0, s.n.z), P = k.solid(piece, H, { parts: mine, pose: (g, o, t, kick) => { g.position.copy(out).multiplyScalar(((0.0004 + 0.0003 * Math.sin(t * 1.6 + p.id)) * (calm ? 0.4 : 1) + 0.004 * kick * Math.abs(Math.cos(kick * 9))) * o); if (pose) pose(g, H, o, t, kick); } }); panels[n] = P; if (delay >= 0) order.push([P, delay]); return P; };
  panel('O1', 200, 0.1); panel('M1', 300, 0.18); panel('R3', 460, 0.3); panel('CH', 540, 0.4); panel('R4', 610, 0.5); panel('PT', 860, 0.8); panel('R5', 1040, 0.95);
  panel('S1', 260, 0.15); panel('BG1', 390, 0.28); panel('S2', 560, 0.42); panel('FLA', 820, 0.62);
  panel('BLU', 770, 0.65, (g, H, o, t, kick) => { const s = 1 + (0.05 * beat + 0.1 * kick * Math.abs(Math.sin(kick * 9))) * o * (calm ? 0.4 : 1); g.scale.set(s, 2 - s, s); g.position.x += (1 - s) * (308 - H[0]) * U; g.position.y += (s - 1) * (H[1] - 868) * U; });
  const sway = (bx, by, ph, l) => (g, H, o, t, kick) => { const c = calm ? 0.35 : 1; about(g, H, bx, by, 0, (l + 0.05 * Math.sin(t * 1.7 + ph) * c) * o, 0, (0.055 * Math.sin(t * 1.25 + ph) + 0.03 * Math.sin(t * 2.9 + ph * 2) + 0.1 * kick * Math.sin(kick * 22)) * c * o); };
  panel('W1', 800, 1.1, sway(290, 860, 0, 0.13)); panel('W2', 740, 1.2, sway(362, 830, 1.4, 0.1));

  // ---- the chain on the band under it
  const CN = 14, chain = many('LINK', CN), track = []; {
    const P = new THREE.CatmullRomCurve3([[138, 578], [172, 543], [208, 517], [264, 501], [330, 496], [390, 499]].map(([x, y]) => { const s = surf(x, y); return s.p.addScaledVector(s.n, 7 * U); })), pts = P.getSpacedPoints(60);
    for (let i = 0; i <= 60; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(60, i + 1)], t = b.clone().sub(a).normalize(), x = pts[i].x / U + k.W / 2, y = k.H / 2 - pts[i].y / U, n = surf(x, y).n; n.addScaledVector(t, -n.dot(t)).normalize(); track.push({ p: pts[i], q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(t, n.clone().cross(t), n)) }); } }
  let chainOn = 0, chainTo = 0, chainAt = 0;

  // ---- the little skull and its jaw
  const SKH = mid(800), nod = (g, o, kick) => { const c = calm ? 0.35 : 1, s = playing() ? 1 : 0.4; g.position.set(0.0007 * o, 0.0012 * beat * c * o, (0.0009 + 0.001 * kick) * o); about(g, SKH, 700, 760, 10, (0.09 * beat + 0.05 * gape) * c * o, 0, (0.05 * Math.sin(k.now * Math.PI / 0.72) * s + 0.08 * kick * Math.sin(kick * 16)) * c * o); };
  let gape = 0; const skull = k.solid('SK', SKH, { parts: ['SK', 'SKH'], pose: (g, o, t, kick) => nod(g, o, kick) });
  const jaw = k.solid('JAW', SKH, { pose: (g, o, t, kick) => { nod(g, o, skull.kick); g.position.y -= 15 * U * gape * o; g.position.z += 3 * U * gape * o; } });

  // ---- the raspberry: drupelets packed on a core, a crown of leaves
  const BH = mid(1430), core = k.solid('BER', BH, { parts: ['BER'] }), drups = [], BC = [719, 1430];
  for (let r = -4; r <= 4; r++) for (let c = -3; c <= 3; c++) { const x = (c + (r & 1 ? 0.5 : 0)) * 35, y = r * 30.5, qx = x / (y < 0 ? 104 * (1 - 0.16 * (y / 126) ** 2) : 107), qy = y / 125, q = Math.hypot(qx, qy); if (q > 0.96) continue;
    const s = surf(BC[0] + x, BC[1] + y), h = 26 + 50 * Math.sqrt(1 - q * q), up = s.n.clone().multiplyScalar(0.5); up.z += 0.5; up.normalize(); const p = s.p.clone().addScaledVector(up, h * U), n = up.clone(); n.x += qx * 0.9; n.y -= qy * 0.9; n.normalize();
    drups.push({ p, n, q: new THREE.Quaternion().setFromUnitVectors(Z1, n), r: 23 - 4.5 * q * q, at: (y + 126) / 252, s: 0, qx, qy }); }
  const berry = many('DRUP', drups.length, true); drups.forEach((d, i) => { const c = 0.86 + 0.2 * ((i * 7) % 5) / 4; berry.colour(i, c, c, c); }); let ripe = 0, ripeTo = 0, ripeAt = 0;
  const crown = k.prop('CROWN'), cf = k.frame(716, 1316); cf.add(crown); crown.position.z = 44 * U; crown.rotation.x = -0.62; crown.visible = false; let crownS = 0;

  // ---- the stave: five cords in one mesh. Its line through space is a table; the shader lets it wave, grow from the bell and carry the pulse
  const SN = 92, SP = 24 * U, stave = Array.from({ length: SN + 1 }, () => ({ c: V(0, 0, 0), u: V(0, 0, 0), o: V(0, 0, 0), t: V(0, 0, 0) })), mouth = V(0, 0, 0), mouth0 = V(0, 0, 0); {
    const m0 = sax.frame.localToWorld(V((611 - 470) * U, (800 - 1020) * U, 58 * U)), dir = V(0.44, 0.72, 0.54).normalize(); mouth0.copy(m0);
    for (let i = 0; i <= SN; i++) { const s = i / SN, a = 0.62 + 7.1 * s, y = 905 - 860 * Math.pow(s, 1.05), c = around(y, a, 0.0185 + 0.004 * Math.cos(a), V(0, 0, 0)), w = smooth(0, 0.13, s), st = m0.clone().addScaledVector(dir, s * 0.34); stave[i].c.copy(st.lerp(c, w)); }
    for (let i = 0; i <= SN; i++) { const q = stave[i], a = stave[Math.max(0, i - 1)].c, b = stave[Math.min(SN, i + 1)].c; q.t.copy(b).sub(a).normalize(); q.o.set(q.c.x, 0, q.c.z + 0.024).normalize(); q.o.addScaledVector(q.t, -q.o.dot(q.t)).normalize(); q.u.copy(q.o).cross(q.t).normalize(); } }
  const SU = { uT: { value: 0 }, uHead: { value: 0 }, uTail: { value: 0 }, uPulse: { value: -1 }, uShift: { value: V(0, 0, 0) }, uTint: { value: new THREE.Color(1, 1, 1) }, uAmp: { value: calm ? 0.35 : 1 }, uL: { value: V(0.35, 0.55, 0.78).normalize() } };
  const cords = (() => {
    const A = { position: [], aU: [], aO: [], aS: [] }, idx = [], R = 4;
    for (let l = -2; l <= 2; l++) { const b0 = A.position.length / 3; for (let i = 0; i <= SN; i++) for (let j = 0; j < R; j++) { const q = stave[i]; A.position.push(...q.c); A.aU.push(...q.u); A.aO.push(...q.o); A.aS.push(i / SN, l, j / R * Math.PI * 2); }
      for (let i = 0; i < SN; i++) for (let j = 0; j < R; j++) { const a = b0 + i * R + j, b = b0 + i * R + (j + 1) % R; idx.push(a, a + R, b, b, a + R, b + R); } }
    const g = new THREE.BufferGeometry(); for (const n in A) g.setAttribute(n, new THREE.Float32BufferAttribute(A[n], 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: SU,
      vertexShader: `attribute vec3 aU, aO, aS; uniform float uT, uHead, uTail, uPulse, uAmp; uniform vec3 uShift; varying float vS, vK; varying vec3 vN;
        void main(){ float s = aS.x, p = exp(-pow((s - uPulse) * 16., 2.)), fan = mix(.2, 1., smoothstep(0., .16, s)) * (1. + .3 * p);
          float tip = min(smoothstep(0., .05, uHead - s), smoothstep(0., .04, s - uTail)), r = ${(5.2 * U).toFixed(6)} * tip * (1. + .9 * p); vS = s; vK = p;
          vec3 n = aU * cos(aS.z) + aO * sin(aS.z), q = position + uShift * exp(-s * 14.) + aU * (aS.y * ${SP.toFixed(6)} * fan) + n * r;
          float w = smoothstep(.02, .2, s) * uAmp; q += aU * (sin(s * 24. - uT * 2.6) * .0022 * w) + aO * (sin(s * 17. - uT * 2. + aS.y * .35) * .0016 * w + .003 * p);
          vN = normalMatrix * n; gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }`,
      fragmentShader: `uniform float uHead, uTail; uniform vec3 uTint, uL; varying float vS, vK; varying vec3 vN;
        void main(){ if (vS > uHead || vS < uTail) discard; vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; float d = dot(n, uL) * .5 + .5; vec3 c = uTint * (.84 + .1 * step(.4, d) + .06 * step(.7, d)); gl_FragColor = vec4(mix(c, vec3(1.), .7 * step(.5, vK)), 1.); }` }));
    m.frustumCulled = false; m.visible = false; group.add(m); return m; })();
  /** a place on the stave: s along it, line -2..2 up it. Fills m with position and turning, scaled */
  const onStave = (s, line, scale, tilt, m) => { const f = clamp(s, 0, 1) * SN, i = Math.min(SN - 1, f | 0), a = stave[i], b = stave[i + 1], w = f - i, W = smooth(0.02, 0.2, s) * SU.uAmp.value, T = SU.uT.value, fan = 0.2 + 0.8 * smooth(0, 0.16, s), p = Math.exp(-(((s - SU.uPulse.value) * 16) ** 2));
    v0.copy(a.c).lerp(b.c, w); v1.copy(a.t).lerp(b.t, w).normalize(); v2.copy(a.u).lerp(b.u, w).normalize(); v3.copy(v1).cross(v2);
    v0.addScaledVector(SU.uShift.value, Math.exp(-s * 14)).addScaledVector(v2, line * SP * fan * (1 + 0.3 * p) + Math.sin(s * 24 - T * 2.6) * 0.0022 * W).addScaledVector(v3, Math.sin(s * 17 - T * 2 + line * 0.35) * 0.0016 * W + 0.003 * p + 0.0004);
    m.makeBasis(v1, v2, v3); q0.setFromRotationMatrix(m); q0.multiply(q1.setFromAxisAngle(Z1, tilt)); return m.compose(v0, q0, v1.setScalar(scale * (1 + 0.35 * p))); };
  const NN = 6, singles = many('N1', NN, true), pairs = many('N2', NN, true), notes = Array.from({ length: NN * 2 }, (_, i) => ({ s: -1, line: 0, set: i % 2 ? pairs : singles, j: i >> 1, i, hop: 0 })); let ni = 0, hum = 0, humI = 0;
  const clef = k.prop('CLEF'); clef.matrixAutoUpdate = false; clef.visible = false; group.add(clef); let clefS = 0, clefTo = 0, headTo = 0, tail = 0, puff = 0;
  const sendNote = (line) => { const n = notes[ni++ % notes.length], c = hex(k.looks[k.look].notes[ni % 4]); n.s = 0.015; n.line = line; n.set.colour(n.j, c[0], c[1], c[2]); };

  function play() {
    playAt = pulseAt = k.now; next = k.now + 10.5; k.emit('tune'); headTo = 1;
    for (const [at, , line] of TUNE) k.later(at, () => k.alive && sendNote(line));
  }
  const clack = () => { clackAt = k.now; };
  return {
    mid: [470, 760], hint: ['Tap a key, panel or petal', 'Tap the sax to play'],
    begin() {
      k.spread(450, 700, 0, 1.5); tail = SU.uTail.value = 0; SU.uHead.value = 0;
      gears.forEach((g, i) => k.later(0.45 + i * 0.09, () => k.setOpen(g.S, 1, 0.6))); k.later(0.6, () => k.emit('mandala')); k.later(0.9, () => { spin = 1; });
      order.forEach(([P, d]) => k.later(1.0 + d * 0.9, () => k.setOpen(P, 1, 0.8))); k.later(1.1, () => { k.wave(); k.emit('wave'); chainTo = 1; });
      k.later(1.75, () => { rise = k.now; k.setOpen(sax, 1, 1.0); k.emit('wave'); }); k.later(2.5, () => { runAt = k.now; });
      k.later(2.1, () => { k.setOpen(skull, 1, 0.8); k.setOpen(jaw, 1, 0.8); }); k.later(2.75, clack);
      k.later(2.35, () => { k.setOpen(core, 1, 0.8); ripeTo = 1; ripeAt = k.now + 0.2; }); k.later(3.3, play); k.later(6.6, () => { clefTo = 1; k.emit('bloom', 'C'); });
    },
    settle() { ripeTo = chainTo = clefTo = headTo = 0; playAt = pulseAt = runAt = clackAt = -99; next = 0; spin = 0; for (const n of notes) if (n.s >= 0) n.s = -1; },
    poke(g, p) {
      const c = [k.colourOf(p), '#fff6df'], G = gear[p.name];
      if (G) { G.S.kick = 1; spin = Math.min(3, spin + 2.4); k.emit('mandala'); } else if (g === 'K') { skull.kick = 1; clack(); k.emit('laugh'); } else if (g === 'X') { sax.kick = 1; if (k.now - playAt > 1.2) play(); else pulseAt = k.now; }
      else { if (p.name === 'BER') rippleAt = k.now; else if (panels[p.name]) panels[p.name].kick = 1; k.emit('bloom', 'E'); }
      k.burst(p.c[0], p.c[1], 8, c);
    },
    update(dt, time) {
      if (k.alive && next && k.now > next) play(); if (k.alive && next && !playing() && k.now > hum) { hum = k.now + 0.72; sendNote(TUNE[humI++ % 8][2]); } beat = beatNow(); const now = k.now, L = k.looks[k.look];
      // the gear train: one turns, the others follow through their teeth
      const speed = (k.alive ? (playing() ? 1.5 : 0.6) + 2.6 * Math.max(0, spin) : 0.3) * (calm ? 0.4 : 1); spin = Math.max(0, spin - dt * 0.9); turn += speed * dt;
      gear.GR2.a = turn; mesh(gear.GR2, idlers[0]); mesh(idlers[0], gear.GR3); mesh(gear.GR3, gear.GR4); mesh(gear.GR3, idlers[1]); mesh(idlers[1], gear.GR5); mesh(gear.GR5, idlers[2]); mesh(idlers[2], gear.GR6); gear.GR1.a = -turn * 0.8; gear.GR7.a = -turn; for (const i of idlers) i.o.rotation.z = i.a;
      // keys: the run after it rises, then the fingering of the tune, and a lazy ripple in between
      const t = now - playAt, run = now - runAt; let ki = 0;
      for (const n in keys) { const q = keys[n]; let d = 0; if (t >= 0 && t < TUNE_LEN + 0.4) { for (const [at, len, , ks] of TUNE) if (ks.includes(n)) d = Math.max(d, smooth(at - 0.02, at + 0.05, t) * (1 - smooth(at + len, at + len + 0.14, t))); } else if (run > 0 && run < 1.4) { const u = run - ki * 0.045; d = smooth(0, 0.05, u) * (1 - smooth(0.1, 0.24, u)); } else if (k.alive) d = 0.7 * Math.max(0, Math.sin(time * 1.6 - ki * 0.7)) ** 12;
        q.d = d; if (q.cup) q.o.position.copy(q.dir).multiplyScalar((-7 * d) * U); ki++; }
      // pearls sit on the keys, wherever those are now
      { let j = 0; const S = (o, r) => m5.makeScale(r * o, r * o, r * 0.62 * o); m4.copy(sax.frame.matrix).multiply(sax.inner.matrix); base.copy(m4); const so = clamp(sax.open, 0, 1.2);
        for (const n in keys) { const q = keys[n]; if (q.G) { const P = q.G.S, o = clamp(P.open, 0, 1.2); P.inner.updateMatrix(); m4.copy(P.frame.matrix).multiply(P.inner.matrix); m4.multiply(m5.makeTranslation(0, 0, 15 * o * U)).multiply(S(o, q.r)); } else { const c = CUPS[n]; v0.set((c[0] - 470) * U, (800 - c[1]) * U, c[2] * U).addScaledVector(q.dir, (13 - 7 * q.d) * U * so); m4.copy(base).multiply(m5.compose(v0, q.o.quaternion, ONE)).multiply(S(so, q.r)); } pearls.set(j++, m4); }
        for (const [x, y, r, z] of PALM) { v0.set((x - 470) * U, (800 - y) * U, (z + skinZ(x, y)) * U); m4.copy(base).multiply(m5.compose(v0, q0.identity(), ONE)).multiply(S(so, r * 0.62)); pearls.set(j++, m4); } pearls.g.visible = gears[0].S.open > 0.01; pearls.done(); }
      // chain
      chainOn += (chainTo - chainOn) * Math.min(1, dt * (chainTo ? 4 : 9)); chain.g.visible = chainOn > 0.02; chainAt = (chainAt + dt * speed * 0.045) % (1 / CN);
      if (chain.g.visible) { for (let j = 0; j < CN; j++) { const s = j / CN + chainAt, f = s * 60, i = Math.min(59, f | 0), a = track[i], b = track[i + 1]; v0.copy(a.p).lerp(b.p, f - i); q0.copy(a.q).slerp(b.q, f - i); m4.compose(v0, q0, v1.setScalar(Math.min(1, Math.min(s, 1 - s) * 16) * chainOn)); chain.set(j, m4); } chain.done(); }
      // the skull's jaw: one bite on the off notes, a rattle when it is tapped
      { const c = now - clackAt; gape = c < 1.1 ? Math.max(0, Math.sin(c * 17)) * (1 - c / 1.1) * 1.2 : playing() ? beat * 0.75 : 0; }
      // berry
      ripe += ((ripeTo && now > ripeAt ? 1 : 0) - ripe) * Math.min(1, dt * (ripeTo ? 0.0 : 9)); if (ripeTo && now > ripeAt) ripe = Math.min(1, ripe + dt / 1.9); berry.g.visible = ripe > 0.01;
      if (berry.g.visible) { drups.forEach((d, j) => { const u = ripeTo ? clamp((ripe - (1 - d.at) * 0.62) / 0.38, 0, 1) : ripe, w = now - rippleAt, r = Math.hypot(d.qx, d.qy), rip = w < 1.6 ? 0.28 * Math.exp(-w * 1.8) * Math.sin(Math.max(0, w * 14 - r * 5)) : 0, s = d.r * (u > 0 && ripeTo ? backOut(u) : u) * (1 + 0.035 * Math.sin(time * 2.1 + d.at * 5) + 0.05 * beat + rip); m4.compose(v0.copy(d.p).addScaledVector(d.n, rip * 14 * U), d.q, v1.setScalar(Math.max(0.0001, s))); berry.set(j, m4); }); berry.done(); }
      crownS += ((ripeTo && ripe > 0.85 ? 1 : 0) - crownS) * Math.min(1, dt * 7); crown.visible = crownS > 0.02; crown.scale.setScalar(Math.max(0.001, crownS)); crown.rotation.z = 0.08 * Math.sin(time * 1.4);
      // stave, notes, clef
      SU.uT.value = time; SU.uTint.value.setRGB(...hex(L.stave)); const H = SU.uHead; H.value = headTo ? Math.min(1.06, H.value + dt / 2.9) : Math.max(0, H.value - dt * 2.4); cords.visible = H.value > 0.01; { const u = (now - pulseAt) / 2.4; SU.uPulse.value = u < 1.1 ? u * 1.05 - 0.03 : -1; }
      mouth.copy(sax.point(611, 1020, 58 * U)); SU.uShift.value.copy(mouth).sub(mouth0);
      for (const n of notes) { if (n.s >= 0) { n.s += dt * (playing() ? 0.2 : 0.13); if (n.s > 1) n.s = -1; } const s = n.s < 0 || n.s > H.value ? 0 : Math.min(1, (n.s - 0.01) * 16) * Math.min(1, (1 - n.s) * 14) * 0.86; onStave(Math.max(0, n.s), n.line, s, 0.1 * Math.sin(time * 4 + n.i) + 0.12 * beat, m4); if (s) { m5.makeTranslation(0, (3 + 9 * beat) * U * SU.uAmp.value, 0); m4.premultiply(m5); } n.set.set(n.j, m4); }
      singles.done(); pairs.done(); singles.g.visible = pairs.g.visible = cords.visible;
      clefS += (clefTo - clefS) * Math.min(1, dt * (clefTo ? 5 : 10)); clef.visible = clefS > 0.02 && cords.visible; if (clef.visible) { onStave(0.735, 0, clefS * (1.12 + 0.08 * beat), 0.06 * Math.sin(time * 2.2) - (1 - clefS) * 1.6, clef.matrix); clef.matrix.multiply(m5.makeTranslation(0, 0, 18 * U)); clef.matrixWorldNeedsUpdate = true; }
      if (k.alive && now - playAt < 2.9 && (puff += dt) > 0.12) { puff = 0; v1.set(0.44 + (Math.random() - 0.5) * 0.5, 0.72 + (Math.random() - 0.5) * 0.4, 0.54).multiplyScalar(0.035 + Math.random() * 0.03); k.spark(mouth, v1, L.notes[ni % 4], 0.0009 + Math.random() * 0.0006, 0.8, 0.01); }
    },
  };
  function skinZ(x, y) { return (surf(x, y).p.z - surf(470, 800).p.z) / U; }
}
