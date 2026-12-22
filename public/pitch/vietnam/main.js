// Vietnam, Activated: souvenir keychains (image targets) that pop into 3D and hand off to the room, in ONE camera
// session. Each keychain is a "charm" module (rider.js, train.js, guide.js; add more to CHARMS below) with the same life:
//   find -> reveal (scan line, cut-out) -> ready (alive on the print) -> grow -> placing -> drop -> play (in the room)
// Several charms can be alive at once; `cur` is the one the buttons talk to. The switcher on the right picks it.
// ONE ENGINE: 8th Wall's distributed engine binary runs image targets and SLAM together (Bobo Hoops / Monkey Quest Hub
// pattern): the handoff is "take the body's world transform off the print and keep animating it in world space".
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ColaCapture } from '/evade/cola-run-lab/assets/capture-core.js';
import { worldHealth } from '/evade/xr/world-health.js';
import { makeRider, buildRider } from './rider.js?v=3';
import { makeTrain } from './train.js?v=3';
import { makeGuide } from './guide.js?v=3';

window.THREE = THREE;                         // XR8.Threejs.pipelineModule() looks for a global THREE

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const BASE = '/pitch/vietnam/';
const LIVE_SITE = /(^|\.)medialife\.ai$/i.test(location.hostname);
const SHOW_DIAG = params.has('diag');
// phones and tablets only: a touchscreen laptop is NOT a phone (the engine refuses it with "No valid session manager")
const PHONE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
const easeInOut = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const easeOutBack = (x) => { x = clamp(x, 0, 1); const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* no haptics */ } };
const store = { get(k, d) { try { const v = localStorage.getItem('vn-' + k); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('vn-' + k, String(v)); } catch (e) { /* none */ } } };
const track = (n, p) => { try { if (window.ARTrack && !params.has('nolog')) ARTrack.event(n, p); } catch (e) { /* none */ } };
const CAM_H = 1.3;

// ---------------------------------------------------------------- sound (made here; the voice lines are files)
const sound = {
  ctx: null, on: store.get('sound', '1') === '1', master: null,
  init() {
    try {
      this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state !== 'running') this.ctx.resume();
      if (!this.master) { this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination); loadVoices(); }
    } catch (e) { /* no audio */ }
  },
  tone(f0, f1, dur, vol = 0.2, type = 'sine', when = 0) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime + when, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, vol, hp, lp, when = 0) {
    if (!this.ctx || !this.on) return;
    const n = Math.floor(this.ctx.sampleRate * dur), b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 1.6);
    const s = this.ctx.createBufferSource(); s.buffer = b; const g = this.ctx.createGain(); g.gain.value = vol;
    const f1 = this.ctx.createBiquadFilter(); f1.type = 'highpass'; f1.frequency.value = hp;
    const f2 = this.ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp;
    s.connect(f1).connect(f2).connect(g).connect(this.master); s.start(this.ctx.currentTime + when);
  },
  scan() { for (let i = 0; i < 6; i++) this.tone(1500 + i * 120, 1500 + i * 120, 0.05, 0.03, 'square', i * 0.11); },
  popout() { this.tone(240, 900, 0.16, 0.12, 'triangle'); this.noise(0.12, 0.08, 1500, 8000); },
  grow() { this.tone(160, 640, 1.1, 0.07, 'sawtooth'); this.noise(1.1, 0.05, 400, 3000); },
  thud() { this.tone(120, 40, 0.35, 0.3, 'sine'); this.noise(0.25, 0.14, 60, 900); },
  bump() { this.tone(140, 60, 0.14, 0.18, 'sine'); this.noise(0.1, 0.08, 80, 1200); },
  whoosh() { this.noise(0.4, 0.09, 500, 3500); },
  beep() { for (const w of [0, 0.16]) { this.tone(620, 610, 0.11, 0.07, 'square', w); this.tone(780, 770, 0.11, 0.05, 'square', w); } },
  rev() { this.tone(70, 210, 0.5, 0.12, 'sawtooth'); this.noise(0.4, 0.05, 200, 1800); },
  pick(n) { const f = 520 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][(n - 1) % 10] / 12); this.tone(f, f, 0.16, 0.1, 'triangle'); this.tone(f * 1.5, f * 1.5, 0.2, 0.06, 'sine', 0.07); },
  horn() { for (const f of [311, 370, 466]) { this.tone(f, f * 0.99, 0.55, 0.05, 'sawtooth'); } },
  train() { this.horn(); this.noise(2.6, 0.12, 50, 420, 0.1); for (let i = 0; i < 9; i++) this.noise(0.06, 0.1, 200, 1600, 0.35 + i * 0.24 + (i % 2 ? 0.08 : 0)); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, f, 0.22, 0.09, 'triangle', i * 0.09)); },
  click() { this.tone(1200, 900, 0.05, 0.05, 'triangle'); },
  shutter() { this.noise(0.05, 0.22, 2000, 9000); this.noise(0.07, 0.16, 1200, 6000, 0.08); },
};
const voices = {};
function loadVoices() { for (const n of ['dithoi', 'tuyetvoi', 'welcome', 'hanoi', 'halong', 'hue', 'danang', 'hoian', 'saigon']) fetch(`${BASE}audio/${n}.mp3`).then((r) => r.arrayBuffer()).then((b) => sound.ctx.decodeAudioData(b)).then((b) => { voices[n] = b; }).catch(() => {}); }
let speaking = null;
function voice(n) { if (!sound.on || !voices[n]) return; try { if (speaking) speaking.stop(); } catch (e) { /* ended */ } const s = speaking = sound.ctx.createBufferSource(); s.buffer = voices[n]; s.connect(sound.master); s.start(); }

// ---------------------------------------------------------------- the charms
let camera, scene, renderer, wh = null;
const clock = { t: 0 }, joy = { x: 0, y: 0, id: null };
const ctx = { THREE, sound, store, track, buzz, clock, joy, voice, camera: () => camera, pop: popWord, score: drawScore, confetti, card };
const CHARMS = [makeRider(ctx), makeTrain(ctx), makeGuide(ctx)];
let cur = CHARMS[0];
for (const c of CHARMS) {
  Object.assign(c, {
    mode: 'find', onPrint: true, A: new THREE.Group(), T: { pr: null, tracked: false, at: 0, gap: 40, p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 },
    pose: { state: 'none', lostAt: 0, snap: true, goneAt: 0 }, rv: { t: -1, popped: false }, placed: { pos: new THREE.Vector3(), yaw: 0 }, everPlaced: false,
    clip: new THREE.Plane(new THREE.Vector3(0, -1, 0), 0),
    grow: { t: -1, p0: new THREE.Vector3(), q0: new THREE.Quaternion(), s0: 1 }, dropA: { t: -1, from: new THREE.Vector3(), q0: new THREE.Quaternion() },
  });
  c.size = clamp(+store.get('size-' + c.id, c.size) || c.size, c.min, c.max);
}

// ---------------------------------------------------------------- loading
const getJson = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(r.status + ' ' + u); return r.json(); });
const loadTex = (u) => new Promise((res, rej) => new THREE.TextureLoader().load(u, res, undefined, rej));
const gl = new GLTFLoader();
const assets = Promise.all([
  gl.loadAsync(BASE + 'models/rider.glb'),
  Promise.all(CHARMS.map((c) => getJson(`${BASE}targets/${c.target}.json`))),
  Promise.all(CHARMS.map((c) => (c.sil ? loadTex(BASE + c.sil) : null))),
  gl.loadAsync(BASE + 'models/girl.glb'), getJson(BASE + 'models/map.json'), loadTex(BASE + 'art/train-window.webp'),
]).then(([rider, targets, sils, girl, map, trainArt]) => ({ rider, targets, sils, girl, map, trainArt }));
const xrReady = new Promise((res) => (window.XR8 ? res() : window.addEventListener('xrloaded', () => res(), { once: true })));
let loaded = false;
Promise.all([assets, xrReady]).then(() => { loaded = true; $('b-start').disabled = false; $('b-start').textContent = 'Start'; $('load').hidden = true; })
  .catch((e) => showError('Couldn\'t load the experience', String((e && e.message) || e)));
setTimeout(() => { if (!window.XR8) showError('The AR engine didn\'t load', 'Check your connection and try again.'); }, 30000);

// ---------------------------------------------------------------- the splash: the scooter riding, live
const hero = { r: null, raf: 0 };
Promise.all([assets, document.fonts ? document.fonts.load('800 27px "Be Vietnam Pro"').catch(() => {}) : 0]).then(([{ rider }]) => {
  if ($('splash').hidden) return;
  try {
    const cv = $('hero3d'), r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.toneMapping = THREE.NeutralToneMapping;
    const sc = new THREE.Scene(); light(sc, r);
    const cam = new THREE.PerspectiveCamera(28, 1, 0.01, 20), R = buildRider(rider.scene.clone(true)), g = new THREE.Group(); g.add(R.root); sc.add(g);
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.5, 40), new THREE.MeshBasicMaterial({ color: 0x0a2f2c, transparent: true, opacity: 0.35 })); sh.rotation.x = -Math.PI / 2; sh.scale.set(1.1, 0.34, 1); sh.position.y = 0.002; g.add(sh);
    const fit = () => {
      const w = cv.clientWidth || 300, h = cv.clientHeight || 300; r.setSize(w, h, false); cam.aspect = w / h; const tan = Math.tan(THREE.MathUtils.degToRad(14));
      const d = Math.max(1.42 / (2 * tan * cam.aspect), 1.62 / (2 * tan)); cam.position.set(0, 0.86, d); cam.lookAt(0, 0.66, 0); cam.updateProjectionMatrix();
    };
    fit(); addEventListener('resize', fit); const t0 = performance.now(); let pt = 0;
    const loop = () => {
      const t = (performance.now() - t0) / 1000, dt = Math.min(t - pt, 0.05); pt = t; const c = (t % 5) / 1.5, wl = c < 1 ? Math.sin(c * Math.PI) * 0.45 : 0;
      R.wave(REDUCED ? 0 : t, 1); if (!REDUCED) { R.spin(dt * 9); R.pivot.rotation.z = wl; R.bike.position.y = Math.sin(t * 30) * 0.003; }
      g.rotation.y = REDUCED ? -0.3 : -0.32 + Math.sin(t * 0.7) * 0.3; r.render(sc, cam); hero.raf = requestAnimationFrame(loop);
    };
    loop(); hero.r = r; setTimeout(() => { cv.classList.add('on'); $('hero-flat').classList.add('off'); }, 60);
  } catch (e) { console.warn('hero', e); }
}).catch(() => {});
function stopHero() {
  cancelAnimationFrame(hero.raf); if (!hero.r) return;
  $('hero-flat').classList.remove('off'); $('hero3d').classList.remove('on');
  try { hero.r.dispose(); hero.r.forceContextLoss(); } catch (e) { /* gone */ } hero.r = null;
}
function light(sc, r) {
  const pm = new THREE.PMREMGenerator(r); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = 0.65;
  sc.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 0.95)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(1.5, 4, 3); sc.add(sun);
}

// ---------------------------------------------------------------- scene
const reticle = new THREE.Group();
const shadowG = new THREE.CircleGeometry(1, 40), dust = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffcd00, transparent: true, opacity: 0, depthWrite: false }));
let confettiM = null; const conf = [];
const _m3 = new THREE.Matrix3(), _pl = new THREE.Plane(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m4 = new THREE.Matrix4(), _c = new THREE.Color();
function scanCut(c, k) { _pl.normal.set(0, -1, 0); _pl.constant = (k - 0.5) * c.h + (k >= 1 ? 1 : 0); c.clip.copy(_pl).applyMatrix4(c.A.matrixWorld, _m3.getNormalMatrix(c.A.matrixWorld)); }
function buildScene(xr, data) {
  ({ scene, camera, renderer } = xr);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping; renderer.localClippingEnabled = true;
  light(scene, renderer);
  camera.position.set(0, CAM_H, 0); camera.quaternion.identity();
  XR8.XrController.updateCameraProjectionMatrix({ origin: camera.position, facing: camera.quaternion });
  const q = new THREE.PlaneGeometry(1, 1);
  CHARMS.forEach((c, i) => {
    const map = data.sils[i], mk = (col, s, z, ro) => { const m = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ map, color: col, transparent: true, alphaTest: 0.5, depthWrite: false, clippingPlanes: [c.clip], toneMapped: false })); m.scale.set(c.w * s, c.h * s, 1); m.position.z = z; m.renderOrder = ro; c.A.add(m); return m; };
    if (map) { c.rimM = mk(0xffcd00, 1.055, 0.0002, 2); c.silM = mk(0x0f4a43, 1, 0.0004, 3); }
    c.bar = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ color: 0xffcd00, transparent: true, depthWrite: false, toneMapped: false })); c.bar.scale.set(c.w * 1.3, c.h * 0.02, 1); c.bar.position.z = 0.0008; c.bar.renderOrder = 4; c.A.add(c.bar);
    c.build(data, scene); c.A.add(c.body); c.A.visible = false; scene.add(c.A);
    c.shadow = new THREE.Mesh(shadowG, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false })); c.shadow.rotation.set(-Math.PI / 2, 0, 0, 'YXZ'); c.shadow.renderOrder = 1; c.shadow.visible = false; scene.add(c.shadow);
  });
  const ringM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false });
  for (const g of [new THREE.RingGeometry(0.88, 1, 56), new THREE.CircleGeometry(0.06, 24)]) { const m = new THREE.Mesh(g, ringM); m.rotation.x = -Math.PI / 2; m.renderOrder = 2; reticle.add(m); }
  dust.rotation.x = -Math.PI / 2; scene.add(reticle, dust);
  confettiM = new THREE.InstancedMesh(q, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), 70); confettiM.frustumCulled = false;
  for (let i = 0; i < 70; i++) { confettiM.setColorAt(i, _c.set(['#da251d', '#ffcd00', '#ffffff', '#1f9bb5'][i % 4])); conf.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: 0 }); }
  scene.add(confettiM); warm();
}
// compile and upload everything now: a shader compile or texture upload mid-session stalls the engine and slips the map
function warm() {
  const vis = []; CHARMS.forEach((c) => { c.A.visible = true; c.warm(true); vis.push(c); });
  try { renderer.compile(scene, camera); } catch (e) { /* older three */ }
  scene.traverse((o) => { const m = o.material; if (m) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (m[k]) renderer.initTexture(m[k]); });
  vis.forEach((c) => { c.A.visible = false; c.warm(false); }); reticle.visible = dust.visible = confettiM.visible = false;
}
let confT = -1, confS = 1;
function confetti(at, S) { confT = 0; confS = Math.max(S, 0.3); confettiM.visible = true; conf.forEach((c, i) => { const a = i * 2.4, r = 0.4 + (i % 7) / 9; c.p.copy(at).y += confS * 0.6; c.v.set(Math.cos(a) * r, 2.1 + (i % 5) * 0.28, Math.sin(a) * r).multiplyScalar(confS); c.r = i; }); }
function tickConfetti(dt) {
  if (confT < 0) return; confT += dt; if (confT > 3) { confT = -1; confettiM.visible = false; return; }
  conf.forEach((c, i) => { c.v.y -= 3.2 * confS * dt; c.v.multiplyScalar(1 - dt * 0.9); c.p.addScaledVector(c.v, dt); if (c.p.y < 0.004) { c.p.y = 0.004; c.v.set(0, 0, 0); } const s = confS * 0.055 * clamp((3 - confT) / 0.5, 0, 1); _q.setFromEuler(_e.set(confT * 5 + c.r, c.r, confT * 3 * (i % 3))); confettiM.setMatrixAt(i, _m4.compose(c.p, _q, _w.set(s, s * 1.5, s))); });
  confettiM.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------- tracking (image targets)
function onTarget(d) {
  const c = CHARMS.find((x) => x.target === d.name); if (!c) return; const T = c.T;
  const upp = d.scale * (d.scaledHeight || 1) / T.pr.height;          // world units per target pixel
  T.q.set(d.rotation.x, d.rotation.y, d.rotation.z, d.rotation.w); T.p.set(d.position.x, d.position.y, d.position.z);
  T.s = T.pr.height * upp / c.frameH;                                  // world units per metre of the keychain
  const now = performance.now(); if (!T.tracked) diag.found++; else T.gap += (clamp(now - T.at, 8, 400) - T.gap) * 0.2;
  T.tracked = true; T.at = now;
}
function onLost(d) { const c = CHARMS.find((x) => x.target === d.name); if (c && c.T.tracked) { c.T.tracked = false; diag.lost++; } }
function updatePose(c, now) {
  const { T, pose, A } = c;
  if (T.tracked && now - T.at > clamp(T.gap * 3, 120, 300)) T.tracked = false;   // the engine went quiet
  let st;
  if (T.tracked) {
    st = 'track'; pose.lostAt = now; const s = T.s;
    const aP = pose.snap ? 1 : clamp(A.position.distanceTo(T.p) / s / 0.0015, 0.5, 1), aR = pose.snap ? 1 : clamp(A.quaternion.angleTo(T.q) / 0.03, 0.5, 1);
    A.position.lerp(T.p, aP); A.quaternion.slerp(T.q, aR); A.scale.setScalar(pose.snap ? s : lerp(A.scale.x, s, 0.6)); pose.snap = false; A.updateMatrixWorld(true);
  } else st = pose.state !== 'none' && now - pose.lostAt < 150 ? 'hold' : 'none';   // a blink only: nothing shows unless tracked now
  if (st === 'none') { if (pose.state !== 'none') { pose.goneAt = now; c.quiet(); } pose.snap = true; }
  const fresh = st !== 'none' && pose.state === 'none'; pose.state = st; A.visible = st !== 'none';
  if (fresh) {
    if (c !== cur && cur.onPrint && !cur.T.tracked) select(c);
    if (c.mode === 'find' || (c.mode === 'ready' && now - pose.goneAt > 2500)) {
      if (!diag.firstFoundS) diag.firstFoundS = +((now - camStartAt) / 1000).toFixed(1);
      track('vn_found', { id: c.id }); setMode(c, 'reveal'); c.rv.t = 0; c.rv.popped = false; sound.scan(); buzz([10, 40, 18]);
    }
  }
}

// ---------------------------------------------------------------- the flow
function setMode(c, m) { c.mode = m; diag.steps.push([c.id + ':' + m, Math.round(performance.now())]); if (diag.steps.length > 60) diag.steps.shift(); syncUi(); }
function select(c) { if (c === cur) return; if (cur.mode === 'grow' || cur.mode === 'placing') backToPrint(); cur.quiet(); if (cur.away) cur.away(); joyEnd(); keys.clear(); cur = c; tipUntil = 0; findSince = performance.now(); syncUi(); drawScore(); }
const SCAN_S = 0.9, SHIVER_S = 0.4, POP_S = 0.95;
function lie(c, wig, lift, zk, spin = 0, tilt = 0) { c.body.position.copy(c.base); c.body.position.z = lift; c.body.rotation.set(tilt, spin, c.tilt * (1 - clamp(lift / c.pop, 0, 1)) + wig); c.body.scale.set(c.unit, c.unit, c.unit * zk); }
function tickPrint(c, dt) {
  if (!c.onPrint || (c.mode !== 'reveal' && c.mode !== 'ready') || !c.A.visible) { if (c.onPrint && c.mode === 'find') c.body.visible = false; return; }
  const t = clock.t;
  if (c.stage) {                                  // keychains with their own reveal (a window, a rising map)
    if (c.mode === 'reveal') { c.rv.t += dt; if (c.rv.t >= c.revealS) { c.readyAt = t; setMode(c, 'ready'); } }
    const u = c.mode === 'reveal' ? c.rv.t : 99, k = clamp(u / SCAN_S, 0, 1); scanCut(c, k); c.bar.visible = k < 1; c.bar.position.y = (k - 0.5) * c.h; c.stage(u, t, dt, c.mode === 'ready');
  } else if (c.mode === 'reveal') {
    c.rv.t += dt; const u = c.rv.t, k = clamp(u / SCAN_S, 0, 1); scanCut(c, k);
    c.bar.visible = k < 1; c.bar.position.y = (k - 0.5) * c.h; c.body.visible = u > SCAN_S; const tz = c.flatZ;
    if (u <= SCAN_S) { /* scanning */ } else if (u < SCAN_S + SHIVER_S) { const w = (u - SCAN_S) / SHIVER_S; lie(c, Math.sin(u * 42) * 0.05 * w, 0.0012, tz); c.print(0, t, dt, false); } else {
      if (!c.rv.popped) { c.rv.popped = true; sound.popout(); buzz(20); }
      const k2 = clamp((u - SCAN_S - SHIVER_S) / POP_S, 0, 1);         // a hop: fills out, comes forward, one turn, settles in front
      lie(c, 0, 0.0012 + c.pop * easeOutBack(k2) + Math.sin(k2 * Math.PI) * 0.018, lerp(tz, 1, easeOut(k2 * 1.6)), REDUCED ? 0 : easeInOut(k2) * Math.PI * 2, -0.1 * easeOut(k2)); c.print(k2, t, dt, false);
      if (k2 >= 1) { c.revealed = true; setMode(c, 'ready'); }
    }
  } else { scanCut(c, 1); c.body.visible = true; c.bar.visible = false; lie(c, 0, c.pop + Math.sin(t * 2.2) * 0.001, 1, Math.sin(t * 0.9) * 0.35, -0.1); c.print(1, t, dt, true); }
  if (c.rimM) c.rimM.material.color.setHex(0xffcd00).lerp(_c.set(0xb07a00), 0.5 + 0.5 * Math.sin(t * 4));
}

// off the print and into the room; without a keychain he starts half a metre in front of the camera
function launch(c, free = false) {
  if (!free && (c.mode !== 'ready' || !c.A.visible)) return;
  sound.click(); sound.grow(); buzz(15); const cam = camera.position, b = c.body, g = c.grow;
  if (free) { c.A.remove(b); scene.add(b); camera.getWorldDirection(_v); b.position.copy(cam).addScaledVector(_v, 0.5); b.quaternion.copy(camera.quaternion); b.scale.setScalar(0.06); g.p0.copy(b.position); g.q0.copy(b.quaternion); g.s0 = 0.06; }
  else { scene.attach(b); const d0 = b.position.distanceTo(cam), k = 0.3 / Math.max(d0, 1e-3); g.p0.copy(cam).addScaledVector(_v.copy(b.position).sub(cam), k); g.q0.copy(b.quaternion); g.s0 = b.scale.y * k; b.position.copy(g.p0); b.scale.setScalar(g.s0); }
  c.onPrint = false; b.visible = true; g.t = 0; setMode(c, 'grow'); track('vn_launch', { id: c.id, free });
}
const hv = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
function hoverPose(c) {
  if (reticle.visible) { hv.p.copy(reticle.position); hv.p.y += c.size * (0.09 + 0.03 * Math.sin(clock.t * 3)); }
  else { camera.getWorldDirection(_v); hv.p.copy(camera.position).addScaledVector(_v, 0.9 + c.size); hv.p.y -= 0.15 + c.size * 0.4; }
  hv.yaw = Math.atan2(camera.position.x - hv.p.x, camera.position.z - hv.p.z) + c.yawOff; hv.q.setFromEuler(_e.set(0, hv.yaw, 0));
}
const GROW_S = 1.3, DROP_S = 0.4;
let settleFrom = 0;
const steady = () => !wh || wh.settled() || performance.now() - settleFrom > 6000;
function tickRoom(c, dt) {
  const b = c.body, t = clock.t; c.shadow.visible = false;
  if (c.onPrint) return;
  if (c.mode === 'grow') {
    c.grow.t += dt; const k = clamp(c.grow.t / GROW_S, 0, 1); hoverPose(c); c.hold(t, dt);
    b.position.lerpVectors(c.grow.p0, hv.p, easeInOut(k)); b.position.y += Math.sin(k * Math.PI) * 0.2; b.quaternion.slerpQuaternions(c.grow.q0, hv.q, easeInOut(k)); if (!REDUCED) b.rotateY((1 - easeOut(k)) * Math.PI * 2); b.scale.setScalar(lerp(c.grow.s0, c.size, easeOutBack(k)));
    if (k >= 1) { settleFrom = performance.now(); setMode(c, 'placing'); }
  } else if (c.mode === 'placing') { hoverPose(c); c.hold(t, dt); const a = 1 - Math.exp(-9 * dt); b.position.lerp(hv.p, a); b.quaternion.slerp(hv.q, a); b.scale.setScalar(lerp(b.scale.x, c.size, a)); syncUi(); }
  else if (c.mode === 'drop') {
    const D = c.dropA; D.t += dt; _q.setFromEuler(_e.set(0, c.placed.yaw, 0)); const k = Math.min(D.t / DROP_S, 1);
    b.position.lerpVectors(D.from, c.placed.pos, k * k); b.quaternion.slerpQuaternions(D.q0, _q, easeOut(k)); b.scale.setScalar(c.size);
    if (k >= 1) { sound.thud(); buzz([30, 30, 20]); dust.visible = true; dust.position.copy(c.placed.pos).y = 0.003; dust.userData = { t: 0, s: c.size * c.foot }; b.rotation.set(0, c.placed.yaw, 0); const first = !c.everPlaced; c.everPlaced = true; c.land(c.placed, first); setMode(c, 'play'); drawScore(); if (first) { tip(c.tipText); } }
  } else if (c.mode === 'play') c.play(dt, t);
  const s = c.shadow, h = Math.max(b.position.y, 0), on = c.mode === 'play' || c.mode === 'drop' || (reticle.visible && c.mode !== 'grow');
  s.visible = on && !!c.shadowR; if (s.visible) { _e.setFromQuaternion(b.quaternion, 'YXZ'); s.position.set(b.position.x, 0.0015, b.position.z); s.rotation.y = _e.y; const f = c.size * (1 - 0.35 * clamp(h / c.size, 0, 1)); s.scale.set(c.shadowR[0] * f, c.shadowR[1] * f, 1); s.material.opacity = 0.32 * clamp(1 - h / (c.size * 1.5), 0.2, 1); }
  if (c.fx) c.fx(dt);
}
// the floor: a ray from just below the middle of the screen to the plane y = 0 (8th Wall's world-effects approach)
const ray = new THREE.Raycaster(), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
let testFloor = false;
function tickFloor(dt) {
  if (cur.mode !== 'grow' && cur.mode !== 'placing') { reticle.visible = false; return; }
  const R = cur.size * cur.foot * 1.15; if (testFloor) { reticle.visible = true; reticle.scale.setScalar(R); return; }
  ray.setFromCamera(ndc.set(0, -0.15), camera); let ok = false;
  if (ray.ray.intersectPlane(floorPlane, hit)) { const d = hit.distanceTo(camera.position); ok = d > 0.4 && d < 7; }
  if (ok) { if (!reticle.visible) reticle.position.copy(hit); else reticle.position.lerp(hit, 1 - Math.exp(-16 * dt)); reticle.position.y = 0.002; reticle.scale.setScalar(R); }
  reticle.visible = ok;
}
function placeIt() {
  const c = cur; if (!reticle.visible || c.mode !== 'placing' || !steady()) return;
  sound.click(); store.set('size-' + c.id, c.size.toFixed(2)); c.placed.pos.copy(reticle.position).y = 0; hoverPose(c); c.placed.yaw = hv.yaw;
  c.dropA.from.copy(c.body.position); c.dropA.q0.copy(c.body.quaternion); c.dropA.t = 0; setMode(c, 'drop'); track('vn_place', { id: c.id, cm: Math.round(c.size * 100) });
}
function toPlacing() { if (cur.onPrint) return; joyEnd(); sound.click(); settleFrom = performance.now() - 5000; setMode(cur, 'placing'); }   // keeps score, bowls and size
function backToPrint() {
  const c = cur; c.leave(); scene.remove(c.body); c.A.add(c.body); c.onPrint = true; c.body.visible = false; c.shadow.visible = false; c.pose.state = 'none'; c.pose.snap = true; c.everPlaced = false; if (c.reset) c.reset(); findSince = performance.now(); setMode(c, 'find');
}
function tapAt(x, y) {
  if (cur.mode !== 'play' && cur.mode !== 'ready') return; ray.setFromCamera(ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
  for (const c of [cur, ...CHARMS.filter((o) => o !== cur)]) { if (!c.body.visible || (c.onPrint && !c.A.visible)) continue; const h = ray.intersectObjects(c.meshes, false)[0]; if (h) { c.tap(h); return; } }
}

// ---------------------------------------------------------------- the buttons
$('b-action').onclick = () => { sound.init(); if (cur.mode === 'ready') launch(cur); else if (cur.mode === 'placing') placeIt(); else if (cur.mode === 'play' && cur.send) cur.send(); else if (cur.mode === 'find') launch(cur, true); };
$('b-move').onclick = toPlacing;
$('b-horn').onclick = () => { sound.init(); if (cur.horn) cur.horn(); };
$('b-boost').addEventListener('pointerdown', (e) => { e.preventDefault(); sound.init(); if (cur.boost && cur.mode === 'play') cur.boost(); });
$('b-boost').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (cur.boost) cur.boost(); } });
$('b-again').onclick = () => { sound.click(); cur.reset(); };
let findSince = 0, tipUntil = 0, tipText = '';
function tip(t, ms = 4500) { tipText = t; tipUntil = performance.now() + ms; }
$('sizes').addEventListener('click', (e) => { const i = e.target.dataset && e.target.dataset.i; if (i == null) return; sound.click(); cur.size = cur.sizes[i][1]; syncUi(); });
function setSizes() { $('sizes').innerHTML = cur.sizes.map(([n], i) => `<button type="button" data-i="${i}">${n}</button>`).join(''); $('sizes').dataset.id = cur.id; }
function show(id, on) { const el = $(id); if (el.hidden === on) el.hidden = !on; }
function text(id, s) { const el = $(id); if (el.textContent !== s) el.textContent = s; }
function syncUi() {
  const c = cur, m = c.mode, now = performance.now(), hud = $('hud'); hud.dataset.mode = m; hud.dataset.id = c.id;
  const driving = c.drives && m === 'play'; hud.classList.toggle('driving', !!driving);
  show('b-move', !c.onPrint && (m === 'play' || m === 'drop')); show('stick', driving); show('b-boost', driving); show('b-horn', driving); show('sizes', m === 'placing'); show('size', m === 'placing');
  if (!driving && joy.id != null) joyEnd();
  const lonely = m === 'find' && camStartAt && now - findSince > 7000;
  let act = '', off = false;
  if (m === 'ready' && c.A.visible) act = c.action; else if (m === 'placing') { act = 'Place it'; off = !reticle.visible || !steady(); } else if (lonely) act = c.free; else if (m === 'play' && c.playAction) act = c.playAction;
  show('b-action', !!act); if (act) { text('b-action', act); $('b-action').disabled = off; $('b-action').classList.toggle('quiet', m === 'find' || m === 'play'); }
  if (m === 'placing') { if ($('sizes').dataset.id !== c.id) setSizes(); [...$('sizes').children].forEach((b, i) => b.setAttribute('aria-pressed', String(Math.abs(c.sizes[i][1] - c.size) < 0.01))); text('size', `${c.size >= 1 ? c.size.toFixed(1) + ' m' : Math.round(c.size * 100) + ' cm'} long · pinch to resize`); }
  let h = ''; const slip = !c.onPrint && limitedSince && now - limitedSince > 1500;
  if (slip) h = 'Move your phone slowly'; else if (m === 'find') h = camStartAt ? c.find : ''; else if (m === 'ready' && !c.A.visible) h = c.again; else if (m === 'placing') h = !reticle.visible ? 'Point at the floor' : steady() ? '' : 'Hold still a moment'; else if (now < tipUntil) h = tipText;
  hint(h);
  CHARMS.forEach((o, i) => { const b = $('switch').children[i]; if (!b) return; b.setAttribute('aria-pressed', String(o === c)); b.classList.toggle('live', !o.onPrint); b.classList.toggle('found', o !== c && o.onPrint && o.A.visible); });
}
// the keychain switcher: pick what the buttons control. Everything you have placed stays where it is
CHARMS.forEach((c) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', c.name); b.innerHTML = `<img src="${BASE}${c.thumb}" alt="">`; b.onclick = () => { sound.init(); sound.click(); select(c); track('vn_switch', { id: c.id }); }; $('switch').appendChild(b); });
// what the guide says about a place
function card(o) { show('card', !!o); if (o) { text('card-t', o.title); text('card-b', o.body); text('card-n', `${o.n} of ${o.of} stamps`); } }
$('card-x').onclick = () => { sound.click(); card(null); };
function drawScore() {
  const s = cur.score && cur.mode === 'play' ? cur.score() : null; show('score', !!s && !s.done); show('result', !!s && s.done);
  if (s) { text('score-t', s.text); if (s.done) { text('res-time', s.time); text('res-best', s.best ? `Best ${s.best}` : ''); } }
}

// the stick: floats a little so a thumb never has to find it exactly
const stick = $('stick'), knob = $('knob');
function joyMove(e) { const r = stick.getBoundingClientRect(), R = r.width * 0.36; let x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2); const d = Math.hypot(x, y); if (d > R) { x *= R / d; y *= R / d; } joy.x = x / R; joy.y = -y / R; knob.style.transform = `translate(${x}px,${y}px)`; }
function joyEnd() { joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; stick.classList.remove('on'); }
stick.addEventListener('pointerdown', (e) => { sound.init(); joy.id = e.pointerId; try { stick.setPointerCapture(e.pointerId); } catch (err) { /* old Safari */ } stick.classList.add('on'); tipUntil = 0; joyMove(e); });
stick.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) joyMove(e); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(n, (e) => { if (e.pointerId === joy.id) joyEnd(); });
// arrow keys and WASD do the same (tablets with keyboards, desktop tests)
const keys = new Set(), KEY = { ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const keyJoy = () => { let x = 0, y = 0; keys.forEach((k) => { x += KEY[k][0]; y += KEY[k][1]; }); const d = Math.hypot(x, y) || 1; joy.x = x / d; joy.y = y / d; };
addEventListener('keydown', (e) => { if (cur.mode === 'play' && KEY[e.code] && !e.target.closest('.sheet-wrap,#opts')) { e.preventDefault(); keys.add(e.code); keyJoy(); } });
addEventListener('keyup', (e) => { if (keys.delete(e.code)) keyJoy(); });

// where did he go? an arrow at the edge of the screen
const arrow = $('arrow');
function tickArrow() {
  const c = cur; let on = false;
  if (c.mode === 'play' && c.drives) {
    _v.copy(c.body.position); _v.y += c.size * 0.45; _w.copy(_v).applyMatrix4(camera.matrixWorldInverse); const behind = _w.z > 0; _v.project(camera); let x = _v.x, y = _v.y; if (behind) { x = -x; y = -Math.abs(y) - 1; }
    if (behind || Math.abs(x) > 1.05 || Math.abs(y) > 1.05) { on = true; const a = Math.atan2(y * innerHeight, x * innerWidth), hw = innerWidth / 2 - 40, hh = innerHeight / 2 - 210, k = Math.min(hw / Math.max(Math.abs(Math.cos(a)), 1e-3), hh / Math.max(Math.abs(Math.sin(a)), 1e-3)); arrow.style.transform = `translate(-50%,-50%) translate(${Math.cos(a) * k}px,${-Math.sin(a) * k}px) rotate(${-a}rad)`; }
  }
  if (arrow.hidden === on) arrow.hidden = !on;
}

// the canvas: taps, pinch to size
const cv = $('cam'), pinch = { pts: new Map(), d0: 0, h0: 1 };
const pinchDist = () => { const p = [...pinch.pts.values()]; return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); };
cv.addEventListener('pointerdown', (e) => { sound.init(); if (e.isPrimary) pinch.pts.clear(); pinch.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pinch.pts.size === 2) { pinch.d0 = pinchDist(); pinch.h0 = cur.size; } else if (pinch.pts.size === 1) tapAt(e.clientX, e.clientY); });
cv.addEventListener('pointermove', (e) => { if (!pinch.pts.has(e.pointerId)) return; pinch.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (cur.mode === 'placing' && pinch.pts.size === 2 && pinch.d0 > 0) cur.size = clamp(pinch.h0 * pinchDist() / pinch.d0, cur.min, cur.max); });
const up = (e) => { pinch.pts.delete(e.pointerId); if (pinch.pts.size < 2) pinch.d0 = 0; };
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(n, up);
cv.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------------------------------------------------------------- frame
let lastTrack = '', limitedSince = 0, started = false;
function tick(dt) {
  const now = performance.now(); clock.t += dt; diag.fpsN++; camera.updateMatrixWorld();
  if (lastTrack === 'LIMITED') { if (!limitedSince) limitedSince = now; } else limitedSince = 0;
  for (const c of CHARMS) { if (c.onPrint) updatePose(c, now); else c.A.visible = false; tickPrint(c, dt); }
  tickFloor(dt); for (const c of CHARMS) tickRoom(c, dt);
  if (dust.visible) { const u = dust.userData; u.t += dt; const k = u.t / 0.6; dust.scale.setScalar(u.s * (1.1 + 1.4 * easeOut(k))); dust.material.opacity = 0.8 * (1 - k); if (k >= 1) dust.visible = false; }
  tickConfetti(dt); tickArrow(); syncUi(); if (SHOW_DIAG && now - (diag.drawAt || 0) > 500) drawDiag(now);
}
function hint(s) { text('hint', s || ''); }
let popN = 0;
function popWord(s, at) {
  if (popN > 5) return; _w.copy(at).project(camera); if (_w.z > 1) return; const el = document.createElement('div'); el.className = 'pop-word'; el.textContent = s;
  el.style.left = clamp((_w.x + 1) / 2 * innerWidth, 70, innerWidth - 70) + 'px'; el.style.top = clamp((1 - _w.y) / 2 * innerHeight - 30, 130, innerHeight - 260) + 'px'; popN++; $('pops').appendChild(el); setTimeout(() => { el.remove(); popN--; }, 1100);
}

// ---------------------------------------------------------------- options
const optsEl = $('opts');
function openOpts() { $('o-back').hidden = cur.onPrint; optsEl.hidden = false; $('b-opts').setAttribute('aria-expanded', 'true'); optsEl.querySelector('.x').focus(); joyEnd(); }
function closeOpts() { optsEl.hidden = true; $('b-opts').setAttribute('aria-expanded', 'false'); $('b-opts').focus(); }
$('b-opts').onclick = openOpts; optsEl.querySelectorAll('[data-close]').forEach((b) => (b.onclick = closeOpts));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !optsEl.hidden) closeOpts(); });
const soundBtn = $('o-sound'); soundBtn.setAttribute('aria-checked', String(sound.on));
soundBtn.onclick = () => { sound.on = !sound.on; store.set('sound', sound.on ? '1' : '0'); soundBtn.setAttribute('aria-checked', String(sound.on)); sound.click(); };
$('o-back').onclick = () => { closeOpts(); backToPrint(); };
$('o-how').onclick = () => { closeOpts(); $('how').hidden = false; $('b-go').focus(); };
$('b-go').onclick = () => { $('how').hidden = true; };
function showError(title, body) { text('err-title', title); text('err-body', body); $('error').hidden = false; diag.errors.push(`${title}: ${body}`.slice(0, 200)); }
$('err-retry').onclick = () => location.reload();

// ---------------------------------------------------------------- photo and video (the Cola Run recorder)
const LOGO = { ml: new Image(), act: new Image() }; LOGO.act.src = '/activated-merch/media/ar/activated-by.webp';
function drawWatermark(c, Wd, Hd) {
  const u = Math.min(Wd, Hd) / 720, pad = 24 * u; c.save(); c.textBaseline = 'top'; c.font = `900 ${40 * u}px "Be Vietnam Pro",sans-serif`; const w = c.measureText('Việt Nam').width;
  c.fillStyle = '#da251d'; c.beginPath(); c.roundRect(pad, pad, w + 40 * u, 66 * u, 16 * u); c.fill(); c.fillStyle = '#ffcd00'; c.fillText('Việt Nam', pad + 20 * u, pad + 13 * u); c.restore();
  if (LOGO.act.complete && LOGO.act.naturalWidth) { const h = 50 * u, W = h * LOGO.act.naturalWidth / LOGO.act.naturalHeight; c.drawImage(LOGO.act, Wd - pad - W, Hd - pad - h, W, h); }
}
let capture = null, recFrom = 0, shots = 0;
try {
  capture = new ColaCapture({
    canvas: cv, host: document.body, endpoint: location.origin, globeUrl: '', source: 'vietnam-keychains', audioContext: null,
    connectAudio: (dest) => { const m = sound.master; if (!m) return () => {}; m.connect(dest); return () => { try { m.disconnect(dest); } catch (e) { /* gone */ } }; },
    beforeRecord: () => wh && wh.boost(), overlay: (c, Wd, Hd) => drawWatermark(c, Wd, Hd),
    on: (name) => { if (name === 'recordStart') { buzz(25); recUi(true); track('vn_video', { id: cur.id }); } if (name === 'recordStop' || name === 'error') recUi(false); },
  });
  Object.assign(capture.settings, { corner: 'topRight', offsetX: -5, offsetY: -6, accent: '#da251d', maxSeconds: 30, sendEnabled: false, quality: 'hd', hintText: 'Film your keychain', keepTitle: 'Keep your clip?', clipTitle: 'Vietnam keychain clip', filePrefix: 'vietnam-keychain', backLabel: 'Back to the camera' });
  capture.apply(); capture.setVisible(false);
} catch (e) { console.warn('recorder', e); capture = null; }
function recUi(on) { $('b-shutter').classList.toggle('rec', on); $('rec-time').hidden = !on; $('b-shutter').setAttribute('aria-label', on ? 'Stop recording' : 'Take a photo. Press and hold to film'); recFrom = on ? performance.now() : 0; if (!on) $('rec-prog').style.strokeDashoffset = '207'; }
function recTick() { if (!recFrom) return; const sec = (performance.now() - recFrom) / 1000, max = (capture && capture.settings.maxSeconds) || 30; $('rec-prog').style.strokeDashoffset = String(207 * (1 - Math.min(sec / max, 1))); text('rec-time', `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`); }
async function takePhoto() {
  try {
    sound.init(); sound.shutter(); buzz(20); const fl = $('flashw'); fl.classList.add('on'); setTimeout(() => fl.classList.remove('on'), 60);
    const b64 = await XR8.CanvasScreenshot.takeScreenshot(), img = new Image(); img.src = 'data:image/jpeg;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext('2d'); g.drawImage(img, 0, 0); drawWatermark(g, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.93)), file = new File([blob], `vietnam-keychain-${++shots}.jpg`, { type: 'image/jpeg' }), url = URL.createObjectURL(blob);
    $('shot-img').src = url; $('shot-save').href = url; $('shot-save').download = file.name; const can = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    $('shot-share').hidden = !can; $('shot-share').onclick = () => navigator.share({ files: [file], title: 'Vietnam, Activated' }).catch(() => {}); $('shot').hidden = false; joyEnd(); diag.photos++; track('vn_photo', { id: cur.id });
  } catch (e) { diag.errors.push('photo: ' + e); console.error(e); }
}
const sh = $('b-shutter'); let holding = false, holdT = 0;
sh.addEventListener('contextmenu', (e) => e.preventDefault());
sh.addEventListener('pointerdown', (e) => { if (e.button > 0) return; if (capture && capture.status === 'recording') { holding = false; return; } holding = true; try { sh.setPointerCapture(e.pointerId); } catch (err) { /* old Safari */ } clearTimeout(holdT); holdT = setTimeout(() => { if (holding && capture) capture.start(); }, 320); });
// Once a clip is running it keeps going hands-free (you need your thumb to ride): tap the button again to stop.
sh.addEventListener('pointerup', () => { clearTimeout(holdT); if (capture && capture.status === 'recording') { if (holding && cur.drives && cur.mode === 'play') { holding = false; tip('Tap the button to stop'); return; } holding = false; capture.stop(); return; } if (!holding) return; holding = false; takePhoto(); });
sh.addEventListener('pointercancel', () => { holding = false; clearTimeout(holdT); if (capture && capture.status === 'recording') capture.stop(); });
sh.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (capture && capture.status === 'recording') capture.stop(); else takePhoto(); } });
$('shot-close').onclick = () => { $('shot').hidden = true; };

// ---------------------------------------------------------------- 8th Wall pipeline
let last = 0, camStartAt = 0, built = false;
const appModule = (data) => ({
  name: 'vietnam-keychains',
  onStart: () => { buildScene(XR8.Threejs.xrScene(), data); built = true; $('hud').hidden = false; syncUi(); },
  onUpdate: ({ processCpuResult }) => {
    const now = performance.now(), dt = Math.min((now - (last || now)) / 1000, 0.05); last = now;
    const r = processCpuResult && processCpuResult.reality; if (r && r.trackingStatus) noteTracking(r.trackingStatus, r.trackingReason);
    if (built) tick(dt); recTick(); flushDiag(false);
  },
  onRender: () => { if (capture) capture.frame(); },
  onCameraStatusChange: ({ status }) => {
    diag.steps.push(['cam:' + status, Math.round(performance.now())]);
    if (status === 'hasVideo') { camStartAt = findSince = performance.now(); track('ar_open', {}); $('splash').classList.add('gone'); setTimeout(() => { $('splash').hidden = true; }, 500); if (capture) capture.setVisible(false); }
    if (status === 'failed') camFailed('failed');
  },
  onException: (e) => {
    diag.errors.push('XR: ' + (typeof e === 'object' ? JSON.stringify(e) : String(e)).slice(0, 200)); flushDiag(true, true); const msg = String((e && e.message) || (typeof e === 'object' ? JSON.stringify(e) : e));
    if (!camStartAt && /session manager|not supported|unsupported|device/i.test(msg)) return openOnPhone();
    if (e && e.type === 'permission') return showError('Motion access is needed', 'Your phone\'s motion sensors keep everything in place on your floor. Allow motion and orientation access (on iPhone, tap Allow when asked), then try again.');
    showError('Something went wrong', msg);
  },
  listeners: [
    { event: 'reality.imagefound', process: ({ detail }) => onTarget(detail) }, { event: 'reality.imageupdated', process: ({ detail }) => onTarget(detail) },
    { event: 'reality.imagelost', process: ({ detail }) => onLost(detail) }, { event: 'reality.trackingstatus', process: ({ detail }) => noteTracking(detail.status, detail.reason) },
  ],
});
function noteTracking(st, why) { if (st !== lastTrack) { lastTrack = st; diag.tracking.push([st + (why && why !== 'UNSPECIFIED' ? ' ' + why : ''), Math.round(performance.now())]); if (diag.tracking.length > 30) diag.tracking.shift(); } }
function start() {
  if (!loaded || started) return; if (!PHONE && !params.has('desktop')) { openOnPhone(); return; }
  started = true; sound.init(); sound.click(); stopHero(); $('b-start').disabled = true; $('b-start').textContent = 'Opening the camera…';
  wh = worldHealth({ page: 'vietnam-keychains', canvas: cv, hd: true, baseDpr: 2 }); wh.sizeCanvas(); addEventListener('resize', () => wh.sizeCanvas()); addEventListener('orientationchange', () => setTimeout(() => wh.sizeCanvas(), 300));
  assets.then((data) => {
    CHARMS.forEach((c, i) => { c.T.pr = data.targets[i].properties; });
    XR8.XrController.configure({ disableWorldTracking: false, scale: 'responsive', imageTargetData: data.targets });
    XR8.addCameraPipelineModules([XR8.GlTextureRenderer.pipelineModule(), XR8.Threejs.pipelineModule(), XR8.XrController.pipelineModule(), XR8.CanvasScreenshot.pipelineModule(), wh.module, appModule(data)]);
    try { XR8.CanvasScreenshot.configure({ maxDimension: 1920, jpgCompression: 95 }); } catch (e) { /* default size */ }
    setTimeout(() => { if (!camStartAt) { wh.cameraStuck(); camFailed('no video after 20 s'); } }, 20000);
    XR8.run({ canvas: cv, allowedDevices: params.has('desktop') ? XR8.XrConfig.device().ANY : XR8.XrConfig.device().MOBILE_AND_HEADSETS, cameraConfig: { direction: XR8.XrConfig.camera().BACK }, verbose: params.has('verbose') });
  });
}
$('b-start').onclick = start;
function camFailed(why) { if (camStartAt || diag.camFailed) return; diag.camFailed = why; flushDiag(true, true); showError('The camera didn\'t start', 'Allow camera and motion access for this site, and close the Camera app or other tabs that use the camera, then tap Try again.'); }
function qrInto(el) { try { window.QRCode && QRCode.toString(location.href.replace(/[?&]desktop\b/, ''), { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }, (err, svg) => { if (!err) el.innerHTML = svg; }); } catch (e) { /* no QR */ } }
if (!PHONE) { $('desk').hidden = false; qrInto($('qr')); track('ar_qr', {}); }
function openOnPhone() {
  try { window.XR8 && started && XR8.stop(); } catch (e) { /* already stopped */ }
  text('err-title', 'Open it on your phone'); text('err-body', 'It needs your phone\'s camera to find the keychain. Scan the code with your phone.'); $('err-qr').hidden = false; qrInto($('err-qr')); $('err-retry').hidden = true; $('error').hidden = false;
  $('error').onclick = (e) => { if (e.target === $('error')) $('error').hidden = true; }; $('splash').hidden = false; $('splash').classList.remove('gone');
}

// ---------------------------------------------------------------- test log (previews and local dev only, or ?diag)
const SID = 'vn-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
const diag = { page: 'vietnam-keychains', sid: SID, found: 0, lost: 0, fpsN: 0, photos: 0, errors: [], steps: [], tracking: [], note: params.get('note') || '' };
let flushAt = 0;
function flushDiag(force, always = false) {
  const now = performance.now(); if (!force && now - flushAt < 10000) return; flushAt = now; if ((!camStartAt && !always) || params.has('nolog') || (LIVE_SITE && !params.has('diag'))) return;
  const body = JSON.stringify({ ...diag, id: cur.id, mode: cur.mode, sizeCm: Math.round(cur.size * 100), health: wh && wh.snapshot(), secs: Math.round((now - (camStartAt || now)) / 1000), fps: camStartAt ? +(diag.fpsN / Math.max((now - camStartAt) / 1000, 1)).toFixed(1) : 0, screen: [innerWidth, innerHeight, devicePixelRatio], ua: navigator.userAgent });
  try { if (!(navigator.sendBeacon && navigator.sendBeacon('/api/ar/kc-diag', new Blob([body], { type: 'application/json' })))) fetch('/api/ar/kc-diag', { method: 'POST', body, keepalive: true }); } catch (e) { /* offline */ }
}
addEventListener('pagehide', () => flushDiag(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) { flushDiag(true); joyEnd(); keys.clear(); if (sound.ctx) sound.ctx.suspend(); } else if (sound.ctx) sound.ctx.resume(); });
addEventListener('error', (e) => { diag.errors.push(String(e.message).slice(0, 200)); });
function drawDiag(now) { diag.drawAt = now; const el = $('diagp'); el.hidden = false; el.textContent = CHARMS.map((c) => `${c.id}/${c.mode} target ${c.pose.state}`).join('\n') + (diag.errors.length ? `\nerr: ${diag.errors.slice(-1)[0].slice(0, 60)}` : ''); }

// automated tests (?test)
if (params.has('test')) window.__vn = {
  THREE, CHARMS, diag, joy, get cur() { return cur; }, get camera() { return camera; }, get renderer() { return renderer; },
  get state() { return { id: cur.id, mode: cur.mode, onPrint: cur.onPrint, track: lastTrack, size: cur.size, pose: cur.pose.state, pos: cur.body && cur.body.position.toArray().map((v) => +v.toFixed(3)), got: cur.run && cur.run.got }; },
  launch: (free) => launch(cur, free), place: placeIt, move: toPlacing, back: backToPrint, select: (id) => select(CHARMS.find((c) => c.id === id)), setSize: (s) => { cur.size = s; },
  floorAt: (dz = 1.2, dx = 0) => { testFloor = true; settleFrom = -1e9; camera.getWorldDirection(_v); _v.y = 0; _v.normalize(); reticle.position.set(camera.position.x + _v.x * dz - _v.z * dx, 0.002, camera.position.z + _v.z * dz + _v.x * dx); },
};
