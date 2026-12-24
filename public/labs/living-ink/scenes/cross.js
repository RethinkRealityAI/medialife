// Celtic cross: the stone wakes and nature takes it back.
// 1 the runes of the ring light up and rise one after another; 2 light runs out through the cracks; 3 the cross swells out of the arm, tears loose,
// turns once like a key in a lock and slams home, the ring starts to turn; 4 the two signs below flip over as rune stones; 5 ivy climbs the whole arm in a
// double helix, its leaves popping open behind the tip; 6 the gem flashes, rings of light run along the arm, the ivy flowers and a raven comes to sit on top.
// Then: the ring turns, runes chase, light pulses in the cracks, the raven looks about and now and then flies a round. The models come from Blender (cross.py).
import * as THREE from 'three';
import { V, clamp, smooth, backOut, hex } from '../tattoo.js';

export const model = true;
export const bed = [0, 0.03, 0.03, 0.36];   // the slot it lifts out of: unlit stone, not a black hole
// stone, ring, boss, gem, rune (the two signs) and gem2 colour the drawing; the rest is for what grows and lives on it
export const looks = {
  emerald: { label: 'Emerald', chip: ['#1fc97a', '#f2c23e', '#0e5a4a'], stone: '#dbe6da', stone2: '#93b8a8', CAP: '#c3d6c8', FOOT: '#6f9a8c', ring: '#0f7656', boss: '#f5b42e', gem: '#16d982', rune: '#12805f', gem2: '#ffd76a', glyph: '#f2c95a', lit: '#eaff8a', crack: '#1fd07f',
    leaf: '#2f9e4a', leaf2: '#1c7a4c', vein: '#a5dd6c', vine: '#4c7a35', bloom: '#ffffff', heart: '#ffc53a', raven: '#2b3163', raven2: '#4a5cb4', beak: '#4a4f72' },
  forge: { label: 'Forge', chip: ['#ff7a1a', '#ffd23e', '#5a2030'], stone: '#f3cfa8', stone2: '#cf8f63', CAP: '#e3b185', FOOT: '#a5633f', ring: '#861d1a', boss: '#ffb02a', gem: '#ff4a1f', rune: '#b3301f', gem2: '#ffd23e', glyph: '#f0a040', lit: '#fff08a', crack: '#ff6a1f',
    leaf: '#d9541e', leaf2: '#a8322a', vein: '#ffc04a', vine: '#6b3a2a', bloom: '#ffe9a8', heart: '#ff5a1f', raven: '#3d2233', raven2: '#83404c', beak: '#5c4350' },
  moon: { label: 'Moonlight', chip: ['#9fc4ff', '#ffffff', '#33408f'], stone: '#d3ddf8', stone2: '#8a9dd8', CAP: '#b7c5f0', FOOT: '#6a7dc0', ring: '#222f86', boss: '#fbf6e6', gem: '#4fd0ff', rune: '#4a5bd6', gem2: '#d8f6ff', glyph: '#d9e5ff', lit: '#c8fbff', crack: '#3fc4ff',
    leaf: '#3f8fa8', leaf2: '#4a63b8', vein: '#c4f0ee', vine: '#3b5a86', bloom: '#f6f2ff', heart: '#ffd98a', raven: '#262f66', raven2: '#4f66c6', beak: '#5663a0' },
};

const RING = [486.3, 548.5, 318.3, 332.7], IN = 0.705, NR = 24, PIVOT = [464, 530], BOSS = [505, 527], TAU = Math.PI * 2;   // as in cross.py
const LIGHT = V(0.35, 0.55, 0.78).normalize();
// flat, stepped light for the runes and the ivy; the same steps as the solids
const FRAG = `varying vec3 vN, vC, vP; uniform vec3 uL; void main(){ vec3 n = normalize(vN), v = normalize(-vP); if (dot(n, v) < 0.) n = -n; float d = dot(n, uL) * .5 + .5;
  vec3 c = vC * mix(vec3(.52, .5, .6), vec3(.84), step(.5, d)); c = mix(c, vC * 1.05 + .02, step(.76, d)); gl_FragColor = vec4(c, 1.); }`;

export default function scene(k) {
  const { U, byName, group, calm, surf, around, parts } = k, L = () => k.looks[k.look], S0 = surf(...PIVOT).p.z, R3 = (c) => new THREE.Color().setRGB(...hex(c));
  const skinZ = (x, y) => (surf(x, y).p.z - S0) / U;                                    // the arm's curve in art pixels, 0 at the pivot
  // the models are shaped for a round arm. On a printed picture (flat) their feet are pulled up to the paper.
  const round = clamp(skinZ(170, 530) / -87, 0, 1), curve = (x, y) => (round > 0.6 ? skinZ(x, y) : skinZ(x, y) / Math.max(round, 0.02)), flatten = (x, y, z) => { if (round > 0.6) return z; const s = Math.min(0, curve(x, y)); return (z - s) * 60 / (60 + 0.45 * -s) + skinZ(x, y); };
  function fit(P, [px, py]) { if (round > 0.6) return; const z0 = skinZ(px, py); for (const m of P.body.children) { const p = m.geometry.attributes.position, a = m.geometry.attributes.aArt; for (let i = 0; i < p.count; i++) p.setZ(i, (flatten(a.getX(i), a.getY(i), p.getZ(i) / U + z0) - z0) * U); p.needsUpdate = true; } }

  // ---- the cross, its cracks and its ring move as one. hero = seconds since it tore loose
  let hero = -1, hop = 0; const HERO = 1.75;
  const pose = (g, o, t) => {
    let up = 0, turn = 0, tip = 0, sx = 0;
    if (hero >= 0 && hero < HERO) { const h = hero; sx = (calm ? 0 : 0.0006) * Math.sin(h * 90) * smooth(0, 0.1, h) * smooth(0.42, 0.3, h); up = -0.0009 * smooth(0, 0.3, h) * smooth(0.42, 0.34, h) + (calm ? 0.006 : 0.021) * smooth(0.36, 0.72, h) * (1 - Math.pow(clamp((h - 1.42) / 0.2, 0, 1), 2)); turn = calm ? 0 : TAU * smooth(0.5, 1.45, h); tip = 0.3 * smooth(0.4, 0.75, h) * smooth(1.45, 1.15, h);
      if (h > 1.62) up = 0.0011 * Math.sin((h - 1.62) / 0.13 * Math.PI); }
    if (hop > 0) up += 0.0016 * Math.abs(Math.sin(hop * Math.PI * 2)) * hop;
    const px = (BOSS[0] - PIVOT[0]) * U, c = Math.cos(-turn), s = Math.sin(-turn); g.rotation.set(-tip, tip * 0.6, -turn, 'XYZ'); g.position.set((px - px * c + sx) * o, -px * s * o, up * o);
  };
  const C = k.solid('C', PIVOT, { parts: 'C', pose }), ring = k.solid('R', PIVOT, { parts: 'R', pose }), K = k.solid('K', PIVOT, { pose }); for (const p of [C, ring, K]) fit(p, PIVOT);
  // light in the cracks: runs out from the boss, then pulses
  const crackU = { uFar: { value: 0 }, uPulse: { value: -1 }, uLit: { value: R3('#ffffff') } };
  for (const m of K.body.children) m.material = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...crackU, uOpen: C.uOpen },
    vertexShader: `attribute vec3 aFlat; attribute vec2 aArt; uniform float uOpen; varying vec2 vA; void main(){ vA = aArt; vec3 q = mix(aFlat, position, clamp(uOpen, 0., 1.)); q.z += position.z * max(uOpen - 1., 0.) * 1.4; gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }`,
    fragmentShader: `varying vec2 vA; uniform float uFar, uPulse; uniform vec3 uLit; void main(){ float d = distance(vA, vec2(505., 527.)); if (d > uFar) discard; vec3 c = uLit * .86; if (abs(d - uPulse) < 60. || d > uFar - 40.) c = mix(uLit, vec3(1.), .7); gl_FragColor = vec4(c, 1.); }` });

  // ---- the runes: one mesh, bent onto the ring by its shader. aI = which rune, uOn = how far it stands up, uLit = how bright
  const N = 49, zSkin = [new Float32Array(N), new Float32Array(N)], zTop = [new Float32Array(N), new Float32Array(N)], runeOn = new Float32Array(NR), runeLit = new Float32Array(NR);
  for (let s = 0; s < 2; s++) for (let i = 0; i < N; i++) { const f = i / (N - 1) * TAU, r = s ? 1 : IN, x = RING[0] + RING[2] * r * Math.cos(f), y = RING[1] + RING[3] * r * Math.sin(f); zSkin[s][i] = (skinZ(x, y) + 3) * U; zTop[s][i] = flatten(x, y, 0.55 * curve(x, y) + 22) * U; }
  const runeU = { uL: { value: LIGHT }, uSpin: { value: 0 }, uFlat: { value: 1 }, uZi: { value: new Float32Array(N) }, uZo: { value: new Float32Array(N) }, uOn: { value: runeOn }, uLit: { value: runeLit }, uC: { value: R3('#ffffff') }, uHot: { value: R3('#ffffff') } };
  const runes = (() => {
    const pos = [], nor = [], who = []; for (let i = 0; i < NR; i++) for (const m of k.prop('RUNE' + (i * 5) % 8).children) { const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, p = g.attributes.position, n = g.attributes.normal; for (let j = 0; j < p.count; j++) { pos.push(p.getX(j) / U, p.getY(j) / U, p.getZ(j) / U); nor.push(n.getX(j), n.getY(j), n.getZ(j)); who.push(i); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aI', new THREE.Float32BufferAttribute(who, 1));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: runeU, fragmentShader: FRAG.replace('void main(){', 'varying vec2 vA; uniform float uFlat; void main(){ if (uFlat > .5 && ((vA.y < 540. ? vA.x > 414. && vA.x < 620. : vA.x > 400. && vA.x < 596.) || (vA.y > 463. && vA.y < 642. && vA.x < 505.) || (vA.y > 474. && vA.y < 634. && vA.x > 505.))) discard;'), vertexShader: `attribute float aI; uniform float uSpin, uZi[${N}], uZo[${N}], uOn[${NR}], uLit[${NR}]; uniform vec3 uC, uHot; varying vec3 vN, vC, vP; varying vec2 vA;
      void main(){ int i = int(aI + .5); float on = uOn[i], u = ${U.toFixed(9)}, f = ${(-Math.PI / 2).toFixed(6)} + aI / ${NR}. * ${TAU.toFixed(6)} + uSpin + position.x / 290., r = ${((1 + IN) / 2).toFixed(4)} + position.y / 320., cs = cos(f), sn = sin(f);
        float a = fract(f / ${TAU.toFixed(6)}) * ${N - 1}., w = fract(a); int j = int(a); float z = mix(mix(uZi[j], uZi[j + 1], w), mix(uZo[j], uZo[j + 1], w), (r - ${IN}) / ${(1 - IN).toFixed(4)});
        vec3 T = normalize(vec3(-${RING[2]} * sn, -${RING[3]} * cs, 0.)), O = normalize(vec3(${RING[2]} * cs, -${RING[3]} * sn, 0.)); vN = normalMatrix * (T * normal.x + O * normal.y + vec3(0., 0., normal.z)); vC = mix(uC, uHot, uLit[i]);
        vA = vec2(${RING[0]} + ${RING[2]} * r * cs, ${RING[1]} + ${RING[3]} * r * sn); vec4 p = modelViewMatrix * vec4((${(RING[0] - PIVOT[0]).toFixed(2)} + ${RING[2]} * r * cs) * u, (${(PIVOT[1] - RING[1]).toFixed(2)} - ${RING[3]} * r * sn) * u, z + position.z * u * on - 9. * u * step(on, .01), 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }` }));
    m.frustumCulled = false; m.visible = false; ring.inner.add(m); return m; })();
  let runeT = -1, runeOff = -1, spin = 0, speed = 0, chase = 0, race = 0;

  // ---- a glint on the gem: a flat four-point star
  const flat = (c) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uC: { value: R3(c) } }, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, 1.); }' });
  const star = (() => { const s = new THREE.Shape(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, r = (i % 2 ? 0.13 : i % 4 ? 0.62 : 1) * 95 * U; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } const m = new THREE.Mesh(new THREE.ShapeGeometry(s), flat('#ffffff')), h = new THREE.Group(); h.position.set((462 - PIVOT[0]) * U, (PIVOT[1] - 488) * U, 112 * U); h.add(m); C.inner.add(h); m.visible = false; return m; })();
  let glint = 9, glintAt = 0; const flash = () => { glint = 0; byName.BO.flash = 1; };

  // ---- rings of light that run along the arm
  const halo = [1, -1].map((dir) => { const n = 72, p = [], ix = []; for (const [y0, y1] of [[0.5, -0.5], [-1.7, -2]]) for (let i = 0; i <= n; i++) { const a = i / n * TAU, b = p.length / 3; p.push(Math.sin(a), y0 * dir, Math.cos(a), Math.sin(a), y1 * dir, Math.cos(a)); if (i < n) ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, flat('#ffffff')); m.visible = false; m.frustumCulled = false; group.add(m); return { m, dir, t: 9 }; }), hA = V(0, 0, 0), hB = V(0, 0, 0);

  // ---- the two signs, as rune stones
  const sign = (n, at, mid) => { const P = k.solid(n, at, { parts: n, pose: (g, o, t, kick) => { const q = calm ? 0 : kick * kick * (3 - 2 * kick) * TAU, px = (mid - at[0]) * U; g.rotation.set(0, -q, 0); g.position.set((px - px * Math.cos(q)) * o, 0, (-px * Math.sin(q) + 0.0125 * Math.sin(Math.PI * Math.pow(kick, 0.8))) * o); } }); fit(P, at); for (const m of P.body.children) if (byName[n === 'A' ? 'RH' : 'ING'].id === m.material.uniforms.uPart.value) m.material.fragmentShader = m.material.fragmentShader.replace('gl_FragColor', 'c *= .68; lit *= .68; gl_FragColor'); return P; };   // black ink takes colour lighter than it is
  const signs = { A: sign('A', [437, 1388], 455), G: sign('G', [428, 1690], 440) };

  // ---- ivy: everything in it knows the second at which the growing tip gets there (aT), so one number grows it all
  const ivyU = { uL: { value: LIGHT }, uGrow: { value: 0 }, uTime: { value: 0 }, uShake: { value: 0 }, uC: { value: R3('#ffffff') } }, bloomU = { ...ivyU, uGrow: { value: 0 } };
  const stems = { p: [], n: [], c: [], t: [], i: [] }, leaves = [], blooms = []; let ivyEnd = 0;
  /** a stem through points; secs = [start, end] of its growth. Returns a function: 0..1 along it -> { p, t(angent), at } */
  function stem(pts, r0, r1, secs, seg) {
    const cu = new THREE.CatmullRomCurve3(pts), n = seg || Math.round(cu.getLength() / 0.0026), P = cu.getSpacedPoints(n), base = stems.t.length, t = V(0, 0, 0), a = V(0, 0, 0), b = V(0, 0, 0), up = V(0.3, 0.2, 1).normalize(), at = (f) => secs[0] + (secs[1] - secs[0]) * f;
    for (let i = 0; i <= n; i++) { t.copy(P[Math.min(n, i + 1)]).sub(P[Math.max(0, i - 1)]).normalize(); a.copy(up).addScaledVector(t, -up.dot(t)).normalize(); up.copy(a); b.crossVectors(t, a); const r = r0 + (r1 - r0) * i / n;
      for (let j = 0; j < 6; j++) { const w = j / 6 * TAU, nx = a.x * Math.cos(w) + b.x * Math.sin(w), ny = a.y * Math.cos(w) + b.y * Math.sin(w), nz = a.z * Math.cos(w) + b.z * Math.sin(w); stems.p.push(P[i].x, P[i].y, P[i].z); stems.n.push(nx, ny, nz); stems.c.push(r); stems.t.push(at(i / n)); if (i < n) { const q = base + i * 6 + j, s = base + i * 6 + (j + 1) % 6; stems.i.push(q, s, q + 6, s, s + 6, q + 6); } } }
    ivyEnd = Math.max(ivyEnd, secs[1]); return (f) => { const i = clamp(Math.round(f * n), 1, n - 1); return { p: P[i], t: P[i + 1].clone().sub(P[i - 1]).normalize(), at: at(f) }; };
  }
  const axis = V(0, 0, 0), outOf = (p) => { const y = k.H / 2 - p.y / U, c = k.tube(y); return axis.set(p.x - (c[0] - k.W / 2) * U, 0, (p.z + 0.03) * 1.3).normalize().clone(); };
  const M = new THREE.Matrix4(), rnd = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  function leafAt(q, side, size, n = outOf(q.p), lean = 0.45) {
    const b = n.clone().cross(q.t).normalize(), x = b.multiplyScalar(side).addScaledVector(q.t, lean + rnd() * 0.3).addScaledVector(n, 0.24 + rnd() * 0.25).normalize(), z = n.clone().addScaledVector(x, -n.dot(x)).normalize(), y = z.clone().cross(x);
    M.makeBasis(x, y, z).scale(axis.setScalar(size)).setPosition(q.p.x + n.x * 0.0004, q.p.y, q.p.z + n.z * 0.0004); leaves.push({ m: M.clone(), t: q.at + 0.12 });
  }
  function bloomAt(q, size, side = 1, n = outOf(q.p)) { const b = n.clone().cross(q.t).normalize(), z = n.clone().addScaledVector(b, 0.35 * side).normalize(), x = q.t.clone().addScaledVector(z, -q.t.dot(z)).normalize(), y = z.clone().cross(x); M.makeBasis(x, y, z).scale(axis.setScalar(size)); const p = q.p.clone().addScaledVector(b, side * 0.0022).addScaledVector(n, 0.0016); M.setPosition(p.x, p.y, p.z); blooms.push({ m: M.clone(), t: blooms.length * 0.11 }); }
  function curl(q, side, size, n = outOf(q.p)) { const b = n.clone().cross(q.t).normalize().multiplyScalar(side), pts = []; for (let i = 0; i <= 22; i++) { const f = i / 22, a = f * f * 11, r = (1 - f) * 0.5 + 0.06; pts.push(q.p.clone().addScaledVector(q.t, size * (f * 1.5 * (1 - f * 0.35) + r * Math.sin(a) * f)).addScaledVector(b, size * (f * 1.05 - r * (1 - Math.cos(a)) * f * 1.1)).addScaledVector(n, 0.0012 + size * 0.35 * Math.sin(f * 2.6))); } stem(pts, 0.00032, 0.00016, [q.at, q.at + 0.7], 44); }
  {
    const lerpAng = (K_, y) => { let i = 0; while (i < K_.length - 2 && y < K_[i + 1][0]) i++; const [a, b] = [K_[i], K_[i + 1]], f = (a[0] - y) / (a[0] - b[0]), m = (j) => (j <= 0 || j >= K_.length - 1 ? (K_[clamp(j + (j <= 0 ? 1 : 0), 1, K_.length - 1)][1] - K_[clamp(j - (j <= 0 ? 0 : 1), 0, K_.length - 2)][1]) / (K_[clamp(j - (j <= 0 ? 0 : 1), 0, K_.length - 2)][0] - K_[clamp(j + (j <= 0 ? 1 : 0), 1, K_.length - 1)][0]) : (K_[j + 1][1] - K_[j - 1][1]) / (K_[j - 1][0] - K_[j + 1][0])), h = a[0] - b[0], f2 = f * f, f3 = f2 * f; return a[1] * (2 * f3 - 3 * f2 + 1) + b[1] * (3 * f2 - 2 * f3) + h * (m(i) * (f3 - 2 * f2 + f) + m(i + 1) * (f3 - f2)); };
    const P = Math.PI, helix = (K_, over, secs) => { const pts = []; const y0 = K_[0][0], y1 = K_[K_.length - 1][0]; for (let y = y0; y >= y1; y -= 12) { const a = lerpAng(K_, y) + 0.05 * Math.sin(y * 0.031), hump = over ? smooth(0.6, 0.36, Math.abs(a - over)) : 0; pts.push(around(y + 9 * Math.sin(a * 5.3 + y0) * (1 - hump), a, 0.0008 + (0.0078 * Math.max(round, 0.7)) * hump + 0.0004 * Math.sin(y * 0.05))); } return stem(pts, 0.00068, 0.0003, secs); };
    const one = helix([[1846, -0.25], [1535, P], [1236, 2 * P], [950, 3 * P], [240, 3.35 * P], [96, 3.72 * P], [60, 3.9 * P]], 0, [0, 2.7]), two = helix([[1846, -P * 0.95], [1538, 0], [1236, P], [952, 2 * P], [720, 2.9 * P], [150, 3.25 * P]], 2 * P, [0.15, 2.6]);
    // leaves all the way, small towards the tips, none where they would hide a sign or the plait
    for (const [v, n, s0] of [[one, 40, 1], [two, 34, -1]]) for (let i = 0; i < n; i++) { const f = (i + 0.6) / n, q = v(f), ay = k.H / 2 - q.p.y / U, ax = q.p.x / U + k.W / 2, front = q.p.z > -0.012; if (front && ax > 425 && ax < 560 && ay > 700 && ay < 1130) continue; leafAt(q, (i % 2 ? 1 : -1) * s0, (0.66 + rnd() * 0.5) * (1 - 0.3 * f) * (front && ay > 1190 && ay < 1290 ? 0.8 : 1)); }
    // shoots that climb onto the stone: points as art x, y and height over the stone (s) or the skin
    const on = (x, y, h, stone) => surf(x, y, (h + (stone ? 0.45 * Math.abs(curve(x, y)) * 60 / (round > 0.6 ? 60 : 60 + 0.45 * Math.abs(curve(x, y))) : 0)) * U).p;
    const tR = two(0.74).at, right = stem([on(700, 905, 6), on(716, 850, 12), on(712, 800, 34, 1), on(676, 742, 42, 1), on(640, 700, 26), on(622, 668, 40, 1), on(634, 632, 56, 1), on(662, 610, 60, 1)], 0.0005, 0.00026, [tR, tR + 1.1]);
    const left = stem([on(128, 800, 6), on(150, 745, 10), on(182, 700, 40, 1), on(196, 640, 52, 1), on(178, 560, 66, 1), on(196, 480, 60, 1), on(236, 424, 40, 1), on(276, 372, 38, 1)], 0.0005, 0.00026, [1.7, 2.9]);
    const NZ = V(0, 0, 1); for (const [v, n, s] of [[right, 8, 1], [left, 10, 1]]) for (let i = 0; i < n; i++) { const q = v((i + 0.4) / n); leafAt(q, (i % 2 ? 1 : -1) * s, 0.62 - 0.02 * i, NZ.clone().lerp(outOf(q.p), 0.5).normalize()); }
    for (const [v, f, s, z] of [[one, 0.03, 1, 0.006], [one, 0.4, -1, 0.0065], [one, 0.435, 1, 0.005], [one, 0.985, 1, 0.006], [two, 0.19, 1, 0.0055], [two, 0.235, -1, 0.0055], [two, 0.56, 1, 0.006], [two, 0.665, -1, 0.007], [right, 0.98, 1, 0.0042], [left, 0.98, -1, 0.0046]]) curl(v(f), s, z);
    for (const [v, f, s] of [[one, 0.415, 1], [two, 0.53, 1], [one, 0.95, -1], [right, 0.33, 1], [left, 0.5, -1], [two, 0.21, -1], [one, 0.05, -1], [left, 0.86, 1], [two, 0.68, -1], [one, 0.37, 1], [right, 0.8, -1], [one, 0.9, 1]]) bloomAt(v(f), 0.62 + rnd() * 0.22, s);
  }
  const vines = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(stems.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(stems.n, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(stems.c, 1)); g.setAttribute('aT', new THREE.Float32BufferAttribute(stems.t, 1)); g.setIndex(stems.i);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: ivyU, fragmentShader: FRAG, vertexShader: `attribute float aR, aT; uniform float uGrow; uniform vec3 uC; varying vec3 vN, vC, vP; void main(){ float o = clamp((uGrow - aT) / .3, 0., 1.); o = sqrt(o) * (1. + .5 * o * (1. - o)); vN = normalMatrix * normal; vC = uC; vec4 p = modelViewMatrix * vec4(position + normal * aR * o, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }` }));
    m.frustumCulled = false; group.add(m); return m; })();
  /** many copies of a modelled thing that pop open when the growth reaches them */
  function sprout(name, list, uni) {
    const t = new THREE.InstancedBufferAttribute(new Float32Array(list.map((l) => l.t)), 1), s = new THREE.InstancedBufferAttribute(new Float32Array(list.map(() => rnd() * 50)), 1);
    return k.prop(name).children.map((c) => { const g = c.geometry.clone(); g.setAttribute('iT', t); g.setAttribute('iS', s); const cu = { value: R3('#ffffff') }, cu2 = { value: R3('#ffffff') };
      const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...uni, uC: cu, uC2: cu2 }, fragmentShader: FRAG, vertexShader: `attribute float iT, iS; uniform float uGrow, uTime, uShake; uniform vec3 uC, uC2; varying vec3 vN, vC, vP;
        void main(){ float o = clamp((uGrow - iT) / .55, 0., 1.), q = o - 1.; o = o <= 0. ? 0. : 1. + 2.7 * q * q * q + 1.7 * q * q; vC = fract(iS * 3.7) < .42 ? uC2 : uC;
          float a = .09 * sin(uTime * 1.6 + iS) + uShake * .5 * sin(uTime * 34. + iS * 3.) - (1. - min(o, 1.)) * 1.2, b = .07 * sin(uTime * 1.3 + iS * 2.) + uShake * .35 * sin(uTime * 29. + iS); mat3 X = mat3(1., 0., 0., 0., cos(b), sin(b), 0., -sin(b), cos(b)), Y = mat3(cos(a), 0., -sin(a), 0., 1., 0., sin(a), 0., cos(a)); mat3 Q = Y * X;
          vN = normalMatrix * mat3(instanceMatrix) * (Q * normal); vec4 p = modelViewMatrix * instanceMatrix * vec4(Q * position * o, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }` }), list.length);
      list.forEach((l, i) => m.setMatrixAt(i, l.m)); m.frustumCulled = false; m.visible = false; group.add(m); return { m, c: cu.value, c2: cu2.value }; });
  }
  const leafM = sprout('LEAF', leaves, ivyU), bloomM = sprout('BLOOM', blooms, bloomU); let grow = 0, growTo = 0, bloom = 0, shake = 0;

  // ---- the raven. Its own units are art pixels; it perches on the top face of the cross
  const raven = new THREE.Group(), head = new THREE.Group(), wings = []; raven.visible = false; group.add(raven); raven.add(k.prop('RAVEN'), head); head.position.set(42 * U, 121 * U, 0); head.add(k.prop('RHEAD'));
  for (const s of [1, -1]) { const h = new THREE.Group(), a = k.prop('WINGIN'), b = k.prop('WINGOUT'); h.position.set(21 * U, 82 * U, 24 * U * s); h.scale.z = s; h.add(a, b); raven.add(h); wings.push([a, b]); }
  const RS = 1.2, LAP = calm ? 6.5 : 4.6, seat = V(0, 0, 0), pos = V(0, 0, 0), next = V(0, 0, 0), fw = V(1, 0, 0), side = V(0, 0, 1), up = V(0, 1, 0), QS = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.42, 0.04)), Q = new THREE.Quaternion(), QT = new THREE.Quaternion();
  let ravenOn = false, rs = 0, fly = -1, rest = 0, fold = 0, look = 0, lookTo = 0, nod = 0, nodTo = 0, lookAt = 0, caw = 9, lapDir = 1;
  /** one lap round the arm, from the perch to the perch; u 0..1 */
  function lap(u, out) { const e = smooth(0, 0.2, u) * smooth(1, 0.8, u), a = u * TAU * lapDir, r = 0.066; out.set(Math.sin(a) * r, seat.y - 0.034 * Math.sin(u * Math.PI) + 0.008 * Math.sin(u * TAU * 2), Math.cos(a) * r * 0.86 - 0.012); out.lerp(seat, 1 - e); out.y += 0.013 * Math.sin(Math.min(1, u / 0.2) * Math.PI) * (u < 0.2 ? 1 : 0) + 0.014 * Math.sin(clamp((u - 0.8) / 0.2, 0, 1) * Math.PI); out.z += 0.006 * (1 - e) * Math.sin(u * Math.PI); return out; }
  const takeOff = (u = 0) => { if (fly >= 0) return; fly = u; lapDir = u ? 1 : -lapDir; };

  const chips = (n, sp) => k.burst(505, 640, n, [L().stone, L().stone2, L().FOOT], sp);
  let dust = 0, auto = 0; const fp = V(0, 0, 0), fv = V(0, 0, 0);
  return {
    mid: [505, 530], hint: ['Tap a stone or the ring', 'Tap the cross or the ring'],
    begin() {
      const go = (t, f) => k.later(t, () => k.alive && f());
      k.spread(505, 530, 0, 1.9); runeT = k.now + 0.25; runeOff = -1; k.emit('bloom', 'A');
      go(1.35, () => { crackU.uFar.value = 60; k.emit('fire'); });
      go(2.05, () => { for (const p of [C, ring, K]) k.setOpen(p, 1, 0.85); chips(22, 0.03); k.emit('mandala'); });
      go(2.75, () => { hero = 0; });
      go(2.75 + 1.62, () => { chips(44, 0.055); flash(); k.wave(); k.emit('wave'); chase = 0; race = 1.2; });
      ['A', 'G'].forEach((s, i) => go(4.65 + i * 0.35, () => { k.setOpen(signs[s], 1, 0.8); signs[s].kick = 1; const c = byName[s === 'A' ? 'RH' : 'ING'].c; k.burst(c[0], c[1], 10, [L().gem2, L().lit]); k.emit('bloom', 'GH'[i]); }));
      go(4.5, () => { growTo = ivyEnd + 1.6; k.emit('butterflies'); });
      go(7.2, () => { flash(); race = 1.6; for (const h of halo) h.t = 0; bloom = 0.001; k.burst(505, 530, 26, [L().gem, L().lit, '#ffffff'], 0.05); k.emit('tune'); });
      go(7.3, () => { ravenOn = true; takeOff(0.42); k.emit('bird'); });
      auto = k.now + 14;
    },
    settle() { runeT = -1; runeOff = k.now; growTo = 0; bloom = 0; ravenOn = false; hero = -1; hop = 0; race = 0; shake = 0; },
    poke(g, part) {
      const c = part.c; shake = Math.max(shake, 0.55);
      if (g === 'R') { race = Math.max(race, 2.4); k.burst(c[0], c[1], 14, [L().glyph, L().lit]); k.emit('mandala'); }
      else if (signs[g]) { signs[g].kick = 1; k.burst(c[0], c[1], 14, [L().gem2, L().lit]); k.emit('bloom', g === 'A' ? 'D' : 'C'); }
      else { flash(); hop = 1; race = Math.max(race, 1.5); crackU.uPulse.value = 0; for (const h of halo) if (h.t > 1.2) h.t = 0; chips(16, 0.035); if (ravenOn && fly < 0 && rest > 1) takeOff(); k.emit('bloom', 'B'); }
    },
    update(dt, time) {
      const l = L(), now = k.now, open = C.open, slow = calm ? 0.45 : 1;
      if (hero >= 0) { hero += dt * (calm ? 0.8 : 1); if (hero > HERO) hero = -1; } hop = Math.max(0, hop - dt / 0.7);
      // ring and runes
      race = Math.max(0, race - dt); speed += (((open > 0.5 ? 0.2 : 0) + (race > 0 ? 2.6 * smooth(0, 0.8, race) : 0)) * slow - speed) * Math.min(1, dt * 4); spin = (spin + speed * dt) % TAU; chase = (chase + dt * (race > 0 ? 34 : 6.5) * slow) % NR;
      let any = false; const o = clamp(open, 0, 1), over = Math.max(0, open - 1) * 1.4;
      for (let i = 0; i < NR; i++) { const t = runeT > 0 ? (now - runeT - i * 0.062) / 0.42 : -1; if (runeOff >= 0) { runeOn[i] *= Math.exp(-dt * 9); if (runeOn[i] < 0.02) runeOn[i] = 0; } else runeOn[i] = t > 0 ? Math.max(0, backOut(Math.min(1, t))) : 0;
        if (runeOn[i] > 0) any = true; let d = 99; for (let j = 0; j < 3; j++) { const q = (((chase + j * NR / 3 - i) % NR) + NR) % NR; if (q < d) d = q; } runeLit[i] = t > 0 && t < 2.2 ? 1 : d < 1.4 ? 1 : d < 2.6 ? 0.55 : 0; }
      if (runeOff >= 0 && !any) { runeOff = -1; spin = 0; } runes.visible = any; runeU.uSpin.value = spin; runeU.uFlat.value = open < 0.12 ? 1 : 0;   // still flat: only where the ring is drawn, not across the stone
       runeU.uC.value.setRGB(...hex(l.glyph)); runeU.uHot.value.setRGB(...hex(l.lit));
      if (any) for (let i = 0; i < N; i++) { runeU.uZi.value[i] = zSkin[0][i] + (zTop[0][i] - zSkin[0][i]) * o + zTop[0][i] * over; runeU.uZo.value[i] = zSkin[1][i] + (zTop[1][i] - zSkin[1][i]) * o + zTop[1][i] * over; }
      // light in the cracks
      const cf = crackU.uFar, cp = crackU.uPulse; if (k.alive && cf.value > 0) cf.value = Math.min(900, cf.value + dt * 780); else if (!k.alive) cf.value = Math.max(0, cf.value - dt * 1500);
      cp.value = cf.value >= 900 ? (cp.value > 1500 ? -200 : cp.value + dt * 420 * slow) : -200; crackU.uLit.value.setRGB(...hex(l.crack)); K.body.visible = cf.value > 0; if (open <= 0.004) K.inner.position.set(0, 0, 0);
      // gem glint
      glint += dt; if (k.alive && open > 0.9 && hero < 0 && now > glintAt) { glintAt = now + 3.4; if (glint > 1.5) glint = 0; } const gs = glint < 0.7 ? Math.sin(glint / 0.7 * Math.PI) : 0; star.visible = gs > 0.02 && open > 0.5; if (star.visible) { star.scale.setScalar(gs); star.rotation.z = glint * 1.6 - 0.5; }
      // rings of light
      for (const h of halo) { h.t += dt * slow; const u = h.t / 1.25; h.m.visible = u < 1 && k.alive; if (!h.m.visible) continue; const y = 527 + h.dir * smooth(-0.35, 1, u) * 1380 * (h.dir > 0 ? 1 : 0.42), ex = 0.0125 * smooth(1.15, 0.25, u) + 0.002; around(y, 0, ex, hA); around(y, Math.PI, ex, hB); h.m.position.set((hA.x + hB.x) / 2, hA.y, (hA.z + hB.z) / 2); around(y, Math.PI / 2, ex, hB); h.m.scale.set(hB.x - h.m.position.x, 0.0019 * Math.sin(Math.PI * Math.min(1, u * 1.02)) + 0.0002, hA.z - h.m.position.z); h.m.material.uniforms.uC.value.setRGB(...hex(l.lit)); }
      // ivy
      grow = growTo ? Math.min(growTo, grow + dt * (calm ? 0.7 : 1)) : Math.max(0, Math.min(grow, ivyEnd + 0.6) - dt * 5.6); if (bloom) bloom = Math.min(4, bloom + dt); bloomU.uGrow.value = bloom ? bloom : Math.max(0, Math.min(bloomU.uGrow.value, 2) - dt * 4); shake = Math.max(0, shake - dt * 0.8);
      ivyU.uGrow.value = grow; ivyU.uTime.value = time; ivyU.uShake.value = shake * shake * 1.6 * slow; ivyU.uC.value.setRGB(...hex(l.vine)); vines.visible = grow > 0; const [lf, ve] = leafM, [pe, he] = bloomM; lf.m.visible = ve.m.visible = grow > 0; pe.m.visible = he.m.visible = bloomU.uGrow.value > 0;
      lf.c.setRGB(...hex(l.leaf)); lf.c2.setRGB(...hex(l.leaf2)); ve.c.setRGB(...hex(l.vein)); ve.c2.copy(ve.c); pe.c.setRGB(...hex(l.bloom)); pe.c2.copy(pe.c); he.c.setRGB(...hex(l.heart)); he.c2.copy(he.c);
      // the raven: comes round the arm, sits, looks about, flies a lap now and then
      rs += ((ravenOn ? 1 : 0) - rs) * Math.min(1, dt * (ravenOn ? 5 : 9)); raven.visible = rs > 0.02;
      if (raven.visible) {
        seat.copy(C.point(502, 128, flatten(502, 128, 34) * U)); let q = 0;
        if (fly >= 0) { fly += dt / LAP; if (fly >= 1) { fly = -1; rest = 0; caw = 0; pos.copy(seat); } else { lap(fly, pos); lap(Math.min(1, fly + 0.012), next); fw.copy(next).sub(pos); if (fw.lengthSq() > 1e-10) fw.normalize(); up.set(0, 1, 0).addScaledVector(fw, -fw.y).normalize(); side.crossVectors(fw, up); M.makeBasis(fw, up, side); QT.setFromRotationMatrix(M); QT.slerp(QS, 1 - smooth(0, 0.07, fly) * smooth(1, 0.9, fly)); q = 1; } }
        else { rest += dt; pos.copy(seat); QT.copy(QS); if (rest > (calm ? 24 : 13)) takeOff(); }
        Q.slerp(QT, Math.min(1, dt * 9)); raven.position.copy(pos); raven.quaternion.copy(Q); raven.scale.setScalar(RS * rs); const land = fly > 0.86 ? smooth(0.86, 1, fly) : 0;
        if (q) raven.rotateZ(-0.85 * smooth(0, 0.12, fly) * (1 - land) + 0.35 * land); fold += ((q ? 0 : 1) - fold) * Math.min(1, dt * 11);
        const beat = q ? Math.sin(time * (calm ? 11 : 19)) * (0.8 - 0.35 * smooth(0.3, 0.5, fly) * smooth(0.7, 0.5, fly)) + 0.25 : 1.1 * (1 - fold); for (const [a, b] of wings) { b.visible = fold < 0.72; b.scale.setScalar(1 - fold * 0.9); b.rotation.x = -beat; b.rotation.y = fold * 1.1; a.visible = !b.visible; a.scale.setScalar(smooth(0.5, 1, fold) * 0.3 + 0.7); }
        caw += dt; if (now > lookAt) { lookAt = now + 0.7 + Math.random() * 1.6; lookTo = q ? 0 : Math.random() < 0.25 ? -1.35 : -0.75 + Math.random() * 1.05; nodTo = q ? 0.35 : (Math.random() - 0.5) * 0.5; } const cr = caw < 0.9 && !q ? Math.abs(Math.sin(caw / 0.9 * TAU)) : 0; look += (lookTo - look) * Math.min(1, dt * 15); nod += (nodTo - nod) * Math.min(1, dt * 15); head.rotation.set(0, look, nod + cr * 0.35); head.position.x = (42 + cr * 8) * U; if (!q) raven.position.y += 0.0012 * Math.max(0, Math.sin(rest * 9)) * (rest % 5 < 0.7 ? 1 : 0);
      }
      // now and then a stone turns by itself; fireflies
      if (k.alive && now > auto) { auto = now + 8; const s = signs[Math.random() < 0.5 ? 'A' : 'G']; if (s.open > 0.95) s.kick = 1; }
      if (k.alive && grow > ivyEnd * 0.6 && (dust += dt) > (calm ? 0.4 : 0.16)) { dust = 0; around(80 + 1700 * Math.random(), (Math.random() - 0.5) * 3, 0.006 + Math.random() * 0.012, fp); fv.set((Math.random() - 0.5) * 0.01, 0.006 * Math.random(), 0.004); k.spark(fp, fv, Math.random() < 0.6 ? l.lit : l.gem2, 0.0008 + Math.random() * 0.0005, 2.6, 0.004); }
    },
  };
}
