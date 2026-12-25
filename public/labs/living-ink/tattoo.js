// Living Ink: everything that happens ON the tattoo, with no knowledge of the camera or the page.
// The same object runs in AR (main.js puts it on the tracked arm), on the splash, and on a computer (flat.js).
//
// What each tattoo DOES when it is brought to life lives in scenes/<id>.js; everything here is shared by all of them.
//
// Art space: pixels of art/<id>/parts.png (x right, y DOWN). art/<id>/tattoo.json lists the parts cut out of the
// photo and where the arm's edges are ([y, left, right]; with `wrap`, x is the angle round the arm and rows are [y, radius]).
// Object space: metres on the arm, origin = the middle of the art, x right, y up, z out of the skin.
import * as THREE from 'three';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const backOut = (t) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
export const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

const BRUSH_K = 0.5;         // the brush layer is painted at half the art's size
const lookColour = (looks, look, p) => looks[look][p.name] || looks[look][p.kind] || looks[look][p.group] || '#ffffff';

// how each kind opens: first angle off the skin, change toward the tip, side cupping
const POSE = { petal: [0.78, -0.86, 0.1], bloom: [0.7, -0.6, 0], leaf: [0.62, -0.5, 0.1], fern: [0.34, 0.3, 0.05], wing: [0.85, -0.35, 0.06] };

/** id: the folder in art/ and the file in scenes/ */
export async function loadArt(base, id) {
  const img = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('could not load ' + src)); i.src = new URL(src, base).href; });
  const scene = import(`./scenes/${id}.js`), glb = scene.then((m) => (m.model ? loadModel(new URL(`art/${id}/model.glb`, base).href) : null));
  const [mod, model, def, parts, ink] = await Promise.all([scene, glb, fetch(new URL(`art/${id}/tattoo.json`, base)).then((r) => { if (!r.ok) throw new Error('tattoo.json ' + r.status); return r.json(); }), img(`art/${id}/parts.png`), img(`art/${id}/ink.webp`)]);
  const ART_W = def.w, ART_H = def.h;
  const c = document.createElement('canvas'); c.width = ART_W; c.height = ART_H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(parts, 0, 0);
  const d = g.getImageData(0, 0, ART_W, ART_H).data, labels = new Uint8Array(ART_W * ART_H);
  for (let i = 0; i < labels.length; i++) labels[i] = d[i * 4];
  return { id, def, ink, labels, model, scene: mod.default, looks: mod.looks, bed: mod.bed };
}
/** art/<id>/model.glb, built in Blender (scripts/build-living-ink/blender): { piece name: [{ geo, mat }] }, in art pixels, y up. */
async function loadModel(url) {
  const at = '/roblox/creators/vendor/three/jsm/', [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import(at + 'loaders/GLTFLoader.js'), import(at + 'libs/meshopt_decoder.module.js')]);
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url), out = {}; g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => { if (!o.isMesh) return; let p = o; while (p && !/^P_/.test(p.name)) p = p.parent; if (!p) return;
    const src = o.geometry, geo = new THREE.BufferGeometry(), n = src.attributes.position.count, pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3), nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3), ao = new Float32Array(n), v = V(0, 0, 0), c = src.attributes.color;
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(o.matrixWorld); pos.setXYZ(i, v.x, v.y, v.z); v.fromBufferAttribute(src.attributes.normal, i).transformDirection(o.matrixWorld); nor.setXYZ(i, v.x, v.y, v.z); ao[i] = c ? c.getX(i) : 1; }
    geo.setAttribute('position', pos); geo.setAttribute('normal', nor); geo.setAttribute('aAO', new THREE.BufferAttribute(ao, 1)); geo.setIndex(src.index); (out[p.name.slice(2)] ??= []).push({ geo, mat: o.material.name }); });
  return out;
}

const ART_GLSL = /* glsl */`
  uniform sampler2D tParts, tInk, tState, tPaint;
  uniform float uTime, uRecess, uPaper, uSweep, uWave, uLife, uHole; uniform vec2 ART, uMid; uniform vec4 uBed;
  vec4 st(float id, float row) { return texture2D(tState, vec2((id + .5) / 128., (row + .5) / 4.)); }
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
    float rim = smoothstep(16., 0., abs(d - how.z * 2000.)) * step(.001, how.z) * step(how.z, .69) * now.a;
    vec3 rgb;
    if (more.y > .5) rgb = c.rgb * (.74 + .75 * shade);                             // solid black ink: colour replaces it
    else { float k = smoothstep(.04, .86, shade); rgb = mix(c.rgb * c.rgb * vec3(.34, .26, .36), c.rgb, k); rgb = mix(rgb, vec3(1.), .16 * smoothstep(.9, 1., shade)); }
    rgb = mix(rgb, now.rgb * .55, rim * .5);
    rgb += uLife * step(2.5, more.w) * step(more.w, 3.5) * (.13 + .13 * sin(uTime * 3.1 + px.x * .012));    // glows breathe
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
export function paintGeo(g, c) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }

/** One tattoo. depth: how round the skin is. A forearm is flatter than a tube, a printed picture is flat. */
export function createTattoo(art, { paper = false, calm = false, depth = 0.62 } = {}) {
  const DEPTH = depth;                                   // how round the skin is: a forearm is flatter than a tube, a picture is flat
  const { def, labels, looks } = art, ART_W = def.w, ART_H = def.h, WRAP = def.wrap || 0;
  const U = def.mm / 1000 / ART_W;                       // metres per art pixel
  const parts = def.parts, byName = Object.fromEntries(parts.map((p) => [p.name, p])), byId = Object.fromEntries(parts.map((p) => [p.id, p]));
  const group = new THREE.Group();

  // ---- the arm's surface
  const E = def.edges;
  function row(y) { let i = 0; while (i < E.length - 2 && y > E[i + 1][0]) i++; const a = E[i], b = E[i + 1], k = clamp((y - a[0]) / (b[0] - a[0]), 0, 1); return a.map((v, n) => v + (b[n] - v) * k); }
  /** middle and half-width of the arm on a row, in art pixels */
  function tube(y) { const r = row(y); return WRAP ? [ART_W / 2, r[1]] : [(r[1] + r[2]) / 2, (r[2] - r[1]) / 2 + 8]; }
  const Z0 = 0.8;                                        // the picture's plane sits a little under the top of the arm
  function surf(x, y, grow = 0) {
    const [c, a] = tube(y); let u, up; if (WRAP) { const f = (x / ART_W - 0.5) * 2 * WRAP; u = Math.sin(f); up = Math.cos(f); } else { u = clamp((x - c) / a, -0.985, 0.985); up = Math.sqrt(1 - u * u); }
    const n = V(u, 0, up / DEPTH).normalize();
    const p = V((WRAP ? a * u : x - ART_W / 2) * U, (ART_H / 2 - y) * U, (a * DEPTH * (up - Z0)) * U);
    return { p: p.addScaledVector(n, grow), n };
  }

  // ---- shared state of the parts, as a small texture the shaders read
  const state = new Float32Array(128 * 4 * 4), tState = new THREE.DataTexture(state, 128, 4, THREE.RGBAFormat, THREE.FloatType);
  const at = (id, row) => (row * 128 + id) * 4;
  for (const p of parts) { state[at(p.id, 3) + 1] = p.dark || 0; p.fill = null; p.anim = null; p.flash = 0; }
  tState.needsUpdate = true;

  const tParts = new THREE.DataTexture(labels, ART_W, ART_H, THREE.RedFormat, THREE.UnsignedByteType); tParts.unpackAlignment = 1; tParts.needsUpdate = true;
  const tInk = new THREE.Texture(art.ink); tInk.flipY = false; tInk.colorSpace = THREE.NoColorSpace; tInk.generateMipmaps = true; tInk.minFilter = THREE.LinearMipmapLinearFilter; tInk.anisotropy = 4; tInk.needsUpdate = true;
  const PW = ART_W * BRUSH_K, PH = ART_H * BRUSH_K;
  const mk = () => { const c = document.createElement('canvas'); c.width = PW; c.height = PH; return c; };
  const paintC = mk(), paint = paintC.getContext('2d', { willReadFrequently: true }), tmpC = mk(), tmp = tmpC.getContext('2d'), maskC = mk(), mask = maskC.getContext('2d');
  const tPaint = new THREE.CanvasTexture(paintC); tPaint.flipY = false; tPaint.colorSpace = THREE.NoColorSpace; tPaint.premultiplyAlpha = false; tPaint.generateMipmaps = false; tPaint.minFilter = THREE.LinearFilter;

  const shared = { tParts: { value: tParts }, tInk: { value: tInk }, tState: { value: tState }, tPaint: { value: tPaint }, uTime: { value: 0 }, uPaper: { value: paper ? 1 : 0 }, uRecess: { value: art.model ? 1 : 0 }, uBed: { value: new THREE.Vector4(...(art.bed || [.035, .025, .055, .16])) }, uSweep: { value: -1 }, uWave: { value: -1 }, uLife: { value: 0 }, uHole: { value: 0 }, ART: { value: new THREE.Vector2(ART_W, ART_H) }, uMid: { value: new THREE.Vector2(ART_W / 2, ART_H / 2) } };

  // ---- the skin layer: flat colour, exactly on the ink
  const COLS = 40, ROWS = 80;
  function sleeve(fn) {
    const pos = [], uv = [], nor = [], idx = [];
    for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) { const y = ART_H * j / ROWS, [c, a] = tube(y), x = WRAP ? ART_W * i / COLS : c + a * Math.sin((i / COLS - 0.5) * Math.PI * 0.985), s = fn(x, y); pos.push(s.p.x, s.p.y, s.p.z); nor.push(s.n.x, s.n.y, s.n.z); uv.push(x / ART_W, y / ART_H); }
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) { const a = j * (COLS + 1) + i, b = a + 1, c = a + COLS + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  const skin = new THREE.Mesh(sleeve((x, y) => surf(x, y, 0.0002)), new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: ART_GLSL + `varying vec2 vUv;
      vec4 one(vec2 px, float shade, vec4 paint) {
        float id = idAt(px); vec4 c = partColour(id, px, shade, paint); vec4 more = st(id, 3.);
        if (more.w > .5 && more.w < 2.5) {                                           // light runs round the rings of a mandala
          vec2 q = px - uMid; float a = atan(q.y, q.x), r = length(q);
          c.rgb += uLife * vec3(.34) * pow(max(0., cos((a + (more.w > 1.5 ? 1. : -1.) * uTime * 1.4) * 1.5)), 10.); }
        if (uRecess < .5) c.rgb *= 1. - .5 * more.x;                                 // under a lifted petal: its shadow
        c.a *= .95;
        if (uRecess > .5) { float r = smoothstep(0., .3, more.x); c = mix(c, vec4(st(id, 0.).rgb * uBed.a + uBed.rgb, 1.), r); shade = mix(shade, 1., r); }   // or a clean dark bed it came out of, with no second copy of the drawing
        float ink = 1. - shade;
        float band = smoothstep(90., 0., abs(px.y - uSweep * ART.y)) * step(0., uSweep) + smoothstep(70., 0., abs(abs(px.y - uMid.y) - uWave * 1300.)) * step(0., uWave);
        if (uPaper > .5) { float a = max(c.a, ink); vec3 inkC = vec3(.11, .15, .16); c = vec4(mix(inkC, c.rgb, c.a), a); }
        c.rgb = mix(c.rgb, vec3(1.), band * .55 * max(ink, c.a)); c.a = max(c.a, band * .6 * ink);
        if (uHole > .5 && more.w > 4.5) c.a = 0.;                                    // an opening: the inside of the arm shows, see hole()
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
    const pos = [], idx = [], N = 36, M = 24, grow = paper ? 0.9995 : 0.96, more = paper ? Math.max(0, (0.2 / U - ART_H) / 2) : 300;
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const y = -more + (ART_H + more * 2) * j / M, [c, a] = tube(y), f = i / N * Math.PI * 2; pos.push((c - ART_W / 2 + a * grow * Math.sin(f)) * U, (ART_H / 2 - y) * U, a * DEPTH * (Math.cos(f) * grow - Z0) * U); }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    paintGeo(g, hex('#f1e4cf'));
    const m = paper ? new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexColors: true, uniforms: { uL: { value: LIGHT } },
      vertexShader: 'varying vec3 vC, vN; void main(){ vC = color; vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec3 vC, vN; uniform vec3 uL; void main(){ vec3 n = normalize(vN); gl_FragColor = vec4(vC * (.66 + .36 * clamp(dot(n, uL) * .6 + .4, 0., 1.)), 1.); }' })
      : new THREE.MeshBasicMaterial({ colorWrite: false });
    const arm = new THREE.Mesh(g, m); arm.renderOrder = -2; group.add(arm);
  }

  /** An opening in the arm in the shape of these parts. It wipes the depth of the arm there, so what is modelled below the skin can be seen through it, with real depth. */
  function hole(names) {
    for (const n of names) byName[n].hole = true;
    const m = new THREE.Mesh(skin.geometry, new THREE.ShaderMaterial({ uniforms: shared, depthFunc: THREE.AlwaysDepth, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: ART_GLSL + 'varying vec2 vUv; void main(){ if (st(idAt(vUv * ART), 3.).w < 4.5) discard; gl_FragColor = vec4(.05, .02, .06, 1.); gl_FragDepth = .9999; }' }));
    m.visible = false; m.frustumCulled = false; m.renderOrder = -1; group.add(m);
    return { set open(v) { m.visible = v; shared.uHole.value = v ? 1 : 0; } };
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
      uniforms: { ...shared, uOpen: { value: 0 }, uId: { value: p.id }, uR: { value: R * U }, uPose: { value: V(pose[0] * (1 + 0.16 * Math.sin(seed * 3)), pose[1], pose[2]) }, uSeed: { value: seed }, uSway: { value: calm ? 0.03 : hinge.sway ?? (hinge.kind === 'fern' ? 0.13 : 0.055) }, uSpeed: { value: hinge.speed ?? 1 }, uL: { value: LIGHT } },
      vertexShader: `attribute vec3 aBase, aT, aN; attribute vec2 aS; uniform float uOpen, uR, uTime, uSeed, uSway, uSpeed; uniform vec3 uPose; varying vec2 vUv; varying vec3 vN;
        void main(){ vUv = uv; float o = uOpen, s = aS.x;
          float a = o * uPose.x + o * uSway * sin(uTime * 1.5 * uSpeed + uSeed), b = (o * uPose.y + o * uSway * 1.6 * sin(uTime * 1.9 * uSpeed + uSeed * 2. + aS.y / uR * 2.)) / uR;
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
  const setOpen = (L, to, dur, delay = 0) => { L.from = L.open; L.to = to; L.t0 = now + delay; L.dur = dur; L.on = true; };

  // ---- helpers to stand things on the skin: a frame whose +z leaves the arm and whose +x points along (ax, ay) in the art
  function frame(x, y, ax = 1, ay = 0) {
    const s = surf(x, y), g = new THREE.Group(), z = s.n, t = V(ax, -ay, 0).addScaledVector(z, -(z.x * ax)).normalize(), b = z.clone().cross(t);
    g.position.copy(s.p); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(t, b, z)); group.add(g); return g;
  }
  const mat = toon();
  const tinted = (p) => { const m = toon(); m.userData.part = p; tints.push(m); return m; }; const tints = [];

  // ---- plates: a piece of the drawing (one or more groups of parts) that comes off the skin whole, with a thickness.
  // It is a stack of flat copies, top one first, so the phone skips the covered parts of those below.
  const plates = [];
  /** who: a group, or a list of part names. at: the art pixel it is held at. pose(inner, open, time, kick) moves it; at open 0 it must be at rest. */
  function plate(who, [hx, hy], { thick = 8, layers = 5, bend = 0, pose = () => {} } = {}) {
    const mine = parts.filter((p) => (Array.isArray(who) ? who.includes(p.name) : p.group === who)), F = frame(hx, hy), inner = new THREE.Group(); F.add(inner); F.updateMatrix();
    const inv = F.matrix.clone().invert(), box = [Math.min(...mine.map((p) => p.box[0])) - 4, Math.min(...mine.map((p) => p.box[1])) - 4, Math.max(...mine.map((p) => p.box[2])) + 4, Math.max(...mine.map((p) => p.box[3])) + 4];
    const nx = 26, ny = 26, no = plates.length + 1, pos = [], flat = [], uv = [], lay = [], idx = [];
    for (let k = layers - 1; k >= 0; k--) { const base = pos.length / 3, z = layers > 1 ? k / (layers - 1) : 1;
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = box[0] + (box[2] - box[0]) * i / nx, y = box[1] + (box[3] - box[1]) * j / ny, q = surf(x, y, 0.0004).p.applyMatrix4(inv); pos.push(q.x, q.y, q.z); flat.push((x - hx) * U, (hy - y) * U); uv.push(x / ART_W, y / ART_H); lay.push(z); }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i, b = a + 1, c = a + nx + 1; idx.push(a, c, b, b, c, c + 1); } }
    const g = new THREE.BufferGeometry(); for (const [n, a, c] of [['position', pos, 3], ['aFlat', flat, 2], ['uv', uv, 2], ['aLay', lay, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, c)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, uniforms: { ...shared, uOpen: { value: 0 }, uNo: { value: no }, uThick: { value: thick * U }, uBend: { value: bend }, uL: { value: LIGHT } },
      vertexShader: `attribute vec2 aFlat; attribute float aLay; uniform float uOpen, uThick, uBend; varying vec2 vUv; varying float vLay; varying vec3 vN;
        void main(){ vUv = uv; vLay = aLay; vec3 q = mix(position, vec3(aFlat, 0.), uOpen * (1. - uBend)); q.z += (aLay - .5) * uThick * uOpen; vN = normalMatrix * vec3(0., 0., 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }`,
      fragmentShader: ART_GLSL + `uniform float uNo, uOpen; uniform vec3 uL; varying vec2 vUv; varying float vLay; varying vec3 vN;
        float in_(vec2 px){ return abs(st(idAt(px), 3.).z - uNo) < .5 ? 1. : 0.; }
        void main(){ vec2 px = vUv * ART, d = max(fwidth(px) * .5, vec2(.7));
          float m = (in_(px) * 2. + in_(px + d) + in_(px - d) + in_(px + vec2(d.x, -d.y)) + in_(px + vec2(-d.x, d.y))) / 6.; if (m < .3) discard;
          float id = idAt(px); if (id < .5 || in_(px) < .5) id = idAt(px + d) > .5 ? idAt(px + d) : idAt(px - d);
          float shade = texture2D(tInk, vUv).r; vec4 c = partColour(id, px, shade, texture2D(tPaint, vUv)); c.rgb = mix(vec3(.95, .9, .82) * (.25 + .75 * shade), c.rgb, c.a);
          bool face_ = gl_FrontFacing ? vLay > .99 : vLay < .01; vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
          c.rgb *= face_ ? mix(1., .74 + .36 * clamp(dot(n, uL), 0., 1.), uOpen) : .46;
          gl_FragColor = vec4(c.rgb, smoothstep(.3, .75, m)); }` }));
    m.visible = false; m.renderOrder = 2; m.frustumCulled = false; inner.add(m);
    const P = { inner, frame: F, body: m, uOpen: m.material.uniforms.uOpen, open: 0, from: 0, to: 0, t0: 0, dur: 1, on: false, kick: 0, pose, extras: [], top: thick * U / 2,
      /** art pixel (and metres above the plate) -> a point in the tattoo's own space, wherever the plate is now */
      point(x, y, z = 0) { inner.updateMatrix(); return V((x - hx) * U, (hy - y) * U, z).applyMatrix4(inner.matrix).applyMatrix4(F.matrix); },
      /** something 3D that rides on the plate and grows as it opens */
      put(o, x, y, z = 0) { const h = new THREE.Group(); h.position.set((x - hx) * U, (hy - y) * U, z + thick * U / 2); h.add(o); h.visible = false; inner.add(h); P.extras.push(h); return o; } };
    for (const p of mine) { p.plate = P; state[at(p.id, 3) + 2] = no; } plates.push(P); return P;
  }

  // ---- solids: pieces modelled in Blender. They swell out of the drawing (open 0 = flat on the skin, 1 = the full model) and keep its ink and colours.
  // The material's name says how it is painted: 'BONE' = that part's colour, '@' = whatever part lies under each point of the art, '#ff8800' = always that,
  // '$gem' = that key of the current look; then the finish after a dot: 'BONE.gloss'.
  //                 shine, gloss, rim light, ink lines, metal, facets, glow
  const FINISH = { clay: [0.3, 34, 0.16, 1, 0, 0, 0], matte: [0, 10, 0.1, 1, 0, 0, 0], gloss: [0.9, 90, 0.2, 1, 0, 0, 0], plain: [0.3, 34, 0.16, 0, 0, 0, 0], shiny: [0.9, 90, 0.2, 0, 0, 0, 0], metal: [1, 60, 0.12, 0.8, 1, 0, 0], chrome: [1, 60, 0.12, 0, 1, 0, 0], gem: [1, 50, 0.25, 0, 0, 1, 0], glow: [0, 10, 0, 0, 0, 0, 1] };
  const SOLID_VERT = `attribute vec3 aFlat; attribute float aAO; attribute vec2 aArt; uniform float uOpen; varying vec2 vArt; varying vec3 vN, vP; varying float vAO, vFront;
    void main(){ vArt = aArt; vAO = aAO; float o = clamp(uOpen, 0., 1.); vec3 n = normalize(mix(vec3(0., 0., 1.), normal, o)); vFront = n.z; vN = normalMatrix * n;
      vec3 q = mix(aFlat, position, o); q.z += position.z * max(uOpen - 1., 0.) * 1.4; vec4 p = modelViewMatrix * vec4(q, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }`;
  const SOLID_FRAG = ART_GLSL + `uniform float uOpen, uPart; uniform vec3 uTint, uL; uniform vec4 uFin; uniform vec3 uFin2; varying vec2 vArt; varying vec3 vN, vP; varying float vAO, vFront;
    void main(){
      vec3 v = normalize(-vP), n = normalize(vN); if (uFin2.y > .5) n = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(n, v) < 0.) n = -n;
      vec2 uv = vArt / ART; float shade = mix(1., texture2D(tInk, uv).r, uFin.w * smoothstep(.12, .5, vFront)); vec3 c = uTint;
      if (uPart > -.5) { float id = uPart; if (id < .5) { id = idAt(vArt); for (int i = 1; i < 5 && id < .5; i++) { float r = float(i) * 5.; id = max(max(idAt(vArt + vec2(r, 0.)), idAt(vArt - vec2(r, 0.))), max(idAt(vArt + vec2(0., r)), idAt(vArt - vec2(0., r)))); } }
        vec4 k = partColour(id, vArt, shade, texture2D(tPaint, uv)); c = mix(vec3(.95, .9, .82) * (.25 + .75 * shade), k.rgb, k.a); }
      float o = clamp(uOpen, 0., 1.), ao = mix(1., vAO, o), d = dot(n, uL) * .5 + .5; d *= mix(.72, 1., ao);
      vec3 cool = vec3(.93, .9, 1.06), lit;
      lit = c * mix(cool * .56, vec3(.86), smoothstep(.44, .52, d)); lit = mix(lit, c * 1.04 + .02, smoothstep(.72, .79, d)); lit *= mix(.52, 1., smoothstep(.15, .85, ao));
      vec3 h = normalize(uL + v); float s = pow(max(dot(n, h), 0.), uFin.y);
      if (uFin2.x > .5) { vec3 r = reflect(-v, n); float e = dot(r, normalize(vec3(.25, .8, .55))); vec3 m = c * c * .5; m = mix(m, c * .92, smoothstep(-.42, -.34, e)); m = mix(m, c * .6, smoothstep(.02, .06, e) * (1. - smoothstep(.2, .25, e))); m = mix(m, min(c * 1.22 + .06, 1.), smoothstep(.34, .42, e)); m = mix(m, mix(c, vec3(1.), .8), smoothstep(.84, .89, e)); lit = m * mix(.6, 1., ao); }
      if (uFin2.y > .5) { vec3 r = reflect(-v, n); float e = dot(r, uL), f = fract(dot(n, vec3(3.1, 5.3, 2.7)) + uTime * .05); lit = c * (.5 + .3 * step(.35, f) + .35 * step(.7, f)); lit = mix(lit, vec3(1.), .85 * smoothstep(.8, .84, e)); }
      lit += vec3(1.) * uFin.x * .75 * smoothstep(.5, .58, s) * smoothstep(.3, .7, ao);
      lit += (c * .5 + .5) * uFin.z * smoothstep(.62, .72, 1. - dot(n, v)) * smoothstep(-.1, .5, n.y);
      if (uFin2.z > .5) lit = c * (1. + .12 * sin(uTime * 4.));
      gl_FragColor = vec4(mix(c, lit, smoothstep(.05, .6, o)), 1.); }`;
  const solidMats = [];
  function solidMat(name, uOpen) {
    const [who, fin = 'clay'] = name.split('.'), f = FINISH[fin] || FINISH.clay, p = byName[who], tint = new THREE.Color(1, 1, 1); if (who[0] === '#') tint.setRGB(...hex(who));
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...shared, uOpen, uPart: { value: p ? p.id : who === '@' ? 0 : -1 }, uTint: { value: tint }, uL: { value: LIGHT }, uFin: { value: new THREE.Vector4(...f) }, uFin2: { value: V(f[4], f[5], f[6]) } }, vertexShader: SOLID_VERT, fragmentShader: SOLID_FRAG });
    if (who[0] === '$') solidMats.push([tint, who.slice(1)]); return m;
  }
  const solidGeo = (src, move, flat) => { const n = src.attributes.position.count, P0 = src.attributes.position, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), fl = new Float32Array(n * 3), uv = new Float32Array(n * 2), v = V(0, 0, 0);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(P0, i); uv[i * 2] = v.x; uv[i * 2 + 1] = -v.y; if (flat) flat(v.x, -v.y).toArray(fl, i * 3); move(v).multiplyScalar(U).toArray(pos, i * 3); if (!flat) v.toArray(fl, i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aFlat', new THREE.BufferAttribute(fl, 3)); g.setAttribute('aArt', new THREE.BufferAttribute(uv, 2)); g.setAttribute('normal', src.attributes.normal); g.setAttribute('aAO', src.attributes.aAO); g.setIndex(src.index); return g; };
  /** A modelled piece P_<name> that comes out of the drawing. at: the art pixel it is held at (its pivot; pz = pivot height in art pixels). parts: the drawn parts it replaces, as names or
   *  a group. pose(inner, open, time, kick) moves it as in plate(). */
  function solid(name, [hx, hy], { parts: who = [], pose = () => {}, pz = 0 } = {}) {
    const mine = parts.filter((p) => (Array.isArray(who) ? who.includes(p.name) : p.group === who)), F = frame(hx, hy), inner = new THREE.Group(), body = new THREE.Group(), uOpen = { value: 0 }; F.add(inner); inner.add(body); F.updateMatrix(); body.visible = false;
    const inv = F.matrix.clone().invert(), back = V(0, 0, -pz * U); if (!art.model?.[name]) throw new Error('no piece P_' + name);
    for (const { geo, mat: n } of art.model[name]) { const m = new THREE.Mesh(solidGeo(geo, (v) => v.set(v.x - hx, v.y + hy, v.z - pz), (x, y) => surf(x, y, 0.0004).p.applyMatrix4(inv).add(back)), solidMat(n, uOpen)); m.frustumCulled = false; body.add(m); }
    const P = { inner, frame: F, body, uOpen, solid: true, open: 0, from: 0, to: 0, t0: 0, dur: 1, on: false, kick: 0, pose, extras: [], pz: pz * U,
      point(x, y, z = 0) { inner.updateMatrix(); return V((x - hx) * U, (hy - y) * U, z - pz * U).applyMatrix4(inner.matrix).applyMatrix4(F.matrix); },
      put(o, x, y, z = 0) { const h = new THREE.Group(); h.position.set((x - hx) * U, (hy - y) * U, z - pz * U); h.add(o); h.visible = false; inner.add(h); P.extras.push(h); return o; } };
    for (const p of mine) p.plate = P; plates.push(P); return P;
  }
  /** A modelled thing that is not part of the drawing (P_<name>, modelled round its own origin): a group in metres, scaled so 1 art pixel stays 1 art pixel. Cheap to call many times. */
  const propCache = {};
  function prop(name) {
    const c = (propCache[name] ??= (art.model?.[name] || []).map(({ geo, mat: n }) => [solidGeo(geo, (v) => v), solidMat(n, { value: 1 })])); if (!c.length) throw new Error('no piece P_' + name);
    const g = new THREE.Group(); for (const [geo, m] of c) g.add(new THREE.Mesh(geo, m)); return g;
  }
  /** A flat-colour flame or jet that always turns its broad side to the camera. aim(from, dir, power): points in the tattoo's space, dir's length = the flame's length in metres. */
  function flame(width, colours = ['#ff3d1f', '#ff8a1f', '#ffd23e', '#fff6cf'], { rough = 1, speed = 1 } = {}) {
    const N = 24, pos = [], idx = []; for (let j = 0; j <= N; j++) for (const s of [-1, 1]) { pos.push(s, j / N, 0); if (j < N && s < 0) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const cols = colours.map((c) => new THREE.Color().setRGB(...hex(c)));
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, uniforms: { uFrom: { value: V(0, 0, 0) }, uDir: { value: V(0, 0.01, 0) }, uW: { value: width }, uPow: { value: 0 }, uT: shared.uTime, uSeed: { value: Math.random() * 50 }, uC: { value: cols }, uR: { value: V(rough, speed, 0) } },
      vertexShader: `uniform vec3 uFrom, uDir; uniform float uW, uPow; varying vec2 v; void main(){ v = position.xy; vec4 a = modelViewMatrix * vec4(uFrom + uDir * position.y * uPow, 1.); vec3 d = normalize((modelViewMatrix * vec4(uDir, 0.)).xyz + vec3(1e-6)), side = normalize(cross(d, normalize(-a.xyz)) + vec3(1e-6)); a.xyz += side * position.x * uW * length(modelMatrix[0].xyz) * (.6 + .4 * uPow); gl_Position = projectionMatrix * a; }`,
      fragmentShader: `uniform float uT, uSeed, uPow; uniform vec3 uC[4], uR; varying vec2 v;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){ float t = uT * 5. * uR.y + uSeed, y = v.y; float x = v.x + (n(vec2(y * 3. - t, uSeed)) - .5) * .9 * y * uR.x; float w = .86 * sqrt(clamp(y * 7., 0., 1.)) * pow(1. - y, .62); float f = w - abs(x) + (n(vec2(x * 2.6 + uSeed, y * 5. - t * 1.3)) - .55) * .75 * uR.x * smoothstep(.02, .5, y);
          if (f < .02 || uPow < .02) discard; vec3 c = uC[0]; if (f > .2) c = uC[1]; if (f > .4) c = uC[2]; if (f > .6 - .2 * (1. - y)) c = uC[3]; gl_FragColor = vec4(c, 1.); }` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; o.renderOrder = 3; group.add(o);
    return { o, aim(from, dir, power = 1) { m.uniforms.uFrom.value.copy(from); m.uniforms.uDir.value.copy(dir); m.uniforms.uPow.value = power; o.visible = power > 0.02; }, colours(cs) { cs.forEach((c, i) => cols[i].setRGB(...hex(c))); } };
  }

  // ---- sparks: pollen, embers, fire
  const PN = 320, pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 3), ps = new Float32Array(PN), pv = Array.from({ length: PN }, () => ({ v: V(0, 0, 0), life: 0, max: 1 }));
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pc, 3)); pg.setAttribute('aSize', new THREE.BufferAttribute(ps, 1));
  const pollen = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexColors: true, uniforms: { uPx: { value: 800 } },
    vertexShader: 'attribute float aSize; varying vec3 vC; uniform float uPx; void main(){ vC = color; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = aSize * length(modelMatrix[0].xyz) * uPx * projectionMatrix[1][1] * .5 / max(.0001, -p.z); }',
    fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(vC, 1.); }' }));
  pollen.frustumCulled = false; pollen.renderOrder = 3; group.add(pollen); let pi = 0;
  function burst(x, y, n, colours, speed = 0.035) {
    const s = surf(x, y); for (let i = 0; i < n; i++) { const k = pi++ % PN, q = pv[k], a = Math.random() * 6.283, w = Math.random();
      s.p.toArray(pp, k * 3); q.v.set(Math.cos(a) * w, Math.sin(a) * w, 0).addScaledVector(s.n, 0.7 + Math.random()).multiplyScalar(speed * (0.5 + Math.random())); q.life = q.max = 1.1 + Math.random() * 1.6; q.rise = 0; q.r = 0.0007 + Math.random() * 0.0011; pc.set(hex(colours[i % colours.length]), k * 3); }
    pg.attributes.color.needsUpdate = true;
  }
  /** one spark: where, how fast, colour, size, seconds, and how much it rises (hot) or falls */
  function spark(p, v, c, r = 0.0015, life = 0.9, rise = 0) { const k = pi++ % PN, q = pv[k]; p.toArray(pp, k * 3); q.v.copy(v); q.life = q.max = life; q.r = r; q.rise = rise; pc.set(hex(c), k * 3); pg.attributes.color.needsUpdate = true; }
  // ---------------------------------------------------------------- colouring
  let now = 0, look = Object.keys(looks)[0], alive = false, lifeT = 0, waveOn = -1, sweepT = -1; const undo = [], queue = [];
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
  function finish(p) { p.anim = null; state[at(p.id, 1) + 2] = 1.5; clearPaint(p); }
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
    const u = undo.pop(); if (!u) return false; const { p } = u; p.anim = null; p.fill = u.fill; state.set(u.col, at(p.id, 0)); state.set(u.col, at(p.id, 2)); state[at(p.id, 1) + 2] = 1.5; clearPaint(p);
    if (u.paint) { const c = document.createElement('canvas'); c.width = u.paint[1][2]; c.height = u.paint[1][3]; c.getContext('2d').putImageData(u.paint[0], 0, 0); partMask(p); tmp.globalCompositeOperation = 'source-over'; tmp.clearRect(0, 0, PW, PH); tmp.drawImage(c, u.paint[1][0], u.paint[1][1]); tmp.globalCompositeOperation = 'destination-in'; tmp.drawImage(maskC, 0, 0); paint.drawImage(tmpC, 0, 0); strokes[p.id] = true; tPaint.needsUpdate = true; }
    return true;
  }
  function clear() { queue.length = 0; undo.length = 0; for (const p of parts) { p.anim = null; p.fill = null; p.auto = false; for (let i = 0; i < 4; i++) state[at(p.id, 0) + i] = state[at(p.id, 2) + i] = 0; } paint.clearRect(0, 0, PW, PH); for (const k in strokes) delete strokes[k]; tPaint.needsUpdate = true; }
  // ---------------------------------------------------------------- bring to life
  const later = (t, f) => queue.push({ t: now + t, f });
  const colourOf = (p) => p.fill || lookColour(looks, look, p);
  const autofill = (p, delay, dur, x, y) => later(delay, () => {
    if (!alive) return; if (p.fill && !p.auto) { p.flash = 0.5; return; }
    p.auto = true; const keep = strokes[p.id]; writeFill(p, lookColour(looks, look, p), x ?? p.c[0], y ?? p.c[1], dur);
    if (keep) { p.anim = null; const a = at(p.id, 0); for (let i = 0; i < 4; i++) state[at(p.id, 2) + i] = state[a + i]; state[at(p.id, 1) + 2] = 0; }   // brush strokes stay on top
    p.flash = 0.35;
  });
  /** colour spreads out from one point of the art; returns how long a part at (x, y) waits */
  function spread(x0, y0, t0 = 0, secs = 1.6) {
    const far = Math.hypot(Math.max(x0, ART_W - x0), Math.max(y0, ART_H - y0)), wait = (x, y) => t0 + Math.hypot(x - x0, y - y0) / far * secs;
    for (const p of parts) { const x = clamp(x0, p.box[0], p.box[2]), y = clamp(y0, p.box[1], p.box[3]); autofill(p, wait(x, y), 0.9, (x + p.c[0]) / 2, (y + p.c[1]) / 2); } return wait;
  }
  /** Colours whatever is still ink, then everything lifts off the skin. Your own colours are kept. */
  function bringToLife(newLook) {
    if (looks[newLook]) look = newLook; queue.length = 0; const again = alive; alive = true; undo.length = 0;
    if (again) { for (const p of parts) if (p.auto || !p.fill) autofill(p, Math.abs(p.c[1] - scene.mid[1]) / 1300 * 1.2, 0.8); waveOn = now; onEvent('wave'); return; }
    lifeT = now; onEvent('life'); scene.begin();
  }
  /** Everything folds back flat onto the skin so it can be painted. Colours stay. */
  function settle() {
    if (!alive) return; alive = false; queue.length = 0; waveOn = -1; for (const p of parts) if (p.anim) finish(p);
    for (const L of lifts) setOpen(L, 0, 0.55); for (const P of plates) setOpen(P, 0, 0.55); scene.settle(); onEvent('settle');
  }

  // ---------------------------------------------------------------- the scene: what this tattoo does when it wakes up
  const ART_MID_DEPTH = Math.max(DEPTH, 0.5);
  /** a point on a loop round the arm: angle 0 = towards you, extra = metres off the skin */
  function around(y, ang, extra, out = V(0, 0, 0)) { const [c, a] = tube(y), r = a * U + extra; return out.set((c - ART_W / 2) * U + r * Math.sin(ang), (ART_H / 2 - y) * U, r * ART_MID_DEPTH * Math.cos(ang) - Z0 * a * DEPTH * U); }
  const mesh = (geo, m = mat, c = [1, 1, 1]) => new THREE.Mesh(paintGeo(geo, typeof c === 'string' ? hex(c) : c), m);
  const extrude = (shape, d, bev = 0) => new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 12 });
  const setTint = (m, c) => m.uniforms.uTint.value.setRGB(...hex(c));
  const kit = { parts, byName, group, looks, U, W: ART_W, H: ART_H, calm, surf, frame, tube, around, mat, toon, tinted, mesh, extrude, setTint, lifts, lift: (p, h) => (p.lift = makeLift(p, h)), setOpen, plate, solid, prop, flame, hole, partAt, burst, spark, later, autofill, spread, colourOf,
    emit: (n, w) => onEvent(n, w), wave() { waveOn = now; }, get now() { return now; }, get age() { return now - lifeT; }, get alive() { return alive; }, get look() { return look; } };
  const scene = art.scene(kit); shared.uMid.value.set(...scene.mid);

  // ---------------------------------------------------------------- every frame
  function update(dt, time) {
    now += dt; shared.uTime.value = time;
    for (let i = queue.length - 1; i >= 0; i--) if (now >= queue[i].t) { const f = queue.splice(i, 1)[0].f; f(); }
    for (const p of parts) {
      const a1 = at(p.id, 1);
      if (p.anim) { const k = clamp((now - p.anim.t0) / p.anim.dur, 0, 1); state[a1 + 2] = Math.min(0.68, p.anim.far) * (1 - (1 - k) * (1 - k)); if (k >= 1) finish(p); }
      p.flash = Math.max(0, p.flash - dt * 1.8); state[a1 + 3] = p.flash; state[at(p.id, 3)] = p.lift ? p.lift.open : p.plate ? p.plate.open * 0.9 : 0;
      state[at(p.id, 3) + 3] = p.kind === 'mring' ? 2 : p.kind === 'mpetal' || p.kind === 'mdiamond' ? 1 : p.kind === 'glow' ? 3 : p.hole ? 5 : 0;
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
    for (const P of plates) {
      if (P.on && now >= P.t0) { const k = clamp((now - P.t0) / P.dur, 0, 1); P.open = P.from + (P.to - P.from) * (P.to > P.from ? backOut(k) : smooth(0, 1, k)); if (k >= 1) { P.on = false; P.open = P.to; } }
      P.kick = Math.max(0, P.kick - dt / 1.2); P.body.visible = P.open > 0.004; P.uOpen.value = P.solid ? Math.max(P.open, 0) : clamp(P.open, 0, 1);
      P.inner.position.set(0, 0, 0); P.inner.rotation.set(0, 0, 0); P.pose(P.inner, P.open, time, P.kick); for (const h of P.extras) { h.visible = P.open > 0.05; h.scale.setScalar(Math.max(0.001, P.open)); }
    }
    for (const m of tints) { const p = m.userData.part, a = at(p.id, 0); if (state[a + 3]) m.uniforms.uTint.value.setRGB(state[a], state[a + 1], state[a + 2]); }
    for (const [t, key] of solidMats) t.setRGB(...hex(looks[look][key] || '#ffffff'));
    scene.update(dt, time);
    let any = false; for (let i = 0; i < PN; i++) { const q = pv[i]; if (q.life <= 0) { ps[i] = 0; continue; } any = true; q.life -= dt; q.v.multiplyScalar(1 - dt * 1.1); q.v.y += (q.rise || 0) * dt; pp[i * 3] += (q.v.x + Math.sin(time * 2 + i) * 0.003) * dt; pp[i * 3 + 1] += q.v.y * dt; pp[i * 3 + 2] += (q.v.z + Math.cos(time * 1.7 + i) * 0.002) * dt; ps[i] = q.r * 2 * Math.min(1, q.life / q.max * 2.5); }
    pollen.visible = any; if (any) { pg.attributes.position.needsUpdate = true; pg.attributes.aSize.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- touch
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  /** screen point (-1..1) -> art pixel, or null. The 8th Wall camera has a custom projection, so invert it here. */
  function pick(nx, ny, camera) {
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); ndc.set(nx, ny); ray.setFromCamera(ndc, camera);
    const h = ray.intersectObject(skin, false)[0]; return h ? { x: h.uv.x * ART_W, y: h.uv.y * ART_H } : null;
  }

  const spanX = Math.max(...E.map((r) => tube(r[0])[1])) * 2 * U;
  const poke = (p) => alive && scene.poke(p.group, p);
  return { id: art.id, wrap: WRAP, looks, hint: scene.hint, size: { w: spanX, h: Math.max(ART_H * U, paper ? 0.2 : 0) }, group, parts, byName, W: ART_W, H: ART_H, tube, update, pick, partAt, fill, brushStart, brushTo, brushEnd, undo: undoLast, clear, bringToLife, settle, poke, surf, U,
    sweep() { sweepT = 0; }, setPixelHeight(h) { pollen.material.uniforms.uPx.value = h; },
    get alive() { return alive; }, get look() { return look; }, set look(v) { look = v; }, get canUndo() { return undo.length > 0; }, get coloured() { return parts.filter((p) => p.fill || strokes[p.id]).length; },
    set onEvent(f) { onEvent = f; } };
}
