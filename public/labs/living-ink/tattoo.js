// Living Ink: everything that happens ON the tattoo, with no knowledge of the camera or the page.
// The same object runs in AR (main.js puts it on the tracked arm), on the splash, and on a computer (flat.js).
//
// Art space: pixels of art/parts.png (800 x 2000, x right, y DOWN). art/tattoo.json lists the parts cut out of the
// photo (each petal, leaf, fern, mandala ring) and where the arm's edges are on every row.
// Object space: metres on the arm, origin = the middle of the art, x right, y up, z out of the skin.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const backOut = (t) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

export const ART_W = 800, ART_H = 2000;
const BRUSH_K = 0.5;         // the brush layer is painted at half the art's size

// ---------------------------------------------------------------- looks ("Bring to life" colours in whatever is still ink)
// keys: a group (A, B, G flowers...), a part name, or a kind. First match wins: name, group, kind.
export const LOOKS = {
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
const lookColour = (look, p) => LOOKS[look][p.name] || ((p.kind === 'stamen' || p.kind === 'core') && LOOKS[look][p.kind]) || LOOKS[look][p.group] || LOOKS[look][p.kind] || '#ffffff';

// where a part is held when it lifts off the skin, and which way it points (art pixels)
const HINGE = {
  A: { h: [306, 446], kind: 'petal' }, B: { h: [440, 602], kind: 'petal' }, G: { h: [410, 1240], kind: 'petal' },
  CP: { h: [546, 420], kind: 'bloom' }, DP: { h: [628, 482], kind: 'bloom' }, EP: { h: [268, 688], kind: 'bloom' }, HP: { h: [185, 1318], kind: 'bloom' }, IP: { h: [533, 1518], kind: 'bloom' },
  L1: { h: [182, 540], kind: 'leaf' }, L2: { h: [196, 605], kind: 'leaf' }, L6: { h: [616, 636], kind: 'leaf' }, L7: { h: [612, 672], kind: 'leaf' },
  M1: { h: [205, 1470], to: [235, 1600], kind: 'leaf' }, M2: { h: [352, 1492], kind: 'leaf' }, M3: { h: [400, 1455], kind: 'leaf' },
  F1: { h: [320, 322], kind: 'fern' }, F2: { h: [648, 398], kind: 'fern' }, F3: { h: [545, 1604], kind: 'fern' }, F4: { h: [168, 1596], kind: 'fern' },
};
// how each kind opens: first angle off the skin, change toward the tip, side cupping
const POSE = { petal: [0.78, -0.86, 0.1], bloom: [0.7, -0.6, 0], leaf: [0.62, -0.5, 0.1], fern: [0.34, 0.3, 0.05] };

export async function loadArt(base) {
  const img = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('could not load ' + src)); i.src = new URL(src, base).href; });
  const [def, parts, ink] = await Promise.all([fetch(new URL('art/tattoo.json', base)).then((r) => { if (!r.ok) throw new Error('tattoo.json ' + r.status); return r.json(); }), img('art/parts.png'), img('art/ink.webp')]);
  const c = document.createElement('canvas'); c.width = ART_W; c.height = ART_H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(parts, 0, 0);
  const d = g.getImageData(0, 0, ART_W, ART_H).data, labels = new Uint8Array(ART_W * ART_H);
  for (let i = 0; i < labels.length; i++) labels[i] = d[i * 4];
  return { def, ink, labels };
}

const ART_GLSL = /* glsl */`
  uniform sampler2D tParts, tInk, tState, tPaint;
  uniform float uTime, uPaper, uSweep, uWave, uLife, uRows;
  const vec2 ART = vec2(${ART_W}.0, ${ART_H}.0);
  vec4 st(float id, float row) { return texture2D(tState, vec2((id + .5) / 64., (row + .5) / 4.)); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float idAt(vec2 px) { return floor(texture2D(tParts, (floor(px) + .5) / ART).r * 255. + .5); }
  // colour of one part at art pixel px: rgb + how much of it covers the skin
  vec4 partColour(float id, vec2 px, float shade, vec4 paint) {
    if (id < .5) return vec4(0.);
    vec4 now = st(id, 0.), how = st(id, 1.), was = st(id, 2.), more = st(id, 3.);
    was = mix(was, vec4(paint.rgb, max(was.a, paint.a)), paint.a);                  // the brush sits on the old colour
    float d = distance(px, how.xy * ART) + (noise(px * .06) - .5) * 26.;           // ink creeps out from the tap, not a clean circle
    float in_ = smoothstep(2., -2., d - how.z * 2000.);
    vec4 c = mix(was, now, in_);
    float rim = smoothstep(16., 0., abs(d - how.z * 2000.)) * step(.001, how.z) * step(how.z, .39) * now.a;
    vec3 rgb;
    if (more.y > .5) rgb = c.rgb * (.74 + .75 * shade);                             // solid black ink: colour replaces it
    else { float k = smoothstep(.04, .86, shade); rgb = mix(c.rgb * c.rgb * vec3(.34, .26, .36), c.rgb, k); rgb = mix(rgb, vec3(1.), .16 * smoothstep(.9, 1., shade)); }
    rgb = mix(rgb, now.rgb * .55, rim * .5);
    rgb += how.w * vec3(.42);                                                       // a tap makes the part flash
    return vec4(rgb, c.a);
  }
`;

const LIGHT = V(0.35, 0.55, 0.78).normalize();
/** Flat illustrated shading for the 3D pieces: one light, two soft steps, colours as authored (sRGB, no tone mapping). */
function toon(extra = {}) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, vertexColors: true, uniforms: { uL: { value: LIGHT }, uTint: { value: new THREE.Color(1, 1, 1) }, ...extra.uniforms },
    vertexShader: `varying vec3 vC, vN; varying float vR;
      void main(){ vC = color; vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); vR = abs(dot(normalize(-p.xyz), vN)); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec3 vC, vN; varying float vR; uniform vec3 uL, uTint;
      void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; float d = dot(n, uL) * .5 + .5;
        float k = .62 + .2 * smoothstep(.38, .46, d) + .18 * smoothstep(.68, .76, d);
        gl_FragColor = vec4(vC * uTint * k, 1.); }`,
  });
}
function paintGeo(g, c) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }

export function createTattoo(art, { paper = false, calm = false, depth = 0.62 } = {}) {
  const DEPTH = depth;                                   // how round the skin is: a forearm is flatter than a tube, a picture is flat
  const { def, labels } = art;
  const U = def.mm / 1000 / ART_W;                       // metres per art pixel
  const parts = def.parts, byName = Object.fromEntries(parts.map((p) => [p.name, p])), byId = Object.fromEntries(parts.map((p) => [p.id, p]));
  const group = new THREE.Group();

  // ---- the arm's surface
  const E = def.edges;
  function edge(y) { const f = clamp(y / 100, 0, E.length - 1.001), i = Math.floor(f), k = f - i, a = E[i], b = E[i + 1]; return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  const Z0 = 0.8;                                        // the picture's plane sits a little under the top of the arm
  function surf(x, y, grow = 0) {
    const [l, r] = edge(y), c = (l + r) / 2, a = (r - l) / 2 + 8, u = clamp((x - c) / a, -0.985, 0.985), up = Math.sqrt(1 - u * u);
    const n = V(u / 1, 0, up / DEPTH).normalize();
    const p = V((x - ART_W / 2) * U, (ART_H / 2 - y) * U, (a * DEPTH * (up - Z0)) * U);
    return { p: p.addScaledVector(n, grow), n };
  }

  // ---- shared state of the parts, as a small texture the shaders read
  const state = new Float32Array(64 * 4 * 4), tState = new THREE.DataTexture(state, 64, 4, THREE.RGBAFormat, THREE.FloatType);
  const at = (id, row) => (row * 64 + id) * 4;
  const DARK = new Set(['fern', 'ground', 'mring', 'mpetal', 'mdiamond']);
  for (const p of parts) { state[at(p.id, 3) + 1] = DARK.has(p.kind) ? 1 : 0; p.fill = null; p.anim = null; p.flash = 0; }
  tState.needsUpdate = true;

  const tParts = new THREE.DataTexture(labels, ART_W, ART_H, THREE.RedFormat, THREE.UnsignedByteType); tParts.unpackAlignment = 1; tParts.needsUpdate = true;
  const tInk = new THREE.Texture(art.ink); tInk.flipY = false; tInk.colorSpace = THREE.NoColorSpace; tInk.generateMipmaps = true; tInk.minFilter = THREE.LinearMipmapLinearFilter; tInk.anisotropy = 4; tInk.needsUpdate = true;
  const PW = ART_W * BRUSH_K, PH = ART_H * BRUSH_K;
  const mk = () => { const c = document.createElement('canvas'); c.width = PW; c.height = PH; return c; };
  const paintC = mk(), paint = paintC.getContext('2d', { willReadFrequently: true }), tmpC = mk(), tmp = tmpC.getContext('2d'), maskC = mk(), mask = maskC.getContext('2d');
  const tPaint = new THREE.CanvasTexture(paintC); tPaint.flipY = false; tPaint.colorSpace = THREE.NoColorSpace; tPaint.premultiplyAlpha = false; tPaint.generateMipmaps = false; tPaint.minFilter = THREE.LinearFilter;

  const shared = { tParts: { value: tParts }, tInk: { value: tInk }, tState: { value: tState }, tPaint: { value: tPaint }, uTime: { value: 0 }, uPaper: { value: paper ? 1 : 0 }, uSweep: { value: -1 }, uWave: { value: -1 }, uLife: { value: 0 }, uRows: { value: 4 } };

  // ---- the skin layer: flat colour, exactly on the ink
  const COLS = 40, ROWS = 80;
  function sleeve(fn) {
    const pos = [], uv = [], nor = [], idx = [];
    for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) { const y = ART_H * j / ROWS, [l, r] = edge(y), c = (l + r) / 2, a = (r - l) / 2 + 8, x = c + a * Math.sin((i / COLS - 0.5) * Math.PI * 0.985), s = fn(x, y); pos.push(s.p.x, s.p.y, s.p.z); nor.push(s.n.x, s.n.y, s.n.z); uv.push(x / ART_W, y / ART_H); }
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) { const a = j * (COLS + 1) + i, b = a + 1, c = a + COLS + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  const skin = new THREE.Mesh(sleeve((x, y) => surf(x, y, 0.0002)), new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: ART_GLSL + `varying vec2 vUv;
      vec4 one(vec2 px, float shade, vec4 paint) {
        float id = idAt(px); vec4 c = partColour(id, px, shade, paint); vec4 more = st(id, 3.);
        if (more.y > .5 && more.w > .5) {                                            // mandala: light runs round the rings
          vec2 q = px - vec2(428., 930.); float a = atan(q.y, q.x), r = length(q);
          c.rgb += uLife * vec3(.34) * pow(max(0., cos((a + (more.w > 1.5 ? 1. : -1.) * uTime * 1.4) * 1.5)), 10.); }
        c.rgb *= 1. - .5 * more.x;                                                   // under a lifted petal: its shadow
        c.a *= .95;
        float ink = 1. - shade;
        float band = smoothstep(90., 0., abs(px.y - uSweep * ART.y)) * step(0., uSweep) + smoothstep(70., 0., abs(abs(px.y - 930.) - uWave * 1300.)) * step(0., uWave);
        if (uPaper > .5) { float a = max(c.a, ink); vec3 inkC = vec3(.11, .15, .16); c = vec4(mix(inkC, c.rgb, c.a), a); }
        c.rgb = mix(c.rgb, vec3(1.), band * .55 * max(ink, c.a)); c.a = max(c.a, band * .6 * ink);
        return vec4(c.rgb * c.a, c.a);
      }
      void main() {
        vec2 px = vUv * ART, d = max(fwidth(px) * .3, vec2(.35));
        float shade = texture2D(tInk, vUv).r; vec4 paint = texture2D(tPaint, vUv);
        gl_FragColor = (one(px + d * vec2(1, .4), shade, paint) + one(px + d * vec2(-.4, 1), shade, paint) + one(px + d * vec2(-1, -.4), shade, paint) + one(px + d * vec2(.4, -1), shade, paint)) * .25;
        if (gl_FragColor.a < .004) discard;
      }`,
  }));
  skin.renderOrder = 1; group.add(skin);

  // ---- the arm itself: invisible in AR (hides whatever flies behind it), porcelain on the splash
  {
    const pos = [], idx = [], N = 36, M = 24, grow = paper ? 0.9995 : 0.96;
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const y = ART_H * j / M, [l, r] = edge(y), c = (l + r) / 2, a = (r - l) / 2 + 8, f = i / N * Math.PI * 2; pos.push((c - ART_W / 2 + a * grow * Math.sin(f)) * U, (ART_H / 2 - y) * U, a * DEPTH * (Math.cos(f) * grow - Z0) * U); }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    paintGeo(g, hex('#f1e4cf'));
    const m = paper ? new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexColors: true, uniforms: { uL: { value: LIGHT } },
      vertexShader: 'varying vec3 vC, vN; void main(){ vC = color; vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec3 vC, vN; uniform vec3 uL; void main(){ vec3 n = normalize(vN); gl_FragColor = vec4(vC * (.66 + .36 * clamp(dot(n, uL) * .6 + .4, 0., 1.)), 1.); }' })
      : new THREE.MeshBasicMaterial({ colorWrite: false });
    const arm = new THREE.Mesh(g, m); arm.renderOrder = -2; group.add(arm);
  }

  // ---- lifted pieces: the tattoo's own petals, leaves and ferns, cut out along their ink and hinged
  const lifts = [];
  function makeLift(p, hinge) {
    const [x0, y0, x1, y1] = p.box, hx = hinge.h[0], hy = hinge.h[1], NX = 14, NY = hinge.kind === 'fern' ? 26 : 14, H = surf(hx, hy);
    let dx = (hinge.to ? hinge.to[0] : p.c[0]) - hx, dy = (hinge.to ? hinge.to[1] : p.c[1]) - hy; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
    let R = 1; for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) R = Math.max(R, hinge.kind === 'bloom' ? Math.hypot(x - hx, y - hy) * 0.8 : Math.abs((x - hx) * dx + (y - hy) * dy));
    const tangent = (ax, ay) => V(ax, -ay, 0).addScaledVector(H.n, -(H.n.x * ax)).normalize();
    const A = { position: [], aBase: [], aT: [], aN: [], aS: [], uv: [] }, idx = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
      const x = x0 - 3 + (x1 - x0 + 6) * i / NX, y = y0 - 3 + (y1 - y0 + 6) * j / NY, s0 = surf(x, y, 0.0004);
      let tx = dx, ty = dy, s, lat = 0;
      if (hinge.kind === 'bloom') { const l = Math.hypot(x - hx, y - hy) || 1; tx = (x - hx) / l; ty = (y - hy) / l; s = l; } else { s = Math.max(0, (x - hx) * dx + (y - hy) * dy); lat = (x - hx) * -dy + (y - hy) * dx; }
      const t = tangent(tx, ty), b = tangent(-ty, tx), base = H.p.clone().addScaledVector(b, lat * U);
      A.position.push(s0.p.x, s0.p.y, s0.p.z); A.aBase.push(base.x, base.y, base.z); A.aT.push(t.x, t.y, t.z); A.aN.push(H.n.x, H.n.y, H.n.z); A.aS.push(s * U, lat * U); A.uv.push(x / ART_W, y / ART_H);
    }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['aBase', 3], ['aT', 3], ['aN', 3], ['aS', 2], ['uv', 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(A[k], n)); g.setIndex(idx);
    const pose = POSE[hinge.kind], seed = p.id * 1.7;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: true,
      uniforms: { ...shared, uOpen: { value: 0 }, uId: { value: p.id }, uR: { value: R * U }, uPose: { value: V(pose[0] * (1 + 0.16 * Math.sin(seed * 3)), pose[1], pose[2]) }, uSeed: { value: seed }, uSway: { value: calm ? 0.03 : hinge.kind === 'fern' ? 0.13 : 0.055 }, uL: { value: LIGHT } },
      vertexShader: `attribute vec3 aBase, aT, aN; attribute vec2 aS; uniform float uOpen, uR, uTime, uSeed, uSway; uniform vec3 uPose; varying vec2 vUv; varying vec3 vN;
        void main(){ vUv = uv; float o = uOpen, s = aS.x;
          float a = o * uPose.x + o * uSway * sin(uTime * 1.5 + uSeed), b = (o * uPose.y + o * uSway * 1.6 * sin(uTime * 1.9 + uSeed * 2. + aS.y / uR * 2.)) / uR;
          if (abs(b) < .02) b = .02; float th = a + b * s;
          vec3 q = aBase + aT * (sin(th) - sin(a)) / b + aN * ((cos(a) - cos(th)) / b + o * uPose.z * aS.y * aS.y / uR + o * .0012);
          vec3 flat_ = aBase + aT * s; q += (position - flat_) * (1. - .75 * o);
          vN = normalMatrix * normalize(aN * cos(th) - aT * sin(th)); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }`,
      fragmentShader: ART_GLSL + `uniform float uId, uOpen; uniform vec3 uL; varying vec2 vUv; varying vec3 vN;
        float in_(vec2 px){ return abs(idAt(px) - uId) < .5 ? 1. : 0.; }
        void main(){ vec2 px = vUv * ART, d = max(fwidth(px) * .5, vec2(.7));
          float m = (in_(px) * 2. + in_(px + d) + in_(px - d) + in_(px + vec2(d.x, -d.y)) + in_(px + vec2(-d.x, d.y))) / 6.;
          if (m < .3) discard;
          vec4 c = partColour(uId, px, texture2D(tInk, vUv).r, texture2D(tPaint, vUv));
          vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
          float k = .72 + .4 * clamp(dot(n, uL), 0., 1.);
          c.rgb *= mix(1., k, uOpen); if (!gl_FrontFacing) c.rgb *= .8;
          gl_FragColor = vec4(c.rgb, smoothstep(.3, .75, m)); }`,
    }));
    m.visible = false; m.renderOrder = 2; m.frustumCulled = false; group.add(m);
    const L = { p, mesh: m, kind: hinge.kind, open: 0, from: 0, to: 0, t0: 0, dur: 1, on: false }; lifts.push(L); return L;
  }
  for (const p of parts) { const h = HINGE[p.name] || (p.kind === 'petal' && HINGE[p.group]); if (h && p.name !== 'A5' && p.name !== 'B5') p.lift = makeLift(p, h); }
  const setOpen = (L, to, dur, delay = 0) => { L.from = L.open; L.to = to; L.t0 = now + delay; L.dur = dur; L.on = true; };

  // ---- helpers to stand things on the skin: a frame whose +z leaves the arm and whose +x points along (ax, ay) in the art
  function frame(x, y, ax = 1, ay = 0) {
    const s = surf(x, y), g = new THREE.Group(), z = s.n, t = V(ax, -ay, 0).addScaledVector(z, -(z.x * ax)).normalize(), b = z.clone().cross(t);
    g.position.copy(s.p); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(t, b, z)); group.add(g); return g;
  }
  const mat = toon();
  const tinted = (p) => { const m = toon(); m.userData.part = p; tints.push(m); return m; }; const tints = [];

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

  // ---- visitors
  function wingGeo(pts, col, edgeCol, k = 0.84) {
    const mkS = (q) => { const s = new THREE.Shape(); s.moveTo(q[0][0], q[0][1]); s.splineThru(q.slice(1).map((p) => new THREE.Vector2(p[0], p[1]))); return s; };
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    return [paintGeo(new THREE.ShapeGeometry(mkS(pts), 8), edgeCol), paintGeo(new THREE.ShapeGeometry(mkS(pts.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k])), 8), col)];
  }
  const INK = hex('#1c2628');
  const butterflies = [];
  function butterfly(size, seed) {
    const g = new THREE.Group(), m = toon(), wings = []; m.userData.k = seed % 3; g.visible = false; group.add(g);
    const up = [[0, 0], [0.12, 0.45], [0.55, 0.86], [0.98, 0.8], [0.92, 0.38], [0.5, 0.06], [0, 0]], low = [[0, 0], [0.45, 0.02], [0.72, -0.25], [0.6, -0.62], [0.3, -0.6], [0.08, -0.2], [0, 0]];
    for (const side of [1, -1]) { const w = new THREE.Group(); w.scale.set(side * size, size, size); for (const s of [up, low]) { const [e, c] = wingGeo(s, [1, 1, 1], INK); w.add(new THREE.Mesh(e, mat)); for (const z of [0.012, -0.012]) { const i = new THREE.Mesh(c, m); i.position.z = z; w.add(i); } }
      for (const z of [0.022, -0.022]) for (const [x, y, r] of [[0.72, 0.64, 0.07], [0.44, -0.36, 0.06]]) { const d = new THREE.Mesh(paintGeo(new THREE.CircleGeometry(r, 12), hex('#fff6df')), mat); d.position.set(x, y, z); w.add(d); }
      g.add(w); wings.push([w, side]); }
    const body = new THREE.Mesh(paintGeo(new THREE.CapsuleGeometry(0.06 * size, 0.55 * size, 4, 8), INK), mat); g.add(body);
    butterflies.push({ g, wings, m, seed, s: 0 }); return g;
  }
  butterfly(0.0125, 1); butterfly(0.0095, 2); butterfly(0.011, 3); butterfly(0.0088, 4);

  const bird = new THREE.Group(); bird.visible = false; group.add(bird); const birdWings = [], birdTail = new THREE.Group(); let birdS = 0;
  {  // hummingbird: beak along +x, 1 unit = the body length
    const teal = hex('#0f9f8f'), deep = hex('#0b5f73'), pink = hex('#f0286f'), cream = hex('#fff1d6');
    const prof = [[0, -0.5], [0.05, -0.46], [0.12, -0.3], [0.17, -0.08], [0.17, 0.1], [0.135, 0.25], [0.105, 0.33], [0.125, 0.42], [0.12, 0.5], [0.075, 0.575], [0.02, 0.6], [0, 0.6]].map((p) => new THREE.Vector2(...p));
    const body = new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(40).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), 26); body.rotateZ(-Math.PI / 2); paintGeo(body, teal);
    { const p = body.attributes.position, c = body.attributes.color; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const belly = y < -0.03 + 0.02 * Math.sin(x * 40); c.setXYZ(i, ...(x > 0.24 && x < 0.47 && y < 0.02 ? pink : belly && x < 0.26 ? cream : x < -0.3 ? deep : teal)); }
      for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + 0.16 * smooth(-0.1, 0.6, x) - 0.1 * smooth(0.1, -0.5, x)); } body.computeVertexNormals(); }
    bird.add(new THREE.Mesh(body, mat));
    const beak = new THREE.Mesh(paintGeo(new THREE.ConeGeometry(0.022, 0.52, 8).rotateZ(-Math.PI / 2), INK), mat); beak.position.set(0.82, 0.15, 0); bird.add(beak);
    for (const z of [0.1, -0.1]) { const e = new THREE.Mesh(paintGeo(new THREE.SphereGeometry(0.026, 10, 8), INK), mat); e.position.set(0.47, 0.2, z); bird.add(e); const h = new THREE.Mesh(paintGeo(new THREE.SphereGeometry(0.009, 6, 6), [1.4, 1.4, 1.4]), mat); h.position.set(0.482, 0.212, z * 1.22); bird.add(h); }
    const feather = (l, w) => [[0, 0], [l * 0.3, w * 0.75], [l * 0.8, w * 0.7], [l, 0], [l * 0.8, -w * 0.25], [l * 0.3, -w * 0.3], [0, 0]];
    birdTail.position.set(-0.44, -0.08, 0); bird.add(birdTail);
    for (let i = -2; i <= 2; i++) { const [e, c] = wingGeo(feather(0.42 - Math.abs(i) * 0.05, 0.1), i % 2 ? pink : deep, INK, 0.8), f = new THREE.Group(); f.add(new THREE.Mesh(e, mat)); for (const z of [0.004, -0.004]) { const q = new THREE.Mesh(c, mat); q.position.z = z; f.add(q); } f.rotation.set(Math.PI / 2, 0, 0); const h = new THREE.Group(); h.add(f); h.rotation.set(0, Math.PI + i * 0.2, -0.18); birdTail.add(h); }
    for (const side of [1, -1]) {
      const w = new THREE.Group(); w.position.set(0.12, 0.13, side * 0.1); bird.add(w);
      for (let i = 0; i < 6; i++) { const [e, c] = wingGeo(feather(0.78 - i * 0.085, 0.13), i % 2 ? hex('#17b7a4') : hex('#0c7f86'), INK, 0.86), f = new THREE.Group(); f.add(new THREE.Mesh(e, mat)); for (const z of [0.004, -0.004]) { const q = new THREE.Mesh(c, mat); q.position.z = z; f.add(q); } f.rotation.x = Math.PI / 2; f.position.y = i * 0.003; const h = new THREE.Group(); h.add(f); h.rotation.y = side * (-Math.PI / 2 - 0.15 - i * 0.2); w.add(h); }
      birdWings.push([w, side]);
    }
    bird.scale.setScalar(0.001);
  }

  // pollen
  const PN = 130, pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 3), ps = new Float32Array(PN), pv = Array.from({ length: PN }, () => ({ v: V(0, 0, 0), life: 0, max: 1 }));
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pc, 3)); pg.setAttribute('aSize', new THREE.BufferAttribute(ps, 1));
  const pollen = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexColors: true, uniforms: { uPx: { value: 800 } },
    vertexShader: 'attribute float aSize; varying vec3 vC; uniform float uPx; void main(){ vC = color; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = aSize * length(modelMatrix[0].xyz) * uPx * projectionMatrix[1][1] * .5 / max(.0001, -p.z); }',
    fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(vC, 1.); }' }));
  pollen.frustumCulled = false; pollen.renderOrder = 3; group.add(pollen); let pi = 0;
  function burst(x, y, n, colours, speed = 0.035) {
    const s = surf(x, y); for (let i = 0; i < n; i++) { const k = pi++ % PN, q = pv[k], a = Math.random() * 6.283, w = Math.random();
      s.p.toArray(pp, k * 3); q.v.set(Math.cos(a) * w, Math.sin(a) * w, 0).addScaledVector(s.n, 0.7 + Math.random()).multiplyScalar(speed * (0.5 + Math.random())); q.life = q.max = 1.1 + Math.random() * 1.6; q.r = 0.0007 + Math.random() * 0.0011; pc.set(hex(colours[i % colours.length]), k * 3); }
    pg.attributes.color.needsUpdate = true;
  }

  // ---------------------------------------------------------------- colouring
  let now = 0, look = 'tropical', alive = false, lifeT = 0, waveOn = -1, sweepT = -1; const undo = [], queue = [];
  let onEvent = () => {};
  function writeFill(p, c, x, y, dur) {
    const a0 = at(p.id, 0), a1 = at(p.id, 1), a2 = at(p.id, 2);
    if (p.anim) finish(p);
    for (let i = 0; i < 4; i++) state[a2 + i] = state[a0 + i];
    if (c) { state.set(hex(c), a0); state[a0 + 3] = 1; if (!state[a2 + 3]) state.set(hex(c), a2); } else state[a0 + 3] = 0;   // null = back to ink
    state[a1] = x / ART_W; state[a1 + 1] = y / ART_H; state[a1 + 2] = 0;
    const [x0, y0, x1, y1] = p.box; let far = 0; for (const [X, Y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) far = Math.max(far, Math.hypot(X - x, Y - y));
    p.anim = { t0: now, dur, far: (far + 30) / 2000 }; p.fill = c;
  }
  function finish(p) { p.anim = null; state[at(p.id, 1) + 2] = 0.9; clearPaint(p); }
  const strokes = {};   // parts that carry brush strokes
  function clearPaint(p) { if (!strokes[p.id]) return; partMask(p); paint.save(); paint.globalCompositeOperation = 'destination-out'; paint.drawImage(maskC, 0, 0); paint.restore(); delete strokes[p.id]; tPaint.needsUpdate = true; }
  let maskFor = 0;
  function partMask(p) {
    if (maskFor === p.id) return; maskFor = p.id;
    const [x0, y0, x1, y1] = p.box, X0 = Math.max(0, (x0 >> 1) - 1), Y0 = Math.max(0, (y0 >> 1) - 1), w = Math.min(PW - X0, ((x1 - x0) >> 1) + 4), h = Math.min(PH - Y0, ((y1 - y0) >> 1) + 4), im = mask.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const X = (X0 + i) * 2, Y = (Y0 + j) * 2; let on = false; for (let b = -1; b <= 2 && !on; b++) for (let a = -1; a <= 2 && !on; a++) on = labels[clamp(Y + b, 0, ART_H - 1) * ART_W + clamp(X + a, 0, ART_W - 1)] === p.id; if (on) im.data[(j * w + i) * 4 + 3] = 255; }
    mask.clearRect(0, 0, PW, PH); mask.putImageData(im, X0, Y0);
  }
  const area = (p) => { const [x0, y0, x1, y1] = p.box; const X = Math.max(0, (x0 >> 1) - 2), Y = Math.max(0, (y0 >> 1) - 2); return [X, Y, Math.min(PW - X, ((x1 - x0) >> 1) + 5), Math.min(PH - Y, ((y1 - y0) >> 1) + 5)]; };
  function remember(p) { const a = at(p.id, 0); const r = area(p); undo.push({ p, fill: p.fill, col: Array.from(state.slice(a, a + 4)), paint: strokes[p.id] ? [paint.getImageData(...r), r] : null }); if (undo.length > 40) undo.shift(); }

  /** the part under an art pixel; small misses are forgiven */
  function partAt(x, y) {
    const get = (a, b) => (a < 0 || b < 0 || a >= ART_W || b >= ART_H ? 0 : labels[(b | 0) * ART_W + (a | 0)]);
    let id = get(x, y); for (let r = 4; !id && r <= 20; r += 4) for (let k = 0; k < 12 && !id; k++) id = get(x + Math.cos(k / 6 * Math.PI) * r, y + Math.sin(k / 6 * Math.PI) * r);
    return byId[id] || null;
  }
  function fill(p, c, x = p.c[0], y = p.c[1], dur = 0.75) { remember(p); writeFill(p, c, x, y, dur); p.flash = 0.6; onEvent('fill', p); }
  let stroke = null;
  function brushStart(p, x, y, c, size) { if (p.anim) finish(p); remember(p); partMask(p); stroke = { p, x, y, c, size }; strokes[p.id] = true; brushTo(x, y); onEvent('brush', p); }
  function brushTo(x, y) {
    if (!stroke) return; const s = stroke, r = s.size * BRUSH_K;
    tmp.clearRect(0, 0, PW, PH); tmp.globalCompositeOperation = 'source-over'; tmp.lineCap = tmp.lineJoin = 'round'; tmp.lineWidth = r * 2; tmp.strokeStyle = s.c || '#000';
    tmp.beginPath(); tmp.moveTo(s.x * BRUSH_K, s.y * BRUSH_K); tmp.lineTo(x * BRUSH_K + 0.01, y * BRUSH_K); tmp.stroke(); tmp.globalCompositeOperation = 'destination-in'; tmp.drawImage(maskC, 0, 0);
    paint.globalCompositeOperation = s.c ? 'source-over' : 'destination-out'; paint.drawImage(tmpC, 0, 0); paint.globalCompositeOperation = 'source-over'; s.x = x; s.y = y; tPaint.needsUpdate = true;
  }
  function brushEnd() { stroke = null; }
  function undoLast() {
    const u = undo.pop(); if (!u) return false; const { p } = u; p.anim = null; p.fill = u.fill; state.set(u.col, at(p.id, 0)); state.set(u.col, at(p.id, 2)); state[at(p.id, 1) + 2] = 0.9; clearPaint(p);
    if (u.paint) { const c = document.createElement('canvas'); c.width = u.paint[1][2]; c.height = u.paint[1][3]; c.getContext('2d').putImageData(u.paint[0], 0, 0); partMask(p); tmp.globalCompositeOperation = 'source-over'; tmp.clearRect(0, 0, PW, PH); tmp.drawImage(c, u.paint[1][0], u.paint[1][1]); tmp.globalCompositeOperation = 'destination-in'; tmp.drawImage(maskC, 0, 0); paint.drawImage(tmpC, 0, 0); strokes[p.id] = true; tPaint.needsUpdate = true; }
    return true;
  }
  function clear() { queue.length = 0; undo.length = 0; for (const p of parts) { p.anim = null; p.fill = null; p.auto = false; for (let i = 0; i < 4; i++) state[at(p.id, 0) + i] = state[at(p.id, 2) + i] = 0; } paint.clearRect(0, 0, PW, PH); for (const k in strokes) delete strokes[k]; tPaint.needsUpdate = true; }

  // ---------------------------------------------------------------- bring to life
  const later = (t, f) => queue.push({ t: now + t, f });
  const autofill = (p, delay, dur, x, y) => later(delay, () => { if (!alive) return; if (p.fill && !p.auto) { p.flash = 0.5; return; } if (strokes[p.id] && !p.auto) { p.flash = 0.5; const L = LOOKS[look]; void L; } p.auto = true; const keep = strokes[p.id]; writeFill(p, lookColour(look, p), x ?? p.c[0], y ?? p.c[1], dur); if (keep) { p.anim = null; const a = at(p.id, 0); for (let i = 0; i < 4; i++) state[at(p.id, 2) + i] = state[a + i]; state[at(p.id, 1) + 2] = 0; } p.flash = 0.35; });
  function bloom(k, delay) {
    later(delay, () => { if (!alive) return; for (const L of lifts) if (L.p.group === k) setOpen(L, 1, L.kind === 'bloom' ? 0.9 : 1.25, (L.p.id % 5) * 0.09); const s = sprouts.find((q) => q.group === k); if (s) { s.to = 1; s.t0 = now + 0.45; }
      const f = flowers[k]; if (f) { const p = byName[k + 'S'] || byName[k + 'C']; burst(f.x, f.y, k.match(/[ABG]/) ? 14 : 6, [p.fill || lookColour(look, p), '#fff6df']); } onEvent('bloom', k); });
  }
  /** Colours whatever is still ink, then everything lifts off the skin. Your own colours are kept. */
  function bringToLife(newLook = look) {
    look = newLook; queue.length = 0; const again = alive; alive = true; undo.length = 0;
    if (again) { for (const p of parts) if (p.auto || !p.fill) autofill(p, Math.abs(p.c[1] - 930) / 1300 * 1.2, 0.8); waveOn = now; onEvent('wave'); return; }
    lifeT = now; onEvent('life');
    // the mandala wakes first
    autofill(byName.MC, 0, 0.35, 428, 930); autofill(byName.MR, 0.2, 0.5, 428, 930); autofill(byName.ML, 0.4, 1.1, 428, 930); autofill(byName.MP, 0.55, 1.1, 428, 930); autofill(byName.MD, 1.1, 1.0, 428, 930);
    later(1.0, () => { mandala.visible = true; onEvent('mandala'); });
    later(1.9, () => { waveOn = now; onEvent('wave'); });
    // then colour runs up and down the arm from it
    const T = (y) => 2.0 + Math.abs(y - 930) / 1100 * 2.0;
    for (const p of parts) { if (p.name[0] === 'M' && p.group === 'M') continue; const f = flowers[p.group], h = HINGE[p.name]; const from = f && p.kind !== 'ground' ? [f.x, f.y] : h ? h.h : [p.c[0], p.name === 'K1' ? 760 : 1130]; autofill(p, T(from[1]) - (p.kind === 'ground' ? 0.25 : 0), p.kind === 'ground' ? 1.5 : 1.0, ...from); }
    for (const k of ['B', 'E', 'A', 'D', 'C', 'G', 'H', 'I']) bloom(k, T(flowers[k].y) + 0.75);
    for (const L of lifts) if (L.kind === 'leaf' || L.kind === 'fern') { const y = HINGE[L.p.name].h[1]; later(T(y) + 0.9, () => alive && setOpen(L, 1, 1.5)); }
    later(4.6, () => { butterflies.forEach((b, i) => { b.t0 = now + i * 0.35; b.on = true; }); onEvent('butterflies'); });
    later(5.4, () => { birdOn = now; onEvent('bird'); });
  }
  let birdOn = -1;
  /** Everything folds back flat onto the skin so it can be painted. Colours stay. */
  function settle() {
    if (!alive) return; alive = false; queue.length = 0; waveOn = -1; for (const p of parts) if (p.anim) finish(p);
    for (const L of lifts) setOpen(L, 0, 0.55); for (const s of sprouts) { s.to = 0; s.t0 = now; } for (const b of butterflies) b.on = false; birdOn = -1; onEvent('settle');
  }
  function poke(k) { const f = flowers[k]; if (!f || !alive) return false; for (const L of lifts) if (L.p.group === k && L.to === 1) { L.open = 0.25; setOpen(L, 1, 1.0, (L.p.id % 5) * 0.05); } const p = byName[k + 'S'] || byName[k + 'C']; burst(f.x, f.y, 16, [p.fill || '#ffd23e', '#fff6df']); onEvent('bloom', k); return true; }

  // ---------------------------------------------------------------- flight
  const STOPS = [['A', 0.6, 0.35], ['G', -0.55, 0.3], ['B', 0.7, 0.1], ['I', 0.5, 0.4]].map(([k, sx, sy]) => { const f = flowers[k], s = surf(f.x, f.y); return { look: s.p.clone().addScaledVector(s.n, 0.012), at: s.p.clone().addScaledVector(s.n, 0.03).add(V(sx * 0.036, sy * 0.036, 0)) }; });
  const HOVER = 2.4, FLY = 1.9, tmpV = V(0, 0, 0), tmpA = V(0, 0, 0), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), birdQ = new THREE.Quaternion(), birdP = V(0, 0, 0.05);
  function birdAt(t, out) {
    const c = HOVER + FLY, i = Math.floor(t / c), k = t - i * c, a = STOPS[i % STOPS.length], b = STOPS[(i + 1) % STOPS.length];
    if (k < HOVER) { out.copy(a.at); const sip = Math.max(0, Math.sin(k / HOVER * Math.PI * 2 - 0.6)); out.lerp(a.look, sip * 0.18); out.y += Math.sin(t * 3) * 0.0012; return a.look; }
    const u = smooth(0, 1, (k - HOVER) / FLY); out.lerpVectors(a.at, b.at, u);
    if (i % 2) { const f = Math.sin(u * Math.PI); out.z += f * 0.03; out.x += Math.sin(u * Math.PI * 2) * 0.02; }     // across the front...
    else { const s0 = Math.sign(a.at.x || 1), ang = u * Math.PI * 2, R = 0.062; const e = smooth(0, 0.18, u) * smooth(1, 0.82, u); const cx = Math.sin(ang) * R * s0, cz = Math.cos(ang) * R - 0.012; out.x += (cx - out.x) * e; out.z += (cz - out.z) * e; }   // ...or right round the arm
    return null;
  }

  // ---------------------------------------------------------------- every frame
  function update(dt, time) {
    now += dt; shared.uTime.value = time;
    for (let i = queue.length - 1; i >= 0; i--) if (now >= queue[i].t) { const f = queue.splice(i, 1)[0].f; f(); }
    for (const p of parts) {
      const a1 = at(p.id, 1);
      if (p.anim) { const k = clamp((now - p.anim.t0) / p.anim.dur, 0, 1); state[a1 + 2] = Math.min(0.38, p.anim.far) * (1 - (1 - k) * (1 - k)); if (k >= 1) finish(p); }
      p.flash = Math.max(0, p.flash - dt * 1.8); state[a1 + 3] = p.flash; state[at(p.id, 3)] = p.lift ? p.lift.open : 0;
      if (p.kind[0] === 'm' && p.kind !== 'mlace' && p.kind !== 'mcore') state[at(p.id, 3) + 3] = p.kind === 'mring' ? 2 : 1;
    }
    tState.needsUpdate = true;
    if (sweepT >= 0) { sweepT += dt / 1.3; shared.uSweep.value = sweepT * 1.2 - 0.1; if (sweepT > 1) { sweepT = -1; shared.uSweep.value = -1; } }
    if (waveOn >= 0) { const k = (now - waveOn) / 2.3; shared.uWave.value = k < 1 ? k : -1; if (k >= 1) waveOn = -1; } else shared.uWave.value = -1;
    shared.uLife.value += ((alive ? 1 : 0) - shared.uLife.value) * Math.min(1, dt * 3);
    for (const L of lifts) {
      if (L.on && now >= L.t0) { const k = clamp((now - L.t0) / L.dur, 0, 1); L.open = L.from + (L.to - L.from) * (L.to > L.from ? backOut(k) : smooth(0, 1, k)); if (k >= 1) { L.on = false; L.open = L.to; } }
      const breathe = L.open > 0.98 && !L.on ? 1 - 0.06 * (0.5 + 0.5 * Math.sin(time * 1.1 + L.p.id)) : 1;
      L.mesh.visible = L.open > 0.004; L.mesh.material.uniforms.uOpen.value = L.open * breathe;
    }
    for (const s of sprouts) { const to = s.to || 0; if (now >= (s.t0 || 0)) s.s += (to - s.s) * Math.min(1, dt * (to ? 4 : 9)); s.g.visible = s.s > 0.02; s.g.scale.setScalar(Math.max(0.001, s.s)); s.g.rotation.set(Math.sin(time * 1.6 + s.seed) * 0.06, Math.cos(time * 1.3 + s.seed) * 0.06, 0); }
    for (const m of tints) { const p = m.userData.part, a = at(p.id, 0); if (state[a + 3]) m.uniforms.uTint.value.setRGB(state[a], state[a + 1], state[a + 2]); }
    // mandala: bursts up turning, then hovers low over its own drawing
    if (mandala.visible) {
      const k = now - lifeT - 1.0, up = alive ? backOut(clamp(k / 0.9, 0, 1)) : 0, down = smooth(2.4, 4.2, k);
      mandala.userData.s = (mandala.userData.s || 0) + (up - (mandala.userData.s || 0)) * Math.min(1, dt * 10); const s = mandala.userData.s;
      if (!alive && s < 0.02) { mandala.visible = false; mandala.userData.s = 0; }
      const lift = (0.026 * (1 - down) + 0.005) * s, size = s * (1 - 0.42 * down); mandala.userData.spin = (mandala.userData.spin || 0) + dt * (3.2 * (1 - down) + 0.35) * (calm ? 0.4 : 1);
      for (const r of rings) { r.g.position.z = lift + r.z * 0.001 * s * (1 - 0.5 * down) * (1 + 0.25 * Math.sin(time * 1.3 + r.z)); r.g.rotation.z = r.dir * mandala.userData.spin; r.g.scale.setScalar(Math.max(0.001, size)); }
    }
    butterflies.forEach((b, i) => {
      b.s += ((b.on && now >= b.t0 ? 1 : 0) - b.s) * Math.min(1, dt * 3); b.g.visible = b.s > 0.02; if (!b.g.visible) return;
      const t = time * (0.42 + 0.06 * i) * (i % 2 ? -1 : 1) + i * 1.9, y = [0.075, -0.03, 0.035, -0.085][i];
      const pos = (q, out) => out.set(Math.sin(q) * (0.056 + 0.008 * Math.sin(q * 2.3 + i)), y + 0.022 * Math.sin(q * 1.7 + i * 2) + 0.003 * Math.sin(q * 11), Math.cos(q) * 0.055 - 0.008);
      pos(t, b.g.position); pos(t + (i % 2 ? -0.08 : 0.08), tmpV);
      const dir = tmpV.sub(b.g.position).normalize(), out = tmpA.set(b.g.position.x, 0, b.g.position.z + 0.01).normalize(), right = dir.clone().cross(out).normalize();
      tmpM.makeBasis(right, dir, right.clone().cross(dir)); b.g.quaternion.setFromRotationMatrix(tmpM); b.g.scale.setScalar(b.s);
      const flap = Math.sin(time * 15 + i * 2) * 0.75 + 0.3; for (const [w, side] of b.wings) w.rotation.y = -side * flap;
      const c = LOOKS[look].chip[i % 2 ? 1 : 0]; b.m.uniforms.uTint.value.setRGB(...hex(c));
    });
    const bOn = birdOn >= 0 && alive; birdS += ((bOn ? 1 : 0) - birdS) * Math.min(1, dt * 3.5); bird.visible = birdS > 0.02;
    if (bird.visible) {
      if (bOn) {
        const t = now - birdOn, face = birdAt(t, tmpA); const vel = tmpV.copy(tmpA).sub(birdP); birdP.lerp(tmpA, Math.min(1, dt * 9 + (t < 0.1 ? 1 : 0)));
        const f = face ? V(0, 0, 0).copy(face).sub(birdP).normalize() : vel.lengthSq() > 1e-9 ? vel.clone().normalize() : V(1, 0, 0);
        const up = V(0, 1, 0).addScaledVector(V(0, 0, 1), 0.35).normalize(), z = f.clone().cross(up).normalize(), y = z.clone().cross(f);
        tmpM.makeBasis(f, y, z); tmpQ.setFromRotationMatrix(tmpM); birdQ.slerp(tmpQ, Math.min(1, dt * 7));
      }
      bird.position.copy(birdP); bird.quaternion.copy(birdQ); bird.scale.setScalar(0.03 * birdS);
      for (const [w, side] of birdWings) w.rotation.x = -side * (Math.sin(time * (calm ? 22 : 46)) * 0.85 + 0.25);
      birdTail.rotation.z = Math.sin(time * 2.6) * 0.12;
    }
    let any = false; for (let i = 0; i < PN; i++) { const q = pv[i]; if (q.life <= 0) { ps[i] = 0; continue; } any = true; q.life -= dt; q.v.multiplyScalar(1 - dt * 1.1); pp[i * 3] += (q.v.x + Math.sin(time * 2 + i) * 0.003) * dt; pp[i * 3 + 1] += q.v.y * dt; pp[i * 3 + 2] += (q.v.z + Math.cos(time * 1.7 + i) * 0.002) * dt; ps[i] = q.r * 2 * Math.min(1, q.life / q.max * 2.5); }
    pollen.visible = any; if (any) { pg.attributes.position.needsUpdate = true; pg.attributes.aSize.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- touch
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  /** screen point (-1..1) -> art pixel, or null. The 8th Wall camera has a custom projection, so invert it here. */
  function pick(nx, ny, camera) {
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); ndc.set(nx, ny); ray.setFromCamera(ndc, camera);
    const h = ray.intersectObject(skin, false)[0]; return h ? { x: h.uv.x * ART_W, y: h.uv.y * ART_H } : null;
  }

  return { group, parts, byName, update, pick, partAt, fill, brushStart, brushTo, brushEnd, undo: undoLast, clear, bringToLife, settle, poke, surf, U,
    sweep() { sweepT = 0; }, setPixelHeight(h) { pollen.material.uniforms.uPx.value = h; },
    get alive() { return alive; }, get look() { return look; }, set look(v) { look = v; }, get canUndo() { return undo.length > 0; }, get coloured() { return parts.filter((p) => p.fill || strokes[p.id]).length; },
    set onEvent(f) { onEvent = f; } };
}
