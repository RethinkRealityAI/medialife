// The skeleton sleeve: the machine under the skin wakes up.
// 1 the gears lift out of the arm and start to turn, bones and sinew swell; 2 the ribs rise, one after another down the breastbone, and flex once like a
// breath held in; 3 they burst open like two doors: there is a real hollow in the arm, and a clockwork heart in it; 4 the heart comes forward and beats, its
// light runs out through the muscles, two arteries grow out of the opening and wind round the arm; 5 in the sinew above the gears an eye opens.
// Then: the ribs breathe round the heart, every beat sends light down the arteries, the gears tick, and the eye follows whoever is looking.
// Everything is modelled in Blender on top of the drawing (scripts/build-living-ink/blender/ribs.py) and bent here to the roundness of the arm.
import * as THREE from 'three';
import { V, clamp, smooth, backOut, hex } from '../tattoo.js';

export const model = true;
export const looks = {
  ember: { label: 'Ember', chip: ['#ff7a1f', '#c21f3a', '#f3dfb8'],
    ground: '#3a1a3c', cave: '#2a0f2c', bone: '#f6e0b6', vert: '#e8bd84', plate: '#c98d5e', brass: '#ffc23a', horn: '#fbcf98', sinew: '#ff8a2a', sinew2: '#f2683a', muscle: '#d02a3c', muscle2: '#8f3a86', gear: '#d9b06a', gear2: '#a8794c',
    steel: '#b9a7b4', heart: '#e0223c', vein: '#ffb03a', glow: '#ffd84a', inner: '#8c4a5e', wall: ['#ff8a3a', '#c42a44', '#751a42', '#3a1036'], iris: '#ffb41f', white: '#fff1d6', lid: '#d9611f', tube: '#c21f3a', pulse: '#ffe27a' },
  venom: { label: 'Venom', chip: ['#7dff4a', '#7a2fd0', '#e6ffd0'],
    ground: '#1d2350', cave: '#141338', bone: '#e4f7cf', vert: '#b2dba0', plate: '#8d7fd6', brass: '#d5ff5a', horn: '#cdeccb', sinew: '#8a4bf0', sinew2: '#b35cff', muscle: '#5a2fc4', muscle2: '#2f7fd0', gear: '#9fe07a', gear2: '#4fa088',
    steel: '#a9b4e0', heart: '#58d62a', vein: '#f2ff8a', glow: '#f7ff9a', inner: '#4a5aa8', wall: ['#a8ff5a', '#2fae6a', '#24608a', '#1b1d5c'], iris: '#8dff3a', white: '#f4ffe4', lid: '#6a35c8', tube: '#3aa82a', pulse: '#f4ff9a' },
  chrome: { label: 'Midnight', chip: ['#36e0ff', '#ff4f9a', '#dfe8ff'],
    ground: '#14264e', cave: '#0b1734', bone: '#e6eeff', vert: '#aec2ee', plate: '#7fa0dc', brass: '#ffb98a', horn: '#c7d6fb', sinew: '#2f86e0', sinew2: '#26b4d8', muscle: '#d43a86', muscle2: '#7a4be0', gear: '#ffb488', gear2: '#c67a72',
    steel: '#cfdcf5', heart: '#ff3f8e', vein: '#7df3ff', glow: '#8ff6ff', inner: '#4a68ac', wall: ['#49e6ff', '#2a86d8', '#2a4596', '#152356'], iris: '#36e0ff', white: '#f2fbff', lid: '#2568bd', tube: '#1f8fc4', pulse: '#d8fdff' },
};

const RIBS = [[566, 1092], [546, 990], [516, 948], [470, 992], [412, 970], [476, 1005], [456, 918], [470, 870]], RY = [650, 735, 830, 930, 1010, 1108, 1195, 1270];   // left and right end of every rib, and its height
const HEART = [752, 895], EYE = [352, 212], GA = [112, 475], GB = [66, 335], GC = [200, 38], BEAT = 1.15, TAU = Math.PI * 2;

export default function scene(k) {
  const { U, H, W, group, calm, looks: LK, byName } = k, soft = calm ? 0.45 : 1, L = () => LK[k.look], col = (c) => new THREE.Color().setRGB(...hex(c)), tmp = V(0, 0, 0), tmp2 = V(0, 0, 0);
  const LIGHT = V(0.35, 0.55, 0.78).normalize(), all = [];

  // ---- pieces, modelled flat over the drawing and wrapped round the arm here
  function piece(name, [hx, hy], opts = {}) {
    const P = k.solid(name, [hx, hy], opts), inv = P.frame.matrix.clone().invert(), rot = new THREE.Matrix3().setFromMatrix4(inv), p = V(0, 0, 0), n = V(0, 0, 0), t = V(0, 0, 0), up = V(0, 1, 0), hug = opts.hug ?? 1;
    for (const m of P.body.children) {
      const g = m.geometry, pos = g.attributes.position, art = g.attributes.aArt, nor = g.attributes.normal = g.attributes.normal.clone();
      for (let i = 0; i < pos.count; i++) {
        const s = k.surf(art.getX(i), art.getY(i)); p.copy(s.p).addScaledVector(s.n, pos.getZ(i)).applyMatrix4(inv); n.fromBufferAttribute(pos, i).lerp(p, hug); pos.setXYZ(i, n.x, n.y, n.z);
        t.set(s.n.z, 0, -s.n.x); p.set(0, 0, 0).addScaledVector(t, nor.getX(i)).addScaledVector(up, nor.getY(i)).addScaledVector(s.n, nor.getZ(i)).applyMatrix3(rot); n.fromBufferAttribute(nor, i).lerp(p, hug).normalize(); nor.setXYZ(i, n.x, n.y, n.z);
      }
      const f = m.material.uniforms.uFin.value; P.ink = [...(P.ink || []), [f, f.w]]; m.renderOrder = opts.order ?? 0;
    }
    for (const m of P.body.children) if (m.material.uniforms.uPart.value === 0) own(m);
    P.soft = opts.ink ?? 0.3; all.push(P); return P;
  }
  /** one mesh, many parts of the drawing: every loose lump takes the colour of the part it was modelled from, edges included */
  function own(m) {
    const g = m.geometry, art = g.attributes.aArt, ix = g.index.array, n = art.count, up = new Int32Array(n).map((_, i) => i), find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, at = new Map(), pos = g.attributes.position;
    for (let i = 0; i < n; i++) { const key = Math.round(pos.getX(i) / U * 4) + ',' + Math.round(pos.getY(i) / U * 4) + ',' + Math.round(pos.getZ(i) / U * 4), o = at.get(key); if (o === undefined) at.set(key, i); else up[find(i)] = find(o); }
    for (let i = 0; i < ix.length; i += 3) { up[find(ix[i])] = find(ix[i + 1]); up[find(ix[i + 1])] = find(ix[i + 2]); }
    const votes = new Map(), id = new Float32Array(n); for (let i = 0; i < n; i++) { const q = k.partAt(art.getX(i), art.getY(i)); if (!q || q.kind === 'ground' || q.kind === 'cave') continue; const r = find(i), v = votes.get(r) || votes.set(r, {}).get(r); v[q.id] = (v[q.id] || 0) + 1; }
    for (const [r, v] of votes) votes.set(r, +Object.entries(v).sort((a, b) => b[1] - a[1])[0][0]); for (let i = 0; i < n; i++) id[i] = votes.get(find(i)) || 0;
    g.setAttribute('aPart', new THREE.BufferAttribute(id, 1)); const M = m.material; M.vertexShader = 'attribute float aPart; varying float vPart;' + M.vertexShader.replace('vArt = aArt;', 'vArt = aArt; vPart = aPart;'); M.fragmentShader = 'varying float vPart;' + M.fragmentShader.replace('if (id < .5) { id = idAt(vArt);', 'if (id < .5) { id = floor(vPart + .5);');
  }

  // ---- the opening and the hollow behind it
  const chest = ['CAVE', 'V0', ...RIBS.flatMap((_, i) => (i < 7 ? ['R' + (i + 1), 'V' + (i + 1)] : ['R8']))], hole = k.hole(chest);
  const lip = piece('RIM', [800, 850], {}), bowl = piece('BOWL', [800, 850], {}), back = piece('BACK', [800, 850], {});
  const uWall = { value: [0, 1, 2, 3].map(() => new THREE.Color()) }, uBeat = { value: 0 }, uHeart = { value: new THREE.Vector2(...HEART) };
  for (const m of bowl.body.children) { const M = m.material; Object.assign(M.uniforms, { uWall, uBeat, uHeart });       // light from the heart falls on the wall in flat steps
    M.fragmentShader = `uniform vec3 uWall[4]; uniform vec2 uHeart; uniform float uBeat; varying vec2 vArt; varying vec3 vN, vP; varying float vAO, vFront; void main(){ vec2 q = (vArt - uHeart) * vec2(1., .72); float a = atan(q.y, q.x), r = length(q) * (1. + .05 * sin(a * 7.)) - 46. * uBeat, w = fwidth(r) + .01;
      vec3 c = mix(uWall[0], uWall[1], smoothstep(-w, w, r - 150.)); c = mix(c, uWall[2], smoothstep(-w, w, r - 215.)); c = mix(c, uWall[3], smoothstep(-w, w, r - 300.)); gl_FragColor = vec4(c, 1.); }`; }

  // ---- the ribs: two doors, hinged at their outer ends. swing 0 = shut, 1 = wide open
  let burst = -9, flex = -9, wide = 0, wideTo = 0;
  const swing = (i, side, t) => { const breath = 0.5 + 0.5 * Math.sin(t * 1.7 - i * 0.24), held = since(flex) < 0.55 && since(flex) > 0 ? -0.07 * Math.sin(since(flex) / 0.55 * Math.PI) : 0; return wide * (0.94 + 0.06 * breath) + (1 - wide) * (0.07 + 0.075 * breath * (0.6 + 0.4 * soft)) * settled + held; };
  let settled = 0; const since = (g) => k.now - g, lag = RIBS.map(() => [0, 0]);
  const doors = RIBS.flatMap(([x0, x1], i) => ['L', 'R'].map((s, j) => piece('R' + s + (i + 1), [j ? x1 - 10 : x0 + 12, RY[i]], { ink: 0, parts: j ? ['R' + (i + 1), 'V' + (i + 1)] : [], pose: (g, o, t, kick) => {
    const a = lag[i][j]; g.rotation.y = (j ? 1 : -1) * a * (j ? 0.92 : 1.02) * Math.min(o, 1); g.rotation.z = (j ? 1 : -1) * (i - 3.5) * 0.045 * a * Math.min(o, 1) + kick * Math.sin(kick * 26 + i) * 0.03; g.position.z = 0.003 * a * Math.min(o, 1); } })));
  const plate = piece('PLATE', [800, 540], { ink: 0.35, parts: ['PLATE', 'BOLT'], pose: (g, o, t, q) => { g.position.z = 0.0016 * wide * o + q * 0.002 * Math.abs(Math.sin(q * 16)); } });

  // ---- bones, sinew, muscle
  const pump = (s) => (g, o) => { g.position.z = 0.0011 * thump * s * soft * Math.min(o, 1); g.scale.setScalar(1 + 0.006 * thump * s * soft); }; let thump = 0;
  const sinew = piece('SIN', [440, 200], { parts: 'U', pose: pump(0.6), ink: 0.45 }), top = piece('TOP', [800, 300], { parts: 'T', pose: pump(0.8), ink: 0.6 }), bones = piece('BIG', [250, 950], { parts: ['BIGA', 'BIGB', 'LOWB', 'LOWC', 'CLAW'], pose: (g, o, t) => { g.position.z = 0.0008 * Math.sin(t * 0.9) * Math.min(o, 1); } }), muscle = piece('MUS', [380, 600], { parts: ['ST1', 'ST2', 'ST3', 'ST4', 'BS', 'MUSM', 'TN1', 'TN2'], pose: pump(1), ink: 0.6 }), far = piece('FAR', [1110, 700], { parts: 'F', pose: pump(1), ink: 0.6 });
  // the ring of light that runs out through the flesh with every beat
  const uRun = { value: -1 }, uRunC = { value: new THREE.Color() };
  for (const P of [sinew, top, muscle, far, bones]) for (const m of P.body.children) { const M = m.material; M.uniforms.uRun = uRun; M.uniforms.uRunC = uRunC; M.uniforms.uHeart = uHeart; M.fragmentShader = 'uniform float uRun; uniform vec3 uRunC; uniform vec2 uHeart;' + M.fragmentShader.replace('gl_FragColor = vec4(mix(c, lit,', 'float r_ = distance(vArt, uHeart) + 16. * sin(vArt.x * .05) + 12. * sin(vArt.y * .06), w_ = fwidth(r_) + .01, e_ = abs(r_ - uRun); if (uRun > 0.) { lit = mix(lit, mix(lit, uRunC, .55), smoothstep(w_, -w_, e_ - 46.)); lit = mix(lit, uRunC, smoothstep(w_, -w_, e_ - 15.)); } gl_FragColor = vec4(mix(c, lit,'); }

  // ---- gears: they rise out of their own drawing and turn; teeth 26 : 18 : 13
  const gears = [['GEARA', GA, 1, 10, 'GEAR'], ['GEARB', GB, -26 / 18, 3, 'GEAR2'], ['GEARC', GC, 1.9, 6, 'GEAR3'], ['PIN', [262, 392], -26 / 10, 18, 'GEAR']].map(([name, [x, y], ratio, z, part]) => {
    const f = k.frame(x, y), o = k.prop(name), spin = new THREE.Group(); spin.add(o); f.add(spin); spin.position.z = z * U; o.traverse((m) => { if (!m.isMesh) return; const a = m.geometry.attributes.aArt; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) + x, a.getY(i) + y); }); f.visible = false;
    return { f, spin, ratio, z, open: 0, to: 0, at: 9e9, part: byName[part] };
  });
  const gearBed = { open: 0 }; for (const p of k.parts) if (p.group === 'G' && p.name !== 'CLAW') p.plate = gearBed;
  let turn = 0, speed = 0, rush = 0;

  // ---- the heart
  const hf = k.frame(...HEART), heart = k.prop('HEART'), hs = new THREE.Group(); hs.add(heart); heart.scale.setScalar(1.22); const cog = k.prop('PIN'); cog.scale.set(0.95, 0.95, 0.5); cog.position.set(24 * U, -26 * U, 54 * U); heart.add(cog); hf.add(hs); hf.visible = false; let hOpen = 0, hTo = 0, beatAt = 0, beats = 0, hot = 0;
  const lub = (t) => (t < 0 ? 0 : Math.exp(-Math.pow((t - 0.09) / 0.06, 2)) + 0.62 * Math.exp(-Math.pow((t - 0.33) / 0.075, 2)));

  // ---- the eye in the sinew. It turns to whoever looks: the camera is read while drawing and used on the next frame.
  const ef = k.frame(...EYE, 0.8, -0.6), uE = { uGaze: { value: V(0, 0, 1) }, uLid: { value: 0 }, uPupil: { value: 0.2 }, uIris: { value: new THREE.Color() }, uWhite: { value: new THREE.Color() }, uSkin: { value: new THREE.Color() }, uL: { value: LIGHT } };
  const eye = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), new THREE.ShaderMaterial({ uniforms: uE, vertexShader: 'varying vec3 o, vN, vP; void main(){ o = position; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform vec3 uGaze, uIris, uWhite, uSkin, uL; uniform float uLid, uPupil; varying vec3 o, vN, vP;
      void main(){ vec3 d = normalize(o), g = normalize(uGaze), n = normalize(vN), v = normalize(-vP); float a = acos(clamp(dot(d, g), -1., 1.)), w = fwidth(a) + 1e-3; vec3 sx = normalize(cross(vec3(0., 1., 0.), g)), sy = cross(g, sx); vec2 q = vec2(dot(d, sx), dot(d, sy)); float an = atan(q.y, q.x);
        float l = dot(n, uL) * .5 + .5; vec3 c = uWhite * mix(.72, 1., step(.5, l)); float vein = abs(sin(an * 6. + 3. * sin(a * 7.))); c = mix(c, vec3(.86, .2, .22), .7 * step(.985, vein) * step(.78, a));
        vec3 i = mix(uIris * .55, uIris, step(.42 + .1 * step(.5, fract(an * 3.5)), a)); i = mix(i, uIris * .4, smoothstep(-w, w, a - .55)); c = mix(i, c, smoothstep(-w, w, a - .62));
        float p = max(abs(q.x) / uPupil, abs(q.y) / .46) * .5 + length(vec2(q.x / uPupil, q.y / .46)) * .5, pw = fwidth(p) + 1e-3; c = mix(vec3(.07, .03, .08), c, smoothstep(-pw, pw, p - 1.));
        float s = dot(n, normalize(uL + v)); c = mix(c, vec3(1.), smoothstep(.972, .976, s));
        float up = d.y - mix(-.06, .62, uLid) + .22 * d.x * d.x, lo = -d.y - mix(.06, .56, uLid) + .22 * d.x * d.x, lid = max(up, lo), lw = fwidth(lid) + 1e-3; vec3 sk = uSkin * mix(.66, 1., step(.48, l)); sk = mix(uSkin * .42, sk, smoothstep(-lw, lw, lid - .045)); c = mix(c, sk, smoothstep(-lw, lw, lid));
        gl_FragColor = vec4(c, 1.); }` }));
  const es = new THREE.Group(); es.add(eye); ef.add(es); ef.visible = false; eye.scale.set(104 * U, 74 * U, 62 * U); eye.position.z = -14 * U; let eOpen = 0, eTo = 0, lid = 0, lidTo = 0, blink = -9, nextBlink = 9e9; const seen = V(0, 0, 0.3), gaze = V(0, 0, 1), cam = V(0, 0, 0);
  eye.onBeforeRender = (r, s, c) => { seen.copy(eye.parent.worldToLocal(cam.setFromMatrixPosition(c.matrixWorld))); };

  // ---- two arteries out of the opening and round the arm. t 0..1 along; they grow, and light runs down them with every beat.
  const N = 170, SIDES = 9, uP = { value: [-1, -1, -1] }, uTube = { value: new THREE.Color() }, uPulse = { value: new THREE.Color() };
  const ang = (x) => (x / W - 0.5) * 2 * 1.55;
  const arteries = [[ang(985), ang(525) + TAU, 770, 700, 0.0095, 0.0019], [ang(490), ang(985) - TAU, 1090, 1200, 0.0085, 0.0017]].map(([a0, a1, y0, y1, off, r], w) => {
    const path = (t, out) => { const e = smooth(0, 0.055, t) * smooth(1, 0.955, t), y = y0 + (y1 - y0) * smooth(0, 1, t) + 34 * Math.sin(t * 15 + w * 2) * e; return k.around(y, a0 + (a1 - a0) * t, -0.011 + (0.011 + off + 0.0016 * Math.sin(t * 21 + w)) * e, out); };
    const pos = [], nor = [], at = [], idx = [], c = V(0, 0, 0), q = V(0, 0, 0), T = V(0, 0, 0), B = V(0, 0, 0), M = V(0, 0, 0), up = V(0, 1, 0);
    for (let i = 0; i <= N; i++) { const t = i / N; path(t, c); path(Math.min(1, t + 0.004), q); path(Math.max(0, t - 0.004), T); T.subVectors(q, T).normalize(); B.crossVectors(T, up).normalize(); M.crossVectors(B, T); for (let j = 0; j <= SIDES; j++) { const a = j / SIDES * TAU, x = Math.cos(a), y = Math.sin(a); nor.push(B.x * x + M.x * y, B.y * x + M.y * y, B.z * x + M.z * y); pos.push(c.x, c.y, c.z); at.push(t, r); if (i < N && j < SIDES) { const n = i * (SIDES + 1) + j; idx.push(n, n + 1, n + SIDES + 1, n + 1, n + SIDES + 2, n + SIDES + 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 2)); g.setIndex(idx);
    const uG = { value: 0 }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uG, uP, uTube, uPulse, uL: { value: LIGHT } },
      vertexShader: 'attribute vec2 aT; uniform float uG, uP[3]; varying float t, hot; varying vec3 vN, vP; void main(){ t = aT.x; hot = 0.; for (int i = 0; i < 3; i++) if (uP[i] >= 0.) hot = max(hot, 1. - abs(t - uP[i]) * 26.); float r = aT.y * smoothstep(0., .03, uG - t) * (1. + .55 * max(hot, 0.)); vec4 p = modelViewMatrix * vec4(position + normal * r, 1.); vP = p.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform float uG; uniform vec3 uTube, uPulse, uL; varying float t, hot; varying vec3 vN, vP; void main(){ if (t > uG) discard; vec3 n = normalize(vN), v = normalize(-vP); if (dot(n, v) < 0.) n = -n; float d = dot(n, uL) * .5 + .5; vec3 c = uTube * (d > .74 ? 1.08 : d > .48 ? .84 : .56); if (dot(n, normalize(uL + v)) > .965) c = mix(c, vec3(1.), .75); if (hot > .12) c = mix(uTube, uPulse, .6); if (hot > .42) c = uPulse; gl_FragColor = vec4(c, 1.); }' }));
    m.visible = false; m.frustumCulled = false; group.add(m);
    const cuffs = [0.09, 0.2, 0.34, 0.5, 0.66, 0.8, 0.91].map((t) => { const o = k.prop('CUFF'), a = V(0, 0, 0), b = V(0, 0, 0); path(t + 0.004, a); path(t - 0.004, b); path(t, o.position); o.quaternion.setFromUnitVectors(V(0, 0, 1), a.sub(b).normalize()); o.visible = false; group.add(o); return { o, t, s: r / (17 * U) }; });
    return { m, uG, cuffs };
  });
  let grow = 0, growTo = 0; const pulses = [-1, -1, -1]; let pn = 0;

  // ---- steam from the collar plate: solid little puffs, one draw call
  const SN = 14, puffs = Array.from({ length: SN }, () => ({ p: V(0, 0, 0), v: V(0, 0, 0), t: 9, r: 0 })), sg = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 11, 8), new THREE.ShaderMaterial({ uniforms: { uL: { value: LIGHT } }, vertexShader: 'varying vec3 vN; void main(){ vN = normalMatrix * mat3(instanceMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 uL; varying vec3 vN; void main(){ float d = dot(normalize(vN), uL) * .5 + .5; gl_FragColor = vec4(d > .5 ? vec3(1.) : vec3(.84, .82, .9), 1.); }' }), SN), M4 = new THREE.Matrix4(), Q0 = new THREE.Quaternion(), S3 = V(1, 1, 1); sg.visible = false; sg.frustumCulled = false; group.add(sg); let si = 0;
  function steam(x, y, dx, n) { for (let i = 0; i < (calm ? n / 2 : n); i++) k.later(i * 0.05, () => { const s = k.surf(x, y, 0.006), q = puffs[si++ % SN]; q.p.copy(s.p); q.v.set(dx * (0.03 + Math.random() * 0.03), 0.012 + Math.random() * 0.02, 0).addScaledVector(s.n, 0.03 + Math.random() * 0.02); q.t = 0; q.r = 0.0024 + Math.random() * 0.0022; }); }
  function moveSteam(dt) { let any = false; for (let i = 0; i < SN; i++) { const q = puffs[i]; q.t += dt; const u = q.t / 0.95; let s = 0; if (u < 1) { any = true; q.v.multiplyScalar(1 - 1.6 * dt); q.v.y += 0.03 * dt; q.p.addScaledVector(q.v, dt); s = q.r * smooth(0, 0.2, u) * (0.6 + 1.1 * u) * (1 - smooth(0.55, 1, u)); } sg.setMatrixAt(i, M4.compose(q.p, Q0, S3.setScalar(Math.max(s, 1e-6)))); } sg.visible = any; if (any) sg.instanceMatrix.needsUpdate = true; }
  function sparks(x, y, n, speed, lift = 0.012) { for (let i = 0; i < (calm ? n / 3 : n); i++) { const s = k.surf(x + (Math.random() - 0.5) * 200, y + (Math.random() - 0.5) * 260, lift), a = Math.random() * TAU; k.spark(s.p, tmp.set(Math.cos(a), Math.sin(a) + 0.5, 0).multiplyScalar(speed * (0.4 + Math.random())).addScaledVector(s.n, speed * (0.8 + Math.random())), [L().pulse, L().vein, L().brass][i % 3], 0.0006 + Math.random() * 0.0011, 0.8 + Math.random() * 0.9, 0.02); } }

  const setAll = (Ps, to, dur, delay = 0) => { for (const P of Ps) k.setOpen(P, to, dur, delay); };
  const fling = () => { burst = k.now; wideTo = 1; hot = 1; beatAt = k.now - BEAT; steam(590, 520, -1, 5); steam(1010, 560, 1, 5); sparks(...HEART, 34, 0.09); k.emit('doors'); };
  let shutAt = 9e9, nextShow = 9e9, ticked = 0;
  return {
    mid: HEART, hint: ['Tap a rib, gear or muscle', 'Tap the ribs or the eye'],
    begin() {
      const A = (t, f) => k.later(t, () => k.alive && f()); k.spread(...GA, 0, 2.2);
      gears.forEach((g, i) => { g.to = 1; g.at = k.now + 0.55 + i * 0.16; }); A(0.6, () => k.emit('tick')); A(0.95, () => { rush = 1; });
      A(0.9, () => { k.setOpen(bones, 1, 1); k.emit('bloom', 'B'); }); A(1.15, () => { k.setOpen(muscle, 1, 0.9); k.setOpen(sinew, 1, 1); }); A(1.4, () => { k.setOpen(top, 1, 0.9); k.setOpen(far, 1, 1, 0.1); k.emit('bloom', 'E'); });
      A(1.7, () => k.setOpen(plate, 1, 0.7)); RIBS.forEach((_, i) => A(1.75 + i * 0.1, () => { setAll([doors[i * 2], doors[i * 2 + 1]], 1, 0.6); k.emit('bone', i); }));
      A(2.75, () => { flex = k.now; }); A(2.9, () => { setAll([bowl, back, lip], 1, 0.25); hTo = 1; settled = 1; }); A(3.3, fling);
      A(4.1, () => { growTo = 1; k.emit('wave'); }); A(5.6, () => { eTo = 1; }); A(6.1, () => { lidTo = 1; nextBlink = k.now + 2.4; k.emit('bird'); }); shutAt = k.now + 8.6; nextShow = k.now + 17;
    },
    settle() { wideTo = 0; hTo = 0; eTo = 0; lidTo = 0; growTo = 0; settled = 0; hot = 0; rush = 0; shutAt = nextShow = nextBlink = 9e9; uRun.value = -1; pulses.fill(-1); for (const g of gears) { g.to = 0; g.at = k.now; } for (const q of puffs) q.t = Math.max(q.t, 0.75); },
    poke(g, p) {
      if (p && /EYE|SA$|SB$/.test(p.name)) { blink = k.now; lidTo = 1; k.emit('bird'); } else if (g === 'G') { rush = 1.6; k.emit('tick'); sparks(180, 420, 16, 0.07, 0.006); steam(230, 330, 1, 4); }
      else if (g === 'B' || g === 'V' || g === 'C') { fling(); for (const d of doors) d.kick = 1; shutAt = k.now + 5; nextShow = k.now + 14; } else { beatAt = k.now - BEAT; hot = 1; plate.kick = 1; k.emit('bloom', 'G'); }
    },
    update(dt, t) {
      const now = k.now, S = L(), alive = k.alive, run = (v, to, s) => v + (to - v) * Math.min(1, dt * s);
      for (const P of all) for (const [f, w] of P.ink) f.w = w * (1 + (P.soft - 1) * smooth(0.1, 0.9, P.open));
      if (now > shutAt) { wideTo = 0; shutAt = 9e9; } if (now > nextShow) { fling(); shutAt = now + 4.6; nextShow = now + 13; }
      // doors: thrown open with a little spring, closed slowly
      const b = since(burst); wide = wideTo ? (b < 0.75 ? Math.max(wide, 0) + (1 + 0.16 * Math.sin(clamp(b / 0.75, 0, 1) * Math.PI) - wide) * Math.min(1, dt * 9) : run(wide, 1, 5)) : run(wide, 0, alive ? 1.7 : 9);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) lag[i][j] = run(lag[i][j], alive || wide > 0.01 ? swing(i, j, t) : 0, alive ? 16 - i * 1.1 : 14);
      hole.open = bowl.open > 0.02; uWall.value.forEach((c, i) => c.setRGB(...hex(S.wall[i])));
      // the beat
      const every = hot > 0.5 ? BEAT * 0.72 : BEAT; hot = Math.max(0, hot - dt * 0.12); if (alive && hOpen > 0.4 && now - beatAt >= every) { beatAt = now; beats++; pulses[pn++ % 3] = 0; k.emit('beat', wide); if (wide > 0.6 && beats % 2 === 0) sparks(...HEART, 7, 0.05); }
      thump = alive ? lub(now - beatAt) : 0; uBeat.value = thump * (0.5 + 0.5 * wide); const r = (now - beatAt) * 1150; uRun.value = alive && hOpen > 0.4 && r < 1300 ? 120 + r : -1; uRunC.value.setRGB(...hex(S.pulse));
      hOpen = run(hOpen, hTo, alive ? 5 : 10); hf.visible = hOpen > 0.02; const beatS = 1 + 0.085 * thump * soft; hs.scale.set(hOpen * beatS, hOpen * (1 + 0.05 * thump * soft), hOpen * beatS); hs.position.set(0, 0.0012 * Math.sin(t * 1.3) * wide, (-0.0142 + 0.0245 * smooth(0, 1, wide)) * 1); hs.rotation.set(0.05 * Math.sin(t * 0.9) * wide, 0.16 * Math.sin(t * 0.7) * wide, 0.03 * Math.sin(t * 1.1));
      // gears tick over, one tooth at a time, faster when stirred
      rush = Math.max(0, rush - dt * 0.5); speed = run(speed, alive ? 1 : 0, 2); const tick = t * 1.6, step = Math.floor(tick) + backOut(clamp((tick % 1) / 0.4, 0, 1)); if (alive && Math.floor(tick) !== ticked) ticked = Math.floor(tick); turn += dt * rush * 3.2; gearBed.open = gears[0].open;
      for (const g of gears) { if (now >= g.at) g.open = clamp(g.open + (g.to > g.open ? dt / 0.7 : -dt / 0.45), 0, 1); const o = g.to ? backOut(g.open) : smooth(0, 1, g.open); g.f.visible = g.open > 0.01; g.spin.rotation.z = (turn + step * TAU / 26 * speed) * g.ratio * smooth(0.2, 1, g.open); g.spin.scale.set(1, 1, Math.max(0.01, o)); if (g.ratio === -2.6) g.spin.scale.setScalar(Math.max(0.01, o)); g.spin.position.z = (g.z * o + 2) * U; }
      // the eye
      eOpen = run(eOpen, eTo, 6); ef.visible = eOpen > 0.02; es.scale.set(1, 1, Math.max(0.01, eOpen)); es.position.z = -0.004 * (1 - eOpen); if (now > nextBlink) { blink = now; nextBlink = now + 2.5 + Math.random() * 3.5; } lid = run(lid, lidTo, 7); const bl = since(blink); uE.uLid.value = lid * (bl < 0.32 ? Math.abs(Math.cos(bl / 0.32 * Math.PI)) : 1) * (0.94 + 0.06 * Math.sin(t * 0.8));
      tmp.copy(seen).divide(tmp2.set(104, 74, 62)).normalize(); tmp.x += 0.16 * Math.sin(Math.floor(t * 0.7) * 2.4); tmp.y += 0.1 * Math.sin(Math.floor(t * 0.7) * 5.1); tmp.z = Math.max(tmp.z, 0.45); gaze.lerp(tmp.normalize(), Math.min(1, dt * 9)); uE.uGaze.value.copy(gaze); uE.uPupil.value = 0.15 + 0.08 * thump + 0.03 * Math.sin(t * 0.6); uE.uIris.value.setRGB(...hex(S.iris)); uE.uWhite.value.setRGB(...hex(S.white)); uE.uSkin.value.setRGB(...hex(byName.SA.fill || S.lid));
      // arteries
      grow = growTo ? Math.min(1.04, grow + dt / 2.1) : Math.max(0, grow - dt / 0.55); for (let i = 0; i < 3; i++) if (pulses[i] >= 0) { pulses[i] += dt * 0.62; if (pulses[i] > 1.1) pulses[i] = -1; } uP.value = pulses; uTube.value.setRGB(...hex(S.tube)); uPulse.value.setRGB(...hex(S.pulse));
      for (const a of arteries) { a.uG.value = grow; a.m.visible = grow > 0.005; for (const c of a.cuffs) { const s = smooth(0, 0.06, grow - c.t); c.o.visible = s > 0.01; c.o.scale.setScalar(c.s * Math.max(0.01, s)); } }
      moveSteam(dt); cog.rotation.z = -(turn + step * TAU / 13);
    },
  };
}
