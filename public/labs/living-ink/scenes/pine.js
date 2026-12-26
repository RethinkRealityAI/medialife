// Pineapple skull: a tropical party head grows out of the arm.
// 1. The fruit swells and its scales pop up one after the other, in a ripple. 2. The crown unfurls from the top down, tier by tier.
// 3. The skull rises, wakes and chatters. 4. Shades drop from the sky, flip and land on its nose: a ring of juice bursts right round the arm, a ribbon of
// juice runs round behind it and the skull laughs. 5. Pineapple slices circle the arm, a cocktail umbrella pops open, a hummingbird and butterflies visit.
// Then it lives on: it turns its face to whoever looks at it, nods to its own beat, and now and then has another laugh.
import * as THREE from 'three';
import { V, clamp, smooth, backOut, hex } from '../tattoo.js';
import { makeBird, makeButterflies } from './critters.js';
import { HOLD, LEAVES, SCALES, SEAT } from '../art/pine/rig.js';

export const model = true;
// frame, rivet, thorn, flesh, rind, juice, um1, um2: the modelled extras. lens: what the shades mirror (three skies, sun, sea)
export const looks = {
  tropical: { label: 'Tropical', chip: ['#ffb01f', '#2fae5a', '#f5265e'],
    leaf: '#23a457', leaf2: '#7ccb3f', ground: '#b5460f', scale: '#ffb51f', bone: '#fce9ca', socket: '#4a1238', glow: '#ff3d6e', tooth: '#fffdf6', EYEL: '#6d1440', EYER: '#6d1440', NOSE: '#6d1440', CHL: '#c22a52', CHR: '#c22a52',
    frame: '#f5265e', rivet: '#ffe08a', thorn: '#a8430c', flesh: '#ffdc4d', rind: '#c8641a', juice: '#ffc21f', um1: '#f5265e', um2: '#fff1d8', lens: ['#3a1c6e', '#d42a78', '#ff7a3c', '#ffe45c', '#1b1140'] },
  neon: { label: 'Neon', chip: ['#ff3fc0', '#24d8ff', '#ffe45c'],
    leaf: '#12b8e8', leaf2: '#7a4bf0', ground: '#7a148c', scale: '#ff4fc4', bone: '#ece8ff', socket: '#2a1a78', glow: '#ffe45c', tooth: '#ffffff', EYEL: '#2a1a78', EYER: '#2a1a78', NOSE: '#3a1c96', CHL: '#8a3af0', CHR: '#8a3af0',
    frame: '#ffe45c', rivet: '#ffffff', thorn: '#5a10a0', flesh: '#ff9ae0', rind: '#7a4bf0', juice: '#24e8ff', um1: '#24d8ff', um2: '#ff3fc0', lens: ['#1a0f5c', '#6a22d8', '#ff3fc0', '#ffe45c', '#0c0a38'] },
  sorbet: { label: 'Sorbet', chip: ['#ff8a8a', '#ffe08a', '#6fd0ff'],
    leaf: '#4fbfa0', leaf2: '#a8dc9a', ground: '#e0705c', scale: '#ffd56a', bone: '#fff4ea', socket: '#a83a6a', glow: '#ff9ab8', tooth: '#ffffff', EYEL: '#a03a6e', EYER: '#a03a6e', NOSE: '#a03a6e', CHL: '#f08a9a', CHR: '#f08a9a',
    frame: '#5cc4f5', rivet: '#fff6df', thorn: '#d8604e', flesh: '#ffe89a', rind: '#ffa07a', juice: '#ff8fa8', um1: '#ff8a8a', um2: '#fff4ea', lens: ['#5a4bb0', '#f27a9e', '#ffb58a', '#fff0a8', '#38306e'] },
};
const INK = '#26101d', [HX, HY] = HOLD, GOLD = [503, 1326, 140];

// ---------------------------------------------------------------- shader pieces
const PATCH = (src, from, to) => { if (!src.includes(from)) console.warn('pine: the solid shader changed, missing', from); return src.replace(from, to); };
const RIG_HEAD = (n) => `attribute vec4 aPiv, aDir; uniform vec4 uQ[${n}]; uniform vec3 uS[${n}]; varying float vPid; vec3 turn(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }\n`;
const RIG_BODY = `int ci = int(aPiv.w + .5); vec4 cq = uQ[ci]; vec3 cs = uS[ci]; vPid = aDir.w; vec3 rp = aPiv.xyz + turn(cq, (position - aPiv.xyz) * cs.y) + aDir.xyz * cs.z;`;
const JUICE_FRAG = `varying vec3 vN, vP; uniform vec3 uC, uL; void main(){ vec3 n = normalize(vN), v = normalize(-vP); if (dot(n, v) < 0.) n = -n; float d = dot(n, uL) * .5 + .5;
  vec3 c = uC * mix(.72, 1., smoothstep(.44, .5, d)); c = mix(c, uC * 1.08 + .1, smoothstep(.76, .8, d)); if (dot(n, v) < .2) c = uC * uC * .62; if (pow(max(dot(n, normalize(uL + v)), 0.), 40.) > .5) c = vec3(1.); gl_FragColor = vec4(c, 1.); }`;

/** many small meshes that share a material become one (the visitors are made of sixty) */
function bake(g) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), by = new Map(), m = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = V(0, 0, 0);
  g.traverse((o) => { if (o.isMesh) by.set(o.material, [...(by.get(o.material) || []), o]); });
  const made = []; for (const [mat, os] of by) { const P = [], N = [], C = [];
    for (const o of os) { const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, a = q.attributes; m.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m); for (let i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); C.push(a.color.getX(i), a.color.getY(i), a.color.getZ(i)); } }
    const geo = new THREE.BufferGeometry(); for (const [n, d] of [['position', P], ['normal', N], ['color', C]]) geo.setAttribute(n, new THREE.Float32BufferAttribute(d, 3)); made.push(new THREE.Mesh(geo, mat)); }
  g.clear(); for (const o of made) g.add(o);
}
/** the same for a visitor whose named parts move: each moving group is baked by itself, then what is left */
function bakeCreature(g, moving) { const s = g.scale.clone(); g.scale.setScalar(1); for (const w of moving) { g.remove(w); const p = w.position.clone(), r = w.rotation.clone(), k = w.scale.clone(); w.position.set(0, 0, 0); w.rotation.set(0, 0, 0); w.scale.set(1, 1, 1); bake(w); w.position.copy(p); w.rotation.copy(r); w.scale.copy(k); } bake(g); for (const w of moving) g.add(w); g.scale.copy(s); }

export default function scene(k) {
  const { U, byName, calm } = k, look = () => k.looks[k.look], amp = calm ? 0.45 : 1;
  const at0 = k.surf(HX, HY).p.z, aH = k.tube(HY)[1];
  /** the pieces were modelled round a forearm; on flatter skin (a printed picture) each point comes up by this much */
  const flatter = (x, y) => { const [c, a] = k.tube(y), u = clamp((x - c) / a, -0.985, 0.985); return k.surf(x, y).p.z - at0 - 0.62 * U * (a * (Math.sqrt(1 - u * u) - 0.8) - aH * 0.2); };
  const px = (x, y, z = 0) => V((x - HX) * U, (HY - y) * U, z * U + flatter(x, y)), FLAT = Math.abs(flatter(HX + 300, HY)) > 0.001;

  // ---------------------------------------------------------------- the head: one body made of five solids that nod together
  let yaw = 0, yawTo = 0, landAt = -9, laughAt = -9, dipAt = -9, shades = 0; const NECK = px(HX, 990, -120), hq = new THREE.Quaternion(), he = new THREE.Euler(), hp = V(0, 0, 0);
  const since = (t0) => k.now - t0;
  const beat = (t) => Math.pow(0.5 + 0.5 * Math.sin(t * 3.1), 2);
  const laugh = () => { const a = since(laughAt); return a > 0 && a < 1.7 ? Math.min(1, a * 8) * Math.min(1, (1.7 - a) * 2.5) : 0; };
  function head(g, o, t) {
    const w = clamp(o, 0, 1), L = laugh() * amp, a = since(landAt), hit = a > 0 && a < 1.2 ? Math.exp(-a * 4.2) * Math.cos(a * 17) * amp : 0, b = beat(t) * amp;
    he.set((0.02 * b - 0.06 * L + 0.035 * L * Math.sin(t * 24) + 0.09 * hit) * w, (yaw + Math.sin(t * 0.77) * 0.03 * amp) * w, (Math.sin(t * 1.55) * 0.022 * amp + Math.sin(t * 12) * 0.018 * L) * w); hq.setFromEuler(he);
    hp.copy(NECK).multiplyScalar(-1).applyQuaternion(hq).add(NECK); hp.z += (0.0012 + 0.0006 * b + 0.0016 * L) * w; g.position.copy(hp); g.quaternion.copy(hq); g.scale.set(1 + 0.03 * hit * w, 1 - 0.045 * hit * w, 1 + 0.03 * hit * w);
  }
  const chat = (t) => { const L = laugh(), wake = since(dipAt), y = wake > 0 && wake < 1.5 ? Math.sin(wake / 1.5 * Math.PI) ** 2 * 1.15 : 0; return Math.max(y, L * (0.55 + 0.45 * Math.sin(since(laughAt) * 27)), 0.09 * beat(t * 0.5 + 1)) * amp; };
  const S = k.solid('S', HOLD, { parts: 'S', pose: head });
  const J = k.solid('J', HOLD, { parts: 'J', pose: (g, o, t) => { head(g, o, t); const l = chat(t) * clamp(o, 0, 1); g.translateY(-52 * U * l); g.translateZ(-6 * U * l); } });
  const P = k.solid('CAP', HOLD, { parts: 'P', pose: head });
  const SC = k.solid('SC', HOLD, { pose: head });
  const CR = k.solid('CR', HOLD, { pose: head });

  if (FLAT) for (const b of [S, J, P, SC, CR]) for (const m of b.body.children) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + flatter(p.getX(i) / U + HX, HY - p.getY(i) / U)); }
  // ---- solids of ours: ink melts away as the form rises, and a dark line is drawn round every piece like the tattoo's own
  function smoothNormals(g) {
    const p = g.attributes.position, n = g.attributes.normal, map = new Map(), out = new Float32Array(p.count * 3), key = (i) => `${Math.round(p.getX(i) * 4e5)},${Math.round(p.getY(i) * 4e5)},${Math.round(p.getZ(i) * 4e5)}`, ks = [];
    for (let i = 0; i < p.count; i++) { const q = key(i); ks.push(q); const a = map.get(q) || [0, 0, 0]; a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); map.set(q, a); }
    for (let i = 0; i < p.count; i++) { const a = map.get(ks[i]), l = Math.hypot(...a) || 1; out.set([a[0] / l, a[1] / l, a[2] / l], i * 3); } g.setAttribute('aSN', new THREE.BufferAttribute(out, 3)); return ks;
  }
  const ID = (n) => byName[n].id, notBone = `id < ${ID('BONE')}. - .5 || (id > ${ID('CHR')}.5 && uPart < .5)`;
  const inkC = { value: new THREE.Color().setRGB(...hex(INK)) };
  /** rig: { cells: [{ piv, dir, pid }], of(x, y, z of a component's middle in art px) -> cell }. line: width of the ink line in art px */
  function dress(body, { line = 5, rig = null, skip = [], uOpen, keep = 0 } = {}) {
    const uni = rig && { uQ: { value: rig.q }, uS: { value: rig.s } }, n = rig?.cells.length;
    [...body.children].forEach((m, mi) => {
      const g = m.geometry, mat = m.material, ks = smoothNormals(g);
      if (rig) {   // which leaf or scale does each point belong to: follow the triangles, then ask
        const ids = new Map(), par = [], find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }, vi = ks.map((q) => { if (!ids.has(q)) { ids.set(q, par.length); par.push(par.length); } return ids.get(q); }), ix = g.index.array;
        for (let i = 0; i < ix.length; i += 3) { const a = find(vi[ix[i]]); par[find(vi[ix[i + 1]])] = a; par[find(vi[ix[i + 2]])] = a; }
        const sum = new Map(), p = g.attributes.position; vi.forEach((v, i) => { const r = find(v), s = sum.get(r) || [0, 0, 0, 0]; s[0] += p.getX(i); s[1] += p.getY(i); s[2] += p.getZ(i); s[3]++; sum.set(r, s); });
        for (const [r, s] of sum) sum.set(r, rig.of(s[0] / s[3] / U + HX, HY - s[1] / s[3] / U, s[2] / s[3] / U));
        const A = new Float32Array(p.count * 4), B = new Float32Array(p.count * 4); vi.forEach((v, i) => { const c = sum.get(find(v)), q = rig.cells[c]; A.set([q.piv.x, q.piv.y, q.piv.z, c], i * 4); B.set([q.dir.x, q.dir.y, q.dir.z, q.pid], i * 4); });
        g.setAttribute('aPiv', new THREE.BufferAttribute(A, 4)); g.setAttribute('aDir', new THREE.BufferAttribute(B, 4)); Object.assign(mat.uniforms, uni);
      }
      let vs = PATCH(mat.vertexShader, 'void main(){', `varying float vO; void main(){ ${rig ? RIG_BODY : ''}`);
      vs = PATCH(vs, 'float o = clamp(uOpen, 0., 1.);', `float o = clamp(uOpen, 0., 1.)${rig ? ' * cs.x' : ''}; vO = o;`);
      if (rig) { vs = RIG_HEAD(n) + PATCH(PATCH(vs, 'normal, o)', 'turn(cq, normal), o)'), 'mix(aFlat, position, o)', 'mix(aFlat, rp, o)'); }
      mat.vertexShader = vs;
      let fs = PATCH(mat.fragmentShader, 'uFin.w * smoothstep(.12, .5, vFront)', `max(${keep.toFixed(2)} * uFin.w, 1. - smoothstep(.15, .85, vO)) * smoothstep(.12, .5, vFront)`); fs = PATCH(fs, 'float o = clamp(uOpen, 0., 1.),', 'float o = vO,'); fs = PATCH(fs, 'uniform float uOpen, uPart;', `uniform float uOpen, uPart; varying float vO; ${rig ? 'varying float vPid;' : ''}`);
      fs = 'float gRise = 0.;\n' + PATCH(PATCH(fs, '.74 + .75 * shade', '.74 + .75 * min(shade, mix(1., .35, gRise))'), 'vec3 v = normalize(-vP)', 'gRise = smoothstep(.15, .85, vO); vec3 v = normalize(-vP)');   // where solid black ink has melted there is nothing left to shine through
      if (rig) fs = PATCH(fs, 'float id = uPart;', 'float id = vPid;');
      else fs = PATCH(fs, 'vec4 k = partColour(', `if (${notBone}) id = ${ID('BONE')}.; vec4 k = partColour(`);       // bone that reaches under the fruit stays bone
      mat.fragmentShader = body === P.body ? PATCH(fs, `if (${notBone}) id = ${ID('BONE')}.;`, `if (id < ${ID('SKIN')}. - .5 || id > ${Math.max(...SCALES.map((c) => c[6]))}.5 || uBare > .5) id = ${ID('SKIN')}.;`).replace('varying float vO;', 'varying float vO; uniform float uBare;') : fs;
      if (!line || skip.includes(mi)) return;
      const hull = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uOpen: uOpen || { value: 1 }, uW: { value: line * U }, uC: inkC, ...(uni || {}) },
        vertexShader: `${rig ? RIG_HEAD(n) : ''} attribute vec3 aFlat, aSN; uniform float uOpen, uW; void main(){ ${rig ? RIG_BODY : 'vec3 rp = position;'} float o = clamp(uOpen, 0., 1.)${rig ? ' * cs.x' : ''}; vec3 q = mix(aFlat, rp, o); q.z += rp.z * max(uOpen - 1., 0.) * 1.4; q += ${rig ? 'turn(cq, aSN) * min(1., cs.y * 1.5)' : 'aSN'} * uW * smoothstep(.1, .7, o); gl_Position = o < .08 ? vec4(2., 2., 2., 1.) : projectionMatrix * modelViewMatrix * vec4(q, 1.); }`,
        fragmentShader: 'uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, 1.); }' });
      const h = new THREE.Mesh(g, hull); h.frustumCulled = false; body.add(h);
    });
  }
  const bare = { value: 0 }; P.body.children[0].material.uniforms.uBare = bare;      // the fruit under the scales is painted like the drawing until they are up
  const rigOf = (cells, of) => ({ cells, of, q: cells.map(() => new THREE.Vector4(0, 0, 0, 1)), s: cells.map(() => V(1, 0, 0)) });
  // which one does a piece belong to: the one whose heart is nearest
  const nearest = (hearts) => (x, y, z) => { let b = 0, d = 1e9; hearts.forEach((c, i) => { const q = Math.hypot(x - c[0], y - c[1], z - c[2]); if (q < d) { d = q; b = i; } }); return b; };
  const scales = SCALES.map(([x, y, z, nx, ny, nz, pid]) => ({ x, y, piv: px(x, y, z), dir: V(nx, ny, nz), pid, s: 0, v: 0, to: 0, push: 0, pv: 0 }));
  const rigS = rigOf(scales, nearest(SCALES.map(([x, y, z, nx, ny, nz]) => [x + nx * 25, y - ny * 25, z + nz * 25])));
  const leaves = LEAVES.map(([x, y, z, dx, dy, pid, tier, drawn, mx, my, mz], i) => { const d = V(dx, dy, 0).normalize(); return { piv: px(x, y, z), dir: V(0, 0, 1), pid, tier, drawn, mid: [mx, -my, mz], ax: V(-d.y, d.x, 0), side: V(0, 0, 1), o: 0, from: 0, to: 0, t0: 1e9, dur: 1, seed: i * 2.4, kick: 0, d }; });
  const rigL = rigOf(leaves, nearest(leaves.map((l) => l.mid)));
  dress(S.body, { line: 6, skip: [1, 2, 3], uOpen: S.uOpen }); dress(J.body, { line: 6, skip: [0, 2], uOpen: J.uOpen }); dress(P.body, { line: 0, uOpen: P.uOpen }); dress(SC.body, { line: 4, rig: rigS, uOpen: SC.uOpen, skip: [1] }); dress(CR.body, { line: 5, rig: rigL, uOpen: CR.uOpen });
  for (const p of k.parts) if (p.group === 'L') { const mine = leaves.find((l) => l.pid === p.id && l.drawn); p.plate = { get open() { return clamp(mine.o, 0, 1); } }; }
  const leafTo = (l, to, dur, delay) => { l.from = l.o; l.to = to; l.dur = dur; l.t0 = k.now + delay; };

  // ---------------------------------------------------------------- the shades, with a sunset in each lens that slides as you walk round
  const glasses = new THREE.Group(), front = k.prop('GLASSES'), lens = k.prop('LENS'), seat = px(...SEAT); glasses.add(front, lens); S.inner.add(glasses); glasses.visible = false;
  dress(front, { line: 5, skip: [1] }); const cols = [0, 1, 2, 3, 4].map(() => new THREE.Color());
  const lensM = new THREE.ShaderMaterial({ uniforms: { uC: { value: cols }, uGlint: { value: -1 }, uLook: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 vQ; void main(){ vQ = vec2((abs(position.x) / ' + U.toExponential(6) + ' - 152.) / 118. * sign(position.x), position.y / ' + U.toExponential(6) + ' / 78.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vQ; uniform vec3 uC[5]; uniform float uGlint; uniform vec2 uLook; void main(){ vec2 q = vQ * vec2(1., .72) - uLook; float y = q.y + .12; vec3 c = uC[0]; if (y < .5) c = mix(uC[0], uC[1], .55); if (y < .36) c = uC[1]; if (y < .2) c = mix(uC[1], uC[2], .55); if (y < .08) c = uC[2];
      vec2 s = vec2(q.x, y - .1); if (length(s) < .36 && (y > .16 || fract(y * 11.) > .38)) c = uC[3];
      if (y < -.06) { c = uC[4]; if (abs(q.x) < .34 - .12 * fract(y * 9.) && fract(y * 9.) > .5) c = uC[3]; else if (y > -.12) c = mix(uC[4], uC[1], .6); }
      float d = vQ.x + vQ.y * .45; if (abs(d + .52) < .07 || abs(d + .33) < .03) c = mix(c, vec3(1.), .8); if (uGlint > -.5 && abs(d - uGlint * 3. + 1.5) < .16) c = vec3(1.); gl_FragColor = vec4(c, 1.); }` });
  lens.children[0].material = lensM; const cam = V(0, 0, 1); lens.children[0].frustumCulled = false;
  S.body.children[0].onBeforeRender = (r, s, c) => { cam.setFromMatrixPosition(c.matrixWorld); k.group.worldToLocal(cam); };

  // a four pointed star for the gold tooth and the lenses
  const star = (() => { const s = new THREE.Shape(); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, r = i % 2 ? 0.16 : 1; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false })); m.visible = false; S.inner.add(m); return m; })(); let starAt = -9, starP = V(0, 0, 0);
  const twinkle = (x, y, z, d = 0) => k.later(d, () => { starAt = k.now; starP.copy(px(x, y, z)); });

  // ---------------------------------------------------------------- juice: a ring that bursts round the arm, a ribbon that runs round it, drops
  const juiceU = { uC: { value: new THREE.Color() }, uL: { value: V(0.35, 0.55, 0.78).normalize() } };
  const ring = k.prop('SPL'); ring.visible = false; k.group.add(ring); let ringAt = -9;
  { const [c, a] = k.tube(HY - 20); ring.position.set((c - k.W / 2) * U, (k.H / 2 - HY + 20) * U, -0.8 * a * 0.62 * U); for (const m of ring.children) m.material = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: juiceU, vertexShader: 'varying vec3 vN, vP; void main(){ vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: JUICE_FRAG }); }
  /** clear of the head in front, close to the skin behind */
  const loop = (ang, y, gap, out = V(0, 0, 0)) => k.around(y, ang, gap, out);
  const RN = 150, rib = (() => {
    const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = -1.15 - t * Math.PI * 2 * 1.62, dip = Math.exp(-(((a + Math.PI * 2) / 1.5) ** 2)); pts.push(loop(a, 740 + 740 * smooth(0, 0.46, t) - 980 * smooth(0.5, 1, t), 0.011 + 0.012 * dip + 0.004 * Math.sin(t * 9))); }
    const cv = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(cv, RN, 1, 9, false), n = g.attributes.position.count, ax = new Float32Array(n * 3), at = new Float32Array(n), p = V(0, 0, 0); for (let i = 0; i < n; i++) { const j = Math.floor(i / 10); cv.getPointAt(j / RN, p); p.toArray(ax, i * 3); at[i] = j / RN; } g.setAttribute('aAx', new THREE.BufferAttribute(ax, 3)); g.setAttribute('aT', new THREE.BufferAttribute(at, 1));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...juiceU, uH: { value: 0 }, uE: { value: 0 }, uTime: { value: 0 } }, side: THREE.DoubleSide,
      vertexShader: 'attribute vec3 aAx; attribute float aT; uniform float uH, uE, uTime; varying vec3 vN, vP; void main(){ float a = uH - aT, b = aT - uE, r = smoothstep(0., .018, a) * smoothstep(0., .22, b) * (.0026 + .0016 * exp(-a * a * 900.) + .0009 * sin(aT * 70. - uTime * 9.) * smoothstep(0., .1, a)); r *= step(0., a) * step(0., b); vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(aAx + normal * r, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: JUICE_FRAG })); m.frustumCulled = false; m.visible = false; k.group.add(m); return { m, cv, at: -9 }; })();
  const DN = 46, dropG = k.prop('DROP').children[0].geometry, drops = new THREE.InstancedMesh(dropG, new THREE.ShaderMaterial({ uniforms: juiceU, vertexShader: 'varying vec3 vN, vP; void main(){ mat4 m = modelViewMatrix * instanceMatrix; vN = mat3(m) * normal; vec4 p = m * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: JUICE_FRAG }), DN), dq = Array.from({ length: DN }, () => ({ p: V(0, 0, 0), v: V(0, 0, 0), r: 0, life: 0 }));
  drops.frustumCulled = false; drops.visible = false; k.group.add(drops); let di = 0; const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), UP = V(0, 1, 0), t1 = V(0, 0, 0), t2 = V(0, 0, 0), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const drop = (p, v, r, life = 1) => { const d = dq[di++ % DN]; d.p.copy(p); d.v.copy(v); d.r = r; d.life = life; };
  /** juice out of one spot of the fruit */
  function squirt(x, y, n, power = 1) { const s = k.surf(x, y); s.p.addScaledVector(s.n, 0.019); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, w = 0.3 + Math.random() * 0.7; drop(s.p, t1.copy(s.n).multiplyScalar(0.10 + Math.random() * 0.1).add(t2.set(Math.cos(a) * 0.11 * w, 0.09 + Math.sin(a) * 0.09 * w, 0)).multiplyScalar(power), 0.5 + Math.random() * 0.75, 0.75 + Math.random() * 0.4); } }

  // ---------------------------------------------------------------- slices that circle the arm like a hoop, tilted: in front they pass under the chin
  const slices = [0, 1, 2].map((i) => { const g = k.prop('RING'); if (i === 0) dress(g, { line: 5, skip: [0] }); g.visible = false; k.group.add(g); return { g, s: 0, a: 0, i }; });
  { const lines = slices[0].g.children.slice(2); for (const s of slices.slice(1)) for (const l of lines) s.g.add(new THREE.Mesh(l.geometry, l.material)); }
  let sliceAt = -1;
  // ---------------------------------------------------------------- the cocktail umbrella, stuck in the fruit
  const umb = new THREE.Group(), umbIn = k.prop('UMB'); umb.add(umbIn); dress(umbIn, { line: 4, skip: [2, 3] }); umb.position.copy(px(206, 650, 20)); umb.quaternion.setFromUnitVectors(UP, V(-0.62, 0.62, 0.5).normalize()); umb.visible = false; P.inner.add(umb); let umbAt = -1, us = 0;

  // ---------------------------------------------------------------- visitors
  const flies = makeButterflies(k, [0.084, -0.052]), n0 = k.group.children.length; for (const g of k.group.children.slice(n0 - 2)) bakeCreature(g, g.children.filter((c) => c.isGroup));
  const bird = makeBird(k, [[503, 150, 0.75, 0.35], [220, 480, -0.95, 0.35], [650, 300, 0.8, 0.3], [690, 740, 0.95, 0.2]]); { const g = k.group.children[k.group.children.length - 1]; bakeCreature(g, g.children.filter((c) => c.isGroup)); }

  // ---------------------------------------------------------------- the big moment and the small ones
  const HOPS = 0.72; let dropAt = -1, hopAt = -9, nextShow = 1e9;
  function splash() {
    landAt = k.now; ringAt = k.now; rib.at = k.now + 0.12; k.emit('fire'); const c = ring.position;
    for (let i = 0; i < 30; i++) { const a = i / 30 * 6.283 + Math.random() * 0.2, r = k.tube(HY)[1] * U * 1.12; drop(t1.set(c.x + Math.sin(a) * r, c.y + 0.012, c.z + Math.cos(a) * r * 0.95), t2.set(Math.sin(a) * 0.09, 0.12 + Math.random() * 0.1, Math.cos(a) * 0.09), 0.55 + Math.random() * 0.8, 0.9 + Math.random() * 0.4); }
  }
  function ripple(x, y, force = 1) { for (const c of scales) k.later(Math.hypot(c.x - x, c.y - y) / 760, () => { c.pv += 0.075 * force; c.v += 3.2 * force; }); }
  return {
    mid: [470, 600], hint: ['Tap the fruit or a leaf', 'Tap the skull'],
    begin() {
      k.spread(470, 600, 0, 1.7); k.later(0.9, () => k.emit('mandala'));
      k.later(1.0, () => { k.setOpen(P, 1, 0.9); k.setOpen(SC, 1, 0.05); }); k.later(1.25, () => k.wave());
      for (const c of scales) { c.s = c.v = c.push = c.pv = 0; c.to = 0; k.later(1.35 + Math.hypot(c.x - 470, c.y - 600) / 420, () => { c.to = 1; c.v = 3; }); }
      k.later(1.2, () => { k.setOpen(CR, 1, 0.05); k.emit('wave'); }); for (const l of leaves) { l.o = 0; leafTo(l, 1, 1.15, 1.75 + l.tier * 0.17 + (l.drawn ? 0 : 0.22) + (l.d.x > 0 ? 0.07 : 0)); }
      for (let i = 0; i < 4; i++) k.later(1.9 + i * 0.3, () => k.emit('bloom', 'BEAD'[i]));
      k.later(2.55, () => { k.setOpen(S, 1, 0.95); k.setOpen(J, 1, 0.95, 0.08); }); k.later(3.25, () => { dipAt = k.now; }); twinkle(...GOLD, 3.75);
      k.later(4.05, () => { dropAt = k.now; shades = 1; }); k.later(4.05 + HOPS, splash); k.later(4.95 + HOPS * 0.4, () => { laughAt = k.now; k.emit('laugh'); ripple(470, 740); });
      k.later(5.9, () => { sliceAt = k.now; k.emit('bloom', 'G'); }); k.later(6.5, () => { umbAt = k.now; k.emit('bloom', 'H'); }); k.later(6.9, () => { flies.fly(); k.emit('butterflies'); }); k.later(7.6, () => { bird.fly(); k.emit('bird'); }); nextShow = k.now + 12.5;
    },
    settle() { for (const c of scales) c.to = 0; for (const l of leaves) leafTo(l, 0, l.drawn ? 0.5 : 0.22, 0); dropAt = sliceAt = umbAt = -1; shades = 0; ringAt = rib.at = landAt = laughAt = dipAt = -9; for (const d of dq) d.life = Math.min(d.life, 0.25); nextShow = 1e9; flies.leave(); bird.leave(); },
    poke(g, part) {
      if (g === 'L') { for (const l of leaves) l.kick = Math.max(l.kick, l.pid === part.id ? 1.5 : 0.75 * Math.exp(-Math.hypot(l.mid[0] - part.c[0], l.mid[1] - part.c[1]) / 220) + 0.25); k.emit('bloom', 'G'); }
      else if (g === 'P') { ripple(part.c[0], part.c[1], 1.7); squirt(part.name === 'SKIN' ? 470 : part.c[0], part.name === 'SKIN' ? 600 : part.c[1], 16); k.emit('bloom', 'A'); }
      else { laughAt = k.now; if (dropAt >= 0) hopAt = k.now; twinkle(...GOLD, 0.5); k.emit('laugh'); }
    },
    update(dt, time) {
      const now = k.now, L = look(), open = clamp(S.open, 0, 1); juiceU.uC.value.setRGB(...hex(L.juice)); L.lens.forEach((c, i) => cols[i].setRGB(...hex(c)));
      yawTo = clamp(Math.atan2(cam.x, Math.max(cam.z, 0.05)), -0.8, 0.8) * 0.2 * amp; yaw += (yawTo - yaw) * Math.min(1, dt * 3);
      if (k.alive && now > nextShow) { nextShow = now + 9; laughAt = now; hopAt = now; ripple(470, 745, 1.3); squirt(290, 710, 8, 0.8); squirt(670, 700, 8, 0.8); twinkle(...GOLD, 0.6); }
      // scales: springs, with a slow swell that never stops
      scales.forEach((c, i) => {
        c.v += ((c.to - c.s) * 230 - c.v * 15) * dt; c.s = Math.max(0, c.s + c.v * dt); if (!k.alive) { c.s *= 1 - Math.min(1, dt * 11); c.v = 0; } c.pv += (-c.push * 210 - c.pv * 11) * dt; c.push += c.pv * dt;
        rigS.s[i].set(1, c.s * (1 + 0.025 * amp * Math.sin(time * 1.9 - Math.hypot(c.x - 470, c.y - 600) / 90)), c.push * 1.0);
      });
      bare.value = k.alive && scales.every((c) => c.s > 0.9) ? 1 : k.alive ? bare.value : 0;
      // leaves: rise, swing past, settle; then a breeze
      leaves.forEach((l, i) => {
        if (now >= l.t0) { const q = clamp((now - l.t0) / l.dur, 0, 1); l.o = l.from + (l.to - l.from) * (l.to > l.from ? backOut(q) : smooth(0, 1, q)); if (q >= 1) l.t0 = 1e9; }
        l.kick = Math.max(0, l.kick - dt / 1.1); const o = clamp(l.o, 0, 1), up = Math.sin(o * Math.PI) * 0.75 + (l.o - 1) * 2 * (l.o > 1 ? 1 : 0), breeze = (Math.sin(time * 1.5 + l.seed) * 0.03 + Math.sin(time * 2.3 + l.seed * 2) * 0.014 + laugh() * 0.03 * Math.sin(time * 25 + l.seed)) * amp, shake = l.kick * Math.sin(l.kick * 30) * 0.2 * amp;
        const a = (up + breeze + shake) * 0.5, s = Math.sin(-a), z = Math.sin(breeze * 0.4 + shake * 0.3); rigL.q[i].set(-l.ax.x * s, -l.ax.y * s, z, Math.sqrt(Math.max(0, 1 - s * s - z * z)));
        rigL.s[i].set(l.drawn ? o : 1, l.drawn ? 1 : Math.max(0, l.o), 0);
      });
      // the shades fall, turn over twice and bounce on the nose
      glasses.visible = shades > 0 || glasses.scale.x > 0.03 && open > 0.02;
      if (glasses.visible) {
        const a = dropAt < 0 ? 9 : (now - dropAt) / HOPS, u = Math.min(1, a), b = (now - dropAt - HOPS), bounce = a > 1 && b < 0.9 ? Math.abs(Math.sin(b * 8.2)) * Math.exp(-b * 5.2) : 0, h = since(hopAt), hop = h > 0 && h < 0.75 ? Math.sin(h / 0.75 * Math.PI) : 0, jig = laugh() * Math.abs(Math.sin(time * 13)) * 0.0012;
        glasses.position.copy(seat); glasses.position.y += 0.17 * (1 - u * u) + bounce * 0.009 + hop * 0.02 + jig; glasses.position.z += 0.045 * Math.sin(Math.min(1, u) * Math.PI) * (u < 1 ? 1 : 0) + 0.02 * (1 - u) + bounce * 0.004 + hop * 0.012;
        glasses.rotation.set((1 - u) * -Math.PI * 4 + hop * -0.25 + bounce * -0.2, (1 - u) * 0.7, (1 - u) * 0.6 + bounce * 0.12 + 0.012 * Math.sin(time * 2)); const s = glasses.scale.x + ((shades ? 1 : 0) - glasses.scale.x) * Math.min(1, dt * 12); glasses.scale.setScalar(Math.max(0.001, s));
        const g = (time % 5.5) / 1.1; lensM.uniforms.uGlint.value = g < 1 ? g : -1; lensM.uniforms.uLook.value.set(clamp(cam.x / Math.max(cam.z, 0.05), -0.8, 0.8) * -0.35 + he.z * 0.6, clamp(cam.y / Math.max(cam.z, 0.05), -0.6, 0.6) * -0.3);
      } else glasses.scale.setScalar(0.001);
      { const a = since(starAt) / 0.7; star.visible = a > 0 && a < 1 && open > 0.5; if (star.visible) { star.position.copy(starP); star.scale.setScalar(Math.sin(a * Math.PI) * 62 * U); star.rotation.z = a * 1.3; } }
      // juice
      { const a = since(ringAt) / 1.15; ring.visible = a > 0 && a < 1; if (ring.visible) { const up = a < 0.3 ? 1 - (1 - a / 0.3) ** 3 : 1 - smooth(0.42, 1, a) * 1.0, out = 0.86 + 0.3 * smooth(0, 0.35, a) - 0.42 * smooth(0.62, 1, a); ring.scale.set(out, Math.max(0.02, up), out * 1.32); ring.position.y = (k.H / 2 - HY + 10 - 130 * smooth(0.45, 1, a)) * U; } }
      { const a = since(rib.at); rib.m.visible = a > 0 && a < 2.6; if (rib.m.visible) { const u = rib.m.material.uniforms; u.uTime.value = time; u.uH.value = smooth(-0.25, 1, a / 1.9) * 1.32 - 0.16; u.uE.value = smooth(0.25, 1, a / 2.5) * 1.02 - 0.22 * (1 - smooth(0, 1, a / 2.2)); if (a > 0.3 && a < 1.8 && Math.random() < dt * 14) { const h = clamp(u.uH.value, 0, 1); rib.cv.getPointAt(h, t1); drop(t1, t2.set((Math.random() - 0.5) * 0.06, 0.05, (Math.random() - 0.5) * 0.06), 0.35 + Math.random() * 0.4, 0.7); } } }
      let any = false; for (let i = 0; i < DN; i++) { const d = dq[i]; if (d.life <= 0) { drops.setMatrixAt(i, zero); continue; } any = true; d.life -= dt; d.v.y -= 0.42 * dt; d.p.addScaledVector(d.v, dt); const sp = d.v.length(), r = d.r * Math.min(1, d.life * 5), st = 1 + Math.min(1.1, sp * 4.5); qq.setFromUnitVectors(UP, t1.copy(d.v).normalize()); m4.compose(d.p, qq, t2.set(r / Math.sqrt(st), r * st, r / Math.sqrt(st))); drops.setMatrixAt(i, m4); }
      drops.visible = any; if (any) drops.instanceMatrix.needsUpdate = true;
      // slices
      for (const s of slices) {
        const on = sliceAt >= 0 && now > sliceAt + s.i * 0.28; s.s += ((on ? 1 : 0) - s.s) * Math.min(1, dt * (on ? 3.2 : 9)); s.g.visible = s.s > 0.02; if (!s.g.visible) { s.a = 0; continue; }
        s.a += dt * (0.5 + 2.6 * (1 - s.s)) * (calm ? 0.5 : 1); const a = s.a + Math.PI * 0.9 + s.i * Math.PI * 2 / 3, f = Math.cos(a); loop(a, 1300 + 262 * f + 14 * Math.sin(time * 1.7 + s.i * 2), 0.017 + 0.007 * Math.max(0, f), s.g.position); s.g.rotation.set(0.35 + time * 0.7 + s.i, a + time * 0.35, 0.4 * Math.sin(time + s.i * 2)); s.g.scale.setScalar(0.82 * s.s);
      }
      { us += ((umbAt >= 0 ? 1 : 0) - us) * Math.min(1, dt * (umbAt >= 0 ? 7 : 12)); umb.visible = us > 0.02; const a = umbAt < 0 ? 0 : now - umbAt, q = umbAt < 0 ? us : backOut(clamp(a / 0.7, 0, 1)); umb.scale.set(Math.max(0.02, q), Math.max(0.02, us), Math.max(0.02, q)); umbIn.rotation.y = time * 0.5 * amp + 6 * Math.exp(-a * 2.2) + laugh() * 0.2; }
      flies.update(dt, time); bird.update(dt, time);
    },
  };
}
