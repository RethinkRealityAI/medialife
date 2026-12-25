// Teeter: the tower itself. One Rapier world in "sim units" (a block is about 3 long, 0.6 high, 1 wide), stepped only on
// the host phone. Everything that leaves this file (poses, slots, forces) is in table units or plain ratios.
export const T = {                    // the tuning block: everything worth touching after a phone test
  U: 1 / 0.12,                        // sim units per table unit
  L: 3, H: 0.6, W: 1,                 // nominal block, sim units
  LAYERS: 18,
  gravity: 45,                        // sim units / s^2 (higher = heavier, snappier tower)
  dt: 1 / 90, iterations: 4, contactHz: 56,        // stiffer contacts = truer gaps, but needs smaller steps to stay calm
  friction: 0.3,
  looseGap: [0.012, 0.022],           // how much shorter a loose block is
  tightJitter: 0.0015,                // height noise between load bearing blocks
  stiff: 700, cap: 230,               // the pull: spring (per s^2) and the most force a hand can give
  liftScale: 0.45,                    // up / down follows the hand less than sideways
  dragV: 1.4, drag: 26, dragCap: 210, // rubbing: past this speed a pulled block takes its neighbours along
  spin: 5, align: 700, alignCap: 75,  // the hand keeps the block level
};
const HL = T.L / 2, HH = T.H / 2, HW = T.W / 2;
export const N = T.LAYERS * 3;

/** Small seeded random (mulberry32). */
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Sizes, in sim units, for the 54 blocks of a seed. Every layer has at least one block that carries no load. */
export function sizes(seed) {
  const r = rng(seed), out = [];
  for (let l = 0; l < T.LAYERS; l++) {
    const k = r(), loose = k < 0.5 ? 1 : k < 0.72 ? 0 : k < 0.94 ? 2 : -1;     // middle, one side, or a layer that is all tight
    for (let s = 0; s < 3; s++) {
      const gap = s === loose ? T.looseGap[0] + r() * (T.looseGap[1] - T.looseGap[0]) : r() * T.tightJitter;
      out.push({ l: T.L - 0.012 - r() * 0.02, h: T.H - gap, w: T.W - 0.012 - r() * 0.014, loose: s === loose });
    }
  }
  return out;
}

const V = (x = 0, y = 0, z = 0) => ({ x, y, z });
export function rot(q, v, o = V()) { const { x, y, z, w } = q, tx = 2 * (y * v.z - z * v.y), ty = 2 * (z * v.x - x * v.z), tz = 2 * (x * v.y - y * v.x); o.x = v.x + w * tx + y * tz - z * ty; o.y = v.y + w * ty + z * tx - x * tz; o.z = v.z + w * tz + x * ty - y * tx; return o; }
const conj = (q) => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });
const mulq = (a, b) => ({ x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z });
const yawQ = (a) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });

export function createSim(R, seed, poses) {
  const size = sizes(seed), r = rng(seed ^ 0x5eed);
  const world = new R.World(V(0, -T.gravity, 0));
  world.timestep = T.dt; world.numSolverIterations = T.iterations;
  world.integrationParameters.contact_natural_frequency = T.contactHz; world.integrationParameters.normalizedAllowedLinearError = 0.003;
  const top = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
  world.createCollider(R.ColliderDesc.cylinder(0.5, T.U).setFriction(0.7), top);
  const bodies = [], cols = [], gone = new Array(N).fill(false);
  let y = 0;
  for (let l = 0; l < T.LAYERS; l++) {
    const base = l % 2 ? Math.PI / 2 : 0; let hi = 0;                              // layer 0 runs along x, layer 1 along z
    for (let s = 0; s < 3; s++) {
      const i = l * 3 + s, d = size[i]; let p, q;
      if (poses) { p = poses[i].p; q = poses[i].q; gone[i] = !!poses[i].gone; } else {
        const off = (s - 1) * T.W + (r() - 0.5) * 0.008, slide = (r() - 0.5) * 0.05;
        p = l % 2 ? V(off, y + d.h / 2, slide) : V(slide, y + d.h / 2, off); q = yawQ(base + (r() - 0.5) * 0.004); hi = Math.max(hi, d.h);
      }
      const b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setLinearDamping(0.05).setAngularDamping(0.3).setCanSleep(false));
      cols.push(world.createCollider(R.ColliderDesc.cuboid(d.l / 2, d.h / 2, d.w / 2).setFriction(T.friction).setRestitution(0.02).setMass(d.l * d.h * d.w / 1.8), b));
      bodies.push(b);
      if (gone[i]) b.setEnabled(false);
    }
    y += hi;
  }
  const S = { size, bodies, gone, world, held: null, time: 0, strain: 0, stir: 0, awake: true, steps: 0 };
  let acc = 0;
  const _r = V(), _v = V(), _w = V();

  // ------------------------------------------------------------ the hand
  S.point = (h = S.held) => { const b = bodies[h.id], p = b.translation(), o = rot(b.rotation(), h.local); o.x += p.x; o.y += p.y; o.z += p.z; return o; };
  /** Take hold of block i at a world point (sim units). */
  S.grab = (i, at, keep) => {
    const b = bodies[i], p = b.translation(), q = b.rotation(), d = size[i];
    const l = rot(conj(q), V(at.x - p.x, at.y - p.y, at.z - p.z));
    l.x = Math.max(-d.l / 2, Math.min(d.l / 2, l.x)); l.y = Math.max(-d.h / 2, Math.min(d.h / 2, l.y)); l.z = Math.max(-d.w / 2, Math.min(d.w / 2, l.z));
    S.held = { id: i, local: l, from: keep || { p: { ...p }, q: { ...q } }, target: null, goal: null, mode: 'pull', free: 0 };
    S.held.target = S.point(); S.held.goal = { ...S.held.target }; S.awake = true; S.strain = 0;
    return S.held;
  };
  S.release = () => { const h = S.held; if (!h) return; const b = bodies[h.id]; b.setAngularDamping(0.3); S.held = null; S.strain = 0; S.awake = true; };
  /** How far the held block has come out: 0 = home, 1 = its own length (or width, pulled sideways) away. */
  S.out = () => {
    const h = S.held; if (!h) return 0;
    const p = bodies[h.id].translation(), d = rot(conj(h.from.q), V(p.x - h.from.p.x, 0, p.z - h.from.p.z));
    return Math.max(Math.abs(d.x) / T.L, Math.abs(d.z) / T.W * 0.8, Math.hypot(d.x, d.z) / T.L);
  };
  const box2 = (i) => { const b = bodies[i], p = b.translation(), q = b.rotation(), ax = rot(q, V(1, 0, 0)), az = rot(q, V(0, 0, 1)), ay = rot(q, V(0, 1, 0)), d = size[i]; return { x: p.x, y: p.y, z: p.z, ax, ay, az, a: d.l / 2, b: d.h / 2, c: d.w / 2 }; };
  const ext = (o, x, z) => o.a * Math.abs(o.ax.x * x + o.ax.z * z) + o.b * Math.abs(o.ay.x * x + o.ay.z * z) + o.c * Math.abs(o.az.x * x + o.az.z * z);
  /** Seen from above, is the held block clear of every standing block near its own height or higher? */
  S.clear = () => {
    const h = box2(S.held.id);
    for (let i = 0; i < N; i++) {
      if (i === S.held.id || gone[i]) continue;
      const p = bodies[i].translation(); if (Math.abs(p.x - h.x) > 3.6 || Math.abs(p.z - h.z) > 3.6 || p.y < h.y - 1.5 || p.y > h.y + 2) continue;
      const o = box2(i); let sep = false;
      for (const a of [h.ax, h.az, o.ax, o.az]) { const n = Math.hypot(a.x, a.z); if (n < 0.3) continue; const x = a.x / n, z = a.z / n; if (Math.abs((o.x - h.x) * x + (o.z - h.z) * z) > ext(h, x, z) + ext(o, x, z) + 0.02) { sep = true; break; } }
      if (!sep) return false;
    }
    return true;
  };

  function pull(dt) {
    const h = S.held, b = bodies[h.id], d = size[h.id], m = b.mass(), q = b.rotation(), qi = conj(q);
    const k = 1 - Math.exp(-dt * 22);                                              // targets arrive ~20 times a second: smooth them
    h.target.x += (h.goal.x - h.target.x) * k; h.target.y += (h.goal.y - h.target.y) * k; h.target.z += (h.goal.z - h.target.z) * k;
    const c = b.translation(), p = S.point(h); _r.x = p.x - c.x; _r.y = p.y - c.y; _r.z = p.z - c.z;
    const lv = b.linvel(), av = b.angvel();
    _v.x = lv.x + av.y * _r.z - av.z * _r.y; _v.y = lv.y + av.z * _r.x - av.x * _r.z; _v.z = lv.z + av.x * _r.y - av.y * _r.x;
    // a critically damped spring at the grab point, solved implicitly in the block's own axes (stable at any step)
    const e = rot(qi, V(h.target.x - p.x, (h.target.y - p.y) * T.liftScale, h.target.z - p.z)), v = rot(qi, _v), l = h.local;
    const ix = 12 / (m * (d.h * d.h + d.w * d.w)), iy = 12 / (m * (d.l * d.l + d.w * d.w)), iz = 12 / (m * (d.l * d.l + d.h * d.h));
    const Kx = 1 / m + l.z * l.z * iy + l.y * l.y * iz, Ky = 1 / m + l.z * l.z * ix + l.x * l.x * iz, Kz = 1 / m + l.y * l.y * ix + l.x * l.x * iy;
    const s = T.stiff, z = 2 * Math.sqrt(s), g = (K) => 1 / (1 + (z * dt + s * dt * dt) * K);
    const f = V((s * e.x - (z + s * dt) * v.x) * g(Kx), (s * e.y - (z + s * dt) * v.y) * g(Ky), (s * e.z - (z + s * dt) * v.z) * g(Kz));
    const F = Math.hypot(f.x, f.y, f.z), most = T.cap * (h.firm || 1), cap = F > most ? most / F : 1, w = rot(q, f, _w); w.x *= cap * dt; w.y *= cap * dt; w.z *= cap * dt;
    b.applyImpulseAtPoint(w, p, true);
    S.force = Math.min(1, F / most);
    // the hand keeps it level: a soft, capped torque back to how it was taken, and damped spin
    const dq = mulq(h.from.q, conj(q)), sg = dq.w < 0 ? -2 : 2, tx = dq.x * sg * T.align - av.x * 30, ty = dq.y * sg * T.align * 0.35 - av.y * 18, tz = dq.z * sg * T.align - av.z * 30;
    const tn = Math.hypot(tx, ty, tz), tc = (tn > T.alignCap ? T.alignCap / tn : 1) * dt; b.applyTorqueImpulse(V(tx * tc, ty * tc, tz * tc), true);
    // rubbing grows with speed: a slow pull slides out, a yank takes the neighbours along
    const sp = Math.hypot(lv.x, lv.z); S.rub = 0;
    if (sp > T.dragV) world.contactPairsWith(cols[h.id], (oc) => {
      const ob = oc.parent(); if (!ob || !ob.isDynamic()) return;
      const o = ob.linvel(), rx = lv.x - o.x, rz = lv.z - o.z, rs = Math.hypot(rx, rz); if (rs < T.dragV) return;
      const fd = Math.min(T.dragCap, (rs - T.dragV) * T.drag) * dt / rs, cp = ob.translation();
      ob.applyImpulseAtPoint(V(rx * fd, 0, rz * fd), V(cp.x + (c.x - cp.x) * 0.5, c.y + Math.sign(cp.y - c.y) * HH, cp.z + (c.z - cp.z) * 0.5), true); S.rub = 1;
    });
  }

  function glide(dt) {
    const h = S.held, b = bodies[h.id], p = b.translation(), q = b.rotation(), s = h.slot; if (!s) return;
    const up = s.y - p.y, far = Math.hypot(s.x - p.x, s.z - p.z), high = p.y > s.y - 0.9;   // up first, then across
    const k = 1 - Math.exp(-dt * 7), kx = high || h.mode === 'drop' ? k : k * 0.06, step = (d, m) => Math.max(-m, Math.min(m, d)), mv = 26 * dt;
    let dot = q.x * s.q.x + q.y * s.q.y + q.z * s.q.z + q.w * s.q.w; const sg = dot < 0 ? -1 : 1, n = { x: q.x + (s.q.x * sg - q.x) * k, y: q.y + (s.q.y * sg - q.y) * k, z: q.z + (s.q.z * sg - q.z) * k, w: q.w + (s.q.w * sg - q.w) * k }, l = Math.hypot(n.x, n.y, n.z, n.w);
    b.setNextKinematicTranslation(V(p.x + step((s.x - p.x) * kx, mv), p.y + step(up * k * 1.6, mv), p.z + step((s.z - p.z) * kx, mv)));
    b.setNextKinematicRotation({ x: n.x / l, y: n.y / l, z: n.z / l, w: n.w / l });
    h.ready = Math.abs(up) < 0.05 && far < 0.05 && Math.abs(dot) > 0.9998;
  }

  S.hover = () => { S.awake = true; const h = S.held, b = bodies[h.id]; h.mode = 'hover'; h.ready = false; b.setAngularDamping(0.3); b.setBodyType(R.RigidBodyType.KinematicPositionBased, true); cols[h.id].setEnabled(false); S.strain = 0; };
  /** Let the hovering block go, exactly over its slot. */
  S.drop = () => {
    const h = S.held, b = bodies[h.id], s = h.slot; cols[h.id].setEnabled(true); b.setBodyType(R.RigidBodyType.Dynamic, true);
    b.setTranslation(V(s.x, s.y, s.z), true); b.setRotation(s.q, true); b.setLinvel(V(), true); b.setAngvel(V(), true); S.held = null; S.awake = true;
  };
  /** Three places on top of a full layer (block ids), as hover poses. */
  S.slots = (ids, lift) => {
    let x = 0, z = 0, hi = -9, cx = 0, cz = 0, ref = null;
    for (const i of ids) { const b = bodies[i], p = b.translation(), a = rot(b.rotation(), V(1, 0, 0)); if (!ref) ref = a; const sg = a.x * ref.x + a.z * ref.z < 0 ? -1 : 1; x += p.x / ids.length; z += p.z / ids.length; hi = Math.max(hi, p.y + size[i].h / 2); cx += a.x * sg; cz += a.z * sg; }
    const n = Math.hypot(cx, cz) || 1; cx /= n; cz /= n;                              // the layer below runs along (cx, cz): we lie across it, side by side along it
    const yaw = Math.atan2(-cz, cx) + Math.PI / 2;
    return [-1, 0, 1].map((k) => ({ x: x + cx * k * T.W * 1.004, y: hi + T.H / 2 + lift, z: z + cz * k * T.W * 1.004, q: yawQ(yaw) }));
  };

  // ------------------------------------------------------------ time
  function step(dt) {
    const h = S.held;
    if (h) { if (h.mode === 'pull') pull(dt); else glide(dt); }
    world.step(); S.time += dt; S.steps++;
    // how much the rest of the tower is moving, 0..1: this is what turns the strain line red
    let mx = 0;
    for (let i = 0; i < N; i++) {
      if (gone[i]) continue; const b = bodies[i];
      const p = b.translation(); if (p.y < -4 || Math.abs(p.x) > 30 || Math.abs(p.z) > 30) { gone[i] = true; b.setEnabled(false); continue; }
      if (h && i === h.id) continue; const v = b.linvel(), a = b.angvel(); mx = Math.max(mx, Math.hypot(v.x, v.y, v.z) + Math.hypot(a.x, a.y, a.z) * 0.5);
    }
    S.speed = mx; S.stir += (Math.min(1, mx / 0.9) - S.stir) * (1 - Math.exp(-dt * (mx / 0.9 > S.stir ? 14 : 3)));
    const want = h && h.mode === 'pull' ? Math.max(S.force * 0.72, Math.min(1, S.force * 0.45 + S.stir * 0.8)) : 0; S.strain += (want - S.strain) * (1 - Math.exp(-dt * 12));
  }
  S.step = (n = 1) => { for (let i = 0; i < n; i++) step(T.dt); };
  S.tick = (dt) => {
    if (!S.awake) { S.time += dt; S.speed = 0; S.stir = 0; acc = 0; return 0; }
    acc = Math.min(acc + dt, 0.1); let n = 0; while (acc >= T.dt) { acc -= T.dt; step(T.dt); n++; } return n;
  };
  // Rapier's own sleeping stays off: a calm tower is simply not stepped at all, and wakes exactly as it was.
  S.sleep = () => { S.awake = false; };
  S.free = () => world.free();
  return S;
}
