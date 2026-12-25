// Hold It Together: every phone's side. The tray, the ball, your grip.
import { THREE, C, mat, mesh, ease, tween, label, clamp, lerp, sfx, buzz } from '../../kit.js';
import { K, compile, gripAngles, planeOf, follow } from './sim.js';
import { LEVELS } from './levels.js';
import * as M from './model.js';

const FULL_RISE = 0.45, FULL_DRAG = 160, FULL_STICK = 110, FULL_LEAN = Math.sin(25 * Math.PI / 180), BEHIND = 90;   // table units, px, px, phone lean, ms
const GEM = C.magenta, PY = M.PY;
const UP = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color(), ONE = new THREE.Vector3(1, 1, 1);
const tan = Math.tan(K.maxTilt);
/** The turn that lays the tray on the plane with these slopes. */
const lean = (q, b, c) => q.setFromUnitVectors(UP, _w.set(-b * tan, 1, -c * tan).normalize());
/** Where a grip is on the square tray: middle of the side it faces, or where its angle meets the edge. out = { x, z, nx, nz } */
function seatOn(a) {
  const s = Math.sin(a), c = Math.cos(a), k = M.HALF / Math.max(Math.abs(s), Math.abs(c)), side = Math.abs(s) > Math.abs(c) + 1e-3;
  return { x: s * k, z: c * k, nx: side ? Math.sign(s) : 0, nz: side ? 0 : Math.sign(c) };
}

export function createMini() {
  const g = new THREE.Group(), lv = compile(1), all = new THREE.Group(), paint = M.painted(); all.scale.setScalar(0.355); g.add(all);
  all.add(mesh(M.baseGeometry(), paint));
  const tray = new THREE.Group(); tray.position.y = PY + 0.06; lean(tray.quaternion, 0.75, 0.9); all.add(tray);
  const cup = M.goalGeometry(), pole = M.poleGeometry(), cloth = M.clothGeometry(), px = lv.goal.x + 0.055, pz = lv.goal.z - 0.055;
  cup.translate(lv.goal.x, 0, lv.goal.z); for (const x of [pole, cloth]) x.scale(1.5, 1.5, 1.5); cloth.rotateY(Math.PI); pole.translate(px, 0, pz); cloth.translate(px, 0, pz);
  tray.add(mesh(M.join([M.frameGeometry(), cup, pole, M.paint(cloth, C.red), ...lv.gems.map((o) => M.paint(M.gemGeometry(), GEM).translate(o.x, 0.034, o.z))]), paint));
  tray.add(mesh(M.floorGeometry(lv), [new THREE.MeshStandardMaterial({ map: M.floorTexture(lv), roughness: 0.62 }), mat(0xcbbd9f, { roughness: 0.8 })]), mesh(M.wallGeometry(lv), mat(M.toneOf(1), { roughness: 0.42 })));
  const ball = mesh(new THREE.SphereGeometry(K.ball * 1.25, 24, 16), M.ballMaterial()); ball.position.set(-0.12, K.ball * 1.25, lv.at(2)); ball.rotation.set(0.5, 0.4, 0.3); tray.add(ball);
  const hs = new THREE.InstancedMesh(M.handleGeometry(), mat(0xffffff, { vertexColors: true, roughness: 0.38 }), 4); hs.castShadow = true; tray.add(hs);
  [C.blue, C.magenta, C.gold, C.green].forEach((c, i) => { const a = i * Math.PI / 2, s = seatOn(a); hs.setMatrixAt(i, _m.makeRotationY(a).setPosition(s.x, 0, s.z)); hs.setColorAt(i, _c.set(c)); });
  return g;
}

export function createView(ctx) {
  const root = new THREE.Group(), tray = new THREE.Group(), pivot = new THREE.Group(); let g = null, lv = null, shown = -1;
  const paint = M.painted();
  // ---- fixed parts
  root.add(mesh(M.baseGeometry(), paint));
  const joint = mesh(new THREE.SphereGeometry(0.066, 28, 18), mat(0xcfd6dc, { metalness: 0.95, roughness: 0.22 })); joint.position.y = PY + M.JOINT + 0.02; root.add(joint);
  pivot.position.y = PY + M.JOINT; root.add(pivot); tray.position.y = -M.JOINT; pivot.add(tray);
  tray.add(mesh(M.frameGeometry(), paint));
  // ---- the maze (swapped per level)
  const skin = new THREE.MeshStandardMaterial({ roughness: 0.62, map: null }), side = mat(0xcbbd9f, { roughness: 0.8 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 });
  let floor = null, walls = null;
  const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(K.cup + 0.014, K.cup + 0.014, 0.003, 36).translate(0, 0.0012, 0), mat(0xece3d0, { roughness: 0.62 }), 24); caps.receiveShadow = true; caps.frustumCulled = false; caps.count = 0; tray.add(caps);
  const goal = new THREE.Group(), pole = new THREE.Group(), cloth = mesh(M.clothGeometry(), mat(C.red, { roughness: 0.6 })); pole.add(mesh(M.poleGeometry(), paint), cloth);
  const lid = mesh(M.lidGeometry(), paint); goal.add(mesh(M.goalGeometry(), paint), pole, lid); tray.add(goal);
  const keyM = mesh(M.keyGeometry(), paint), pad = mesh(M.padGeometry(), paint); tray.add(keyM, pad);
  let gate = null, gateGeo = null; const checks = [mesh(M.checkGeometry(), paint), mesh(M.checkGeometry(), paint)]; checks.forEach((c) => tray.add(c));
  const gems = new THREE.InstancedMesh(M.gemGeometry(), mat(GEM, { roughness: 0.22, flatShading: true }), 8); gems.castShadow = true; gems.frustumCulled = false; tray.add(gems);
  const gemS = new Float32Array(8), gemUp = new Float32Array(8);
  // ---- the ball
  const ball = mesh(new THREE.SphereGeometry(K.ball, 36, 24), M.ballMaterial()); tray.add(ball); let ballS = 1;
  // ---- grips
  const four = (geo, m, parent) => { const x = new THREE.InstancedMesh(geo, m, 4); x.castShadow = true; x.receiveShadow = true; x.frustumCulled = false; x.count = 0; for (let i = 0; i < 4; i++) x.setColorAt(i, _c.set(0xffffff)); parent.add(x); return x; };
  const handles = four(M.handleGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 }), tray);
  const rails = four(M.railGeometry(), paint, root), marks = four(M.markerGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.4 }), root);
  const links = four(new THREE.CylinderGeometry(0.0045, 0.0045, 1, 6).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ toneMapped: false }), root); links.castShadow = links.receiveShadow = false;
  const tags = Array.from({ length: 4 }, () => { const l = label(' ', { h: 0.075 }); l.visible = false; root.add(l); return l; });
  const banner = label('Level 1', { h: 0.17 }); banner.visible = false; root.add(banner);
  let grips = [], angles = [0], solo = true;                     // [{ p, a, x, z, nx, nz, h, sh, size }]
  // ---- motion
  const st = { a: 0, b: 0, c: 0, va: 0, vb: 0, vc: 0 }, want = [0, 0, 0], hs = [0, 0, 0, 0];
  const buf = []; let off = null, spawnN = -1, latest = null, hits = -1, gateK = 0, padK = 0, rollV = 0, lidK = 0;
  const bp = new THREE.Vector3(), prev = new THREE.Vector3();
  // ---- my hold
  const me = { on: false, k: 0, ptr: null, dx: 0, dy: 0, y0: 0, q0: new THREE.Quaternion(), rx: 1, rz: 0, h: 0, x: 0, z: 0, sent: 0, from: '', pos: [0, 0, 0] }; let lastPtr = null, held = 0, played = 0, stale = true, disposed = false;
  let hint = null, score = null, trayBusy = 0;
  const say = (t) => { if (t !== hint) { hint = t; ctx.hud.hint(t); } };
  const mine = () => (g ? g.layout.findIndex((l) => l.p === ctx.me) : -1);

  // ================================================================ level parts
  function setLevel(i) {
    lv = compile(i); shown = i; const old = [floor, walls];
    if (skin.map) skin.map.dispose(); skin.map = M.floorTexture(lv);
    if (old[0]) { old[0].geometry.dispose(); old[0].geometry = M.floorGeometry(lv); old[1].geometry.dispose(); old[1].geometry = M.wallGeometry(lv); }
    else { floor = mesh(M.floorGeometry(lv), [skin, side]); walls = mesh(M.wallGeometry(lv), wallMat); tray.add(floor, walls); }
    wallMat.color.set(M.toneOf(i));
    goal.position.set(lv.goal.x, 0, lv.goal.z);
    const e = K.cup + 0.012, sx = Math.sign(lv.goal.x) || 1; pole.position.set(sx * e * 0.74, 0, -e * 0.74); pole.rotation.y = sx > 0 ? Math.PI : 0;   // behind the cup, the cloth over the board
    keyM.visible = !!lv.key; if (lv.key) keyM.position.set(lv.key.x, 0.055, lv.key.z);
    pad.visible = !!lv.pad; if (lv.pad) { const q = lv.gates[0]; pad.position.set(lv.pad.x, 0, lv.pad.z); pad.rotation.y = q ? -Math.atan2((q.z0 + q.z1) / 2 - lv.pad.z, (q.x0 + q.x1) / 2 - lv.pad.x) : 0; }
    const a = lv.gates[0], len = lv.pitch - K.wall; if (a) { if (gate) { gate.geometry = (gateGeo.dispose(), gateGeo = M.gateGeometry(len)); } else { gate = mesh(gateGeo = M.gateGeometry(len), paint); tray.add(gate); } gate.position.set((a.x0 + a.x1) / 2, 0, (a.z0 + a.z1) / 2); gate.rotation.y = a.tall ? Math.PI / 2 : 0; } if (gate) gate.visible = !!a;
    checks.forEach((c, k) => { const o = lv.checks[k]; c.visible = false; if (o) c.position.set(o.x, 0, o.z); c.scale.setScalar(0.001); });
    gems.count = lv.gems.length; gemS.fill(1); gemUp.fill(0);
  }
  function capAll(k) {         // plugs over the holes, 0 = open, 1 = shut
    const list = lv.holes; caps.count = k <= 0.001 ? 0 : list.length;
    for (let i = 0; i < caps.count; i++) caps.setMatrixAt(i, _m.compose(_v.set(list[i].x, 0, list[i].z), _q.identity(), _s.set(k, 1, k)));
    caps.instanceMatrix.needsUpdate = true;
  }
  const rise = (k) => { walls.position.y = -(1 - k) * (K.wallH + 0.012); walls.visible = k > 0.02; if (gate) gate.position.y = walls.position.y; };
  const props = (k) => { const s = Math.max(0.001, k); goal.scale.setScalar(s); keyM.scale.setScalar(s); pad.scale.setScalar(s); };
  function swap(i) {           // old walls sink, the holes close, the new maze comes up in the same tray
    trayBusy++; const mine2 = trayBusy; ballS = 0; const live = () => mine2 === trayBusy && !disposed;
    tween(420, (k) => { if (live()) { rise(1 - k); props(1 - k); capAll(k); for (let j = 0; j < gems.count; j++) gemS[j] = Math.min(gemS[j], 1 - k); } }, { ease: ease.inOut, done() {
      if (!live()) return; setLevel(i); rise(0); props(0.001); capAll(1); gemS.fill(0); syncProps(true); sfx.wood(0.8);
      banner.set(`${i + 1}  ${LEVELS[i].name}`, '#ffffff', '#0b0d10'); banner.visible = true; tween(300, (k) => banner.scale.set(0.12 * banner.material.map.image.width / 76 * k, 0.12 * k, 1), { ease: ease.back }); tween(1, () => { banner.visible = false; }, { delay: 2300 });
      tween(380, (k) => live() && capAll(1 - k), { delay: 90, ease: ease.inOut }); tween(620, (k) => live() && rise(k), { delay: 160, ease: ease.back });
      tween(420, (k) => live() && props(k), { delay: 460, ease: ease.back }); for (let j = 0; j < gems.count; j++) tween(300, (k) => { if (live() && !g.got.includes(j)) gemS[j] = k; }, { delay: 540 + j * 70, ease: ease.back });
      tween(320, (k) => { if (live()) ballS = k; }, { delay: 720, ease: ease.back });
    } });
  }
  function syncProps(jump) {   // key, lid, checkpoint and gems from the state
    if (!g || !lv || shown !== g.level) return;
    for (let j = 0; j < lv.gems.length; j++) if (g.got.includes(j) && jump) gemS[j] = 0;
    if (lv.key && jump) keyM.visible = !g.key; if (jump) lidK = g.goalOpen ? 1 : 0;
    lv.checks.forEach((o, k) => { const on = g.cp === k, c = checks[k]; if (!c) return; if (on && !c.visible) { c.visible = true; if (jump) c.scale.setScalar(1); else tween(320, (s) => c.scale.setScalar(Math.max(0.001, s)), { ease: ease.back }); } else if (!on) c.visible = false; });
  }

  // ================================================================ grips
  function setLayout() {
    const old = new Map(grips.map((o) => [o.p, o])); solo = g.layout.length <= 1; angles = gripAngles(g.layout.length);
    grips = g.layout.map((l, i) => { const o = old.get(l.p) || { p: l.p, h: 0, sh: 0, size: 1, link: 0 }; return Object.assign(o, seatOn(angles[i]), { a: angles[i], at: null }); });
    for (const x of [handles, rails, marks, links]) x.count = grips.length; if (solo) rails.count = 0;
    grips.forEach((o, i) => {
      const s = o.nx ? [0, -Math.sign(o.z || 1)] : [1, 0]; o.rx = o.x + o.nx * 0.13 + s[0] * 0.21; o.rz = o.z + o.nz * 0.13 + s[1] * 0.21;      // its post stands beside it
      const p = ctx.player(o.p) || {}, c = p.color || '#8a94a0'; for (const x of [handles, marks, links]) { x.setColorAt(i, _c.set(c)); x.instanceColor.needsUpdate = true; }
      rails.setMatrixAt(i, _m.makeTranslation(o.rx, 0, o.rz)); tags[i].visible = true; o.color = c;
    });
    rails.instanceMatrix.needsUpdate = true; tags.forEach((t, i) => { t.visible = i < grips.length; }); names(); stale = true;
  }
  function names() { grips.forEach((o, i) => { const p = ctx.player(o.p) || {}; o.name = o.p === ctx.me ? 'You' : p.name || 'Guest'; o.dir = 0; tags[i].set(o.name); }); }
  function arrow(o, i, h) {     // the name says which way that hand is going, so it reads from above too
    const d = Math.abs(h) < (o.dir ? 0.09 : 0.15) ? 0 : Math.sign(h); if (d === o.dir) return; o.dir = d; tags[i].set(d ? `${d > 0 ? '\u25B2' : '\u25BC'} ${o.name}` : o.name);
  }

  // ================================================================ holding on
  function press(from) {
    if (me.on || mine() < 0 || !g || g.phase === 'over') return me.on;
    me.on = true; me.from = from; me.k = Math.max(me.k + 1, Math.floor(Date.now() / 100) % 1e9); me.ptr = lastPtr; me.dx = me.dy = 0; me.h = me.x = me.z = 0; me.sent = 0; held = 0;
    const cam = ctx.cam(); me.y0 = cam.pos.y; me.q0.copy(cam.quat).invert();
    _v.set(1, 0, 0).applyQuaternion(cam.quat); const l = Math.hypot(_v.x, _v.z) || 1; me.rx = _v.x / l; me.rz = _v.z / l;       // screen right, laid on the table
    ctx.send({ t: 'grab', k: me.k }); buzz(14); sfx.lift(); return true;
  }
  function release() { if (!me.on) return; me.on = false; ctx.send({ t: 'rel', k: me.k }); buzz(6); if (stale) buttons(); }
  const onDown = (e) => { if (!me.on) lastPtr = { id: e.pointerId, x: e.clientX, y: e.clientY }; };
  const onMove = (e) => { if (me.on && me.ptr && e.pointerId === me.ptr.id) { me.dx = e.clientX - me.ptr.x; me.dy = e.clientY - me.ptr.y; } };
  const onUp = (e) => { if (me.on && me.ptr && e.pointerId === me.ptr.id) release(); };
  const onAway = () => { if (document.visibilityState === 'hidden') release(); };
  const cap = { capture: true, passive: true };
  window.addEventListener('pointerdown', onDown, cap); window.addEventListener('pointermove', onMove, cap); window.addEventListener('pointerup', onUp, cap); window.addEventListener('pointercancel', onUp, cap); window.addEventListener('blur', release); document.addEventListener('visibilitychange', onAway);
  function buttons() {         // never while a finger is on it: rebuilding the button would lose the release
    if (me.on) { stale = true; return; } stale = false;
    ctx.hud.actions(mine() >= 0 && g.phase !== 'over' ? [{ id: 'hold', label: solo ? 'Hold the tray' : 'Hold your side', hold: true, primary: true }] : []);
  }
  function read(dt) {          // my hand -> height, or lean when I have the whole tray
    const ar = !!ctx.ar, cam = ar || solo ? ctx.cam() : null; let h = -me.dy / FULL_DRAG, x = 0, z = 0;
    if (solo) {
      x = (me.rx * me.dx - me.rz * me.dy) / FULL_STICK; z = (me.rz * me.dx + me.rx * me.dy) / FULL_STICK;                    // which way the ball should run
      if (ar) { _q.copy(cam.quat).multiply(me.q0); _v.set(0, 1, 0).applyQuaternion(_q); const d = Math.hypot(_v.x, _v.z), k = d > 0.035 ? (d - 0.035) / d / FULL_LEAN : 0; x += _v.x * k; z += _v.z * k; }
      const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } x = -x; z = -z;                                              // slopes: downhill is where the ball goes
    } else if (ar) h += (cam.pos.y - me.y0) / FULL_RISE;
    const e = 1 - Math.exp(-(ar ? 16 : 40) * dt); me.h += (clamp(h, -1, 1) - me.h) * e; me.x += (x - me.x) * e; me.z += (z - me.z) * e;
    if (ar) { me.pos[0] = Math.round(cam.pos.x * 100); me.pos[1] = Math.round(cam.pos.y * 100); me.pos[2] = Math.round(cam.pos.z * 100); }
    if ((me.sent -= dt) <= 0) { me.sent = 0.05; const m = { t: 'h', k: me.k }; if (solo) { m.x = Math.round(me.x * 100); m.z = Math.round(me.z * 100); } else m.h = Math.round(me.h * 100); if (ar) m.p = me.pos; ctx.sendFast(m); }
  }

  // ================================================================ the ball, a moment behind
  function sample(now) {
    if (!buf.length) return; const rt = now - off - BEHIND; let b = buf[buf.length - 1], a = b;
    for (let i = buf.length - 1; i > 0; i--) if (buf[i - 1].t <= rt) { a = buf[i - 1]; b = buf[i]; break; } else { b = buf[i - 1]; a = b; }
    if (a.n !== b.n) a = b;
    const k = a === b ? 1 : clamp((rt - Math.max(a.t, b.t - 120)) / Math.max(1, b.t - Math.max(a.t, b.t - 120)), 0, 1);
    bp.lerpVectors(a.p, b.p, k); ball.quaternion.slerpQuaternions(a.q, b.q, k);
  }

  // ================================================================ sound: one soft rumble that follows the ball
  let rum = null;
  function rumble(v) {
    if (!rum) {
      if (!sfx.ctx || !sfx.out || v < 0.02) return; const A = sfx.ctx, n = A.sampleRate * 2, bufr = A.createBuffer(1, n, A.sampleRate), d = bufr.getChannelData(0); let y = 0; for (let i = 0; i < n; i++) { y = y * 0.94 + (Math.random() * 2 - 1) * 0.2; d[i] = y; } for (let i = 0; i < 2000; i++) d[i] = lerp(d[n - 2000 + i], d[i], i / 2000);
      const s = A.createBufferSource(); s.buffer = bufr; s.loop = true; s.loopEnd = (n - 2000) / A.sampleRate; const f = A.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 200; const gn = A.createGain(); gn.gain.value = 0; s.connect(f).connect(gn).connect(sfx.out); s.start(); rum = { s, f, gn };
    }
    const t = sfx.ctx.currentTime; rum.gn.gain.setTargetAtTime(Math.min(0.5, v * 0.75), t, 0.05); rum.f.frequency.setTargetAtTime(170 + v * 900, t, 0.06);
  }

  const worldGrip = (o, out) => out.set(o.x + o.nx * 0.115, -0.03, o.z + o.nz * 0.115).applyMatrix4(tray.matrix).applyMatrix4(pivot.matrix);
  const down = new THREE.Vector3();

  const view = {
    root,
    state(n, p) {
      const first = !g || !p; const jump = first || Math.abs(n.level - shown) > 1; const was = g; g = n;
      if (shown < 0 || (jump && n.level !== shown)) { trayBusy++; setLevel(n.level); rise(1); props(1); capAll(0); ballS = 1; syncProps(true); }
      else if (n.level !== shown || (was && was.level !== n.level)) swap(n.level);
      else syncProps(false);
      if (first || !was || JSON.stringify(was.layout) !== JSON.stringify(n.layout)) { if (me.on && mine() < 0) release(); setLayout(); }
      if (first || !was || was.phase !== n.phase) { stale = true; if (n.phase === 'over') release(); if (n.phase === 'play' && was && was.phase === 'gather') played = 0; }
      if (stale) buttons();
      const s = `Level ${n.level + 1}/${n.levels} · ${'♥'.repeat(n.hearts)}${'♡'.repeat(Math.max(0, n.maxHearts - n.hearts))} · ${n.gems} ${n.gems === 1 ? 'gem' : 'gems'}`; if (s !== score) { score = s; ctx.hud.score(s); }
    },
    snap(s, full) {
      if (!s || !s.b) return; const now = performance.now(), o = now - s.t;
      if (off == null || full || Math.abs(o - off) > 350) { off = o; buf.length = 0; } else off = o < off ? o : off + (o - off) * 0.02;
      const e = buf.length >= 12 ? buf.shift() : { p: new THREE.Vector3(), q: new THREE.Quaternion() }; if (buf.length && s.t < buf[buf.length - 1].t) return;
      e.t = s.t; e.n = s.n; e.p.set(s.b[0] / 1e4, s.b[1] / 1e4, s.b[2] / 1e4); if (s.q) e.q.set(s.q[0], s.q[1], s.q[2], s.q[3]).normalize(); buf.push(e);
      if (full && s.a) { st.a = s.a[0] / 1000; st.b = s.a[1] / 1000; st.c = s.a[2] / 1000; st.va = st.vb = st.vc = 0; }
      if (s.i) { if (hits >= 0 && s.i[0] !== hits && !full) { const v = s.i[1] / 100; sfx.wood(0.15 + v * 0.9); if (v > 0.35 && me.on) buzz(Math.round(5 + v * 10)); } hits = s.i[0]; }
      latest = s; if (s.o) grips.forEach((x, i) => { x.at = s.o[i] || null; }); else for (const x of grips) x.at = null;
    },
    fx(name, d) {
      if (!lv) return; const at = (o, y) => _v.set(o.x, y, o.z).applyMatrix4(tray.matrixWorld).applyMatrix4(_m.copy(root.parent ? root.parent.matrixWorld : _m.identity()).invert());
      if (name === 'gem' && lv.gems[d.i]) { const i = d.i; sfx.gem(); buzz(12); ctx.confetti && ctx.confetti.burst(at(lv.gems[i], 0.08), ['#ff37ae', '#ffffff'], 12, { speed: 0.4, up: 0.7, size: 0.014 }); tween(420, (k) => { gemS[i] = k < 0.3 ? 1 + k : Math.max(0, 1.3 * (1 - (k - 0.3) / 0.7)); gemUp[i] = k * 0.16; }, { ease: ease.linear, done() { gemS[i] = 0; } }); }
      if (name === 'key' && lv.key) { sfx.gem(); sfx.turn(); buzz([10, 40, 14]); const a = lv.key, b = lv.goal; tween(700, (k) => { keyM.position.set(lerp(a.x, b.x, k), 0.055 + Math.sin(k * Math.PI) * 0.3, lerp(a.z, b.z, k)); }, { ease: ease.inOut, done() { keyM.visible = false; sfx.clack(0.8); tween(460, (k) => { lidK = k; }, { ease: ease.inOut }); } }); ctx.hud.toast('The goal is open'); }
      if (name === 'check') { sfx.place(0.8); sfx.tone(520, 780, 0.12, 0.1, 'triangle', 0.05); buzz(10); ctx.hud.toast('Checkpoint'); }
      if (name === 'gate') { sfx.clack(0.9); sfx.tone(d.open ? 240 : 420, d.open ? 420 : 240, 0.22, 0.14, 'triangle'); if (d.open) buzz(10); }
      if (name === 'go') { sfx.turn(); buzz(10); }
      if (name === 'fall') { sfx.fall(); sfx.noise(0.12, 0.3, 80, 700, 0.12); buzz([24, 50, 24]); ctx.hud.toast(d.hearts > 0 ? `${d.hearts} ${d.hearts === 1 ? 'heart' : 'hearts'} left` : 'No hearts left'); }
      if (name === 'goal') { sfx.place(1); sfx.win(); buzz([12, 40, 12, 40, 24]); ctx.confetti && ctx.confetti.burst(at(lv.goal, 0.12), undefined, 60, { speed: 0.8, up: 1.2 }); }
    },
    update(dt, t) {
      if (!g || !lv) return; const now = performance.now(), my = mine();
      if (me.on) { read(dt); held += dt; } if (g.phase === 'play') played += dt;
      // the tray: worked out here from everybody's hands, mine without any delay
      const flat = g.phase === 'won' || g.phase === 'build' || g.phase === 'over', L = latest;
      for (let i = 0; i < grips.length; i++) { const o = grips[i], own = i === my && me.on; hs[i] = own ? me.h : L && L.h && L.h.length === grips.length ? L.h[i] / 100 : 0; o.sh += (hs[i] - o.sh) * (1 - Math.exp(-(own ? 40 : 14) * dt)); }
      if (solo) { want[0] = 0; const own = my === 0 && me.on; want[1] = own ? me.x : L && L.j ? L.j[0] / 100 : 0; want[2] = own ? me.z : L && L.j ? L.j[1] / 100 : 0; } else { hs.length = grips.length; planeOf(angles, hs, want); }
      if (flat) want[0] = want[1] = want[2] = 0; follow(st, want, dt);
      lean(pivot.quaternion, st.b, st.c); pivot.position.y = PY + M.JOINT + st.a * 0.05; pivot.updateMatrix(); tray.updateMatrix(); joint.position.y = pivot.position.y + 0.02;
      // the ball
      prev.copy(bp); sample(now); ball.position.copy(bp); if (buf.length && buf[buf.length - 1].n !== spawnN) { spawnN = buf[buf.length - 1].n; prev.copy(bp); }
      ball.scale.setScalar(Math.max(0.001, ballS)); ball.visible = ballS > 0.01;
      const v = dt > 0 && g.phase === 'play' && Math.abs(bp.y - K.ball) < 0.004 ? Math.min(1.5, Math.hypot(bp.x - prev.x, bp.z - prev.z) / dt) : 0; rollV += (v - rollV) * (1 - Math.exp(-14 * dt)); rumble(rollV);
      // little things
      const spin = ctx.reduced ? 0.4 : 1.6; for (let i = 0; i < gems.count; i++) { const o = lv.gems[i]; gems.setMatrixAt(i, _m.compose(_v.set(o.x, 0.034 + gemUp[i] + (ctx.reduced ? 0 : Math.sin(t * 2.2 + i) * 0.005), o.z), _q.setFromAxisAngle(UP, t * spin + i), _s.setScalar(Math.max(0.001, gemS[i])))); } gems.instanceMatrix.needsUpdate = true;
      if (keyM.visible) { keyM.rotation.set(0.35, t * spin, 0); }
      cloth.scale.z = 1; cloth.rotation.y = ctx.reduced ? 0 : Math.sin(t * 3.1) * 0.22; cloth.scale.x = 1 + (ctx.reduced ? 0 : Math.sin(t * 5.3) * 0.05);
      lid.visible = lidK < 0.98; lid.position.set(0, lidK * 0.1, 0); lid.rotation.y = lidK * 2; lid.scale.setScalar(1 - lidK * 0.6);
      if (gate && gate.visible) { gateK += ((g.gate ? 1 : 0) - gateK) * (1 - Math.exp(-12 * dt)); if (g.level === shown && walls.position.y > -0.002) gate.position.y = -gateK * (K.wallH + 0.012); const e = L && L.e != null ? L.e / 100 : 1; if (g.gate && e < 0.35) gate.position.y += (0.5 + 0.5 * Math.sin(t * 22)) * 0.014; }   // it stutters before it shuts
      if (pad.visible) { const o = lv.pad, on = Math.hypot(bp.x - o.x, bp.z - o.z) < K.padR; padK += ((on ? 1 : 0) - padK) * (1 - Math.exp(-20 * dt)); pad.position.y = -padK * 0.007; }
      // grips
      const cam = ctx.cam().pos; let links2 = 0;
      for (let i = 0; i < grips.length; i++) {
        const o = grips[i], on = i === my ? me.on : !!g.held[i], call = i === my && !on && (g.phase === 'play' || g.phase === 'gather');
        const size = on ? 1.06 : call && !ctx.reduced ? 1.05 + Math.sin(t * 5) * 0.06 : 1; o.size += (size - o.size) * (1 - Math.exp(-16 * dt));
        const ry = Math.atan2(o.nx, o.nz); handles.setMatrixAt(i, _m.compose(_v.set(o.x, 0, o.z), _q.setFromAxisAngle(UP, ry), _s.setScalar(o.size)));
        worldGrip(o, _u);
        if (solo) {              // a lone player's marker lies over the handle and points downhill
          const l = Math.hypot(st.b, st.c), far = o.nz || 1; _v.set(o.x + 0.24, _u.y + 0.02, o.z + far * 0.1); down.set(-st.b, 0.0001, -st.c).normalize();
          if (l > 0.05) _q.setFromUnitVectors(UP, down); else _q.identity(); marks.setMatrixAt(i, _m.compose(_v, _q, _s.set(0.9, l > 0.05 ? 0.5 + l * 1.1 : 0.22, 0.9)));
        } else {                 // the marker rides the post: a flat puck at rest, an arrow up or down
          const h = clamp(o.sh, -1, 1), a = Math.abs(h); arrow(o, i, h); _v.set(o.rx, M.NOTCH + h * M.RAIL, o.rz); if (h < -0.06) _q.set(1, 0, 0, 0); else _q.identity(); marks.setMatrixAt(i, _m.compose(_v, _q, _s.set(1, on || a > 0.06 ? 0.35 + a * 0.75 : 0.25, 1)));
        }
        // the name sits over the far grips and under the near ones, so it never covers the maze
        const near = (cam.x * o.nx + cam.z * o.nz) / (Math.hypot(cam.x, cam.z) || 1); o.tag = o.tag == null ? near : o.tag + (near - o.tag) * (1 - Math.exp(-5 * dt)); const k = clamp(o.tag * 1.6 + 0.35, -1, 1);
        tags[i].position.set(_u.x + o.nx * 0.05, _u.y + lerp(0.13, -0.13, (k + 1) / 2), _u.z + o.nz * 0.05);
        // a cord from everyone else's grip to their phone (your own would only ever point at your eye)
        const P = i === my ? null : o.at; o.link += ((P && on ? 1 : 0) - o.link) * (1 - Math.exp(-10 * dt)); let len = 0;
        if (P && o.link > 0.02) { down.set(P[0] / 100, P[1] / 100, P[2] / 100).sub(_u); len = down.length(); if (len > 0.1) { down.divideScalar(len); len = Math.min(len * 0.92, 2.6) * o.link; _q.setFromUnitVectors(UP, down); links2++; } else len = 0; }
        links.setMatrixAt(i, _m.compose(_u, _q, _s.set(len ? 1 : 0.0001, Math.max(0.0001, len), len ? 1 : 0.0001)));
      }
      links.visible = links2 > 0; handles.instanceMatrix.needsUpdate = marks.instanceMatrix.needsUpdate = links.instanceMatrix.needsUpdate = true;
      if (banner.visible) banner.position.set(0, PY + 0.62, 0);
      // one short line of help
      const ar = !!ctx.ar; let s = '';
      if (g.phase === 'over' || my < 0) s = my < 0 && g.phase !== 'over' ? (ctx.seat() >= 0 ? 'You join at the next level' : 'Watching') : '';
      else if (g.phase === 'gather') { const w = grips.find((o, i) => !g.once[i] && i !== my); s = !me.on && !g.once[my] ? (solo ? 'Hold the tray to start' : 'Hold your side to start') : w ? `Waiting for ${(ctx.player(w.p) || {}).name || 'a friend'}` : 'Ready'; }
      else if (g.phase === 'play') s = !me.on ? (solo ? 'Hold the tray' : 'Hold your side') : held < 3.5 && played < 12 ? (solo ? (ar ? 'Tilt your phone' : 'Drag to tilt') : ar ? 'Raise or lower your phone' : 'Drag up or down') : played < 9 ? LEVELS[g.level].tip : '';
      else if (g.phase === 'build') s = g.message || '';
      say(s);
    },
    pointer(e) {
      if (e.type === 'down') { const i = mine(); if (i < 0) return false; worldGrip(grips[i], _u); return e.ray.distanceToPoint(_u) < 0.17 ? press('grip') : false; }
      if ((e.type === 'up' || e.type === 'cancel') && me.on && me.from === 'grip') release();
      return false;
    },
    action(id, phase) { if (id !== 'hold') return; if (phase === 'down') press('button'); else if (phase === 'up' && me.from === 'button') release(); },
    /** How far the app should turn the table so my grip is nearest me (stage.setSeatYaw), or null when I hold none. */
    get seatYaw() { const i = mine(); return i < 0 ? null : -angles[i]; },
    get dbg() { return { me, st, grips, buf, lv, off }; },
    dispose() {
      disposed = true; trayBusy++; release(); ctx.hud.actions([]); say('');
      window.removeEventListener('pointerdown', onDown, cap); window.removeEventListener('pointermove', onMove, cap); window.removeEventListener('pointerup', onUp, cap); window.removeEventListener('pointercancel', onUp, cap); window.removeEventListener('blur', release); document.removeEventListener('visibilitychange', onAway);
      if (rum) { try { rum.s.stop(); rum.gn.disconnect(); } catch (e) { /* already gone */ } rum = null; }
      if (skin.map) skin.map.dispose(); [skin, wallMat].forEach((m) => m.dispose());
    },
  };
  return view;
}
