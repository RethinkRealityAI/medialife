// Shield Down, every phone's side. Life-size: arena space is metres with the floor at y = 0 (geo.js), my spot is under my
// phone, the others are robots driven by their phones. Bolts are drawn here from the moment they are fired and stop where
// they visibly hit; what the hit does comes from the host. Whether a bolt gets *me* is decided here, on my own screen.
import { THREE, C, mat, flat, mesh, label, disposeTree, sfx, buzz, clamp, ease, tween } from '../../kit.js';
import { K, LOCAL, radius, angle, place, tiles, hitShield, hitBody, spread, droneAt } from './geo.js';
import { createRobot, blasterGeometry, fuse, paint, MUZZLE } from './robot.js';

export const V = { gun: [0.105, -0.17, -0.42], gunScale: 0.5, reach: 0.32, near: 0.42, flatFov: 50 };   // what to touch after a phone test
const HOUSE = '#ff4b4b', M = 1e3, UP = new THREE.Vector3(0, 1, 0), N = K.tiles;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Color(), WHITE = new THREE.Color(0xffffff);
const mmss = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

// ---------------------------------------------------------------- shapes
let G = null;
function hexPrism(r, d, b) {              // pointy top, facing +z, bevelled, with a raised plate in the middle
  const pts = [[0.001, d * 0.72], [r * 0.5, d * 0.72], [r * 0.58, d * 0.5], [r - b, d * 0.5], [r, d * 0.5 - b], [r, -d * 0.5 + b], [r - b, -d * 0.5], [r * 0.58, -d * 0.5], [r * 0.5, -d * 0.72], [0.001, -d * 0.72]].reverse().map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 6).toNonIndexed(); g.rotateX(Math.PI / 2); g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
}
function cracks(seed, n) {                 // dark splinters across both faces
  const list = []; let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, r = K.hex * 0.84;
  for (let i = 0; i < n; i++) { let a = rnd() * 6.28, x = Math.cos(a) * r * (0.1 + rnd() * 0.2), y = Math.sin(a) * r * (0.1 + rnd() * 0.2); for (let j = 0; j < 3; j++) { const l = r * (0.24 + rnd() * 0.14); a += (rnd() - 0.5) * 1.3; const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l; if (Math.hypot(nx, ny) > r) break; for (const z of [-1, 1]) list.push([new THREE.BoxGeometry(l * 1.08, 0.011 - j * 0.002, 0.003), 0x0b0d10, (x + nx) / 2, (y + ny) / 2, z * 0.0265, 0, 0, a]); x = nx; y = ny; } }
  return fuse(list);
}
function build() {
  if (G) return; const w = K.hex * Math.sqrt(3) / 2, ringParts = [];
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ringParts.push([new THREE.BoxGeometry(0.014, K.hex * 1.02, 0.018), 0x2b313a, Math.cos(a) * w, Math.sin(a) * w, 0, 0, 0, a]); }
  const cell = fuse(ringParts), frame = [];
  for (const t of LOCAL) frame.push([cell, 0x2b313a, t.x, t.y, t.z, 0, -t.th, 0]);
  const th1 = LOCAL[4].th + 0.2, bars = 9; for (let i = 0; i < bars; i++) { const th = -th1 + (i + 0.5) * (2 * th1 / bars), l = K.arc * 2 * th1 / bars * 1.04; frame.push([new THREE.BoxGeometry(l, 0.06, 0.13), 0x1d2127, Math.sin(th) * K.arc, 0.03, -Math.cos(th) * K.arc, 0, -th, 0], [new THREE.BoxGeometry(l * 0.8, 0.016, 0.07), i % 2 ? 0x3d4550 : 0x59626d, Math.sin(th) * K.arc, 0.066, -Math.cos(th) * K.arc, 0, -th, 0]); }
  for (const s of [-1, 1]) { const th = s * th1, x = Math.sin(th) * K.arc, z = -Math.cos(th) * K.arc; frame.push([new THREE.CylinderGeometry(0.05, 0.075, 0.12, 20), 0x1d2127, x, 0.06, z], [new THREE.CylinderGeometry(0.022, 0.026, 0.8, 14), 0x8f99a5, x, 0.5, z], [new THREE.SphereGeometry(0.036, 16, 12), 0xf3efe6, x, 0.92, z]); }
  const star = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, r = i % 2 ? 0.4 : 1; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  G = {
    tile: hexPrism(K.hex * 0.955, 0.034, 0.011), c1: cracks(77, 3), c2: cracks(4242, 6), frame: fuse(frame), star: new THREE.ShapeGeometry(star), bolt: new THREE.CapsuleGeometry(0.02, 0.2, 4, 10).rotateX(Math.PI / 2), core: new THREE.CapsuleGeometry(0.0095, 0.23, 4, 8).rotateX(Math.PI / 2),
    drone: fuse([[new THREE.SphereGeometry(0.105, 28, 18), 0xffc933], [new THREE.TorusGeometry(0.108, 0.016, 10, 36), 0x1d2127, 0, 0, 0, Math.PI / 2], [new THREE.CylinderGeometry(0.05, 0.05, 0.03, 24), 0x1d2127, 0, 0, 0.098, Math.PI / 2], [new THREE.CylinderGeometry(0.03, 0.03, 0.034, 24), 0xf3efe6, 0, 0, 0.1, Math.PI / 2], ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([x, z]) => [[new THREE.CylinderGeometry(0.009, 0.009, 0.13, 8), 0x3d4550, x * 0.1, 0.045, z * 0.1, 0, x * z > 0 ? -Math.PI / 4 : Math.PI / 4, Math.PI / 2], [new THREE.CylinderGeometry(0.066, 0.066, 0.012, 24), 0xf3efe6, x * 0.145, 0.066, z * 0.145], [new THREE.CylinderGeometry(0.018, 0.018, 0.04, 12), 0x1d2127, x * 0.145, 0.055, z * 0.145]])]),
  };
  cell.dispose(); for (const k in G) G[k].userData.shared = true;
}
export async function load() { build(); }
const colorOf = (ctx, pid) => (pid === 'bot' ? HOUSE : (ctx.player(pid) || {}).color || '#19affe');
function tileMatrix(t, out, s = 1, roll = 0) { return out.compose(_p.set(t.x, t.y, t.z), _q.setFromAxisAngle(UP, Math.atan2(t.nx, t.nz)).multiply(_q2.setFromAxisAngle(_z, roll)), _s.set(s, s, s)); }
const _q2 = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1);

export function createMini() {
  build(); const g = new THREE.Group(), k = 0.268, all = new THREE.Group(); all.scale.setScalar(k); all.position.z = -0.1; all.rotation.y = Math.PI; g.add(all);
  const bot = createRobot(C.magenta); bot.update(0.1, new THREE.Vector3(0.05, 1.36, 0.1), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, 0.12, 0)), { aiming: true }); bot.mood = 'aim'; all.add(bot.root);
  const f = mesh(G.frame, paint()), im = new THREE.InstancedMesh(G.tile, mat(C.magenta, { roughness: 0.35 }), N); im.castShadow = im.receiveShadow = true; let n = 0;
  LOCAL.forEach((t, i) => { if (i === 11 || i === 12) return; im.setMatrixAt(n++, tileMatrix({ ...t, nx: Math.sin(t.th), nz: -Math.cos(t.th) }, _m, 0.98)); }); im.count = n; f.position.z = im.position.z = 0.08; all.add(f, im); return g;
}

export function createView(ctx) {
  build(); const root = new THREE.Group(); let g = null, n = 2, me = -1, built = '';
  const pads = new THREE.Group(), kits = new THREE.Group(); root.add(pads, kits);
  // the floor: in AR only shadows land on it, in the 3D view it is a dark deck
  const deck = ctx.ar ? new THREE.Mesh(new THREE.CircleGeometry(2.9, 48), new THREE.ShadowMaterial({ opacity: 0.32 })) : new THREE.Mesh(new THREE.CircleGeometry(4.2, 72), mat(0x2a2f37, { roughness: 0.85 }));
  deck.rotation.x = -Math.PI / 2; deck.position.y = ctx.ar ? 0.001 : -0.002; deck.receiveShadow = true; root.add(deck);
  if (!ctx.ar) { const line = (r0, r1, c) => { const x = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 96), mat(c, { roughness: 0.8 })); x.rotation.x = -Math.PI / 2; x.position.y = 0.001; x.receiveShadow = true; root.add(x); }; line(0.42, 0.46, 0x4a535f); line(2.7, 2.74, 0x4a535f); line(4.05, 4.2, 0x19affe); }
  // ---- shields
  const seatMax = 4, T = new THREE.InstancedMesh(G.tile, new THREE.MeshStandardMaterial({ roughness: 0.35 }), seatMax * N), C1 = new THREE.InstancedMesh(G.c1, paint(), seatMax * N), C2 = new THREE.InstancedMesh(G.c2, paint(), seatMax * N);
  for (const x of [T, C1, C2]) { x.frustumCulled = false; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(x); } T.castShadow = T.receiveShadow = true;
  const scale = new Float32Array(seatMax * N), goal = new Float32Array(seatMax * N), flash = new Float32Array(seatMax * N), hpNow = new Int8Array(seatMax * N), tint = Array.from({ length: seatMax }, () => new THREE.Color()); let dirty = true;
  for (let i = 0; i < seatMax * N; i++) T.setColorAt(i, WHITE);
  // ---- bolts, flashes, the drone, my blaster, the aim ring
  const BN = 40, B = Array.from({ length: BN }, () => ({ on: false, o: new THREE.Vector3(), d: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion() })), boltM = new THREE.InstancedMesh(G.bolt, new THREE.MeshBasicMaterial({ toneMapped: false }), BN), coreM = new THREE.InstancedMesh(G.core, flat(C.white), BN); let bi = 0;
  for (const x of [boltM, coreM]) { x.frustumCulled = false; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); _m.makeScale(0, 0, 0); for (let i = 0; i < BN; i++) x.setMatrixAt(i, _m); root.add(x); } for (let i = 0; i < BN; i++) boltM.setColorAt(i, WHITE);
  const stars = Array.from({ length: 8 }, () => { const x = new THREE.Mesh(G.star, flat(C.white, { side: THREE.DoubleSide })); x.scale.setScalar(1e-4); x.k = 0; root.add(x); return x; }); let si = 0;
  const drone = new THREE.Group(), droneB = mesh(G.drone, paint()), droneT = label('Shoot me', { h: 0.085, color: '#0b0d10', bg: '#ffc933' }); droneT.position.y = 0.23; drone.add(droneB, droneT); drone.scale.setScalar(1e-4); root.add(drone); let droneOn = 0; const droneTo = new THREE.Vector3(0, 1.7, 0);
  const gun = new THREE.Group(); root.add(gun); let gunMesh = null, kick = 0;
  const aimR = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 32), flat(C.white, { own: true, side: THREE.DoubleSide, depthTest: false, transparent: true })); aimR.renderOrder = 60; aimR.visible = false; root.add(aimR);
  const mendR = new THREE.Mesh(new THREE.RingGeometry(K.hex * 0.98, K.hex * 1.16, 6, 1, Math.PI / 6), flat(C.green, { side: THREE.DoubleSide, own: true })); mendR.visible = false; root.add(mendR);
  let R = [];                                                          // per seat: { bot (robot), tag, p, q, a, mood, moodT }
  // ---- my side
  const cam = { pos: new THREE.Vector3(0, 1.35, 1.6), quat: new THREE.Quaternion() }, dir = new THREE.Vector3(0, 0, -1), hands = { fire: false, mend: false, duck: false, tile: -1 }, keys = { l: 0, r: 0, d: 0 }, point = { x: 0, y: 0, ray: null };
  let heat = 0, lock = 0, next = 0, shot = Math.floor(Math.random() * 1e6), sendT = 0, readyT = 0, count = -1, mendK = -1, mendT = 0, warnT = 0, sx = 0, sy = 1.35, yaw = 0, pitch = 0, fired = 0, mended = 0, clock = 0, away = false, moved = false, home = { a: 0, r: 1.6 };
  let hintK = null, scoreK = null, actK = null, crossK = null, meterK = null;
  const hint = (t) => { if (t !== hintK) ctx.hud.hint(hintK = t); }, score = (t) => { if (t !== scoreK) ctx.hud.score(scoreK = t); }, cross = (t) => { if (t !== crossK) ctx.hud.crosshair(crossK = t); }, acts = (k, l) => { if (k !== actK) { actK = k; ctx.hud.actions(l); } }, meter = (v) => { const k = v == null ? null : Math.round(v * 40); if (k !== meterK) { meterK = k; ctx.hud.meter(v, lock > 0 ? 'Too hot, cooling down' : 'Blaster heat'); } };
  const mine = () => (g && me >= 0 ? g.ps[me] : null), fight = () => !!g && g.phase === 'fight', can = () => fight() && me >= 0 && !mine().out && !mine().jam;

  function setup() {                       // seats, colours and robots; again when somebody takes over a seat
    n = g.n; me = ctx.seat(); const key = g.seats.join() + '|' + me; if (key === built) return; const first = !built; built = key;
    home = me >= 0 ? { a: angle(me, n), r: radius(n) } : { a: angle(0.5, n), r: radius(n) + 1 };
    disposeKids(pads); disposeKids(kits); for (const x of R) if (x) { x.bot.root.removeFromParent(); disposeTag(x.tag); }
    const old = R; R = g.seats.map((pid, i) => {
      const c = colorOf(ctx, pid), a = angle(i, n), hm = place(i, n, 0, 0, 0); tint[i].set(c);
      const f = mesh(G.frame, paint()); f.position.set(hm.x, 0, hm.z); f.rotation.y = a; kits.add(f);
      const pad = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.45, 56), flat(c)); pad.rotation.x = -Math.PI / 2; pad.position.set(hm.x, 0.004, hm.z); const mid = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.075, 6), flat(c)); mid.rotation.x = -Math.PI / 2; mid.position.copy(pad.position); pads.add(pad, mid);
      if (i === me) return null;
      const bot = createRobot(c), tag = label(' ', { h: 0.12, color: '#0b0d10', bg: c, onTop: true }); root.add(bot.root, tag); const was = old[i];
      return { bot, tag, c, name: pid === 'bot' ? 'House' : (ctx.player(pid) || {}).name || 'Guest', p: was ? was.p : new THREE.Vector3(hm.x, 1.32, hm.z), q: was ? was.q : new THREE.Quaternion().setFromAxisAngle(UP, a), a: 0, f: -1, moodT: 0, mood: 'calm' };
    });
    if (gunMesh) gunMesh.geometry.dispose(), gunMesh.removeFromParent(); gunMesh = null;
    if (me >= 0) { gunMesh = mesh(blasterGeometry(colorOf(ctx, g.seats[me])), paint(), { cast: false }); gunMesh.scale.setScalar(V.gunScale); gun.add(gunMesh); }
    T.count = C1.count = C2.count = n * N; dirty = true; names(); if (first && !ctx.ar) { sx = 0; frameEye(1); }
  }
  const disposeKids = (o) => { for (const x of [...o.children]) { x.removeFromParent(); if (!x.geometry.userData.shared) x.geometry.dispose(); } };
  const disposeTag = (t) => { t.removeFromParent(); t.material.map.dispose(); t.material.dispose(); };
  function names() { R.forEach((x, i) => { if (!x) return; const p = g.ps[i]; x.tag.set(p.out ? `${x.name} is out` : `${x.name}  ${p.left}`, '#0b0d10', x.c); }); }
  function tilesTo(jump) {
    for (let s = 0; s < n; s++) for (let k = 0; k < N; k++) { const i = s * N + k, hp = +g.ps[s].hp[k]; if (hp !== hpNow[i]) { if (hp > hpNow[i] && !jump) scale[i] = hpNow[i] ? 0.8 : 0.05; hpNow[i] = hp; dirty = true; } goal[i] = hp === 0 ? 0 : hp === 1 ? 0.9 : hp === 2 ? 0.96 : 1; if (jump) scale[i] = goal[i]; }
    dirty = true;
  }
  function drawTiles(dt) {
    if (!dirty) return; dirty = false; const e = 1 - Math.exp(-(ctx.reduced ? 30 : 13) * dt); let warm = false;
    for (let s = 0; s < n; s++) { const list = tiles(n)[s]; for (let k = 0; k < N; k++) {
      const i = s * N + k, d = goal[i] - scale[i]; if (Math.abs(d) > 0.002) { scale[i] += d * (goal[i] ? e : 1); warm = true; } else scale[i] = goal[i]; if (flash[i] > 0) { flash[i] = Math.max(0, flash[i] - dt * 6); warm = true; }
      const v = Math.max(1e-4, scale[i]), hp = hpNow[i], roll = hp === 1 ? (k % 2 ? 0.09 : -0.09) : 0; T.setMatrixAt(i, tileMatrix(list[k], _m, v, roll)); C1.setMatrixAt(i, hp === 2 || hp === 1 ? _m : _m2); C2.setMatrixAt(i, hp === 1 ? _m : _m2);
      _c.copy(tint[s]); if (hp === 2) _c.multiplyScalar(0.82); if (hp === 1) _c.multiplyScalar(0.62); if (flash[i] > 0) _c.lerp(WHITE, flash[i]); T.setColorAt(i, _c);
    } }
    T.instanceMatrix.needsUpdate = C1.instanceMatrix.needsUpdate = C2.instanceMatrix.needsUpdate = T.instanceColor.needsUpdate = true; if (warm) dirty = true;
  }
  const _m2 = new THREE.Matrix4().makeScale(0, 0, 0);

  // ================================================================ bolts
  const pop = (p, size = 0.09) => { const x = stars[si++ % stars.length]; x.position.copy(p); x.k = 1; x.size = size; x.quaternion.copy(cam.quat); x.rotateZ(Math.random() * 3); };
  function fly(s, i, o, d, up, from) {
    spread(d, up).forEach((v, j) => {
      const b = B[bi++ % BN]; Object.assign(b, { on: true, s, i, j, t: 0, near: false }); b.o.set(o.x, o.y, o.z); b.d.set(v.x, v.y, v.z); b.v.copy(from).sub(b.o); b.v.addScaledVector(b.d, -b.v.dot(b.d)); b.lead = Math.max(0, _a.copy(from).sub(b.o).dot(b.d)); b.q.setFromUnitVectors(_z, b.d);
      boltM.setColorAt((bi - 1) % BN, _c.copy(tint[s]).lerp(WHITE, 0.12)); boltM.instanceColor.needsUpdate = true;
    });
  }
  function stepBolts(dt) {
    let any = false; const steps = Math.max(1, Math.ceil(dt / 0.034)), h = dt / steps, S = mine();
    B.forEach((b, x) => {
      if (!b.on && !b.was) return; any = true; b.was = b.on;
      for (let k = 0; k < steps && b.on; k++) {
        const max = K.speed * h; _a.copy(b.o).addScaledVector(b.d, K.speed * b.t); let best = max, what = null; b.t += h;
        for (let s = 0; s < n; s++) { if (s === b.s || g.ps[s].out) continue; const q = hitShield(n, s, _a, b.d, best, (j) => hpNow[s * N + j] > 0); if (q) { best = q.t; what = [s, q.k]; } if (R[s]) { const t = hitBody(R[s].bot.head, _a, b.d, best); if (t >= 0) { best = t; what = [s, -1]; } } }
        if (me >= 0 && b.s !== me && !S.out) { const t = hitBody(cam.pos, _a, b.d, best); if (t >= 0) { best = t; what = [me, -1]; if (fight()) ctx.send({ k: 'hit', s: b.s, i: b.i, j: b.j }); } }
        if (droneOn > 0.5 && b.t > 0.05) { _b.copy(drone.position).sub(_a); const t = _b.dot(b.d); if (t >= 0 && t <= best && _b.lengthSq() - t * t < K.drone * K.drone) what = [-1]; }
        if (what) { b.on = false; _a.addScaledVector(b.d, best); pop(_a, what[1] >= 0 ? 0.1 : 0.15); if (what[1] >= 0) ctx.confetti.burst(_a, `#${tint[what[0]].getHexString()}`, 5, { speed: 0.9, size: 0.022, up: 0.6 }); }
        else if (b.t > K.life || _a.y < 0.01) { b.on = false; if (_a.y < 0.02) pop(_a, 0.06); }
        else if (me >= 0 && b.s !== me && !b.near) { _b.copy(cam.pos).sub(_a); const t = _b.dot(b.d), e = _b.lengthSq() - t * t; if (t > 0 && t < 2 && e < V.near * V.near) { b.near = true; if (e < 0.09) warnT = 0.7; if (sfx.gate('wh', 80)) sfx.noise(0.16, 0.12, 700, 2600, Math.max(0, t / K.speed - 0.08)); } }
      }
      if (b.on) { const z = K.speed * b.t, c = Math.max(0, 1 - z / 1.3); _p.copy(b.o).addScaledVector(b.d, Math.max(z, b.lead)).addScaledVector(b.v, c * c); _s.setScalar(1); _m.compose(_p, b.q, _s); } else _m.makeScale(0, 0, 0);
      boltM.setMatrixAt(x, _m); coreM.setMatrixAt(x, _m);
    });
    if (any) boltM.instanceMatrix.needsUpdate = coreM.instanceMatrix.needsUpdate = true;
  }

  // ================================================================ aiming, firing, mending
  /** The damaged tile of my shield a ray points at: only when nothing of theirs is behind it. */
  function mendable(o, d) {
    const S = mine(); if (!S || S.out || g.sudden || S.left === N && !S.hp.includes('1') && !S.hp.includes('2')) return -1;
    for (let s = 0; s < n; s++) if (s !== me && (hitShield(n, s, o, d, 9, (k) => g.ps[s].hp[k] !== '0', 0.06) || (R[s] && hitBody(R[s].bot.head, o, d, 9) >= 0))) return -1;
    let best = K.hex * 1.9, id = -1; const list = tiles(n)[me];
    for (let k = 0; k < N; k++) { if (+S.hp[k] >= K.hp) continue; const t = Math.max(0, (list[k].x - o.x) * d.x + (list[k].y - o.y) * d.y + (list[k].z - o.z) * d.z); if (t > 1.8) continue; const e = Math.hypot(o.x + d.x * t - list[k].x, o.y + d.y * t - list[k].y, o.z + d.z * t - list[k].z); if (e < best) { best = e; id = k; } }
    return id;
  }
  function touching() { const S = mine(); let best = V.reach, id = -1; if (!S || S.out || g.sudden) return -1; tiles(n)[me].forEach((t, k) => { if (+S.hp[k] >= K.hp) return; const d = Math.hypot(t.x - cam.pos.x, t.y - cam.pos.y, t.z - cam.pos.z); if (d < best) { best = d; id = k; } }); return id; }
  function worst() { const S = mine(); let id = -1; if (S && !g.sudden) for (let k = 0; k < N; k++) if (+S.hp[k] < K.hp && (id < 0 || S.hp[k] < S.hp[id])) id = k; return id; }
  function shoot() {
    next = K.gap; heat += K.heat; fired++; kick = 1; const o = cam.pos, i = ++shot; gun.updateMatrixWorld(true); _b.set(0, 0.055, MUZZLE).multiplyScalar(V.gunScale).applyQuaternion(gun.quaternion).add(gun.position);
    const l = [dir.x, dir.y, dir.z].map((v) => Math.round(v * 1e4)); ctx.send({ k: 's', i, o: [Math.round(o.x * M), Math.round(o.y * M), Math.round(o.z * M)], d: l });
    fly(me, i, o, dir, mine().up ? 1 : 0, ctx.ar ? _b : _b.clone()); pop(_b, 0.05); sfx.zap(1); buzz(9); if (heat >= 1) { heat = 1; lock = K.lock; sfx.hot(); buzz([30, 30, 30]); }
  }
  function frameEye(dt) {                  // the 3D view: my eyes, not an orbit
    const S = mine(); if (me < 0) { const a = home.a; _a.set(Math.sin(a) * 4.1, 2.3, Math.cos(a) * 4.1); return ctx.eye(_a, _b.set(0, 0.55, 0), 52); }
    const duck = hands.duck || keys.d; sx = clamp(sx + (keys.r - keys.l) * dt * 1.7, -0.6, 0.6); sy += ((S && S.out ? 1.5 : duck ? 0.8 : 1.35) - sy) * (1 - Math.exp(-12 * dt));
    const e = 1 - Math.exp(-(n > 2 ? 3.5 : 6) * dt); yaw += (point.x * (n > 2 ? 0.62 : 0.14) - yaw) * e; pitch += (point.y * 0.07 - pitch) * e;
    const p = place(me, n, sx, sy, 0), a = angle(me, n) - yaw; _a.set(p.x, p.y, p.z); _b.set(p.x - Math.sin(a) * 3, p.y - 0.62 + pitch * 3, p.z - Math.cos(a) * 3); ctx.eye(_a, _b, V.flatFov);
  }
  function where() {                       // my phone this frame
    const c = ctx.cam(); cam.pos.copy(c.pos); cam.quat.copy(c.quat); if (ctx.ar) dir.copy(c.ray.direction).normalize(); else if (point.ray) dir.copy(point.ray).normalize();
  }
  const look = (e) => { point.x = clamp(e.x / innerWidth * 2 - 1, -1, 1); point.y = clamp(1 - e.y / innerHeight * 2, -1, 1); point.ray = (point.ray || new THREE.Vector3()).copy(e.ray.direction); };
  const letGo = () => { hands.fire = hands.mend = hands.duck = false; hands.tile = -1; keys.l = keys.r = keys.d = 0; };
  const KEY = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowDown: 'd', KeyS: 'd', Space: 'd' };
  const onKey = (e) => { if (e.target && /INPUT|BUTTON/.test(e.target.tagName) && e.code === 'Space') return; const k = KEY[e.code], on = e.type === 'keydown' ? 1 : 0; if (k) { moved = true; keys[k] = on; if (k === 'd') e.preventDefault(); } if (e.code === 'KeyF') hands.mend = !!on; };
  addEventListener('keydown', onKey); addEventListener('keyup', onKey); addEventListener('blur', letGo);

  function words() {
    const S = mine(); if (!g) return;
    score(S ? (g.phase === 'fight' || g.phase === 'end' ? `Shield ${S.left}/${N} · ${mmss(g.t)}` : '') : fight() ? mmss(g.t) : '');
    if (g.phase === 'ready') return hint(me >= 0 ? 'Waiting for everyone' : ''); if (g.phase === 'count') return hint(ctx.ar ? 'Point at your opponent' : 'Get ready'); if (!fight() || !S) return hint(fight() ? 'Watching this round' : '');
    if (S.out) return hint('Your shield is down'); if (S.jam) return hint('Jammed! Keep moving'); if (warnT > 0) return hint(ctx.ar ? 'Incoming, duck!' : 'Incoming, duck!');
    if (away) return hint('Step back to your ring'); if (lock > 0) return hint('Too hot, let it cool');
    if (ctx.ar) { let seen = false, low = true; for (let i = 0; i < n; i++) if (i !== me && !g.ps[i].out) { const p = place(i, n, 0, 0.7, 0); _a.set(p.x, p.y, p.z).sub(cam.pos).normalize(); if (_a.dot(dir) > 0.55) seen = true; if (dir.y > _a.y - 0.24) low = false; } if (!seen && mendK < 0) return hint('Turn to face them'); if (low && mendK < 0 && S.left === N) return hint('Point up at their shield'); }
    if (mendK >= 0) return hint(hands.fire || hands.mend || mendT > 0 ? 'Mending' : 'Hold to mend this tile'); if (!fired) return hint(ctx.ar ? 'Hold Fire to shoot' : 'Hold on their shield');
    if (!ctx.ar && !moved && matchMedia('(hover: hover)').matches) return hint('A and D to dodge'); if (g.sudden) return hint('Last 30 seconds, no mending'); if (!mended && S.left < N - 1) return hint(ctx.ar ? 'Look down to mend yours' : 'Hold Mend to fix yours'); hint('');
  }
  function buttons() {
    const S = mine(); if (!S || !(fight() || g.phase === 'count') || S.out) { cross(false); return acts('', []); }
    if (ctx.ar) { const m = mendK >= 0 && !S.jam, t = S.jam ? 'Jammed' : m ? 'Mend' : 'Fire'; cross(S.jam || lock > 0 ? 'off' : m ? 'mend' : S.up ? 'hot' : true); return acts(t, [{ id: 'fire', label: t, hold: true, primary: true }]); }
    acts('flat', [{ id: 'duck', label: 'Duck', hold: false }, { id: 'mend', label: 'Mend', hold: false }]);
  }

  return {
    root, get home() { return home; },
    state(s, prev) {
      const was = g, first = !g || !prev; g = s; setup(); tilesTo(first); names();
      if (s.phase === 'count' && (!was || was.phase !== 'count')) count = 3.05; if (s.phase === 'fight' && was && was.phase === 'count') { ctx.hud.toast('Go!'); sfx.turn(); buzz(40); }
      const S = mine(), W = !first && me >= 0 && was.ps[me]; if (S && W) { if (S.up && !W.up) ctx.hud.toast('Triple shot!'); if (W.jam && !S.jam && !S.out) sfx.lift(); }
      if (s.drone && (!was || !was.drone || was.drone.id !== s.drone.id)) { droneT.set(s.drone.kind === 'triple' ? 'Triple shot' : 'Repair kit', '#0b0d10', '#ffc933'); if (!first && fight()) sfx.join(); }
      words(); buttons();
    },
    snap(s) {
      if (!s || !s.p) return; s.p.forEach((a, i) => { const x = R[i]; if (!x) return; x.p.set(a[0] / M, a[1] / M, a[2] / M); x.q.set(a[3], a[4], a[5], a[6]).normalize(); x.a = a[7]; x.f = a[8]; }); if (s.d) { droneTo.set(s.d[0] / M, s.d[1] / M, s.d[2] / M); if (droneOn < 0.05) drone.position.copy(droneTo); }
    },
    fx(name, d) {
      if (!g) return;
      if (name === 'shot') { if (d.s === me || !R[d.s]) return; const x = R[d.s]; x.bot.recoil(); pop(x.bot.muzzle, 0.1); _a.set(d.d[0], d.d[1], d.d[2]).normalize(); fly(d.s, d.i, { x: d.o[0] / M, y: d.o[1] / M, z: d.o[2] / M }, { x: _a.x, y: _a.y, z: _a.z }, d.x, x.bot.muzzle); sfx.zap(0.55); }
      if (name === 'tile') {
        const t = tiles(n)[d.s] && tiles(n)[d.s][d.k]; if (!t) return; const i = d.s * N + d.k, my = d.s === me; flash[i] = 1; dirty = true;
        for (const b of B) if (b.on && b.s === d.by && b.i === d.i && b.j === d.j) { b.on = false; }
        if (d.hp === 0) { ctx.confetti.burst(_a.set(t.x, t.y, t.z), [`#${tint[d.s].getHexString()}`, '#ffffff'], 26, { speed: 1.7, size: 0.045, up: 1.3 }); sfx.shatter(my ? 1 : 0.8); if (my) { ctx.hud.hurt('hit'); buzz([30, 20, 40]); } else if (d.by === me) buzz([12, 20, 24]); } else { sfx.tink(my ? 1 : 0.8); if (my) buzz(16); }
      }
      if (name === 'mend') { const t = tiles(n)[d.s][d.k]; if (d.s === me) { mended++; mendT = 0; sfx.mend(); buzz([10, 30, 20]); } pop(_a.set(t.x, t.y, t.z), 0.14); }
      if (name === 'tag') { const x = R[d.s]; if (d.s === me) { ctx.hud.hurt('jam'); sfx.jam(); buzz([90, 40, 90]); hands.fire = false; } else if (x) { x.mood = 'hit'; x.moodT = K.jam; ctx.confetti.burst(_a.set(d.p[0] / M, d.p[1] / M, d.p[2] / M), ['#ffffff', x.c], 16, { speed: 1.3, size: 0.03, up: 1 }); if (d.by === me) { sfx.capture(); buzz([20, 30, 20]); ctx.hud.toast(`${x.name} is jammed`); } } }
      if (name === 'gift') { ctx.confetti.burst(_a.set(d.p[0] / M, d.p[1] / M, d.p[2] / M), ['#ffc933', '#ffffff', '#1d2127'], 30, { speed: 1.5, size: 0.035, up: 1.2 }); sfx.gem(); if (d.s === me) { buzz([20, 30, 20]); if (d.kind === 'patch') ctx.hud.toast('Shield repaired!'); } else if (R[d.s]) ctx.hud.toast(`${R[d.s].name} got ${d.kind === 'patch' ? 'a repair' : 'triple shot'}`); }
      if (name === 'sudden') { ctx.hud.toast('30 seconds, no more mending'); sfx.no(); }
      if (name === 'down') { const x = R[d.s]; sfx.crash(); buzz([60, 40, 120]); if (d.s === me) { ctx.hud.hurt('jam'); ctx.hud.toast('Your shield is down'); } else if (x) { ctx.hud.toast(`${x.name}'s shield is down`); ctx.confetti.burst(_a.copy(x.p).setY(0.8), [x.c, '#ffffff'], 50, { speed: 2, size: 0.05, up: 1.8 }); } }
    },
    update(dt, t) {
      if (!g) return; clock += dt; where(); if (!ctx.ar) frameEye(dt);
      const S = mine(); next -= dt; warnT -= dt; heat = Math.max(0, heat - K.cool * dt * (lock > 0 ? 2.4 : 1)); if (lock > 0 && (lock -= dt) <= 0) { heat = 0; sfx.lift(); }
      if (g.phase === 'ready' && me >= 0 && ctx.placed && !ctx.busy && (readyT -= dt) < 0) { readyT = 0.8; ctx.send({ k: 'ready' }); }
      if (g.phase === 'count' && count > 0) { const was = Math.ceil(count); count -= dt; if (Math.ceil(count) !== was || count > 3.0) { const c = Math.ceil(count); if (c > 0 && c < 4) { ctx.hud.toast(String(c)); if (c !== was) { sfx.tap(); buzz(12); } } } }
      if (me >= 0) {
        const h = place(me, n, 0, 0, 0); away = ctx.ar && Math.hypot(cam.pos.x - h.x, cam.pos.z - h.z) > K.zone;
        // mend: aim at a cracked tile of mine and hold, put a finger on it, or reach the phone to it
        const near = ctx.ar && can() ? touching() : -1; mendK = !can() ? -1 : hands.tile >= 0 && +S.hp[hands.tile] < K.hp ? hands.tile : near >= 0 ? near : ctx.ar ? mendable(cam.pos, dir) : hands.mend ? worst() : -1; const on = mendK >= 0 && (hands.fire || hands.mend || hands.tile >= 0 || near >= 0);
        mendT = on ? mendT + dt : 0; if (on && sfx.gate('md', 170)) { sfx.tone(420 + mendT * 380, 520 + mendT * 380, 0.06, 0.07, 'triangle'); buzz(4); }
        if (hands.fire && mendK < 0 && can() && !away && lock <= 0 && next <= 0 && ctx.placed) shoot();
        if ((sendT -= dt) <= 0 && ctx.placed) { sendT = 0.05; const p = cam.pos; if (!ctx.ar) lookQ(cam.quat, dir); const q = cam.quat, k = (v) => Math.round(v * M); ctx.sendFast({ k: 'p', c: [k(p.x), k(p.y), k(p.z), k(q.x), k(q.y), k(q.z), k(q.w)], a: hands.fire && mendK < 0 ? 1 : 0, f: on ? mendK : -1 }); }
        meter(fight() && !S.out && (heat > 0.02 || lock > 0) ? heat : null);
        mendR.visible = mendK >= 0; if (mendR.visible) { const q = tiles(n)[me][mendK]; tileMatrix(q, _m, (on ? 1.05 - 0.12 * Math.min(1, mendT / K.fix) : 1 + (ctx.reduced ? 0 : 0.03 * Math.sin(t * 7)))); _m.decompose(mendR.position, mendR.quaternion, mendR.scale); if (on && hpNow[me * N + mendK] < K.hp) { const i = me * N + mendK; if (hpNow[i] === 0) { scale[i] = 0.15 + 0.7 * Math.min(1, mendT / K.fix); goal[i] = scale[i]; dirty = true; } } }
        // my blaster rides in the corner of the screen
        kick *= Math.exp(-13 * dt); gun.visible = !S.out && ctx.placed; const bob = ctx.reduced ? 0 : Math.sin(t * 2.1) * 0.002, w = Math.min(1, Math.max(0.75, innerWidth / innerHeight / 0.46)); gun.quaternion.copy(ctx.ar ? cam.quat : (ctx.cam().quat)); gun.position.set(V.gun[0] * w, V.gun[1] + bob - (S.jam ? 0.05 : 0) - (mendK >= 0 ? 0.05 : 0), V.gun[2] + kick * 0.035).applyQuaternion(gun.quaternion).add(cam.pos);
        _a.copy(cam.pos).addScaledVector(dir, 2.6).sub(gun.position).normalize(); lookQ(gun.quaternion, _a); if (kick > 0.02 || S.jam) gun.quaternion.multiply(_q.setFromAxisAngle(_b.set(1, 0, 0), kick * 0.16 - (S.jam ? 0.5 : 0)));
      } else gun.visible = mendR.visible = false;
      aimR.visible = !ctx.ar && me >= 0 && can() && !!point.ray; if (aimR.visible) { let far = 2.6; for (let s = 0; s < n; s++) if (s !== me && !g.ps[s].out) { const h = hitShield(n, s, cam.pos, dir, 9, (k) => g.ps[s].hp[k] !== '0', 0.04); if (h) far = Math.min(far + 9, h.t - 0.03); } aimR.position.copy(cam.pos).addScaledVector(dir, far); aimR.quaternion.copy(ctx.cam().quat); aimR.scale.setScalar(0.026 * far * 0.5); }
      const over = g.phase === 'end', win = over && g.over ? g.over.w : -1;
      R.forEach((x, i) => {
        if (!x) return; const p = g.ps[i]; x.moodT -= dt; x.bot.mood = p.out ? 'out' : over && win === i ? 'happy' : p.jam || x.moodT > 0 ? 'hit' : x.a ? 'aim' : 'calm';
        x.bot.update(dt, x.p, x.q, { aiming: !!x.a, out: p.out, happy: over && win === i }); x.tag.position.set(x.bot.head.x, x.bot.head.y + 0.36 - (p.out ? 0.42 : 0), x.bot.head.z);
      });
      const dk = g.drone ? 1 : 0; droneOn += (dk - droneOn) * (1 - Math.exp(-9 * dt)); drone.visible = droneOn > 0.02; if (drone.visible) { drone.scale.setScalar(Math.max(1e-4, droneOn)); drone.position.lerp(droneTo, 1 - Math.exp(-12 * dt)); droneB.rotation.y = Math.atan2(cam.pos.x - drone.position.x, cam.pos.z - drone.position.z); droneB.rotation.z = ctx.reduced ? 0 : Math.sin(t * 3.3) * 0.1; }
      stepBolts(dt); drawTiles(dt); for (const x of stars) if (x.k > 0) { x.k -= dt / 0.11; x.scale.setScalar(x.k > 0 ? x.size * (1.25 - x.k * 0.45) : 1e-4); }
      words(); buttons();
    },
    pointer(e) {
      if (!g || me < 0) return false; if (!ctx.ar) look(e);
      if (e.type === 'hover' || e.type === 'tap') return false;
      if (e.type === 'down') { if (!fight()) return !ctx.ar; hands.tile = mendable(e.ray.origin, _a.copy(e.ray.direction).normalize()); if (hands.tile < 0) hands.fire = true; return true; }
      if (e.type === 'up' || e.type === 'cancel') { hands.fire = false; hands.tile = -1; }
      return true;
    },
    action(id, phase) {
      if (phase === 'tap') return; const on = phase === 'down'; if (id === 'fire') hands.fire = on; if (id === 'duck') hands.duck = on; if (id === 'mend') hands.mend = on;
    },
    dispose() { removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); removeEventListener('blur', letGo); meter(null); acts('x', []); cross(false); ctx.hud.actions([]); ctx.hud.meter(null); if (gunMesh) gunMesh.geometry.dispose(); disposeTree(root); },
    debug: { R, B, hands, cam, dir, get heat() { return heat; }, get seats() { return R; } },
  };
  function lookQ(out, d) { _m.lookAt(_s.set(0, 0, 0), d, UP); out.setFromRotationMatrix(_m); }
}
