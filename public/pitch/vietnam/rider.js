// The scooter keychain. On the print: the rider lifts out of the picture, engine running, and pulls a wheelie.
// In the room: you drive him. Joystick (camera-relative), Boost (wheelie), horn, two ramps, and Pho Run:
// ten bowls of pho against the clock (the clock starts on the first bowl, so just riding around is fine too).
// Body space: 1 unit = the scooter's length, wheels on y = 0, he faces +x, +z looks at you.
import * as THREE from 'three';
import { Kit, flat, flag, poly } from './kit.js';

const BOWLS = 10, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const REAR = -0.3, WHEEL_R = 0.143, FRONT = 0.357;
const RAMP = { len: 0.95, h: 0.34, w: 0.72 };
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor(s * 10 % 10)}`;
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

// the rider with his flag: used on the splash and in AR
export function buildRider(gltfScene) {
  const lean = new THREE.Group(), pivot = new THREE.Group(), bike = new THREE.Group();
  lean.add(pivot); pivot.position.set(REAR, 0, 0); pivot.add(bike); bike.position.set(-REAR, 0, 0); bike.add(gltfScene);
  const wheels = [], meshes = [];
  gltfScene.traverse((o) => { if (/^Wheel[FR]$/.test(o.name)) wheels.push(o); if (o.isMesh) { o.frustumCulled = false; meshes.push(o); } });
  // bamboo pole through his raised fist, as on the keychain
  const a = new THREE.Vector3(0.035, 0.3, -0.112), b = new THREE.Vector3(0.327, 1.36, -0.105), d = b.clone().sub(a), k = new Kit();
  const rz = -Math.atan2(d.x, d.y), mid = a.clone().add(b).multiplyScalar(0.5);
  k.cyl('#b98a4a', 0.0105, 0.0125, d.length(), mid.x, mid.y, mid.z, [0, 0, rz], 10);
  for (const t of [0.12, 0.3, 0.48, 0.66, 0.84]) k.cyl('#8f6630', 0.0135, 0.0135, 0.012, a.x + d.x * t, a.y + d.y * t, a.z + d.z * t, [0, 0, rz], 10);
  k.ball('#ffd21f', 0.02, b.x, b.y, b.z, [1, 1, 1], 2);
  const pole = k.mesh(flat()); bike.add(pole); meshes.push(pole);
  const cloth = flag(0.66, 0.43, 'VIETNAM'), hoist = new THREE.Group(); hoist.position.set(lerp(a.x, b.x, 0.78), lerp(a.y, b.y, 0.78), -0.106); hoist.rotation.z = rz * 0.9; hoist.add(cloth); bike.add(hoist); meshes.push(cloth);
  let roll = 0;
  return { root: lean, lean, pivot, bike, meshes, spin(da) { roll -= da; for (const w of wheels) w.rotation.z = roll; }, wave: cloth.userData.wave };
}

function bowlMesh() {
  const k = new Kit();
  k.cyl('#ffffff', 0.13, 0.075, 0.085, 0, 0.0525, 0, undefined, 20); k.cyl('#ffffff', 0.05, 0.055, 0.014, 0, 0.007, 0, undefined, 16);
  k.cyl('#1467b8', 0.1305, 0.121, 0.016, 0, 0.082, 0, undefined, 20); k.cyl('#e0a54f', 0.119, 0.119, 0.006, 0, 0.0965, 0, undefined, 20);
  k.add(new THREE.TorusGeometry(0.06, 0.012, 6, 18), '#fff3d6', [0.01, 0.1, 0.02], [Math.PI / 2, 0, 0]); k.add(new THREE.TorusGeometry(0.03, 0.011, 6, 14), '#fff3d6', [0.01, 0.106, 0.02], [Math.PI / 2, 0, 0]);
  for (const [x, z, r] of [[-0.06, -0.03, 0.3], [-0.035, -0.06, -0.4], [-0.075, 0.015, 1.1]]) k.box('#9c4a3c', 0.05, 0.007, 0.028, x, 0.105, z, [0, r, 0.1]);
  for (let i = 0; i < 9; i++) k.cyl('#3fa552', 0.0085, 0.0085, 0.007, Math.cos(i * 2.4) * 0.028 * Math.sqrt(i + 0.6) + 0.01, 0.113, Math.sin(i * 2.4) * 0.028 * Math.sqrt(i + 0.6), undefined, 7);
  for (const z of [0.018, 0.04]) k.cyl('#c9303a', 0.0042, 0.0065, 0.27, 0.085, 0.145, z, [0, 0.12, -1.05], 6);
  return k;
}
function rampMesh() {
  const k = new Kit(), { len: L, h: H, w: W } = RAMP;
  k.shape('#f3b91b', poly([[0, 0], [L, 0], [L, H], [L * 0.96, H]]), W, 0, 0, -W / 2);
  const a = Math.atan2(H, L * 0.96), hyp = Math.hypot(H, L * 0.96);
  for (let i = 0; i < 4; i++) { const t = 0.16 + i * 0.22; for (const s of [-1, 1]) k.box('#da251d', hyp * 0.17, 0.006, 0.05, Math.cos(a) * hyp * t, Math.sin(a) * hyp * t + 0.003, s * W * 0.17, [0, s * 0.62, a]); }
  for (const s of [-1, 1]) k.box('#fff', hyp, 0.022, 0.028, L * 0.48, H * 0.5 + 0.008, s * W / 2, [0, 0, a]);
  return k;
}

export function makeRider(C) {
  const def = {
    id: 'rider', target: 'vn-rider', name: 'Scooter', action: 'Take it for a ride', find: 'Point at the scooter keychain', again: 'Point at the scooter keychain', free: 'No keychain? Ride without it', thumb: 'art/thumb-rider.webp', tipText: 'Use the stick to ride',
    w: 0.0436, h: 0.070, frameH: 0.070, sil: 'art/sil-rider.png',
    base: new THREE.Vector3(0, -0.034, 0), tilt: -0.05, unit: 0.0436, pop: 0.013, flatZ: 0.05,
    size: 0.35, min: 0.18, max: 1.9, sizes: [['Toy', 0.35], ['Big', 0.9], ['Life size', 1.9]], foot: 0.5, rise: 0.35, yawOff: 0,
    drives: true,
  };
  let R, body, course, bowls = [], ramps = [], puffs = [];
  const st = { x: 0, z: 0, y: 0, vy: 0, h: 0, v: 0, lean: 0, pitch: 0, boost: 0, air: 0, wasGround: 0, beep: 0, squash: 0 };
  const run = { got: 0, t: -1, best: +C.store.get('best', 0) || 0, done: false };
  const eng = { o: null, g: null };

  def.build = (data, scene) => {
    R = buildRider(data.rider.scene); body = def.body = new THREE.Group(); body.add(R.root); def.meshes = R.meshes;
    course = new THREE.Group(); course.visible = false; scene.add(course);
    const mat = flat({ roughness: 0.5 }), bg = bowlMesh().mesh(mat).geometry, rg = rampMesh().mesh(mat).geometry;
    const shG = new THREE.CircleGeometry(1, 24), shM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false });
    for (let i = 0; i < BOWLS; i++) { const m = new THREE.Mesh(bg, mat), s = new THREE.Mesh(shG, shM); s.rotation.x = -Math.PI / 2; s.renderOrder = 1; course.add(m, s); bowls.push({ m, s, got: -1, x: 0, z: 0 }); }
    for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(rg, mat); course.add(m); ramps.push({ m, x: 0, z: 0, h: 0 }); }
    const pm = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(pm, new THREE.MeshBasicMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0, depthWrite: false })); m.visible = false; m.userData.t = 9; scene.add(m); puffs.push(m); }
  };
  def.warm = (on) => { course.visible = on; puffs.forEach((p) => { p.visible = on; }); };

  // ---------------------------------------------------------------- engine sound: two oscillators, pitch follows speed
  function engine(on) {
    const s = C.sound; if (on && s.ctx && !eng.o) {
      const g = s.ctx.createGain(), f = s.ctx.createBiquadFilter(), o = s.ctx.createOscillator(), o2 = s.ctx.createOscillator(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 520;
      o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = 48; o2.frequency.value = 24; o.connect(f); o2.connect(f); f.connect(g).connect(s.master); o.start(); o2.start(); Object.assign(eng, { o, o2, g, f });
    }
    if (!eng.o) return; const k = Math.abs(st.v) / Math.max(vmax(), 0.01), t = s.ctx.currentTime, trem = 0.8 + 0.2 * Math.sin(C.clock.t * 40);
    eng.o.frequency.setTargetAtTime(46 + 92 * k + (st.boost > 0 ? 40 : 0), t, 0.06); eng.o2.frequency.setTargetAtTime(23 + 46 * k, t, 0.06); eng.f.frequency.setTargetAtTime(420 + 900 * k, t, 0.08);
    eng.g.gain.setTargetAtTime(on && s.on ? (0.02 + 0.035 * k) * trem : 0, t, 0.05);
  }
  def.quiet = () => { if (eng.g) eng.g.gain.setTargetAtTime(0, C.sound.ctx.currentTime, 0.05); };
  def.horn = () => { st.beep = 0.3; C.sound.beep(); C.buzz(12); C.track('vn_horn', {}); };

  // ---------------------------------------------------------------- on the print
  def.print = (k, t, dt, ready) => {        // k: 0..1 through the pop-out hop
    R.wave(t, ready ? 1 : k); R.spin(dt * (ready ? 9 : 14 * k));
    let w = 0; if (ready) { const c = (t % 4.2) / 1.3; w = c < 1 ? Math.sin(c * Math.PI) * 0.5 : 0; }
    R.pivot.rotation.z = w; R.lean.rotation.x = 0; R.bike.position.y = ready ? Math.sin(t * 38) * 0.0025 : 0;
    if (ready) engine(true); st.v = 0.12 * w * 4;
  };

  // ---------------------------------------------------------------- in the room
  const vmax = () => def.size * 2.3 + 0.35;
  def.hold = (t, dt) => { st.v = 0; R.wave(t, 0.8); R.spin(dt * 6); R.pivot.rotation.z = lerp(R.pivot.rotation.z, 0, 0.15); R.lean.rotation.x = 0; engine(true); course.visible = false; };
  def.land = (placed, fresh) => {
    st.x = placed.pos.x; st.z = placed.pos.z; st.y = st.vy = st.v = st.lean = st.pitch = st.boost = 0; st.h = placed.yaw;
    layout(placed); if (fresh) C.voice('dithoi');
  };
  function layout(placed) {
    // the course is laid out round the spot you placed him, half in front of you and half to the sides
    const S = def.size, r1 = clamp(S * 2.6, 0.55, 2.4), r2 = clamp(S * 4.4, 0.95, 3.4), base = Math.atan2(-(placed.pos.x - C.camera().position.x), -(placed.pos.z - C.camera().position.z));
    const at = (a, r) => [placed.pos.x + Math.sin(base + a) * r, placed.pos.z + Math.cos(base + a) * r];
    // a = 0 points back at you: keep that wedge clear so nothing lands on your feet
    ramps.forEach((q, i) => { const a = i ? -2.35 : 2.35; const [cx, cz] = at(a, (r1 + r2) / 2); q.h = base + a - Math.PI / 2 + (i ? 0.5 : -0.5) + Math.PI; q.cx = cx; q.cz = cz; q.x = cx - Math.cos(q.h) * S * RAMP.len / 2; q.z = cz + Math.sin(q.h) * S * RAMP.len / 2; q.m.position.set(q.x, 0, q.z); q.m.rotation.y = q.h; q.m.scale.setScalar(S); });
    bowls.forEach((b, i) => {
      const a = 0.95 + (Math.PI * 2 - 1.9) * (i / (BOWLS - 1)), r = i % 2 ? r2 : r1; [b.x, b.z] = at(a, r);
      for (const q of ramps) { const dx = b.x - q.cx, dz = b.z - q.cz, d = Math.hypot(dx, dz), need = S * 1.1; if (d < need) { b.x = q.cx + dx / (d || 1) * need; b.z = q.cz + dz / (d || 1) * need; } }
    });
    course.visible = true;
  }
  def.reset = () => { run.got = 0; run.t = -1; run.done = false; bowls.forEach((b) => { b.got = -1; }); C.score(); };
  def.score = () => ({ text: run.t < 0 && !run.done ? `0 / ${BOWLS}` : `${run.got} / ${BOWLS} · ${fmt(Math.max(run.t, 0))}`, done: run.done, best: run.best ? fmt(run.best) : '', time: fmt(Math.max(run.t, 0)) });
  // ramp height under a point (world units), and which ramp
  function ground(x, z) {
    const S = def.size; let y = 0;
    for (const q of ramps) { const dx = x - q.x, dz = z - q.z, c = Math.cos(q.h), s = Math.sin(q.h), u = (dx * c - dz * s) / S, w = (dx * s + dz * c) / S; if (u > 0 && u < RAMP.len && Math.abs(w) < RAMP.w / 2) y = Math.max(y, Math.min(u / (RAMP.len * 0.96), 1) * RAMP.h * S); }
    return y;
  }
  const f3 = new THREE.Vector3();
  def.boost = () => { if (st.boost <= 0) { st.boost = 1.15; C.sound.rev(); C.buzz(18); } };
  def.play = (dt, t) => {
    const S = def.size, J = C.joy, mag = Math.min(1, Math.hypot(J.x, J.y)), VM = vmax(); st.boost = Math.max(0, st.boost - dt);
    // steer towards where the stick points, seen from the camera
    let turn = 0;
    if (mag > 0.08) {
      C.camera().getWorldDirection(f3); f3.y = 0; f3.normalize(); const dx = f3.x * J.y - f3.z * J.x, dz = f3.z * J.y + f3.x * J.x, want = Math.atan2(-dz, dx), d = angDiff(want, st.h);
      const rate = 2.2 + 2.6 * Math.min(1, Math.abs(st.v) / VM + 0.35); turn = clamp(d * 7, -rate, rate); st.h += turn * dt;
      const slow = 1 - 0.6 * Math.min(1, Math.abs(d) / 1.6); st.v += (VM * mag * slow * (st.boost > 0 ? 1.75 : 1) - st.v) * (1 - Math.exp(-dt * (st.y > 0.001 ? 0.4 : 3.6)));
    } else st.v += ((st.boost > 0 ? VM * 1.4 : 0) - st.v) * (1 - Math.exp(-dt * (st.air > 0 ? 0.2 : 2.8)));
    let nx = st.x + Math.cos(st.h) * st.v * dt, nz = st.z - Math.sin(st.h) * st.v * dt;
    const cam = C.camera().position, dc = Math.hypot(nx - cam.x, nz - cam.z); if (dc > 6) { nx = cam.x + (nx - cam.x) * 6 / dc; nz = cam.z + (nz - cam.z) * 6 / dc; }   // never out of reach
    const g0 = ground(st.x, st.z), gFront = ground(nx, nz);
    if (gFront - Math.max(g0, st.y) > S * 0.12) { st.v *= -0.35; C.sound.bump(); nx = st.x; nz = st.z; }          // into the back of a ramp
    st.x = nx; st.z = nz; const g = ground(nx, nz);
    if (st.air > 0 || g < st.y - S * 0.03) {                                      // off the lip: fly
      if (st.air === 0) { st.vy = Math.max(0, st.v) * 0.62 + S * 0.9; C.sound.whoosh(); }
      st.air += dt; st.vy -= 9.8 * Math.max(0.35, Math.sqrt(S)) * dt; st.y += st.vy * dt;
      if (st.y <= g) { st.y = g; if (st.air > 0.28) { st.squash = 1; C.sound.bump(); C.buzz(25); puff(3); if (st.air > 0.42) C.pop(['Big air!', 'Tuyệt!', 'Wooo!'][Math.floor(t) % 3], body.position); } st.air = 0; st.vy = 0; }
    } else st.y = g;
    // attitude: nose follows the ramp, lifts in a wheelie, dips on landing
    const c = Math.cos(st.h), s = Math.sin(st.h), gf = ground(nx + c * S * FRONT, nz - s * S * FRONT), gr = ground(nx + c * S * REAR, nz - s * S * REAR);
    let p = st.air > 0 ? clamp(st.vy / (S * 5), -0.25, 0.4) : Math.atan2(gf - gr, S * (FRONT - REAR)) * (gf >= gr ? 1 : 0.4); if (st.boost > 0) p += Math.sin(clamp((1.15 - st.boost) / 1.15, 0, 1) * Math.PI) * 0.72;
    st.pitch += (p - st.pitch) * (1 - Math.exp(-dt * 11)); st.lean += (clamp(turn * (st.v / VM) * 0.13, -0.42, 0.42) - st.lean) * (1 - Math.exp(-dt * 8));
    st.squash = Math.max(0, st.squash - dt * 4); st.beep = Math.max(0, st.beep - dt); const q = 1 - 0.13 * Math.sin(st.squash * Math.PI) + 0.05 * Math.sin(st.beep / 0.3 * Math.PI);
    body.position.set(st.x, st.y, st.z); body.rotation.set(0, st.h, 0); body.scale.set(S, S * q, S);
    R.pivot.rotation.z = st.pitch; R.lean.rotation.x = -st.lean; R.bike.position.y = Math.sin(t * 38) * 0.0025; R.spin(st.v * dt / (WHEEL_R * S)); R.wave(t * (1 + Math.abs(st.v) / VM * 0.5), 0.7 + Math.abs(st.v) / VM * 0.5);
    if (Math.abs(st.v) > VM * 0.55 && Math.random() < dt * 7 && st.air === 0) puff(1);
    engine(true);
    // bowls (they stop growing at 28 cm so life size keeps a clear road)
    const BS = Math.min(S * 1.35, 1.1);
    if (run.t >= 0 && !run.done) { run.t += dt; C.score(); }
    bowls.forEach((b, i) => {
      if (b.got < 0) {
        const y = S * (0.12 + 0.05 * Math.sin(t * 2.4 + i)); b.m.visible = b.s.visible = true; b.m.position.set(b.x, y, b.z); b.m.rotation.y = t * 1.2 + i; b.m.scale.setScalar(BS); b.s.position.set(b.x, 0.002, b.z); b.s.scale.setScalar(BS * 0.12);
        if (Math.hypot(b.x - st.x, b.z - st.z) < S * 0.56 && st.y < S * 0.5) {
          b.got = 0; run.got++; if (run.t < 0) run.t = 0; C.sound.pick(run.got); C.buzz(15); C.pop('+1 phở', b.m.position); C.track('vn_bowl', { n: run.got });
          if (run.got === BOWLS) { run.done = true; const rec = !run.best || run.t < run.best; if (rec) { run.best = run.t; C.store.set('best', run.t.toFixed(2)); } C.sound.win(); C.voice('tuyetvoi'); C.confetti(body.position, S); C.track('vn_run', { secs: +run.t.toFixed(1), rec }); }
          C.score();
        }
      } else if (b.got < 1) { b.got += dt * 3; b.m.position.y += dt * S * 3; b.m.scale.setScalar(BS * Math.max(0.001, 1 - b.got)); b.s.visible = false; if (b.got >= 1) b.m.visible = false; }
    });
  };
  function puff(n) {
    for (const m of puffs) { if (n <= 0) break; if (m.userData.t < 1) continue; n--; const S = def.size; m.userData.t = 0; m.visible = true; m.position.set(st.x - Math.cos(st.h) * S * 0.48, st.y + S * 0.08, st.z + Math.sin(st.h) * S * 0.48).add(f3.set((Math.random() - 0.5) * S * 0.12, 0, (Math.random() - 0.5) * S * 0.12)); }
  }
  def.fx = (dt) => { for (const m of puffs) { const u = m.userData; if (u.t >= 1) { m.visible = false; continue; } u.t += dt * 1.7; m.position.y += dt * def.size * 0.35; m.scale.setScalar(def.size * (0.03 + 0.07 * u.t)); m.material.opacity = 0.5 * (1 - u.t); } };
  def.tap = () => def.horn();
  def.leave = () => { course.visible = false; def.quiet(); R.pivot.rotation.z = 0; R.lean.rotation.x = 0; st.air = 0; };
  def.shadowR = [0.5, 0.17]; def.state = st; def.run = run; def.bowls = bowls; def.ramps = ramps;
  return def;
}
