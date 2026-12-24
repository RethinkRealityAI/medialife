// The shield and its four guardians, a saga in seven seconds. The shield leaps off the arm and slams home: a shock wave, stone chips, and
// basalt columns grow out of the ledge. Then the guardians wake one by one: the eagle screams and beats its wings, the bull tosses its horns and
// snorts steam, the dragon breathes a long sweep of fire, the giant lifts his staff and brings it down. Marks of light run round the arm from
// where it struck, and the northern lights unfold round the arm with a little snow (embers in Volcano). After that they take turns, for ever.
// Every piece is modelled in Blender (scripts/build-living-ink/blender/shield.py) and bent here to the roundness of the arm.
import * as THREE from 'three';
import { V, clamp, smooth, hex, paintGeo } from '../tattoo.js';

export const model = true;
export const looks = {
  saga: { label: 'Saga', chip: ['#1c4fb8', '#e0302a', '#ffd75a'],
    ground: '#56657a', moss: '#7cc04b', field: '#0b3da6', white: '#ffffff', red: '#d4101c', frame: '#ffc02e', EWING: '#f1f4f2', tip: '#5d6b80', EAG: '#9a5c2e', EBODY: '#c98a4a', DWING: '#f0552e', DSPK: '#c4302a', DBODY: '#c4262c', DARM: '#b01f2c', DRAG: '#d42f2e', horn: '#ffe9bd', BULL: '#c8814c', BNECK: '#85502f', robe: '#12808c', ROBE: '#15939c', robe2: '#efdcb4', belt: '#7a3f1c', skin: '#f2b98c', hair: '#fbf6ea', spear: '#dfe8ee',
    beak: '#ffb41f', eye: '#ffd43a', tongue: '#e23a4a', belly: '#ffbe55', hoof: '#3d2a24', gold: '#ffc93e', fire: ['#f0341a', '#ff7f1a', '#ffc933', '#fff3c0'], sky: ['#0fae7e', '#2be08a', '#9dffb0', '#3a8bff'], mark: '#ffd34a' },
  volcano: { label: 'Volcano', chip: ['#ff5a1f', '#ffc02e', '#4a1420'],
    ground: '#4b2c38', moss: '#ff6a1f', field: '#8a1230', white: '#ffe9c4', red: '#ff5a1f', frame: '#ffb428', EWING: '#ffc27a', tip: '#e0672a', EAG: '#a8361c', EBODY: '#e0702a', DWING: '#ff8a1f', DSPK: '#c8301f', DBODY: '#a01526', DARM: '#7d1022', DRAG: '#c8241f', horn: '#ffe0a8', BULL: '#a8402f', BNECK: '#6f2220', robe: '#b0401f', ROBE: '#d4562a', robe2: '#ffcf96', belt: '#4a1420', skin: '#ffc49a', hair: '#fff0d4', spear: '#ffd07a',
    beak: '#ffd23e', eye: '#fff07a', tongue: '#ff3d5a', belly: '#ffc04a', hoof: '#2e1218', gold: '#ffd23e', fire: ['#e0241a', '#ff6a1a', '#ffd23e', '#fff6cf'], sky: ['#c4163a', '#ff4a1f', '#ffae2e', '#8a1f6a'], mark: '#ffe45c' },
  lights: { label: 'Aurora', chip: ['#35f0a0', '#3a6bff', '#c95bff'],
    ground: '#34408f', moss: '#4fe3b0', field: '#2534b8', white: '#eafcff', red: '#ff4fa8', frame: '#a8ecff', EWING: '#e2f4ff', tip: '#5a7dff', EAG: '#4a6be0', EBODY: '#8ba4ff', DWING: '#35e0a0', DSPK: '#17a07e', DBODY: '#1a9484', DARM: '#127468', DRAG: '#27bf98', horn: '#ffffff', BULL: '#9a78ff', BNECK: '#5f3fc8', robe: '#4a2fb4', ROBE: '#6a48dc', robe2: '#cfc2ff', belt: '#35f0a0', skin: '#e0d0ff', hair: '#ffffff', spear: '#c4f4ff',
    beak: '#ffe07a', eye: '#fff07a', tongue: '#ff4fa8', belly: '#c4ff9a', hoof: '#221a5c', gold: '#ffe07a', fire: ['#1f6bff', '#22d3e0', '#8dffb8', '#f4fff0'], sky: ['#7a3cf0', '#c95bff', '#ff8ae0', '#35f0a0'], mark: '#8dffd0' },
};

export default function scene(k) {
  const { byName, group, around, looks: L, U, H, calm } = k, soft = calm ? 0.4 : 1, tmp = V(0, 0, 0), tmp2 = V(0, 0, 0), at = { S: -9, E: -9, B: -9, D: -9, M: -9, R: -9 };
  // ---- a move inside an action: 0 before a, rises to 1 at b, holds, back to 0 between c and d (seconds since the action began)
  const since = (g) => k.now - at[g], ramp = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));

  // ---- pieces. Each is modelled flat over the drawing; bend() wraps it round the arm so that nothing stands off at the sides.
  const solids = [];
  function piece(name, [hx, hy], opts = {}) {
    const P = k.solid(name, [hx, hy], opts), hug = opts.hug ?? 1, base = P.base = P.frame.matrix.clone(), inv = base.clone().invert(), rot = new THREE.Matrix3().setFromMatrix4(inv), p = V(0, 0, 0), n = V(0, 0, 0), t = V(0, 0, 0), up = V(0, 1, 0);
    const bend = (x, y, z, out) => { const s = k.surf(x, y); return out.copy(s.p).addScaledVector(s.n, z).applyMatrix4(inv); };
    for (const m of P.body.children) {
      const pos = m.geometry.attributes.position, art = m.geometry.attributes.aArt, nor = m.geometry.attributes.normal = m.geometry.attributes.normal.clone();
      for (let i = 0; i < pos.count; i++) {
        const x = art.getX(i), y = art.getY(i), s = k.surf(x, y); bend(x, y, pos.getZ(i), p); n.fromBufferAttribute(pos, i).lerp(p, hug); pos.setXYZ(i, n.x, n.y, n.z);
        t.set(s.n.z, 0, -s.n.x); p.set(0, 0, 0).addScaledVector(t, nor.getX(i)).addScaledVector(up, nor.getY(i)).addScaledVector(s.n, nor.getZ(i)).applyMatrix3(rot); n.fromBufferAttribute(nor, i).lerp(p, hug).normalize(); nor.setXYZ(i, n.x, n.y, n.z);
      }
    }
    P.ink = P.body.children.map((m) => [m.material.uniforms.uFin.value, m.material.uniforms.uFin.value.w, opts.ink ?? 0.08]);     // the engraved lines soften as the piece becomes solid
    /** a point of the drawing, z pixels up, that travels with the piece */
    P.mark = (x, y, z) => { const q = bend(x, y, z * U, V(0, 0, 0)); return (out) => { P.inner.updateWorldMatrix(true, false); return group.worldToLocal(P.inner.localToWorld(out.copy(q))); }; };
    for (const m of P.body.children) { const a = m.geometry.attributes.aAO = m.geometry.attributes.aAO.clone(); for (let i = 0; i < a.count; i++) a.setX(i, (1 - (1 - a.getX(i)) * (opts.ao ?? 0.75)) * (opts.dark ?? 1)); }   // softer contact shadows, or a darker far wing
    if (opts.on) { P.frame.applyMatrix4(opts.on.base.clone().invert()); opts.on.inner.add(P.frame); }                       // rides on another piece
    if (opts.bed) { const bed = { get open() { return P.open * opts.bed; } }; for (const p of k.parts) if (p.plate === P) p.plate = bed; }     // what stays on the skin below: a deeper tone of its own colour, not a black hole
    if (opts.lit) for (const m of P.body.children) m.material.fragmentShader = m.material.fragmentShader.replace('cool * .56', 'vec3(.82, .83, .9)');
    solids.push(P); return P;
  }
  /** lets a piece curl along a direction (a wing, a cape): returns [angle at the root, extra curl over its length] */
  function flex(P, dx, dy, len) {
    const uF = { value: new THREE.Vector4(dx, dy, 0, 0) }, uN = { value: 1 / (len * U) };
    for (const m of P.body.children) { const M = m.material; M.uniforms.uF = uF; M.uniforms.uFn = uN;
      M.vertexShader = 'uniform vec4 uF; uniform float uFn;' + M.vertexShader.replace('vec4 p = modelViewMatrix * vec4(q, 1.);', `{ float s = max(dot(q.xy, uF.xy), 0.), b = uF.w * uFn; if (abs(b) < .02) b = .02; float th = uF.z + b * s; vec2 rest = q.xy - uF.xy * s; float z0 = q.z;
        q.xy = rest + uF.xy * ((sin(th) - sin(uF.z)) / b - sin(th) * z0); q.z = (cos(uF.z) - cos(th)) / b + cos(th) * z0; float nd = dot(n.xy, uF.xy); vec3 n2 = vec3(n.xy - uF.xy * nd + uF.xy * (nd * cos(th) - n.z * sin(th)), nd * sin(th) + n.z * cos(th)); vN = normalMatrix * n2; } vec4 p = modelViewMatrix * vec4(q, 1.);`); }
    return uF.value;
  }
  // ---- the shield: how high it is thrown. It rises, hangs, and comes down hard.
  const leap = (t) => (t < 0 || t > 1.25 ? 0 : t < 0.12 ? -0.1 * Math.sin(t / 0.12 * Math.PI) : t < 0.62 ? 1 - Math.pow(1 - (t - 0.12) / 0.5, 3) : t < 0.8 ? 1 - Math.pow((t - 0.62) / 0.18, 2.4) : 0.1 * Math.max(0, Math.sin((t - 0.8) / 0.22 * Math.PI)) * (t < 1.02 ? 1 : 0));
  let leapAt = -9, sheenAt = -9;
  const shield = piece('S', [690, 890], { parts: 'S', hug: 0.82, ink: 0.12, pose: (g, o, t, kick) => { const j = leap(k.now - leapAt); g.position.z = (0.0022 * o + 0.046 * j * soft + 0.004 * kick * Math.abs(Math.sin(kick * 14))) * Math.min(o, 1); g.rotation.set(-0.3 * j * soft + Math.sin(kick * 22) * kick * 0.05, (Math.sin(t * 0.7) * 0.028 + 0.22 * Math.sin(j * 3) * j * soft + Math.sin(kick * 19) * kick * 0.07) * o, 0); } });
  const uSheen = { value: -999 };
  for (const m of shield.body.children) { const M = m.material; M.uniforms.uSheen = uSheen; M.fragmentShader = 'uniform float uSheen;' + M.fragmentShader.replace('gl_FragColor = vec4(mix(c, lit,', 'float q_ = dot(vArt, vec2(.86, .5)) - uSheen; float w_ = fwidth(q_) + .01; lit = mix(lit, vec3(1.), .62 * smoothstep(w_, -w_, abs(q_) - 34.) + .4 * smoothstep(w_, -w_, abs(q_ + 62.) - 9.)); gl_FragColor = vec4(mix(c, lit,'); }

  // ---- the ledge: columns that push up out of the skin, one part after another
  const rocks = [[110, 1090], [340, 1170], [690, 1230], [1020, 1150], [1270, 1070]].map((c, i) => piece('R' + i, c, { parts: i === 2 ? 'R' : [], ink: 0, bed: 0.2, pose: (g, o) => { const a = since('R') - Math.abs(c[0] - rockX) / 2600, b = a > 0 && a < 0.7 ? Math.sin(a / 0.7 * Math.PI * 2) * (1 - a / 0.7) : 0; g.position.set(0, -0.006 * Math.sin(clamp(o, 0, 1) * Math.PI), 0.0024 * b * clamp(o, 0, 1)); } })); let rockX = 690;

  for (const R of rocks) for (const m of R.body.children) m.material.fragmentShader = m.material.fragmentShader.replace('if (uFin2.y > .5) n =', 'n =');       // flat stone faces

  // ---- the eagle
  const breathe = (g, t, s) => g.scale.setScalar(1 + 0.008 * Math.sin(t * 1.5 + s));
  const eBack = piece('EW0', [568, 530], { lit: true, bed: 0.2, parts: ['EWING'], dark: 0.66 }), eagle = piece('E', [540, 630], { bed: 0.17, parts: ['EAG', 'EBODY'], pose: (g, o, t) => { const a = since('E'), f = ramp(a, 0, 0.3, 1.5, 2.1); g.position.y = 0.0012 * f * o; g.rotation.z = (0.012 * Math.sin(t * 1.3) - 0.03 * f) * o; breathe(g, t, 0); } });
  const eWing = piece('EW1', [570, 545], { lit: true, on: eagle, ao: 0.45 }), eFlex = flex(eWing, 0.1, 0.995, 470), eClaw = piece('EC', [410, 684], { bed: 0.17, parts: ['CLAW'], pose: (g, o, t, q) => { const a = since('E'), f = ramp(a, 0.1, 0.35, 1.4, 1.9); g.rotation.z = (0.035 * Math.sin(t * 1.9) - 0.16 * f * (0.6 + 0.4 * Math.sin(a * 17))) * o; } });
  const eHead = piece('EH', [436, 492], { on: eagle, pose: (g, o, t) => { const a = since('E'), f = ramp(a, 0.05, 0.35, 1.2, 1.7), w = Math.sin(t * 0.55) + 0.5 * Math.sin(t * 1.27); g.rotation.set(0, 0.1 * w * o, (0.05 * w + 0.12 * ramp(a, -0.02, 0.1, 0.1, 0.3) - (0.26 + 0.03 * Math.sin(a * 30)) * f) * o); g.position.z = 0.002 * f * o; } });
  const eJaw = piece('EJ', [424, 480], { on: eHead, pose: (g, o, t) => { const a = since('E'), f = ramp(a, 0.22, 0.4, 1.1, 1.4); g.rotation.z = (0.03 + 0.03 * Math.sin(t * 2.1) + (0.4 + 0.05 * Math.sin(a * 38)) * f) * o; } });

  // ---- the dragon
  const dBack = piece('DW0', [810, 500], { bed: 0.2, parts: ['DWING'], dark: 0.4 }), dFar = piece('DF', [834, 414], { bed: 0.17, parts: ['DSPK'] }), farFlex = flex(dFar, 0.05, 0.998, 250);
  const dragon = piece('D', [860, 620], { bed: 0.17, parts: ['DBODY', 'DARM'], pose: (g, o, t) => { const a = since('D'); g.rotation.z = (0.014 * Math.sin(t * 1.1) + 0.07 * ramp(a, 0, 0.45, 0.5, 0.75) - 0.03 * ramp(a, 0.55, 0.8, 2.1, 2.7)) * o; breathe(g, t, 2); } });
  const dWing = piece('DW', [812, 512], { on: dragon, ink: 0.2 }), dFlex = flex(dWing, -0.4, 0.917, 460);
  const dHead = piece('DH', [912, 462], { bed: 0.17, parts: ['DRAG'], on: dragon, pose: (g, o, t) => { const a = since('D'), back = ramp(a, 0, 0.45, 0.5, 0.72), fire = ramp(a, 0.55, 0.75, 2.1, 2.7); g.position.set(-0.004 * back * o, 0.0015 * fire * o, (0.0035 * fire + 0.002 * back) * o); g.rotation.set(0, (-0.12 * back - 0.16 * fire * Math.sin((a - 0.6) * 2.1 - 1)) * o, (0.03 * Math.sin(t * 0.9 + 1) + 0.3 * back + (0.2 + 0.07 * Math.sin((a - 0.6) * 4.2)) * fire) * o); } });
  const dJaw = piece('DJ', [940, 480], { on: dHead, pose: (g, o, t) => { const a = since('D'), f = ramp(a, 0.4, 0.62, 2.1, 2.45); g.rotation.z = (-0.02 - 0.02 * Math.sin(t * 1.7) - 0.3 * f) * o; } });

  // ---- the bull
  const bull = piece('B', [380, 1000], { bed: 0.17, parts: ['BNECK'], pose: (g, o, t) => { const a = since('B'), st = ramp(a, 0.1, 0.3, 0.3, 0.42) + ramp(a, 0.55, 0.7, 0.7, 0.8); g.position.y = 0.0032 * st * o; g.rotation.z = (0.008 * Math.sin(t * 1.2) - 0.03 * st) * o; breathe(g, t, 4); } });
  const bHead = piece('BH', [338, 890], { bed: 0.17, parts: ['BULL', 'BHL', 'BHR'], on: bull, pose: (g, o, t) => { const a = since('B'), dip = ramp(a, 0, 0.28, 0.3, 0.5), up = ramp(a, 0.34, 0.58, 0.8, 1.5); g.position.z = (0.0015 * dip + 0.003 * up) * o; g.rotation.set((0.16 * dip - 0.2 * up) * o, (0.05 * Math.sin(t * 0.8) - 0.12 * dip + 0.16 * up * Math.sin(a * 9)) * o, (0.035 * Math.sin(t * 0.63 + 1) + 0.16 * dip - 0.24 * up) * o); } });

  // ---- the giant
  const lift = (a) => ramp(a, 0, 0.5, 0.62, 0.74), man = piece('M', [1085, 860], { bed: 0.17, parts: ['ROBE', 'SKIRT', 'BELT', 'LEG1', 'LEG2'], pose: (g, o, t) => { const s = lift(since('M')); g.rotation.z = (0.006 * Math.sin(t * 1.1) - 0.02 * s) * o; breathe(g, t, 5); } });
  const cape = piece('MC', [1214, 640], { bed: 0.17, parts: ['CLOAK'] }), capeFlex = flex(cape, 0.02, -0.9998, 340), mHead = piece('MH', [1022, 612], { lit: true, bed: 0.17, parts: ['FACE', 'BEARD'], ink: 0, ao: 0.5, on: man, pose: (g, o, t) => { const a = since('M'), s = lift(a), hit = ramp(a, 0.72, 0.78, 0.8, 1.2); g.rotation.set((-0.12 * s + 0.14 * hit) * o, (0.1 * Math.sin(t * 0.5) + 0.12 * s) * o, (0.02 * Math.sin(t * 0.9) - 0.05 * s) * o); } });
  const arm = piece('MA', [950, 640], { bed: 0.17, parts: ['HAND'], pose: (g, o) => { g.position.z = Math.min(0.012, shield.inner.position.z) * o; } });
  const staff = piece('MS', [1194, 760], { bed: 0.17, parts: ['SPEAR'], ink: 0.1, pose: (g, o) => { const a = since('M'), s = lift(a); g.position.set(0.0006 * s * o, 0.0078 * s * o, (0.001 + 0.002 * s) * o); g.rotation.z = -0.02 * s * o; } });

  const beak = eJaw.mark(330, 466, 38), mouth = dHead.mark(1046, 480, 34), throat = dHead.mark(985, 470, 34), nose = [bHead.mark(286, 1008, 78), bHead.mark(231, 1012, 72)], hoof = [262, 1136], foot = [1166, 1092];

  // ---- the dragon's fire: two jets, one inside the other
  const jet = k.flame(0.0105, L.saga.fire, { rough: 1, speed: 1.15 }), out = V(0, 0, 0), dir = V(0, 0, 0);

  // ---- small solid things thrown about: stone chips and puffs of steam (one draw call each)
  function swarm(geo, n, facets) {
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ uniforms: { uL: { value: V(0.35, 0.55, 0.78).normalize() }, uC: { value: new THREE.Color() } }, vertexShader: 'varying vec3 vN, vP; void main(){ vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vP = p.xyz; vN = normalMatrix * mat3(instanceMatrix) * normal; gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec3 vN, vP; uniform vec3 uL, uC; void main(){ vec3 n = ${facets ? 'normalize(cross(dFdx(vP), dFdy(vP)))' : 'normalize(vN)'}; float d = dot(n, uL) * .5 + .5; gl_FragColor = vec4(uC * (${facets ? 'd > .74 ? 1.06 : d > .5 ? .84 : .62' : 'd > .46 ? 1. : .8'}), 1.); }` }), n);
    m.frustumCulled = false; m.visible = false; group.add(m); const q = Array.from({ length: n }, () => ({ p: V(0, 0, 0), v: V(0, 0, 0), a: V(0, 0, 0), t: 9, life: 1, r: 0 })), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(1, 1, 1); let i = 0;
    return { m, add(p, v, r, life) { const o = q[i++ % n]; o.p.copy(p); o.v.copy(v); o.r = r; o.life = life; o.t = 0; o.a.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); },
      update(dt, fall, drag, grow) { let any = false; for (let j = 0; j < n; j++) { const o = q[j]; o.t += dt; const u = o.t / o.life; if (u < 1) { any = true; o.v.y -= fall * dt; o.v.multiplyScalar(1 - drag * dt); o.p.addScaledVector(o.v, dt); } const s = u < 1 ? o.r * (grow ? smooth(0, 0.25, u) * (0.6 + 0.9 * u) * (1 - smooth(0.55, 1, u)) : Math.min(1, (1 - u) * 4)) : 0; M.compose(o.p, Q.setFromAxisAngle(o.a, o.t * 7), S.setScalar(s)); m.setMatrixAt(j, M); } m.visible = any; if (any) m.instanceMatrix.needsUpdate = true; }, clear() { for (const o of q) o.life = Math.min(o.life, o.t + 0.25); } };
  }
  const stone = new THREE.IcosahedronGeometry(1, 0); { const p = stone.attributes.position; for (let i = 0; i < p.count; i++) { const f = 0.78 + 0.34 * Math.abs(Math.sin(p.getX(i) * 9 + p.getY(i) * 5)); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.8, p.getZ(i) * f); } }
  const chips = swarm(stone, 34, true), steam = swarm(new THREE.SphereGeometry(1, 11, 7), 12, false), snow = swarm(new THREE.OctahedronGeometry(1, 0), 44, false);
  function crumble(x, y, n, wide, speed) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = k.surf(x + Math.cos(a) * wide * (0.6 + Math.random() * 0.5), y + Math.sin(a) * wide * 0.5); tmp2.set(Math.cos(a) * 0.6, 0.35 + Math.random() * 0.5, 0).addScaledVector(s.n, 0.9 + Math.random() * 0.6).multiplyScalar(speed * (0.6 + Math.random() * 0.7)); chips.add(s.p.addScaledVector(s.n, 0.006), tmp2, 0.0009 + Math.random() * 0.0019, 0.8 + Math.random() * 0.6); } }

  // ---- the shock wave: a low ridge that runs outward over the skin
  const RN = 120, rGeo = new THREE.BufferGeometry(), rPos = new Float32Array(RN * 4 * 3 + 12), rIdx = []; for (let i = 0; i < RN; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j, b = ((i + 1) % RN) * 4 + j; rIdx.push(a, a + 1, b, b, a + 1, b + 1); }
  rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3)); rGeo.setAttribute('aB', new THREE.Float32BufferAttribute(Array.from({ length: RN * 4 + 4 }, (_, i) => i % 4), 1)); rGeo.setIndex(rIdx);
  const ring = new THREE.Mesh(rGeo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uA: { value: new THREE.Color() } }, vertexShader: 'attribute float aB; varying float b; void main(){ b = aB; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float b; uniform vec3 uA; void main(){ gl_FragColor = vec4(b < 1. ? uA : b < 2. ? vec3(1.) : uA * .72, 1.); }' })); ring.visible = false; ring.frustumCulled = false; group.add(ring);
  let wave = null; const shock = (x, y, r0, r1, secs, h = 1) => { wave = { x, y, r0, r1, secs, h, t: 0 }; };
  function moveRing(dt) {
    if (!wave) { ring.visible = false; return; } wave.t += dt / wave.secs; const u = wave.t; if (u >= 0.84) { wave = null; ring.visible = false; return; }
    const e = 1 - Math.pow(1 - u, 2.2), r = wave.r0 + (wave.r1 - wave.r0) * e, w = 34 * (1 - u) * wave.h + 1, z = 26 * U * (1 - u) * wave.h; ring.visible = true;
    for (let i = 0; i < RN; i++) { const a = i / RN * 6.2832, c = Math.cos(a), s = Math.sin(a); [[r + w, 0], [r + w * 0.25, z], [r - w * 0.35, z], [r - w, 0]].forEach(([q, g], j) => { const x = wave.x + c * q * 0.92, o = k.surf(x, wave.y + s * q, g + 0.0006); o.p.toArray(rPos, (i * 4 + j) * 3); }); } rGeo.attributes.position.needsUpdate = true;
  }

  // ---- marks of light round the arm, under the ledge: diamonds, chevrons and bars. They light up from where the staff strikes, both ways round.
  const marks = (() => {
    const pos = [], mid = [], run = [], idx = [], N = 36, y0 = 1322, from = (1166 / 1400 - 0.5) * 3.7, q = V(0, 0, 0), c = V(0, 0, 0);
    const bar = (x0, y0_, x1, y1, w) => { const l = Math.hypot(x1 - x0, y1 - y0_), nx = -(y1 - y0_) / l * w, ny = (x1 - x0) / l * w; return [[x0 + nx, y0_ + ny], [x0 - nx, y0_ - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny]]; };
    const SH = [[[[0, 19], [-12, 0], [0, -19], [12, 0]]], [bar(-14, -15, 0, 1, 3.6), bar(0, 1, 14, -15, 3.6), bar(-14, 1, 0, 17, 3.6), bar(0, 17, 14, 1, 3.6)], [[[0, 7], [-6, 0], [0, -7], [6, 0]], bar(-14, 15, 14, 15, 3), bar(-14, -15, 14, -15, 3)], [bar(-14, 15, 0, -1, 3.6), bar(0, -1, 14, 15, 3.6), bar(-14, -1, 0, -17, 3.6), bar(0, -17, 14, -1, 3.6)]];
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, d = Math.abs(((a - from + Math.PI * 5) % (Math.PI * 2)) - Math.PI) / Math.PI, r = k.tube(y0)[1]; around(y0, a, 0.0012, c);
      for (const poly of SH[i % 4]) { const b = pos.length / 3; for (const z of [0.0004, 0.0026]) for (const [x, y] of poly) { around(y0 - y, a + x / r, z, q); pos.push(q.x, q.y, q.z); mid.push(c.x, c.y, c.z); run.push(d, z > 0.001 ? 1 : 0); } idx.push(b + 4, b + 5, b + 6, b + 4, b + 6, b + 7); for (let j = 0; j < 4; j++) { const e = (j + 1) % 4; idx.push(b + j, b + e, b + 4 + j, b + e, b + 4 + e, b + 4 + j); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 3)); g.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 2)); g.setIndex(idx);
    const u = { uRun: { value: 0 }, uOn: { value: 0 }, uC: { value: new THREE.Color() }, uPulse: { value: -1 } };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: 'attribute vec3 aMid; attribute vec2 aRun; uniform float uRun, uOn, uPulse; varying float vHot, vTop; void main(){ float d = uRun - aRun.x; float s = d <= 0. ? 0. : min(1., d * 9.) + .55 * max(0., 1. - abs(d - .12) * 9.); float h = max(0., 1. - abs(uPulse - aRun.x) * 7.); vHot = max(h, d > 0. ? max(0., 1. - d * 3.) : 0.); vTop = aRun.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(mix(aMid, position, (s + .3 * h) * uOn), 1.); }',
      fragmentShader: 'uniform vec3 uC; varying float vHot, vTop; void main(){ vec3 c = vHot > .6 ? vec3(1.) : vHot > .2 ? mix(uC, vec3(1.), .4) : uC; gl_FragColor = vec4(vTop > .99 ? c : c * .55, 1.); }' })); m.visible = false; m.frustumCulled = false; group.add(m); return { m, u, on: 0, t: 9 };
  })();

  // ---- the northern lights: two curtains cut out of flat colour that hang in deep folds round the arm, open towards the tattoo
  const sky = [[0.62, 5.66, 330, 0.013, 300, 5, 0], [3.5, 8.3, 40, 0.027, 240, 4, 2.4]].map(([a0, a1, y0, off, tall, folds, seed]) => {
    const N = 220, v = [], idx = []; for (let i = 0; i <= N; i++) { v.push(i / N, 0, 0, i / N, 1, 0); if (i < N) { const q = i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } }
    const g = new THREE.BufferGeometry(), [c, r] = k.tube(clamp(y0, 0, H)); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); around(clamp(y0, 0, H), Math.PI / 2, 0, tmp);
    const u = { uT: { value: 0 }, uS: { value: 0 }, uA: { value: new THREE.Vector4(a0, a1, folds, seed) }, uB: { value: new THREE.Vector4((H / 2 - y0) * U, tall * U, r * U + off, tmp.z) }, uC: { value: [0, 1, 2, 3].map(() => new THREE.Color()) } };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: `uniform float uT, uS; uniform vec4 uA, uB; varying vec2 v; varying float vTurn, vTop;
        void main(){ float x = position.x, w = 6.2832 * uA.z, e = smoothstep(0., .1, min(x, 1. - x)), ph = w * x + uT * .35 + uA.w, amp = .92 * (uA.y - uA.x) / w * (.8 + .5 * sin(x * 9. + uT * .5 + uA.w));
          float a = uA.x + (uA.y - uA.x) * mix(.5, x, uS) + amp * sin(ph) * e * uS, r = uB.z + (.0062 * cos(ph) + .0025 * sin(x * 17. - uT * .8)) * e; vTurn = (uA.y - uA.x) + amp * w * cos(ph) * e;
          vTop = (.76 + .24 * sin(x * 11. + uT * .55 + uA.w) + .12 * sin(x * 27. - uT * .9)) * mix(.12, 1., e) * uS; float y = uB.x + .02 * (sin(x * 3.1416) - 1.) * -sin(uA.w) + .004 * sin(x * 13. + uT * .7) + position.y * vTop * uB.y; r += position.y * vTop * .008; v = vec2(x, position.y);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(r * sin(a), y, r * .62 * cos(a) + uB.w, 1.); }`,
      fragmentShader: `uniform vec3 uC[4]; varying vec2 v; varying float vTurn, vTop; void main(){ float y = v.y + .02 * sin(v.x * 31.), w = fwidth(y) + 1e-4; vec3 k = mix(mix(uC[2], vec3(1.), .55), uC[2], smoothstep(-w, w, y - .07)); k = mix(k, uC[1], smoothstep(-w, w, y - .27)); k = mix(k, uC[0], smoothstep(-w, w, y - .52)); k = mix(k, uC[3], smoothstep(-w, w, y - .77)); float f = fwidth(vTurn) + 1e-4; k *= mix(.62, mix(.84, 1., smoothstep(-f, f, vTurn - 3.2)), smoothstep(-f, f, vTurn)); gl_FragColor = vec4(k, 1.); }` })); m.visible = false; m.frustumCulled = false; group.add(m); return { m, u };
  });
  let skyOn = 0, sk = 0, fires = -9, next = 0, turn = 0, snorted = 0, slammed = true, landed = true, cry = 0;
  const flash = (g) => { for (const p of k.parts) if (p.group === g) p.flash = 0.5; };

  // ---- what each of them does
  const screech = () => { at.E = k.now; k.emit('bird'); }, toss = () => { at.B = k.now; snorted = 0; k.emit('laugh'); }, roar = () => { at.D = k.now; k.later(0.55, () => k.alive && k.emit('fire')); };
  const slam = () => { at.M = k.now; slammed = false; }, clang = () => { shield.kick = 1; sheenAt = k.now; shock(690, 890, 250, 470, 0.7, 0.7); k.burst(690, 890, 16, ['#ffffff', L[k.look].gold]); k.emit('bloom', 'G'); };
  const jolt = (x) => { at.R = k.now; rockX = x; };
  const acts = [screech, toss, roar, slam];
  return {
    mid: [690, 880], hint: ['Tap a wing, horn or field', 'Tap a guardian'],
    begin() {
      const A = (t, f) => k.later(t, () => k.alive && f());
      k.spread(690, 880, 0, 1.9); landed = false;
      A(0.75, () => { k.setOpen(shield, 1, 0.55); leapAt = k.now; sheenAt = k.now + 0.25; k.emit('mandala'); k.setOpen(arm, 1, 0.8, 0.7); });
      rocks.forEach((R, i) => A(1.5 + Math.abs(i - 2) * 0.16, () => k.setOpen(R, 1, 0.85)));
      A(1.95, () => { k.setOpen(eagle, 1, 0.8); k.setOpen(eBack, 1, 0.8, 0.1); k.setOpen(eHead, 1, 0.8, 0.12); k.setOpen(eJaw, 1, 0.8, 0.12); k.setOpen(eWing, 1, 0.9, 0.2); k.setOpen(eClaw, 1, 0.8, 0.3); k.emit('bloom', 'B'); }); A(2.55, screech);
      A(2.5, () => { k.setOpen(bull, 1, 0.8); k.setOpen(bHead, 1, 0.8, 0.12); k.emit('bloom', 'E'); }); A(3.3, toss);
      A(2.95, () => { k.setOpen(dragon, 1, 0.8); k.setOpen(dBack, 1, 0.8, 0.1); k.setOpen(dFar, 1, 0.8, 0.15); k.setOpen(dHead, 1, 0.8, 0.15); k.setOpen(dJaw, 1, 0.8, 0.15); k.setOpen(dWing, 1, 0.9, 0.2); k.emit('bloom', 'A'); }); A(3.95, roar);
      A(3.5, () => { k.setOpen(man, 1, 0.8); k.setOpen(cape, 1, 0.9, 0.15); k.setOpen(mHead, 1, 0.8, 0.1); k.setOpen(staff, 1, 0.8, 0.15); k.emit('bloom', 'D'); }); A(5.7, slam);
      A(6.7, () => { skyOn = 1; k.emit('wave'); }); next = k.now + 10; turn = 0;
    },
    settle() { skyOn = 0; for (const g in at) at[g] = -9; leapAt = sheenAt = -9; wave = null; for (const w of [chips, steam, snow]) w.clear(); marks.on = 0; marks.t = 9; slammed = landed = true; },
    poke(g) { if (g === 'D') roar(); else if (g === 'B') toss(); else if (g === 'M') slam(); else if (g === 'E') screech(); else if (g === 'R') { jolt(690); crumble(690, 1200, 12, 330, 0.12); k.emit('bloom', 'I'); } else clang(); next = Math.max(next, k.now + 4); },
    update(dt, t) {
      const now = k.now, S = L[k.look], alive = k.alive;
      for (const P of solids) for (const [f, w, end] of P.ink) f.w = w * (1 + (end - 1) * smooth(0.1, 0.9, P.open));
      if (alive && next && now > next) { next = now + 3.4 + Math.random() * 1.2; acts[turn++ % 4](); if (turn % 4 === 2) sheenAt = now + 1.4; }
      uSheen.value = now - sheenAt < 0 || now - sheenAt > 1 ? -999 : 560 + (now - sheenAt) * 1000;
      // the shield comes down
      if (!landed && now - leapAt > 0.8 && now - leapAt < 2) { landed = true; k.wave(); k.emit('wave'); shock(690, 900, 240, 560, 0.62); crumble(690, 1090, 22, 300, 0.15 * soft + 0.03); jolt(690); k.burst(690, 1140, 18, [S.gold, '#ffffff']); }
      // wings
      const ea = since('E'), eb = ramp(ea, 0.05, 0.4, 1.9, 2.8), e1 = eWing.open, beat = Math.sin(ea * 11 - 0.9), rest = Math.sin(t * 1.25); eFlex.z = e1 * (0.1 + 0.05 * rest + eb * soft * (0.36 + 0.36 * beat)); eFlex.w = e1 * (0.1 + 0.06 * Math.sin(t * 1.25 - 0.9) + eb * soft * 0.55 * Math.sin(ea * 11 - 2.3));
      const da = since('D'), db = ramp(da, 0, 0.4, 2.2, 3), d1 = dWing.open; dFlex.z = d1 * (0.12 + 0.07 * Math.sin(t * 1.05 + 1) + db * soft * (0.34 + 0.3 * Math.sin(da * 7.5))); dFlex.w = d1 * (0.12 + 0.09 * Math.sin(t * 1.05) + db * soft * 0.45 * Math.sin(da * 7.5 - 1.3)); farFlex.z = dFar.open * (0.05 + 0.04 * Math.sin(t * 1.05 + 0.4) + db * soft * (0.2 + 0.18 * Math.sin(da * 7.5 - 0.5))); farFlex.w = dFar.open * 0.1;
      const ma = since('M'); capeFlex.z = cape.open * (0.03 + 0.03 * Math.sin(t * 1.4) + 0.12 * ramp(ma, 0.72, 0.85, 0.9, 1.7)); capeFlex.w = cape.open * (0.16 + 0.12 * Math.sin(t * 1.4 - 1) + 0.3 * ramp(ma, 0.74, 0.95, 1, 1.9));
      // fire
      const f = alive ? ramp(da, 0.62, 0.85, 1.95, 2.3) : 0; mouth(out); if (f > 0.02) { throat(dir); dir.subVectors(out, dir).normalize(); dir.z += 0.55 + 0.35 * Math.sin((da - 0.6) * 2.4 - 1.2); dir.y += 0.16; dir.normalize(); jet.colours(S.fire); jet.aim(out, tmp.copy(dir).multiplyScalar(0.062), f);
        if (!calm || Math.random() < 0.4) for (let n = Math.floor(70 * dt + Math.random()); n > 0; n--) { const u = 0.3 + Math.random() * 0.7; tmp.copy(out).addScaledVector(dir, 0.055 * u); tmp2.copy(dir).multiplyScalar(0.05 + Math.random() * 0.05); tmp2.x += (Math.random() - 0.5) * 0.03; tmp2.y += (Math.random() - 0.3) * 0.03; k.spark(tmp, tmp2, S.fire[1 + (Math.random() * 3 | 0)], 0.0005 + Math.random() * 0.0008, 0.5 + Math.random() * 0.7, 0.05); } } else jet.aim(out, tmp.set(0, 0.01, 0), 0);
      // steam, hoof
      const ba = since('B'); if (alive && ba > 0.45 && ba < 1.05 && snorted < Math.floor((ba - 0.45) / 0.05) && !(calm && snorted > 3)) { const q = nose[snorted % 2](tmp), side = snorted % 2 ? -1 : 1; snorted++; tmp2.set(-0.018 + side * 0.013, -0.016, 0.034).multiplyScalar(0.8 + Math.random() * 0.5); steam.add(q, tmp2, 0.0024 + Math.random() * 0.0016, 0.75 + Math.random() * 0.3); }
      if (alive && ba > 0.42 && ba - dt <= 0.42) { crumble(hoof[0], hoof[1], 5, 26, 0.08); jolt(hoof[0]); } if (alive && ba > 0.8 && ba - dt <= 0.8) { crumble(hoof[0], hoof[1], 6, 30, 0.09); jolt(hoof[0]); }
      // the staff comes down
      if (alive && !slammed && ma > 0.74) { slammed = true; jolt(foot[0]); shock(foot[0], foot[1], 10, 210, 0.55, 0.6); crumble(foot[0], foot[1], 10, 40, 0.11); k.burst(foot[0], foot[1], 14, [S.mark, '#ffffff']); marks.t = 0; marks.on = 1; k.emit('bloom', 'I'); k.emit('mandala'); }
      const mk = marks.u; marks.t += dt; mk.uOn.value += (marks.on - mk.uOn.value) * Math.min(1, dt * (marks.on ? 20 : 9)); marks.m.visible = mk.uOn.value > 0.02; mk.uRun.value = marks.on ? Math.max(mk.uRun.value > 1.2 ? 2 : 0, marks.t * 1.05) : mk.uRun.value; if (!marks.m.visible) mk.uRun.value = 0; mk.uPulse.value = marks.t < 1.4 ? marks.t * 1.05 : (t * 0.32 % 2) - 0.3; mk.uC.value.setRGB(...hex(S.mark));
      steam.m.material.uniforms.uC.value.setRGB(0.97, 0.98, 1); snow.m.material.uniforms.uC.value.setRGB(...(k.look === 'volcano' ? hex(S.sky[2]) : [1, 1, 1])); chips.m.material.uniforms.uC.value.setRGB(...hex(k.colourOf(byName.ROCK))); chips.update(dt, 0.32, 0.6, false); steam.update(dt, -0.02, 2.2, true); snow.update(dt, 0.004, 0.1, false); moveRing(dt); ring.material.uniforms.uA.value.setRGB(...hex(S.gold));
      // lights and snow
      sk += ((skyOn ? 1 : 0) - sk) * Math.min(1, dt * (skyOn ? 1.3 : 9)); for (const c of sky) { c.m.visible = sk > 0.03; c.u.uT.value = t * (calm ? 0.5 : 1); c.u.uS.value = sk; c.u.uC.value.forEach((q, i) => q.setRGB(...hex(S.sky[i]))); }
      if (sk > 0.5 && alive && Math.random() < dt * (calm ? 4 : 9)) { around(-40 + Math.random() * 300, Math.random() * 6.283, 0.012 + Math.random() * 0.03, tmp); snow.add(tmp, tmp2.set((Math.random() - 0.5) * 0.008, -0.012, (Math.random() - 0.5) * 0.008), 0.0005 + Math.random() * 0.0007, 4 + Math.random() * 2); }
    },
  };
}
