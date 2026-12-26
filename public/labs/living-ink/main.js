// Living Ink (/labs/living-ink/): the page around tattoo.js.
// One page, nine tattoos (tattoos.js). The camera works out which one it sees; the picker can also hold it to one.
// Two stages show a tattoo: AR (open-source 8th Wall image targets, on the real arm) and FLAT (a porcelain arm
// in 3D: the splash, computers, and anyone who can't use the camera). 
import * as THREE from 'three';
import { loadArt, createTattoo } from './tattoo.js';
import { TATTOOS } from './tattoos.js';
import { ColaCapture } from '/evade/cola-run-lab/assets/capture-core.js';
window.THREE = THREE;   // XR8.Threejs looks for a global THREE

const $ = (id) => document.getElementById(id), params = new URLSearchParams(location.search);
const PAGE = 'living-ink', DEBUG = params.has('debug');
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const PHONE = IOS || /Android|Mobile/i.test(navigator.userAgent) || params.has('desktop');
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz = (n) => { try { navigator.vibrate && navigator.vibrate(n); } catch (e) { /* not supported */ } };

// ---------------------------------------------------------------- targets: six pictures per tattoo (targets/index.json, made by targets.py)
// front, two side views, two close-ups, and a soft one from far away that still works in poor light.
// ?picture: the target is flat (a print or a screen, from /target/), not a round arm.
const PICTURE = params.has('picture');
// A round arm shown to a flat-picture tracker reads as turned only about half as far as it is. Measured in the
// simulator against known angles (README): turn the tattoo this much further and sink it a little, slip at 30 deg 8 px -> 2 px.
// The small triangle is nearly flat on the arm, so it needs none of that turn.
/** pictures that only match from their own side: when one of these is seen, it knows better than the front view how the arm is turned (below 0: only when nothing else is seen) */
const SURE = { 'ribs-gears': 0.4, 'ribs-gearw': 0.3, 'geisha-facew': 0.2, 'geisha-side': 0.05, 'geisha-sidew': 0.05, 'geisha-pins': 0.05, 'geisha-left': -0.2, 'geisha-right': -0.2, 'geisha-top': -0.4, 'pine-left': -0.35, 'pine-right': -0.35 };
// Neither do the geisha's side pictures, which were taken from their own side to begin with.
const TURN = (t) => (PICTURE || t.id === 'tri' || (t.id === 'geisha' && SURE[t.name] > 0) ? 0 : 0.8), SINK = PICTURE ? 0 : 0.008;
const GRACE_MS = 120, STALE_MIN = 120, STALE_MAX = 300, DRAW_DPR = Math.min(devicePixelRatio || 1, parseFloat(params.get('dpr')) || 1);

// ---------------------------------------------------------------- state
const nameOf = (id) => TATTOOS.find((t) => t.id === id).name;
const arts = {}, getArt = (id) => (arts[id] ??= loadArt(import.meta.url, id).catch((e) => { delete arts[id]; throw e; }));
let only = TATTOOS.some((t) => t.id === params.get('t')) ? params.get('t') : null;       // the picker holds the camera to one tattoo; null = any
let tattoo = null, camera = null, stage = 'flat', mode = 'splash', tool = 'fill', colour = '#f5265e', cameraUp = false, everFound = false, foundAt = 0;
const LOG_ON = !params.has('nolog') && (params.has('diag') || /^(localhost$|127\.|deploy-preview-)/.test(location.hostname));
const diag = { page: PAGE, picture: PICTURE, sid: Math.random().toString(36).slice(2, 12), t0: Date.now(), targets: {}, fills: 0, strokes: 0, lives: {}, light: 0, only, photos: 0, clips: 0, stage: 'flat', errors: [] }; let fpsN = 0, fpsT = 0;

// ---------------------------------------------------------------- sound: a few soft plucks, made on the spot
const sound = {
  ctx: null, master: null, on: true,
  init() { if (this.ctx) { this.ctx.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { this.ctx = new C(); this.master = this.ctx.createGain(); this.master.gain.value = this.on ? 0.5 : 0; this.master.connect(this.ctx.destination); this.ctx.resume(); } catch (e) { this.ctx = null; } },
  set(on) { this.on = on; if (this.master) this.master.gain.value = on ? 0.5 : 0; },
  note(f, at = 0, len = 0.7, vol = 0.22, type = 'triangle') { if (!this.ctx) return; const t = this.ctx.currentTime + at, o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + len + 0.05); },
  air(len, from, to, vol) { if (!this.ctx) return; const n = this.ctx.sampleRate * len, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n); const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); s.buffer = b; f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(from, this.ctx.currentTime); f.frequency.exponentialRampToValueAtTime(to, this.ctx.currentTime + len); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(this.master); s.start(); },
};
const SCALE = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.26, 783.99, 880];
function onTattoo(name, what) {
  if (mode === 'splash') return;
  if (name === 'fill') { sound.note(SCALE[what.id % 10], 0, 0.6); buzz(8); diag.fills++; }
  if (name === 'brush') diag.strokes++;
  if (name === 'life') { [0, 2, 4, 7].forEach((n, i) => sound.note(SCALE[n], i * 0.14, 1.2, 0.16)); buzz(20); }
  if (name === 'mandala') { sound.air(1.2, 300, 1800, 0.3); [5, 7, 8].forEach((n, i) => sound.note(SCALE[n], i * 0.09, 1.8, 0.12, 'sine')); }
  if (name === 'wave') { sound.air(1.4, 1500, 260, 0.25); buzz(12); }
  if (name === 'bloom') { const n = 'BEADCGHI'.indexOf(what); sound.note(SCALE[(n + 2) % 10], 0, 1.1, 0.16); sound.note(SCALE[(n + 4) % 10], 0.08, 1.1, 0.1, 'sine'); }
  if (name === 'laugh') [196, 185, 174.6, 164.8, 155.6].forEach((f, i) => sound.note(f, i * 0.11, 0.16, 0.16, 'square'));
  if (name === 'fire') { sound.air(1.3, 220, 900, 0.5); buzz(18); }
  if (name === 'tune') [[0, 392, 0.3], [0.36, 466.16, 0.3], [0.72, 523.25, 0.16], [0.9, 554.37, 0.3], [1.26, 587.33, 0.5], [1.8, 523.25, 0.3], [2.16, 466.16, 0.3], [2.52, 392, 1]].forEach(([at, f, len]) => { sound.note(f, at, len * 1.3, 0.07, 'sawtooth'); sound.note(f / 2, at, len * 1.3, 0.09, 'triangle'); });
  if (name === 'tick') [0, 1, 2, 3].forEach((i) => sound.note(1500 + (i % 2) * 400, i * 0.12, 0.05, 0.05, 'square'));
  if (name === 'bone') sound.note(520 + what * 55, 0, 0.09, 0.16, 'triangle');
  if (name === 'beat') { const v = 0.12 + 0.3 * what; sound.note(62, 0, 0.22, v, 'sine'); sound.note(124, 0, 0.12, v * 0.35, 'sine'); sound.note(52, 0.24, 0.26, v * 0.8, 'sine'); if (what > 0.6) buzz(10); }
  if (name === 'doors') { sound.air(0.9, 240, 1500, 0.4); [3, 5, 8].forEach((n, i) => sound.note(SCALE[n], i * 0.07, 1.5, 0.12, 'sine')); buzz(25); }
  if (name === 'bird') [8, 9, 8, 9].forEach((n, i) => sound.note(SCALE[n] * 2, i * 0.09, 0.16, 0.08, 'sine'));
}

// ---------------------------------------------------------------- FLAT stage
const flat = { sets: {}, canvas: $('flat'), renderer: null, scene: null, cam: null, t: null, ry: 0, rx: 0, vy: 0, last: 0, on: false };
function flatMake(art) {
  const t = flat.sets[art.id] ??= createTattoo(art, { paper: true, calm: CALM }); t.onEvent = onTattoo; flat.scene.add(t.group); for (const o of Object.values(flat.sets)) o.group.visible = o === t; return t;
}
/** put another tattoo on the 3D arm */
async function flatShow(id) {
  const art = await getArt(id); if (!flat.on) return; flat.t = flatMake(art); flat.ry = flat.rx = flat.vy = 0; flatSize(); if (mode !== 'splash') changed();
}
function flatInit(art) {
  const r = flat.renderer = new THREE.WebGLRenderer({ canvas: flat.canvas, antialias: true, preserveDrawingBuffer: true });
  r.setClearColor(0x1d2a2e); flat.scene = new THREE.Scene(); flat.cam = new THREE.PerspectiveCamera(30, 1, 0.02, 5);
  flat.t = flatMake(art);
  flat.on = true; flatSize(); addEventListener('resize', flatSize); if (window.ResizeObserver) new ResizeObserver(flatSize).observe(document.querySelector('#splash .copy')); requestAnimationFrame(flatLoop);
}
function flatSize() {
  if (!flat.renderer) return; const W = innerWidth, H = innerHeight, d = Math.min(devicePixelRatio || 1, 2);
  flat.renderer.setPixelRatio(d); flat.renderer.setSize(W, H, false); flat.cam.aspect = W / H; flat.t.setPixelHeight(H * d);
  // fit the arm between the top bar and whatever sits at the bottom right now (words, swatches or buttons)
  const wide = (W >= 900 && H >= 560) || (W > H && H < 560), tan = Math.tan(Math.PI / 12), box = (id) => $(id).getBoundingClientRect();
  let top = mode === 'splash' ? 56 : 116, bottom = H - 14;
  if (mode === 'splash') { if (!wide) bottom = document.querySelector('#splash .copy').getBoundingClientRect().top; } else if (H >= 560 || W < H) for (const id of ['dock', 'tray-color', 'tray-look']) if (!$(id).hidden) bottom = Math.min(bottom, box(id).top);
  if (wide) top = 24; const room = Math.max(120, bottom - top - 20);
  const s = flat.t.size, hFit = s.h * 1.05 * H / room / 2 / tan, wFit = s.w * 1.6 / 2 / tan / flat.cam.aspect; flat.z = Math.max(hFit, wFit);
  const span = 2 * flat.z * tan; flat.ox = !wide ? 0 : mode === 'splash' ? -span * flat.cam.aspect * 0.2 : H < 560 ? -span * flat.cam.aspect * 0.11 : 0; flat.oy = ((top + bottom) / 2 / H - 0.5) * span; flat.cam.updateProjectionMatrix();
}
let show = 0, turnNo = 0;
function flatLoop() {
  if (!flat.on) return; requestAnimationFrame(flatLoop); const now = performance.now(), dt = Math.min((now - (flat.last || now)) / 1000, 0.05); flat.last = now; flatStep(dt, now / 1000);
}
function flatStep(dt, time) {
  const g = flat.t.group; if (mode === 'splash') { show += dt; flat.ry = Math.sin(time * 0.35) * 0.32; flat.rx = 0.04; if (show > 1.2 && !flat.t.alive && show < 11) flat.t.bringToLife(); else if (show > 11.5 && flat.t.alive) { flat.t.settle(); getArt(TATTOOS[(turnNo + 1) % 7].id).catch(() => {}); } else if (show > 12.3) { show = 0; flat.t.clear(); if (!only) flatShow(TATTOOS[turnNo = (turnNo + 1) % 7].id).catch(() => {}); } }
  else if (!drag) { flat.ry += flat.vy; flat.vy *= 0.94; if (mode === 'alive' && !CALM) flat.ry += Math.sin(time * 0.35) * 0.0012; }
  const far = flat.t.wrap ? 1.5 : 0.95; flat.ry = Math.min(Math.max(flat.ry, -far), far);
  g.rotation.set(flat.rx, flat.ry, 0); flat.cam.position.set(flat.ox, flat.oy, flat.z); flat.t.update(dt, time); flat.renderer.render(flat.scene, flat.cam); if (capture && mode !== 'splash') capture.frame(); fpsN++; fpsT += dt; flushDiag(false);
}

// ---------------------------------------------------------------- AR stage
const TS = {}, AR = {}; let root = null, scene3 = null, targets = {}, active = null, renderer = null, last = 0;
const tp = new THREE.Vector3(), tq = new THREE.Quaternion(), off = new THREE.Vector3(), look = new THREE.Vector3(), extra = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0); let snap = true, seen = false;
function arScene({ scene, camera: c, renderer: r }) {
  camera = c; renderer = r; scene3 = scene; r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NoToneMapping;
  camera.position.set(0, 0, 0); camera.quaternion.identity(); XR8.XrController.updateCameraProjectionMatrix({ origin: camera.position, facing: camera.quaternion });
  // build it and compile its shaders now, on the first frame, not in the middle of the animation; warm() does the others while we search
  try { const a = arMake(only || 'hibiscus'); r.compile(scene, camera); void a; } catch (e) { console.warn('compile', e); }
}
/** the tattoo as it sits in AR, built the first time it is needed */
function arMake(id) {
  if (AR[id]) return AR[id]; const art = artNow[id]; if (!art) return null;
  const t = createTattoo(art, { calm: CALM, depth: PICTURE ? 0.02 : undefined }), root = new THREE.Group(); t.onEvent = onTattoo; root.visible = false; root.add(t.group); scene3.add(root); t.setPixelHeight(canvas.height);
  const at = {}, U = t.U;
  for (const [view, { box: [x0, y0, x1, y1], yaw }] of Object.entries(targets[id])) {
    // the engine sees a flat picture; the arm is round. The picture's plane sits at the average height of the skin it shows,
    // and a picture taken from the side holds the arm turned by that angle.
    const q = new THREE.Quaternion().setFromAxisAngle(UP, yaw * Math.PI / 180), v = new THREE.Vector3(), X0 = (x0 - t.W / 2) * U, X1 = (x1 - t.W / 2) * U; let z = 0, n = 0;
    for (let j = 0; j <= 10; j++) { const y = Math.max(0, y0) + (Math.min(t.H, y1) - Math.max(0, y0)) * j / 10, [c, a] = t.tube(y); for (let i = 1; i < 40; i++) { const x = t.wrap ? t.W * i / 40 : c + a * Math.sin((i / 40 - 0.5) * Math.PI), s = t.surf(x, y); if (v.copy(s.n).applyQuaternion(q).z < 0.3) continue; v.copy(s.p).applyQuaternion(q); if (v.x > X0 && v.x < X1) { z += v.z; n++; } } }
    at[view] = { h: (y1 - y0) * U, q, off: new THREE.Vector3(-(X0 + X1) / 2, -(t.H / 2 - (y0 + y1) / 2) * U, -z / Math.max(1, n)) };
    if (DEBUG) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry((x1 - x0) * U, (y1 - y0) * U)), new THREE.LineBasicMaterial({ color: 0x00ff88 })), g = new THREE.Group(); g.quaternion.copy(q).invert(); e.position.copy(at[view].off).negate(); g.add(e); t.group.add(g); }
  }
  return (AR[id] = { id, t, root, at });
}
function onTarget(d) {
  const now = performance.now(), cut = d.name.lastIndexOf('-'), t = TS[d.name] ??= { name: d.name, id: d.name.slice(0, cut), view: d.name.slice(cut + 1), tracked: false, at: 0, since: 0, gap: 40, lostAt: -1e9, yaw: 0, p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 };
  if (only && t.id !== only) return;
  t.p.set(d.position.x, d.position.y, d.position.z); t.q.set(d.rotation.x, d.rotation.y, d.rotation.z, d.rotation.w); t.raw = d.scale * (d.scaledHeight || 1);
  look.copy(camera.position).sub(t.p).applyQuaternion(tq.copy(t.q).invert()); t.yaw = Math.min(Math.max(Math.atan2(-look.x, look.z), -0.5), 0.5);   // which way we look at it, in the picture's own frame
  if (!t.tracked) { t.since = now; const g = diag.targets[d.name] ??= { found: 0, lost: 0, firstFoundS: +((Date.now() - diag.t0) / 1000).toFixed(1), waitedS: foundAt ? +((now - foundAt) / 1000).toFixed(1) : null, trackedS: 0 }; g.found++; } else t.gap += (Math.min(Math.max(now - t.at, 8), 400) - t.gap) * 0.2;
  t.tracked = true; t.at = now;
}
const lose = (n) => { const t = TS[n]; if (t && t.tracked) { t.tracked = false; t.lostAt = performance.now(); diag.targets[n].lost++; } };
function arTick(dt) {
  const now = performance.now();
  for (const n in TS) { const t = TS[n]; if (t.tracked && now - t.at > Math.min(Math.max(t.gap * 3, STALE_MIN), STALE_MAX)) lose(n); if (t.tracked) diag.targets[n].trackedS += dt; }
  // One picture drives the tattoo at a time: the one we look at most squarely. The soft far-away one only when nothing else is seen.
  const score = (t) => Math.abs(t.yaw) + (t.view === 'wide' ? 0.5 : 0) + (t.view === 'front' ? 0 : 0.06) - (SURE[t.name] || 0), cur = active && TS[active], live = cur && cur.tracked;
  let best = null; for (const n in TS) { const t = TS[n]; if (!t.tracked || (live && (t.id !== cur.id || now - t.since < 350))) continue; if (!best || score(t) < score(best)) best = t; }
  if (best && best !== cur && (!live || score(best) < score(cur) - 0.18)) active = best.name;
  const t = active && TS[active], shown = !!t && (t.tracked || now - t.lostAt < GRACE_MS) && !!arMake(t.id);
  if (shown && tattoo !== AR[t.id].t) { if (root) root.visible = false; root = AR[t.id].root; tattoo = AR[t.id].t; snap = true; changed(); }
  if (shown && t.tracked) {
    const w = AR[t.id].at[t.view], s = t.raw / w.h;
    off.copy(w.off); off.z -= SINK * Math.abs(t.yaw); extra.setFromAxisAngle(UP, t.yaw * TURN(t)); off.applyQuaternion(extra);        // the round-arm correction (see TURN)
    tq.copy(t.q); tp.copy(t.p).add(off.multiplyScalar(s).applyQuaternion(tq)); tq.multiply(extra).multiply(w.q);
    const c = (v) => Math.min(Math.max(v, 0.5), 1), aP = snap ? 1 : c(root.position.distanceTo(tp) / s / 0.0015), aR = snap ? 1 : c(root.quaternion.angleTo(tq) / 0.03), aS = snap ? 1 : c(Math.abs(root.scale.x - s) / s / 0.02);
    root.position.lerp(tp, aP); root.quaternion.slerp(tq, aR); root.scale.setScalar(THREE.MathUtils.lerp(root.scale.x, s, aS)); snap = false;
  }
  if (root) root.visible = shown; if (!shown) snap = true;
  if (shown) { tattoo.update(dt, now / 1000); if (!seen) { if (mode === 'ready' || !everFound) tattoo.sweep(); if (!everFound) { everFound = true; sound.note(523, 0, 0.8, 0.12, 'sine'); sound.note(784, 0.1, 0.9, 0.1, 'sine'); buzz(12); setMode('ready'); } } }
  if (shown !== seen) { seen = shown; if (!seen) { foundAt = now; aim(t.id); } refresh(); }
  if (!shown) { if (focus && now - foundAt > 2500) aim(null); else search(); }
  if (!shown && drag) endDrag();
  fpsN++; fpsT += dt;
}

// ---------------------------------------------------------------- modes and controls
const T = () => (stage === 'ar' ? tattoo : flat.t);
const ICON = {
  drop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M12 3c4 5 6.5 8 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 11 8 8 12 3z"/></svg>',
  bloom: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="6.2" r="4"/><circle cx="17.6" cy="10.3" r="4"/><circle cx="15.4" cy="16.9" r="4"/><circle cx="8.6" cy="16.9" r="4"/><circle cx="6.4" cy="10.3" r="4"/><circle cx="12" cy="12" r="2.6" fill="#ffc531"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
};
const face = (id, icon, text) => { const b = $(id); if (b.dataset.f === text) return; b.dataset.f = text; b.querySelector('.ic').innerHTML = ICON[icon]; b.querySelector('b').textContent = text; };
function hint(t) { if ($('hint').textContent !== t) $('hint').textContent = t; }
let hintFor = 0;
function refresh() {
  const lost = stage === 'ar' && !seen, colouring = mode === 'color';
  $('tray-color').hidden = !colouring; $('tray-look').hidden = mode !== 'alive';
  if (colouring) face('b-left', 'undo', 'Undo'); else face('b-left', 'drop', 'Color');
  face('b-right', 'bloom', 'Bring to life'); if (mode === 'alive') face('b-right', 'bloom', 'Play again');
  $('b-left').disabled = colouring ? !(T() && T().canUndo) : lost && !everFound; $('b-right').disabled = lost;
  if (lost) hint(performance.now() - foundAt > 6000 && Math.floor(performance.now() / 3500) % 3 ? (Math.floor(performance.now() / 3500) % 3 === 1 ? 'Move closer, fill the screen' : torch.on ? 'Hold the phone still' : torch.can ? 'Dark? Turn on the light' : 'More light helps') : everFound ? 'Point back at the tattoo' : only ? `Point at the ${nameOf(only).toLowerCase()}` : 'Point at a tattoo');
  else if (mode === 'ready') hint('Color it, or bring it to life');
  else if (colouring) hint(hintFor > performance.now() || !T().coloured ? (tool === 'fill' ? T().hint[0] : 'Paint with your finger') : '');
  else if (mode === 'alive') hint(hintFor > performance.now() ? T().hint[1] : '');
  else hint('');
}
function setMode(m) { mode = m; document.body.dataset.mode = m; hintFor = performance.now() + 7000; if (m === 'alive') hintFor += 6000; refresh(); if (stage === 'flat') flatSize(); }
setInterval(() => { if (mode !== 'splash') refresh(); }, 500);
/** another tattoo is in front of us: its own looks, and the buttons that fit the state it was left in */
function changed() {
  endDrag(); const t = T(); buildLooks(); for (const b of $('pick-list').children) b.setAttribute('aria-pressed', String(b.dataset.id === (stage === 'ar' ? only || '' : t.id)));
  if (t.alive && mode !== 'alive') setMode('alive'); else if (!t.alive && mode === 'alive') setMode('ready'); else refresh();
}

$('b-left').onclick = () => {
  if (mode === 'color') { if (T().undo()) { sound.note(220, 0, 0.3, 0.15); buzz(6); } refresh(); return; }
  if (T().alive) T().settle(); setMode('color');
};
$('b-right').onclick = () => {
  const t = T(); sound.init(); endDrag();
  if (mode === 'alive') { t.settle(); setTimeout(() => { if (mode === 'alive') t.bringToLife(); }, 750); } else t.bringToLife();
  diag.lives[t.id] = (diag.lives[t.id] || 0) + 1; setMode('alive');
};
const SWATCHES = [['Hibiscus red', '#f5265e'], ['Coral', '#ff6a3d'], ['Marigold', '#ffb01f'], ['Lemon', '#ffe45c'], ['Cream', '#fff3dc'], ['Leaf', '#35b85c'], ['Jungle', '#0e7a55'],
  ['Teal', '#12b5b0'], ['Sky', '#6fd0ff'], ['Ocean', '#1c5fd6'], ['Violet', '#7a4bf0'], ['Orchid', '#ee55c8'], ['Night', '#17324a'], ['Eraser, back to ink', null]];
for (const [name, c] of SWATCHES) {
  const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.setAttribute('aria-label', name); b.setAttribute('aria-checked', String(c === colour)); b.innerHTML = c ? `<i style="--c:${c}"></i>` : '<i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><path d="m8.5 19.5-5-5L14 4l6.5 6.5-9 9z"/><path d="m9 9 6.5 6.5M8.5 19.5H21"/></svg></i>'; if (!c) b.className = 'era';
  b.onclick = () => { colour = c; for (const o of $('swatches').children) o.setAttribute('aria-checked', String(o === b)); buzz(5); }; $('swatches').append(b);
}
function buildLooks() {
  const t = T(); $('looks').replaceChildren(...Object.entries(t.looks).map(([k, L]) => {
    const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(k === t.look)); b.innerHTML = `<span>${L.chip.map((c) => `<i style="--c:${c}"></i>`).join('')}</span>${L.label}`;
    b.onclick = () => { for (const o of $('looks').children) o.setAttribute('aria-checked', String(o === b)); T().bringToLife(k); buzz(8); }; return b;
  }));
}
const setTool = (t) => { tool = t; $('t-fill').setAttribute('aria-checked', String(t === 'fill')); $('t-brush').setAttribute('aria-checked', String(t === 'brush')); hintFor = performance.now() + 4000; refresh(); };
$('t-fill').onclick = () => setTool('fill'); $('t-brush').onclick = () => setTool('brush');

// touch on the tattoo itself
const canvas = $('cam'); let drag = null;
function artPoint(e) { const el = stage === 'ar' ? canvas : flat.canvas, r = el.getBoundingClientRect(), t = T(); if (!t || (stage === 'ar' && !seen)) return null; return t.pick((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2, stage === 'ar' ? camera : flat.cam); }
function down(e) {
  if (mode === 'splash' || e.button > 0 || drag) return; const p = artPoint(e), part = p && T().partAt(p.x, p.y);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, part, p, moved: false, paint: false };
  try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* old Safari */ }
  if (mode === 'color' && tool === 'brush' && part) { drag.paint = true; T().brushStart(part, p.x, p.y, colour, 17); }
}
function move(e) {
  if (!drag || e.pointerId !== drag.id) return;
  if (drag.paint) { const p = artPoint(e); if (p) T().brushTo(p.x, p.y); return; }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 9) drag.moved = true;
  if (stage === 'flat' && drag.moved) { flat.vy = dx * 0.006; flat.ry += flat.vy; flat.rx = Math.min(Math.max(flat.rx + dy * 0.004, -0.5), 0.5); drag.x = e.clientX; drag.y = e.clientY; }
}
function endDrag() { if (drag && drag.paint) T().brushEnd(); drag = null; }
function up(e) {
  if (!drag || e.pointerId !== drag.id) return; const d = drag; endDrag(); if (d.paint) { refresh(); return; } if (d.moved || !d.part) return;
  if (mode === 'ready') setMode('color');
  if (mode === 'color') T().fill(d.part, colour, d.p.x, d.p.y);
  else if (mode === 'alive') T().poke(d.part);
  refresh();
}
for (const el of [canvas, flat.canvas]) { el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', endDrag); el.addEventListener('contextmenu', (e) => e.preventDefault()); }

// ---------------------------------------------------------------- the picker
for (const t of [{ id: '', name: 'Any tattoo' }, ...TATTOOS]) {
  const b = document.createElement('button'); b.className = 'pickit'; b.dataset.id = t.id; b.setAttribute('aria-pressed', 'false'); b.innerHTML = t.id ? `<img src="./thumbs/${t.id}.webp" alt="" loading="lazy" width="160" height="200"><b>${t.name}</b>` : `<i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><circle cx="12" cy="12" r="3.4"/></svg></i><b>${t.name}</b>`;
  b.onclick = () => choose(t.id || null); $('pick-list').append(b);
}
async function choose(id) {
  sheet('pick', false); buzz(6);
  if (stage !== 'ar') { if (id === flat.t.id) return; try { await flatShow(id); flat.t.sweep(); } catch (e) { hint('That one didn\'t load. Try again'); } return; }
  only = diag.only = id; everFound = everFound && !!tattoo && (!id || tattoo.id === id); foundAt = performance.now(); for (const n in TS) TS[n].tracked = false; active = null; focus = null;
  turn = 0; load(); if (tattoo) changed(); if (!everFound) setMode('find');
}
$('b-pick').onclick = () => { $('pick-list').firstElementChild.hidden = stage !== 'ar'; for (const b of $('pick-list').children) b.setAttribute('aria-pressed', String(b.dataset.id === (stage === 'ar' ? only || '' : flat.t.id))); sheet('pick', true); $('pick-close').focus(); };
$('pick-close').onclick = () => sheet('pick', false);

// ---------------------------------------------------------------- the phone's light, where the browser lets a page switch it
const torch = { can: false, on: false, track: null };
function torchReady(stream) { try { const t = torch.track = stream.getVideoTracks()[0], look = () => { const c = t.getCapabilities ? t.getCapabilities() : {}; torch.can = !!c.torch; $('b-light').hidden = !torch.can; }; look(); setTimeout(look, 1500); } catch (e) { /* no light */ } }
$('b-light').onclick = async () => { try { await torch.track.applyConstraints({ advanced: [{ torch: !torch.on }] }); torch.on = !torch.on; if (torch.on) diag.light++; } catch (e) { torch.can = false; $('b-light').hidden = true; } $('b-light').setAttribute('aria-pressed', String(torch.on)); refresh(); };

// options
const sheet = (id, open) => { $(id).hidden = !open; };
$('b-opts').onclick = () => { $('o-swap').querySelector('b').textContent = stage === 'ar' ? 'Without the camera' : 'Use the camera'; $('o-swap').querySelector('span').textContent = stage === 'ar' ? 'Color it on a 3D arm' : 'Point at the tattoo'; $('o-swap').hidden = !PHONE; sheet('opts', true); $('o-close').focus(); };
$('o-close').onclick = () => sheet('opts', false);
$('o-sound').onclick = () => { sound.set(!sound.on); $('o-sound').setAttribute('aria-pressed', String(sound.on)); $('o-sound').lastElementChild.textContent = sound.on ? 'On' : 'Off'; };
$('o-clear').onclick = () => { const t = T(); const go = () => t.clear(); if (t.alive) { t.settle(); setTimeout(go, 650); } else go(); sheet('opts', false); setMode('ready'); };
$('o-swap').onclick = () => { sheet('opts', false); if (stage === 'ar') { location.search = '?flat'; } else startAR(); };
addEventListener('keydown', (e) => { if (e.key === 'Escape') { sheet('opts', false); sheet('shot', false); sheet('pick', false); } });

// ---------------------------------------------------------------- photo and video
const LOGO = { m: new Image(), act: new Image() }; LOGO.m.src = '/brand/medialife-wordmark.webp'; LOGO.act.src = '/activated-merch/media/ar/activated-by.webp';
function watermark(c, W, H) { const u = Math.min(W, H) / 720, pad = 26 * u; const put = (i, h, x, y) => { if (i.complete && i.naturalWidth) { const w = h * i.naturalWidth / i.naturalHeight; c.drawImage(i, x < 0 ? W - pad - w : pad, y < 0 ? H - pad - h : pad, w, h); } }; put(LOGO.m, 26 * u, 1, 1); put(LOGO.act, 50 * u, -1, -1); }
let capture = null, recFrom = 0;
function makeCapture(cv) {
  try {
    capture = new ColaCapture({ canvas: cv, host: document.body, endpoint: location.origin, source: PAGE, audioContext: sound.ctx,
      connectAudio: (dest) => { const m = sound.master; if (!m) return () => {}; m.connect(dest); return () => { try { m.disconnect(dest); } catch (e) { /* gone */ } }; },
      overlay: watermark, on: (n) => { if (n === 'recordStart') { buzz(25); diag.clips++; recUi(true); } if (n === 'recordStop' || n === 'error') recUi(false); } });
    // someone's arm is in the picture: save and share only, never sent anywhere
    Object.assign(capture.settings, { corner: 'topRight', accent: '#f5265e', maxSeconds: 30, sendEnabled: false, hintText: 'Film your tattoo coming to life', keepTitle: 'Keep your clip?', clipTitle: 'Living Ink clip', filePrefix: 'living-ink', backLabel: 'Back' });
    capture.apply(); capture.setVisible(false);
  } catch (e) { console.warn('recorder', e); capture = null; }
}
function recUi(on) { $('b-shutter').classList.toggle('rec', on); $('rec-time').hidden = !on; $('b-shutter').setAttribute('aria-label', on ? 'Stop filming' : 'Take a photo. Press and hold to film'); recFrom = on ? performance.now() : 0; $('rec-prog').style.strokeDashoffset = '207'; }
setInterval(() => { if (!recFrom) return; const s = (performance.now() - recFrom) / 1000; $('rec-prog').style.strokeDashoffset = String(207 * (1 - Math.min(s / 30, 1))); $('rec-time').textContent = `0:${String(Math.floor(s)).padStart(2, '0')}`; }, 200);
async function photo() {
  try {
    buzz(15); $('flashw').classList.add('on'); setTimeout(() => $('flashw').classList.remove('on'), 60);
    const src = stage === 'ar' ? 'data:image/jpeg;base64,' + await XR8.CanvasScreenshot.takeScreenshot() : flat.canvas.toDataURL('image/jpeg', 0.92);
    const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0); watermark(g, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92)), file = new File([blob], `living-ink-${++diag.photos}.jpg`, { type: 'image/jpeg' }), url = URL.createObjectURL(blob);
    $('shot-img').src = url; $('shot-save').href = url; $('shot-save').download = file.name; const can = !!(navigator.canShare && navigator.canShare({ files: [file] })); $('shot-share').hidden = !can; $('shot-share').onclick = () => navigator.share({ files: [file], title: 'Living Ink' }).catch(() => {}); sheet('shot', true);
  } catch (e) { console.error('photo', e); hint('That photo didn\'t save. Try again'); }
}
$('shot-close').onclick = () => sheet('shot', false);
{ const sh = $('b-shutter'); let hold = false, tm = 0; const rec = () => capture && capture.status === 'recording';
  sh.addEventListener('contextmenu', (e) => e.preventDefault());
  sh.addEventListener('pointerdown', (e) => { if (e.button > 0 || rec()) return; hold = true; try { sh.setPointerCapture(e.pointerId); } catch (err) { /* old Safari */ } clearTimeout(tm); tm = setTimeout(() => { if (hold && capture) capture.start(); }, 320); });
  sh.addEventListener('pointerup', () => { clearTimeout(tm); if (rec()) { hold = false; capture.stop(); return; } if (!hold) return; hold = false; photo(); });
  sh.addEventListener('pointercancel', () => { clearTimeout(tm); hold = false; if (rec()) capture.stop(); });
  sh.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); photo(); } }); }

// ---------------------------------------------------------------- start
function showError(title, body) { $('err-title').textContent = title; $('err-body').textContent = body; sheet('error', true); flushDiag(true); }
$('err-retry').onclick = () => location.reload();
$('err-flat').onclick = () => { location.search = '?flat'; };
function startFlat() { sound.init(); stage = diag.stage = 'flat'; $('b-light').hidden = true; flat.t.settle(); flat.t.clear(); for (let i = 0; i < 20; i++) flat.t.update(0.05, i); flat.ry = 0; flat.rx = 0; if (!capture) makeCapture(flat.canvas); $('splash').classList.add('gone'); setTimeout(() => { $('splash').hidden = true; }, 400); $('hud').hidden = false; buildLooks(); setMode('ready'); flat.t.sweep(); }

/** The engine asks Android for 640x480 on some browsers (Samsung Internet) and iPhones for a stream that may never deliver a frame:
    ask for a sharp 4:3 picture ourselves, and fall back to the engine's own request. ?cam=engine = leave it alone. */
function sharpCamera() {
  const md = navigator.mediaDevices; if (!md || md.__ink) return; md.__ink = true; const ask = md.getUserMedia.bind(md), size = IOS ? [1920, 1440] : [1440, 1080];
  md.getUserMedia = async (c) => {
    if (!c || !c.video) return ask(c); let s = null;
    if (params.get('cam') !== 'engine') try { s = await ask({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: size[0] }, height: { ideal: size[1] } } }); } catch (e) { if (e.name === 'NotAllowedError') throw e; }
    s ||= await ask(c); try { const v = s.getVideoTracks()[0].getSettings(); diag.cam = [v.width, v.height, v.frameRate && Math.round(v.frameRate)]; } catch (e) { /* not told */ } torchReady(s); return s;
  };
}
function sizeCanvas() { const w = Math.round(innerWidth * DRAW_DPR), h = Math.round(innerHeight * DRAW_DPR); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; if (tattoo) tattoo.setPixelHeight(h); } }
const xrReady = new Promise((ok) => (window.XR8 ? ok() : addEventListener('xrloaded', () => ok(), { once: true })));
const VIEWS = PICTURE && ['front', 'wide', 'top', 'low'];      // a flat picture needs no side views; an arm uses every one
const json = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
// The more pictures the engine holds at once, the longer each one takes, and hard ones (from the side, dark and blurred) stop
// being found at all. So while searching it takes turns: small groups with only the best views of each tattoo, which find nearly
// everything and so come round twice per lap, and between them the tattoos with all their pictures. Once it knows which tattoo it
// is (found or picked) it keeps to that one. A new tattoo goes into one QUICK group and one `every` turn.
const BEST = { ribs: ['front', 'gears', 'chest'], geisha: ['dusk', 'facew', 'side'], tri: ['low', 'sun', 'night'], pine: ['front', 'wide', 'duskw'], shield: ['front', 'nightf', 'nightl', 'nightr'] };
const best = (...ids) => (id, v) => ids.includes(id) && (BEST[id] || ['front', 'wide']).includes(v), every = (...ids) => (id) => ids.includes(id);
const QUICK = [best('hibiscus', 'king', 'sax', 'cross'), best('pine', 'tri', 'shield'), best('ribs', 'geisha')];
const TURNS = [...QUICK, every('hibiscus', 'king'), every('tri', 'pine'), every('shield'), ...QUICK, every('ribs'), every('geisha'), every('cross', 'sax')];
let targetList = [], focus = null, turn = 0, turnAt = 0, turnFrames = 0;
const targetSet = () => targetList.filter(({ name: n }) => { const cut = n.lastIndexOf('-'), id = n.slice(0, cut); return only || focus ? id === (only || focus) : TURNS[turn](id, n.slice(cut + 1)); });
function load() { turnAt = performance.now(); turnFrames = 0; XR8.XrController.configure({ imageTargetData: targetSet() }); }
function aim(id) { if (only || focus === id) return; focus = id; turn = 0; load(); }
/** one more tattoo made ready every half second, so finding it never costs a stutter */
let warmAt = 0;
function warm() { const n = performance.now(); if (n - warmAt < 500) return; warmAt = n; const t = TATTOOS.find((q) => artNow[q.id] && !AR[q.id]); if (t) try { arMake(t.id); renderer.compile(AR[t.id].root, camera, scene3); } catch (e) { console.warn('warm', e); } }
/** nothing in sight: move on to the next set once this one had a fair look */
function search() { if (only || focus) return; warm(); if (++turnFrames >= 14 && performance.now() - turnAt > 700) { turn = (turn + 1) % TURNS.length; load(); } }
const targetData = json('./targets/index.json').then(async (t) => { targets = t; for (const id in t) for (const v in t[id]) if (VIEWS && !VIEWS.includes(v)) delete t[id][v]; targetList = await Promise.all(Object.keys(t).flatMap((id) => Object.keys(t[id]).map((v) => json(`./targets/${id}-${v}.json`)))); }); targetData.catch(() => {});
const artNow = {};   // art that is here already: AR builds a tattoo the moment it is recognised
async function startAR() {
  $('b-start').disabled = true; $('b-start').textContent = 'Starting…'; sound.init();
  try { if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission(); } catch (e) { /* optional */ }
  try { await xrReady; await targetData; const got = await Promise.allSettled(TATTOOS.map((t) => getArt(t.id))); for (const g of got) if (g.status === 'fulfilled') artNow[g.value.id] = g.value; targetList = targetList.filter((d) => artNow[d.name.slice(0, d.name.lastIndexOf('-'))]); if (!targetList.length || (only && !artNow[only])) throw new Error('art'); } catch (e) { showError('Could not load the tattoo', 'Check your connection and try again.'); return; }
  sharpCamera(); sizeCanvas(); addEventListener('resize', sizeCanvas); addEventListener('orientationchange', () => setTimeout(sizeCanvas, 300));
  XR8.XrController.configure({ disableWorldTracking: true, imageTargetData: targetSet() });
  const dog = setTimeout(() => { if (!cameraUp) showError('The camera didn\'t start', 'Close other apps or tabs using the camera, allow camera access for this site, then try again.'); }, 15000);
  XR8.addCameraPipelineModules([XR8.GlTextureRenderer.pipelineModule(), XR8.Threejs.pipelineModule(), XR8.XrController.pipelineModule(), XR8.CanvasScreenshot.pipelineModule(), {
    name: PAGE,
    onStart: () => arScene(XR8.Threejs.xrScene()),
    onUpdate: () => { const n = performance.now(), dt = Math.min((n - (last || n)) / 1000, 0.05); last = n; if (scene3) arTick(dt); flushDiag(false); },
    onRender: () => { if (capture && stage === 'ar') capture.frame(); },
    onCameraStatusChange: ({ status }) => {
      if (status === 'hasVideo' && !cameraUp) {
        cameraUp = true; clearTimeout(dog); stage = diag.stage = 'ar'; flat.on = false; flat.canvas.style.display = 'none'; setTimeout(() => { if (flat.renderer) { removeEventListener('resize', flatSize); flat.renderer.dispose(); flat.renderer.forceContextLoss(); flat.renderer = null; } }, 80);
        capture = null; makeCapture(canvas); $('splash').classList.add('gone'); setTimeout(() => { $('splash').hidden = true; }, 400); $('hud').hidden = false; foundAt = performance.now(); setMode('find');
      }
      if (status === 'failed') { clearTimeout(dog); showError('The camera didn\'t start', 'Allow camera access for this site, and close other apps or tabs using the camera. On iPhone use Safari, on Android use Chrome.'); }
    },
    onException: (e) => { const m = String((e && e.message) || (e && e.type) || e); console.error('XR', e); diag.errors.push('XR: ' + m.slice(0, 200)); if (!cameraUp) showError('The camera didn\'t start', /session manager|not supported|unsupported|device/i.test(m) ? 'This browser can\'t open the AR camera. Open the page on your phone, or color it without the camera.' : 'Allow camera access, then try again.'); },
    listeners: [{ event: 'reality.imagefound', process: ({ detail }) => onTarget(detail) }, { event: 'reality.imageupdated', process: ({ detail }) => onTarget(detail) }, { event: 'reality.imagelost', process: ({ detail }) => lose(detail.name) }],
  }]);
  XR8.run({ canvas, allowedDevices: XR8.XrConfig.device().ANY, cameraConfig: { direction: XR8.XrConfig.camera().BACK } });
}

(async () => {
  const bar = $('load').firstElementChild; bar.style.width = '35%';
  let art; try { art = await getArt(only || 'hibiscus'); turnNo = TATTOOS.findIndex((t) => t.id === art.id); } catch (e) { console.error(e); showError('Could not load the tattoo', 'Check your connection and try again.'); return; }
  bar.style.width = '70%'; flatInit(art);
  if (PHONE && !params.has('flat')) {
    try { await Promise.race([xrReady.then(() => targetData), new Promise((_, no) => setTimeout(() => no(new Error('engine timeout')), 25000))]); $('b-start').textContent = 'Open the camera'; $('b-start').onclick = startAR; } catch (e) { diag.errors.push(String(e.message)); $('b-start').textContent = 'Color it'; $('b-start').onclick = startFlat; }
    $('b-flat').hidden = false; $('b-flat').onclick = startFlat;
  } else {
    $('b-start').textContent = 'Color it here'; $('b-start').onclick = startFlat;
    if (!PHONE) { const url = location.origin + location.pathname; try { $('qr').innerHTML = await window.QRCode.toString(url, { type: 'svg', margin: 0 }); $('desk').hidden = false; } catch (e) { console.warn('qr', e); } }
  }
  bar.style.width = '100%'; $('load').classList.add('done'); $('b-start').disabled = false;
  for (const t of TATTOOS) await getArt(t.id).catch(() => {});   // the others, one after the other, while the splash plays
})();

// ---------------------------------------------------------------- test log (previews / localhost, or ?diag): GET /api/ar/kc-diag?limit=20
let sentAt = 0;
function flushDiag(force) {
  const n = performance.now(); if (!LOG_ON || mode === 'splash' || (!force && n - sentAt < 10000)) return; sentAt = n;
  const body = JSON.stringify({ ...diag, fps: fpsT ? +(fpsN / fpsT).toFixed(1) : null, mode, tattoo: T() ? T().id : null, coloured: T() ? T().coloured : 0, screen: [innerWidth, innerHeight, devicePixelRatio], note: params.get('note') || '' });
  try { if (!(navigator.sendBeacon && navigator.sendBeacon('/api/ar/kc-diag', new Blob([body], { type: 'application/json' })))) fetch('/api/ar/kc-diag', { method: 'POST', body, keepalive: true }); } catch (e) { /* offline */ }
}
addEventListener('pagehide', () => flushDiag(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) flushDiag(true); });
addEventListener('error', (e) => diag.errors.push(String(e.message).slice(0, 200)));
if (params.has('test')) window.__ink = { TS, AR, choose, torch, flatShow, get only() { return only; }, get turn() { return turn; }, diag, flat, flatStep, setMode, get T() { return T(); }, get mode() { return mode; }, get seen() { return seen; }, get active() { return active; }, get root() { return root; }, get camera() { return camera; } };
