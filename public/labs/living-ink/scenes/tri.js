// Triangle: light runs in along the armband from behind the arm and strikes the triangle. Its lines rise one after another as chiselled chrome
// bars, close into perfect triangles and turn inside each other like a gyroscope, always coming back into line. The core opens as a stepped
// tunnel into the arm and gives up a cut crystal with the gold arrow set in it; the dot leaves as a little planet on a thin orbit. Then a beam
// goes through the crystal and comes out as the tattoo's own colours: parallel ribbons that run right round the arm.
// Pieces: scripts/build-living-ink/blender/tri.py. They are perfect triangles in the air and a little crooked, like the drawing, on the skin.
import * as THREE from 'three';
import { V, backOut, clamp, smooth, hex } from '../tattoo.js';

export const model = true;
export const looks = {
  prism: { label: 'Prism', chip: ['#24d8ff', '#ff3fa0', '#ffd23e'], line: '#24d8ff', field: '#ff3fa0', line2: '#ffd23e', field2: '#7a4bf0', core: '#ff5fb4', line3: '#ffc02e', dot: '#ff8a1f', star: '#fff3c4' },
  ember: { label: 'Ember', chip: ['#ff5a1f', '#ffc02e', '#8a1230'], line: '#ffb52e', field: '#ff5a1f', line2: '#ffe9b0', field2: '#b3163c', core: '#ff3d3d', line3: '#ffc93e', dot: '#ff8a3d', star: '#fff0c4' },
  aurora: { label: 'Aurora', chip: ['#35f0a0', '#3a6bff', '#c95bff'], line: '#35f0a0', field: '#1fb0e9', line2: '#c98bff', field2: '#3a50e8', core: '#4be3e0', line3: '#ffd66b', dot: '#c95bff', star: '#e6fff4' },
};

const C = [546, 560];                                    // the centre everything turns round
// the lines as closed triangles, outer edge, on the drawing (left, tip, right), where the drawn legs end, and their size in the air. Same numbers as tri.py.
const FRAMES = [
  { n: 'L1', tri: [[324.4, 702.7], [548, 347], [759.4, 687.1]], foot: [390.5, 597.5, 683.5, 565], R: 214, turn: [1, 1, -2], z: 13 },
  { n: 'G1', tri: [[345.2, 695.8], [548.5, 376], [736.8, 675.2]], foot: [394.5, 618.2, 679.2, 583.8], R: 174, turn: [2, -1, 1], z: 9 },
  { n: 'L2', tri: [[380.4, 667.1], [549, 405], [702.7, 646]], foot: [398.5, 639, 675, 602.5], R: 134, turn: [3, 2, -1], z: 5 },
];
const GEM = { tri: [[418.8, 662.9], [548.9, 449.5], [662.9, 629.9]], R: 104 }, SHARDS = 9, RIBBONS = 4;
const AXES = [90, 210, -30].map((a) => V(Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180), 0)), Z = V(0, 0, 1);
const START = 7.4, CYCLE = 17.6;                         // seconds: where the loop begins, and how long it is
const SLOTS = [[0.3, 3.3, 0], [3.8, 6.5, 1], [7.0, 9.6, 2]];  // the three turns of the loop: from, to, which axis
const ramp = (t, a, b) => smooth(0, 1, (t - a) / (b - a));
const glide = (t, a, b) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * k * (k * (k * 6 - 15) + 10); };

export default function scene(k) {
  const { U, byName, group, calm } = k, live = { v: 0 };
  const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('tri: shader changed: ' + a); return s.replace(a, b); };
  /** the shared solid material with something added: vert / frag = [old text, new text] pairs */
  const patch = (m, uniforms, vert = [], frag = []) => { let v = m.vertexShader, f = m.fragmentShader; for (const [a, b] of vert) v = swap(v, a, b); for (const [a, b] of frag) f = swap(f, a, b); return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...m.uniforms, ...uniforms }, vertexShader: v, fragmentShader: f }); };
  const STEEL = ['float o = clamp(uOpen, 0., 1.), ao', 'c *= mix(1., .8, smoothstep(.6, .95, min(c.r, min(c.g, c.b)))); float o = clamp(uOpen, 0., 1.), ao'];     // room for the highlights: white bars keep their edges
  const LAST = 'gl_FragColor = vec4(mix(c, lit';
  // on the skin a piece follows the curve of the arm; in the air it is flat
  const curved = [['uniform float uOpen;', 'uniform float uOpen, uDock;'], ['mix(aFlat, position, o)', 'mix(aFlat, position + (aFlat - vec3(position.xy, 0.)) * uDock, o)']];
  /** the matrix that takes a crooked drawn triangle to a perfect one of radius R round the centre */
  function straighten(tri, R) {
    const m = new THREE.Matrix3().set(...[0, 1].flatMap((r) => tri.map((p) => (r ? C[1] - p[1] : p[0] - C[0]))), 1, 1, 1).invert(), to = [210, 90, -30].map((a) => [R * Math.cos(a * Math.PI / 180), R * Math.sin(a * Math.PI / 180)]);
    const e = m.elements, row = (r) => [0, 1, 2].map((c) => to[0][r] * e[c * 3] + to[1][r] * e[c * 3 + 1] + to[2][r] * e[c * 3 + 2]); const a = row(0), b = row(1); return [a[0], a[1], a[2] * U, b[0], b[1], b[2] * U];
  }
  function shape(body, A, m, s, deep = 1) { const n = 1 - m, a = (n + A[0] * m) * s, b = A[1] * m * s, x = A[2] * m * s, c = A[3] * m * s, d = (n + A[4] * m) * s, y = A[5] * m * s; body.matrix.set(a, b, 0, x, c, d, 0, y, 0, 0, s * deep, 0, 0, 0, 0, 1); body.matrixWorldNeedsUpdate = true; }

  // ---- the three lines, as frames
  const frames = FRAMES.map((f, i) => {
    const P = k.solid(f.n, C), u = { uDock: { value: 1 }, uClose: { value: 0 }, uGlint: { value: -1 }, uFoot: { value: new THREE.Vector4(...f.foot) }, uBase: { value: new THREE.Vector4(...f.tri[0], ...f.tri[2]) } };
    P.body.matrixAutoUpdate = false;
    for (const m of P.body.children) m.material = patch(m.material, u, curved, [STEEL,
      ['uniform float uOpen,', `uniform float uClose, uGlint; uniform vec4 uFoot, uBase; float below(vec2 p, vec4 l) { vec2 d = normalize(l.zw - l.xy); return dot(p - l.xy, vec2(-d.y, d.x)); }
      uniform float uOpen,`],
      ['vec3 v = normalize(-vP)', `float a_ = below(vArt, uFoot), b_ = -below(vArt, uBase);                    // past the drawn feet the legs grow on, then the base closes from both corners
      float way = b_ < 13. ? 1. + (1. - abs(dot(vArt - uBase.xy, normalize(uBase.zw - uBase.xy)) / distance(uBase.xy, uBase.zw) * 2. - 1.)) : a_ / (a_ + b_);
      if (a_ > 0. && way > uClose * 2.01 - .01) discard;
      vec3 v = normalize(-vP)`],
      [LAST, `if (uGlint > 0. && abs(vArt.y - uGlint) < 15.) lit = mix(lit, vec3(1.), .85); if (uClose > .01 && uClose < .99 && a_ > 0. && way > uClose * 2.01 - .1) lit = vec3(1.);
      ${LAST}`]]);
    return { ...f, i, P, u, A: straighten(f.tri, f.R), q: new THREE.Quaternion() };
  });

  // ---- the crystal, its shards and the gold arrow
  const flash = { value: 0 }, accent = { value: [new THREE.Color(), new THREE.Color()] }, gem = k.solid('T', C), arrow = k.solid('AR', C), dock = { value: 1 }, gemA = straighten(GEM.tri, GEM.R);
  gem.body.matrixAutoUpdate = arrow.body.matrixAutoUpdate = false;
  const cut = (m) => patch(m, { uFlash: flash, uAcc: accent, uDock: dock, uOpen: gem.uOpen }, curved, [['uniform float uOpen,', 'uniform float uFlash; uniform vec3 uAcc[2]; uniform float uOpen,'],
    ['lit = c * (.5 + .3 * step(.35, f) + .35 * step(.7, f));', 'lit = c * .62; if (f > .2) lit = uAcc[1] * .82; if (f > .36) lit = c * .9; if (f > .62) lit = c + (1. - c) * .32; if (f > .8) lit = uAcc[0]; if (f > .92) lit = c + (1. - c) * .7;'], ['n = normalize(cross(dFdx(vP), dFdy(vP)))', 'n = normalize(vN)'], ['smoothstep(.8, .84, e)', 'step(.94, e)'], ['smoothstep(.5, .58, s)', 'step(.5, s)'], ['smoothstep(.62, .72, 1. - dot(n, v))', 'step(.67, 1. - dot(n, v))'], ['vec3(1.) * uFin.x * .75', '(c * .4 + .6) * uFin.x * .3'], [LAST, `lit = mix(lit, vec3(1.), uFlash * step(1.15 - .75 * uFlash, fract(dot(n, vec3(5.1, 2.3, 7.7)))));\n      ${LAST}`]]);
  const whole = [...gem.body.children]; for (const m of whole) m.material = cut(m.material); for (const m of arrow.body.children) m.material = patch(m.material, { uDock: dock }, curved, [[LAST, `if (vArt.x < 545.5) lit *= vec3(.86, .74, .7);
      ${LAST}`]]);
  const shards = Array.from({ length: SHARDS }, (_, i) => { const g = k.prop('S' + i), hold = new THREE.Group(), box = new THREE.Box3(), mid = V(0, 0, 0); for (const m of g.children) { m.material = cut(m.material); m.frustumCulled = false; m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); } box.getCenter(mid); g.position.copy(mid).negate(); hold.add(g); mid.x -= C[0] * U; mid.y += C[1] * U; hold.visible = false; gem.body.add(hold); return { g: hold, mid, dir: mid.clone().setZ(mid.z * 1.6 + 0.001).normalize(), axis: V(Math.sin(i * 2.1), Math.cos(i * 1.3), Math.sin(i * 3.7)).normalize(), far: (95 + i * 37 % 60) * U }; });

  // ---- the tunnel: the core of the drawing opens into the arm. Seven triangular steps, really placed in depth, that sink away for ever.
  const uCut = { value: 0 }, tint = { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] }, tunnel = (() => {
    const f = k.frame(...C), g = new THREE.BufferGeometry(), pos = [], at = [], idx = [], n = 12, inv = f.matrix.compose(f.position, f.quaternion, f.scale).clone().invert(), t = GEM.tri;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const a = i / n, b = j / n, l = [0, 1].map((q) => t[1][q] + ((t[0][q] - t[1][q]) * (1 - a) + (t[2][q] - t[1][q]) * a) * b), s = k.surf(l[0], l[1], 0.0003).p.applyMatrix4(inv); pos.push(s.x, s.y, s.z); at.push(l[0] - C[0], C[1] - l[1]); if (i < n && j < n) { const o = j * (n + 1) + i; idx.push(o, o + n + 1, o + 1, o + 1, o + n + 1, o + n + 2); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 2)); g.setIndex(idx); const A = gemA;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uCut, uC: tint, uT: { value: 0 }, uA: { value: new THREE.Matrix3().set(A[0], A[1], A[2] / U, A[3], A[4], A[5] / U, 0, 0, 1) }, uR: { value: GEM.R / 2 } },
      vertexShader: 'attribute vec2 aAt; varying vec2 vAt; varying vec3 vV; void main(){ vAt = aAt; vec4 p = modelViewMatrix * vec4(position, 1.); vV = transpose(mat3(modelViewMatrix)) * p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: `uniform float uCut, uT, uR; uniform vec3 uC[3]; uniform mat3 uA; varying vec2 vAt; varying vec3 vV;
        float tri(vec2 p) { vec2 q = (uA * vec3(p, 1.)).xy / uR; return max(-q.y, max(dot(q, vec2(.8660254, .5)), dot(q, vec2(-.8660254, .5)))); }
        void main(){ if (tri(vAt) > uCut) discard; vec2 go = vV.xy / max(-vV.z, .2 * length(vV)); vec3 c = uC[2] * .1; float w = fwidth(tri(vAt)) * .75, t = fract(uT), no = floor(uT);
          for (int i = 0; i < 8; i++) { float d = float(i) + t; if (i == 0 && d < .0) continue; float s = 1. - d * .125, f = tri(vAt + go * d * 13.); if (f > s) { float id = mod(float(i) - no, 3.), fade = 1. - floor(d * .999) * .115; c = (id < .5 ? uC[0] : id < 1.5 ? uC[1] : uC[2]) * fade * (f - s < .028 + w ? 1.1 : .5); break; } }
          gl_FragColor = vec4(c, 1.); }` }));
    m.visible = false; m.renderOrder = 2; f.add(m); return m;
  })();

  // ---- strips that lie on the arm: a path round it (angle 0 = towards you) with a chiselled or flat profile
  const legL = (y) => 390.5 + (597.5 - y) * 157.5 / 250.5, legR = (y) => 683.5 - (565 - y) * 135.5 / 218;          // the outer line's legs
  const toAngle = (x, y) => { const [c, a] = k.tube(y); return Math.asin(clamp((x - c) / a, -1, 1)); };
  /** the height of the armband at an angle: the drawn line in front, joined up behind the arm */
  const bandY = (x) => (x > 548 ? 565 - (x - 683.5) * 54 / 228.5 : 597.5 + (390.5 - x) * 24.5 / 402.5), sideL = bandY(k.tube(612)[0] - k.tube(612)[1]), sideR = bandY(k.tube(524)[0] + k.tube(524)[1]);
  function bandAt(ang) { const s = Math.sin(ang); if (Math.cos(ang) < 0) return (sideL + sideR) / 2 + (sideR - sideL) / 2 * s; let y = s > 0 ? 545 : 605; for (let i = 0; i < 4; i++) { const [c, a] = k.tube(y); y = bandY(c + a * s); } return y; }
  /** rows: [across, height] in art pixels. path(u) -> [angle, y]; ends: where each row really starts and stops (so a cut can follow a slanted leg) */
  function strip(rows, N, path) {
    const pos = [], flat = [], nor = [], u_ = [], v_ = [], idx = [], a = V(0, 0, 0), b = V(0, 0, 0), w = rows.reduce((m, r) => Math.max(m, r[0]), 0), P = [];
    for (const [q, h] of rows) { const line = []; for (let i = 0; i <= N; i++) { const [ang, y] = path(i / N, q), p = k.around(y, ang, h * U + 0.0003), f = k.around(y, ang, 0.0003); line.push([p.clone(), f.clone()]); } P.push(line); }
    for (let r = 0; r < rows.length - 1; r++) { const base = pos.length / 3; for (let i = 0; i <= N; i++) for (const e of [r, r + 1]) { const p = P[e][i][0], along = P[e][Math.min(N, i + 1)][0], back = P[e][Math.max(0, i - 1)][0]; a.copy(along).sub(back); b.copy(P[r + 1][i][0]).sub(P[r][i][0]); a.cross(b).normalize(); pos.push(p.x, p.y, p.z); flat.push(...P[e][i][1]); nor.push(a.x, a.y, a.z); u_.push(i / N); v_.push(rows[e][0] / w); }
      for (let i = 0; i < N; i++) { const o = base + i * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
    const g = new THREE.BufferGeometry(), n = u_.length; for (const [name, d, c] of [['position', pos, 3], ['aFlat', flat, 3], ['normal', nor, 3], ['aU', u_, 1], ['aV', v_, 1], ['aAO', new Array(n).fill(1), 1], ['aArt', new Array(n * 2).fill(0), 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(d, c)); g.setIndex(idx); return g;
  }
  const bar = (w, h = 1) => [[w / 2, 0], [w / 2, 6 * h], [0.9, 11 * h], [-0.9, 11 * h], [-w / 2, 6 * h], [-w / 2, 0]], TAU = Math.PI * 2;
  /** chrome bars on the skin. uRun: how much shows; from the back of the arm for the armband, from the triangle for the short tails */
  const bars = (part, geo, from) => { const src = k.prop(part).children[0].material, tone = { value: new THREE.Color() }, run = { value: 0 }, open = { value: 0 }, m = new THREE.Mesh(geo, patch(src, { uTint: tone, uPart: { value: -1 }, uOpen: open, uRun: run }, [['void main(){', 'attribute float aU; varying float vU; void main(){ vU = aU;']], [STEEL, ['uniform float uOpen,', 'varying float vU; uniform float uRun; uniform float uOpen,'],
    ['vec3 v = normalize(-vP)', `float far_ = ${from}; if (far_ > uRun) discard; vec3 v = normalize(-vP)`], [LAST, `if (uRun < .999 && far_ > uRun - .05) lit = vec3(1.);\n      ${LAST}`]])); m.visible = false; m.frustumCulled = false; group.add(m); return { m, tone, run, open, part: byName[part] }; };
  const a0 = toAngle(683.5, 565), a1 = toAngle(390.5, 597.5) + TAU, around = bars('L1', strip(bar(13), 150, (u, q) => { const a = a0 + (a1 - a0) * u; return [a, bandAt(a) - q]; }), 'abs(vU - .5) * 2.');
  const tail = (x0, y0, x1, y1) => strip(bar(12), 12, (u, q) => { const y = y0 + (y1 - y0) * u, x = x0 + (x1 - x0) * u; return [toAngle(x, y), y - q]; }), tails = [bars('L2', tail(675, 602.5, 744, 589.5), 'vU'), bars('L2', tail(398.5, 639, 300, 647), 'vU')], lines = [around, ...tails];

  // ---- the spectrum: ribbons in the tattoo's own colours, side by side with the armband, all the way round
  const ribC = { value: Array.from({ length: RIBBONS }, () => new THREE.Color()) }, ribbon = (() => {
    const gs = Array.from({ length: RIBBONS }, (_, i) => { const up = 22 + i * 19, w = 14; return strip([[w / 2, 0], [w / 2 - 1.6, 4.5], [-w / 2 + 1.6, 4.5], [-w / 2, 0]], 150, (u, q) => { let s = a0, e = a1; const d = up - q; { const y = 565 - d * 1.08, y2 = 597.5 - d * 1.03; s = toAngle(legR(y) + 4, y); e = toAngle(legL(y2) - 4, y2) + TAU; } const a = s + (e - s) * u; return [a, bandAt(a) - d]; }); });
    const g = new THREE.BufferGeometry(); let base = 0; const idx = [], no = []; gs.forEach((q, i) => { for (const n of q.index.array) idx.push(n + base); const n = q.attributes.aU.count; base += n; for (let j = 0; j < n; j++) no.push(i); });
    for (const [n, c] of [['position', 3], ['aFlat', 3], ['normal', 3], ['aU', 1], ['aV', 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(gs.flatMap((q) => Array.from(q.attributes[n].array)), c)); g.setAttribute('aNo', new THREE.Float32BufferAttribute(no, 1)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uC: ribC, uRun: { value: 0 }, uFlow: { value: 0 }, uPulse: { value: 0 }, uL: { value: V(0.35, 0.55, 0.78).normalize() } },
      vertexShader: 'attribute vec3 aFlat; attribute float aU, aV, aNo; uniform float uPulse; varying float vU, vV, vNo; varying vec3 vN; void main(){ vU = aU; vV = aV; vNo = aNo; vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + (position - aFlat) * uPulse * 3., 1.); }',
      fragmentShader: `uniform vec3 uC[${RIBBONS}], uL; uniform float uRun, uFlow, uPulse; varying float vU, vV, vNo; varying vec3 vN;
        void main(){ int no = int(vNo + .5); float lag = float(no) * .045, tip = vU + abs(vV) * .006; if (tip > uRun * 1.24 - lag) discard;
          vec3 c = uC[0]; for (int i = 1; i < ${RIBBONS}; i++) if (i == no) c = uC[i];
          vec3 n = normalize(vN); if (n.z < 0.) n = -n; float d = dot(n, uL) * .5 + .5; c *= d > .62 ? 1. : d > .42 ? .84 : .66; if (abs(vV) > .8) c *= .72;
          float s = fract((vU * 15. - uFlow) + abs(vV) * .1 + float(no) * .2), w = fwidth(vU * 15.) + .004;                    // little arrowheads run along
          float on = smoothstep(0., w, s) * smoothstep(.3 + w, .3, s) * step(abs(vV), .78); c = mix(c, c + (1. - c) * .62, on); float two = smoothstep(.36, .36 + w, s) * smoothstep(.42 + w, .42, s) * step(abs(vV), .78); c = mix(c, c + (1. - c) * .62, two);
          if (tip > uRun * 1.24 - lag - .012 && uRun < .999) c = vec3(1.); c = mix(c, vec3(1.), .45 * uPulse); gl_FragColor = vec4(c, 1.); }` }));
    m.visible = false; m.frustumCulled = false; group.add(m); return { m, u: m.material.uniforms };
  })();

  // ---- the orbit, the planet and the stars
  const flatMat = (h) => { const m = k.toon(); k.setTint(m, h); return m; }, OR = 262, OC = [546, 577], orbitAt = (a, up) => k.surf(OC[0] + OR * Math.sin(a), OC[1] + OR * Math.cos(a), up).p;
  const ringMat = flatMat('#ffffff'), ring = k.mesh((() => { const pos = [], idx = [], N = 180; for (let i = 0; i <= N; i++) { const a = i / N * TAU, A = V(Math.sin(a), -Math.cos(a), 0); for (const [d, h] of [[-1.7, 0.0011], [0, 0.0014], [1.7, 0.0011]]) { const p = k.surf(OC[0] + (OR + d) * A.x, OC[1] - (OR + d) * A.y, h).p; pos.push(p.x, p.y, p.z); } if (i < N) for (const e of [0, 1]) { const o = i * 3 + e; idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; })(), ringMat); ring.visible = false; group.add(ring);
  const planet = k.prop('PLANET'); planet.visible = false; group.add(planet); let sphere = null; planet.children.forEach((m) => { m.geometry.computeBoundingSphere(); if (!sphere || m.geometry.boundingSphere.radius < sphere.geometry.boundingSphere.radius) sphere = m; });
  const NS = 16, starSrc = k.prop('STAR').children[0], stars = new THREE.InstancedMesh(starSrc.geometry, patch(starSrc.material, {}, [['normalMatrix * n', 'normalMatrix * (mat3(instanceMatrix) * n)'], ['modelViewMatrix * vec4(q, 1.)', 'modelViewMatrix * instanceMatrix * vec4(q, 1.)']]), NS); stars.visible = false; stars.frustumCulled = false; group.add(stars);
  // a burst: little stars and splinters that fly out of the triangle, in the tattoo's colours
  const NB = 44, bits = new THREE.InstancedMesh(starSrc.geometry.clone(), patch(starSrc.material, { uPart: { value: -1 } }, [['normalMatrix * n', 'normalMatrix * (mat3(instanceMatrix) * n)'], ['modelViewMatrix * vec4(q, 1.)', 'modelViewMatrix * instanceMatrix * vec4(q, 1.)'], ['void main(){', 'attribute vec3 aCol; varying vec3 vCol; void main(){ vCol = aCol;']], [['uniform float uOpen,', 'varying vec3 vCol; uniform float uOpen,'], ['vec3 c = uTint;', 'vec3 c = vCol;']]), NB), bitC = new THREE.InstancedBufferAttribute(new Float32Array(NB * 3), 3); let nb = 0;
  bits.geometry.setAttribute('aCol', bitC); bits.visible = false; bits.frustumCulled = false; group.add(bits); const fly = Array.from({ length: NB }, () => ({ p: V(0, 0, 0), v: V(0, 0, 0), ax: V(0, 0, 1), life: 0, max: 1, s: 1 }));
  function throw_(x, y, n, colours, speed) { const s = k.surf(x, y, 0.004); for (let i = 0; i < n; i++) { const j = nb++ % NB, b = fly[j], a = (i + Math.random() * 0.6) / n * TAU; b.p.copy(s.p); b.v.set(Math.cos(a), Math.sin(a), 0).addScaledVector(s.n, 0.25 + Math.random() * 0.5).multiplyScalar(speed * (0.75 + Math.random() * 0.6)); b.ax.set(Math.random() - 0.5, Math.random() - 0.5, 1).normalize(); b.life = b.max = 0.8 + Math.random() * 0.6; b.s = 0.45 + Math.random() * 0.5; bitC.setXYZ(j, ...hex(colours[i % colours.length])); } bitC.needsUpdate = true; }
  const sky = Array.from({ length: NS }, (_, i) => ({ a: i * 2.39996, y: 400 + (i * 97 % 340), up: 0.004 + (i * 7 % 5) * 0.0014, v: 0.05 + (i % 4) * 0.014, s: 0.42 + (i * 5 % 7) * 0.09, f: i * 1.7 }));

  // ---- the beam: from both ends of the armband into the crystal
  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5), beamMat = new THREE.MeshBasicMaterial({ color: 0xffffff }), beams = [[390.5, 597.5], [683.5, 565]].map(([x, y]) => { const m = new THREE.Mesh(beamGeo, beamMat); m.visible = false; m.frustumCulled = false; group.add(m); return { m, from: k.surf(x, y, 0.001).p }; });

  // ---- show time
  let show = -1, boost = 0, burstAt = -9, dotAt = -1, flow = 0, beamAt = -9, last = 0, starS = 0, pulse = 0, orbA = 0;
  const tilt = frames[0].P.frame.quaternion.clone().invert(), out_ = Z.clone().applyQuaternion(tilt), level = new THREE.Quaternion(), tmp = V(0, 0, 0), look = V(0, 0, 0), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), M4 = new THREE.Matrix4(), one = V(1, 1, 1), bed = { open: 0 }, bedT = { open: 0 }, bedG = { open: 0 }, bedDot = { open: 0 };
  byName.L1.plate = byName.L2.plate = bed; byName.AR.plate = bedT; byName.G1.plate = byName.G2.plate = bedG; byName.DOT.plate = bedDot;
  const paint = (c, h) => { if (h) c.setRGB(...hex(h)); }, chip = () => k.looks[k.look].chip, strike = () => { for (const [x, y] of [[390, 597], [684, 565]]) throw_(x, y, 8, [k.colourOf(byName.L1), '#ffffff', k.colourOf(byName.L2)], 0.03); };
  function fire() { beamAt = k.now; k.later(0.34, () => { if (!k.alive) return; throw_(546, 545, 14, chip(), 0.075); pulse = 1; }); }

  /** where everything is at time s of the show: m 0 = on the drawing, 1 = perfect in the air; up = height; close = the triangles close; fan = heights apart */
  const S = { m: 0, up: 0, close: 0, fan: 0, high: 0, gem: 0, cut: 0 };
  function plot(s) {
    S.high = 0; S.gem = 0;
    if (s < START) {
      S.close = ramp(s, 2.75, 3.6); S.m = glide(s, 2.8, 3.9); S.up = glide(s, 2.8, 3.9) - 0.12 * ramp(s, 2.45, 2.8) * (1 - ramp(s, 2.8, 3.1)); S.fan = ramp(s, 1.7, 2.5) * (1 - ramp(s, 3.0, 3.8)); S.cut = ramp(s, 2.1, 3.0); S.high = ramp(s, 3.3, 4.2) * (1 - ramp(s, 5.2, 5.9));
    } else {
      const c = (s - START) % CYCLE; S.c = c; const down = glide(c, 14.0, 15.0) * (1 - glide(c, 16.3, 17.4)); S.m = S.up = 1 - down; S.close = 1 - ramp(c, 13.6, 14.4) * (1 - ramp(c, 16.7, 17.5)); S.fan = ramp(c, 9.9, 10.7) * (1 - ramp(c, 13.0, 13.7)); S.cut = 1;
      S.high = 0; for (const [a, b] of SLOTS) S.high = Math.max(S.high, ramp(c, a - 0.3, a + 0.8) * (1 - ramp(c, b - 0.6, b + 0.2))); S.gem = glide(c, 3.7, 6.7) + glide(c, 10.4, 13.2);
    }
    return S;
  }
  /** frame i's own turning at time s. Every turn is half a circle (or a third, flat on) times a whole number, so all of them end in line together. */
  function turning(f, s, out) {
    out.identity(); const lag = f.i * 0.1, step = (t, a, b) => glide(t, a + lag, b - 0.2 + lag);
    if (s < START) { const a = step(s, 3.75, 5.6); return out.setFromAxisAngle(AXES[0], a * (f.i + 1) * Math.PI); }
    const c = (s - START) % CYCLE;
    for (const [a, b, n] of SLOTS) if (c > a && c < b + 0.2) return out.setFromAxisAngle(AXES[n], step(c, a, b) * f.turn[n] * Math.PI);
    if (c > 10.3 && c < 13.4) out.setFromAxisAngle(Z, glide(c, 10.4 + f.i * 0.16, 12.8 + f.i * 0.16) * [1, -1, 2][f.i] * TAU / 3); return out;
  }

  return {
    mid: [546, 560], hint: ['Tap a line or a triangle', 'Tap the triangle'],
    begin() {
      show = 0; last = 0; flow = 0; k.emit('wave');
      for (const [n, t] of [['L1', 1.1], ['G1', 1.3], ['L2', 1.45], ['G2', 1.6], ['T', 1.75], ['AR', 2.0], ['DOT', 2.1]]) k.autofill(byName[n], t, 0.7, 541, 655);
      k.later(1.1, () => { strike(); k.emit('bloom', 'B'); });
      frames.forEach((f, i) => k.later(1.5 + i * 0.2, () => { if (!k.alive) return; k.setOpen(f.P, 1, 0.8); k.emit('bloom', 'EAD'[i]); }));
      k.later(2.15, () => { if (!k.alive) return; k.setOpen(gem, 1, 0.9); k.setOpen(arrow, 1, 0.9, 0.1); k.emit('mandala'); throw_(546, 560, 14, chip(), 0.07); });
      k.later(4.3, () => { dotAt = k.now; k.emit('bird'); });
      k.later(5.55, () => { if (k.alive) { fire(); k.emit('wave'); } }); k.later(6.0, () => { k.wave(); k.emit('mandala'); });
    },
    settle() { dotAt = -1; beamAt = -9; burstAt = -9; boost = 0; },
    poke() { if (show < START) { strike(); return true; } boost = 1; burstAt = k.now; pulse = 1; for (const f of frames) f.P.kick = 1; throw_(546, 545, 24, [...chip(), '#ffffff'], 0.09); k.emit('bloom', 'G'); return true; },
    update(dt, time) {
      const now = k.now, on = k.alive; live.v += ((on ? 1 : 0) - live.v) * Math.min(1, dt * (on ? 8 : 9)); if (!on && live.v < 0.012) live.v = 0; const L = live.v; if (!on && !L) show = -1;
      boost = Math.max(0, boost - dt / 2.6); if (on && show >= 0) show += dt * (calm && show > START ? 0.6 : 1) * (1 + 3.2 * boost * boost); if (show < 0) { for (const o of [around.m, ...tails.map((t) => t.m), tunnel, ribbon.m, ring, planet, stars, bits, beams[0].m, beams[1].m]) o.visible = false; bed.open = bedT.open = bedG.open = bedDot.open = 0; return; }
      const s = show, P = plot(s), m = P.m * L, breathe = Math.sin(time * 1.3) * 0.0007 * P.up, high = ((0.0098 + 0.0097 * P.high) * P.up + breathe) * L;
      if (s >= START) { const c = P.c; if (c < last) last = 0; for (const t of [3.45, 9.75]) if (last < t && c >= t) fire(); if (last < 15.0 && c >= 15.0) { strike(); k.wave(); k.emit('bloom', 'C'); } last = c; }
      // frames: straight out of the arm and square to it, whatever way the skin leans
      level.identity().slerp(tilt, m);
      const glint = s < START ? (s > 1.1 && s < 1.7 ? 660 - (s - 1.1) / 0.6 * 340 : -1) : P.c > 15.0 && P.c < 15.7 ? 660 - (P.c - 15.0) / 0.7 * 340 : now - beamAt > 0.3 && now - beamAt < 1.0 ? 330 + (now - beamAt - 0.3) / 0.7 * 400 : -1;
      for (const f of frames) {
        const o = clamp(f.P.open, 0, 1.2), kick = f.P.kick; f.u.uDock.value = 1 - m; f.u.uClose.value = P.close * L; f.u.uGlint.value = glint; shape(f.P.body, f.A, m, 1 + 0.16 * Math.sin(Math.min(1, kick * 1.2) * Math.PI) * (1 - f.i * 0.25));
        turning(f, s, f.q); if (L < 0.98) f.q.slerp(q.identity(), 1 - L); f.P.inner.quaternion.copy(level).multiply(f.q); f.P.inner.position.copy(out_).multiplyScalar((high + (0.0009 + (s < START && s < 3.9 ? 0.0021 * (2 - f.i) : f.z * 0.001) * P.fan) * L) * o);
      }
      bed.open = clamp(frames[0].P.open, 0, 1) * 0.17; bedG.open = 0.17 * m;      // the drawing stays, dimmed: a tinted groove, not a black hole
      // crystal
      const sway = Math.sin(time * 0.8) * 0.36 * P.up; q.setFromAxisAngle(AXES[0], (P.gem * TAU + sway) * L); if (L < 0.98) q.slerp(q2.identity(), 1 - L);
      const b = now - burstAt, open = b >= 0 && b < 1.9 && L > 0.9, out = open ? (b < 0.35 ? 1 - Math.pow(1 - b / 0.35, 3) : b < 0.9 ? 1 + (b - 0.35) * 0.12 : 1.066 * (1 - glide(b, 0.9, 1.75))) : 0; dock.value = 1 - m; const pop = open ? 1 : b >= 1.75 && b < 2.3 ? 1 + 0.12 * Math.sin((b - 1.75) / 0.55 * Math.PI) : 1;
      for (const g of [gem, arrow]) { shape(g.body, gemA, m, pop, g === arrow ? 1 - 0.84 * Math.min(1, out * 1.6) : 1);   // with the crystal gone the arrow is a thin blade
        g.inner.quaternion.copy(level).multiply(q); g.inner.position.copy(out_).multiplyScalar((high + 0.0012 * L) * clamp(g.open, 0, 1.1)); } if (open) { arrow.inner.quaternion.multiply(q2.setFromAxisAngle(AXES[0], glide(b, 0, 1.7) * TAU * 2)); }
      for (const w of whole) w.visible = !open; for (const h of shards) { h.g.visible = open; if (open) { h.g.position.copy(h.mid).addScaledVector(h.dir, h.far * out); h.g.quaternion.setFromAxisAngle(h.axis, out * 2.6); } }
      // tunnel
      uCut.value = P.cut * L * 1.02; tunnel.visible = uCut.value > 0.01; tunnel.material.uniforms.uT.value = time * (0.35 + boost * 1.2); bedT.open = P.cut * L * 0.2;
      // armband and tails
      const run = Math.pow(clamp(s / 1.1, 0, 1), 1.5); around.run.value = run; for (const t of tails) t.run.value = ramp(s, 1.7, 2.2); for (const t of lines) { t.open.value = L; t.m.visible = L > 0.004 && t.run.value > 0.001; paint(t.tone.value, k.colourOf(t.part)); }
      // spectrum
      pulse = Math.max(0, pulse - dt * 1.3); flow += dt * (0.55 + 2.4 * boost); const runs = ribbon.u.uRun.value = L * ramp(s, 5.95, 7.9); ribbon.u.uFlow.value = flow; ribbon.u.uPulse.value = pulse; ribbon.m.visible = runs > 0.002;
      ['G2', 'G1', 'DOT', 'L2'].forEach((n, i) => paint(ribC.value[i], k.colourOf(byName[n]))); paint(tint.value[0], k.colourOf(byName.G2)); paint(tint.value[1], k.colourOf(byName.T)); paint(tint.value[2], k.colourOf(byName.L1)); paint(accent.value[0], k.colourOf(byName.L1)); paint(accent.value[1], k.colourOf(byName.G2));
      // beam
      const bt = now - beamAt, go = clamp(bt / 0.3, 0, 1), off = clamp((bt - 0.45) / 0.3, 0, 1); flash.value = bt > 0.28 && bt < 1.0 ? 1 - ramp(bt, 0.45, 1.0) : 0; look.copy(gem.point(C[0], C[1]));
      for (const r of beams) { r.m.visible = bt >= 0 && off < 1 && L > 0.5; if (!r.m.visible) continue; tmp.copy(look).sub(r.from); const l = tmp.length(); r.m.position.copy(r.from).addScaledVector(tmp, off); r.m.quaternion.setFromUnitVectors(Z, tmp.divideScalar(l)); r.m.scale.set(5 * U * (1 - off * 0.5), 5 * U * (1 - off * 0.5), Math.max(0.0001, l * (go - off))); }
      // planet
      const d = dotAt < 0 ? 0 : now - dotAt, rise = (dotAt < 0 ? 0 : ramp(d, 0, 1.0)) * L; planet.visible = rise > 0.004; bedDot.open = rise * 0.2; ring.visible = rise > 0.02; ring.geometry.setDrawRange(0, Math.floor(180 * (dotAt < 0 ? L : ramp(d, 0.5, 2.6))) * 12);
      if (planet.visible) { orbA = dotAt < 0 ? orbA : Math.max(0, d - 0.7) * (calm ? 0.2 : 0.42) * Math.min(1, Math.max(0, d - 0.7)); const p = orbitAt(orbA, 0.0032), h = k.surf(547, 702, 0.0004).p; planet.position.copy(h).lerp(p, rise); planet.position.z += Math.sin(rise * Math.PI) * 0.008; planet.rotation.set(0.1, time * 0.5, 0.35); planet.scale.setScalar(Math.max(0.05, (0.3 + 0.7 * rise) * Math.min(1, rise * 6))); }
      k.setTint(ringMat, k.looks[k.look].star);
      // bursts
      let any = false; fly.forEach((b, i) => { if (b.life > 0) { any = true; b.life -= dt; b.v.multiplyScalar(1 - dt * 2.2); b.p.addScaledVector(b.v, dt); } const e = Math.max(0, b.life) / b.max; M4.compose(b.p, q.setFromAxisAngle(b.ax, (1 - e) * 5 + i), one.setScalar(Math.max(0.0001, b.s * Math.min(1, e * 2.2)))); bits.setMatrixAt(i, M4); }); bits.visible = any && L > 0.02; if (any) bits.instanceMatrix.needsUpdate = true;
      // stars
      starS = L * ramp(s, 6.4, 8.0); stars.visible = starS > 0.01; if (stars.visible) { sky.forEach((o, i) => { const a = o.a - time * o.v * (calm ? 0.4 : 1); k.around(o.y + Math.sin(time * 0.6 + o.f) * 14, a, o.up + pulse * 0.006, tmp); q.setFromAxisAngle(AXES[0], a).multiply(q2.setFromAxisAngle(Z, time * 0.5 + o.f)); const z = o.s * starS * (0.75 + 0.25 * Math.sin(time * 2.2 + o.f)); M4.compose(tmp, q, one.setScalar(Math.max(0.001, z))); stars.setMatrixAt(i, M4); }); stars.instanceMatrix.needsUpdate = true; }
    },
  };
}
