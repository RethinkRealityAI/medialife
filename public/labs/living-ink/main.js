// Living Ink (/labs/living-ink/): the page around tattoo.js.
// Two stages show the same tattoo: AR (open-source 8th Wall image targets, on the real arm) and FLAT (a porcelain arm
// in 3D: the splash, computers, and anyone who can't use the camera). Colours carry over from one to the other.
import * as THREE from 'three';
import { loadArt, createTattoo, LOOKS, ART_W, ART_H } from './tattoo.js';
import { ColaCapture } from '/evade/cola-run-lab/assets/capture-core.js';
window.THREE = THREE;   // XR8.Threejs looks for a global THREE

const $ = (id) => document.getElementById(id), params = new URLSearchParams(location.search);
const PAGE = 'living-ink', DEBUG = params.has('debug');
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const PHONE = IOS || /Android|Mobile/i.test(navigator.userAgent) || params.has('desktop');
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz = (n) => { try { navigator.vibrate && navigator.vibrate(n); } catch (e) { /* not supported */ } };

// ---------------------------------------------------------------- targets: three crops of one photo, in art pixels [x0, y0, x1, y1]
// Whole tattoo first; the top and bottom crops keep it going when the phone is close.
const TARGETS = { 'tattoo-full': [-91, 320, 884, 1620], 'tattoo-top': [85, 318, 705, 1145], 'tattoo-low': [72, 806, 702, 1646] };
// ?picture: the target is flat (a print or a screen, from /target/), not a round arm.
const PICTURE = params.has('picture');
// A round arm shown to a flat-picture tracker reads as turned only about half as far as it is. Measured in the
// simulator against known angles (README): turn the tattoo this much further and sink it a little, slip at 30 deg 8 px -> 2 px.
const TURN = PICTURE ? 0 : 0.8, SINK = PICTURE ? 0 : 0.008;
const GRACE_MS = 120, STALE_MIN = 120, STALE_MAX = 300, DRAW_DPR = Math.min(devicePixelRatio || 1, parseFloat(params.get('dpr')) || 1);

// ---------------------------------------------------------------- state
let art, tattoo = null, camera = null, stage = 'flat', mode = 'splash', tool = 'fill', colour = '#f5265e', cameraUp = false, everFound = false;
const LOG_ON = !params.has('nolog') && (params.has('diag') || /^(localhost$|127\.|deploy-preview-)/.test(location.hostname));
const diag = { page: PAGE, picture: PICTURE, sid: Math.random().toString(36).slice(2, 12), t0: Date.now(), targets: {}, fills: 0, strokes: 0, lives: 0, photos: 0, clips: 0, stage: 'flat', errors: [] }; let fpsN = 0, fpsT = 0;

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
  if (name === 'bird') [8, 9, 8, 9].forEach((n, i) => sound.note(SCALE[n] * 2, i * 0.09, 0.16, 0.08, 'sine'));
}

// ---------------------------------------------------------------- FLAT stage
const flat = { canvas: $('flat'), renderer: null, scene: null, cam: null, t: null, ry: 0, rx: 0, vy: 0, last: 0, on: false };
function flatInit() {
  const r = flat.renderer = new THREE.WebGLRenderer({ canvas: flat.canvas, antialias: true, preserveDrawingBuffer: true });
  r.setClearColor(0x1d2a2e); flat.scene = new THREE.Scene(); flat.cam = new THREE.PerspectiveCamera(30, 1, 0.02, 5);
  flat.t = createTattoo(art, { paper: true, calm: CALM }); flat.t.onEvent = onTattoo; flat.scene.add(flat.t.group);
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
  const hFit = 0.262 * H / room / 2 / tan, wFit = 0.135 / 2 / tan / flat.cam.aspect; flat.z = Math.max(hFit, wFit);
  const span = 2 * flat.z * tan; flat.ox = !wide ? 0 : mode === 'splash' ? -span * flat.cam.aspect * 0.2 : H < 560 ? -span * flat.cam.aspect * 0.11 : 0; flat.oy = ((top + bottom) / 2 / H - 0.5) * span; flat.cam.updateProjectionMatrix();
}
function flatLoop() {
  if (!flat.on) return; requestAnimationFrame(flatLoop); const now = performance.now(), dt = Math.min((now - (flat.last || now)) / 1000, 0.05); flat.last = now; flatStep(dt, now / 1000);
}
let show = 0;
function flatStep(dt, time) {
  const g = flat.t.group; if (mode === 'splash') { show += dt; flat.ry = Math.sin(time * 0.35) * 0.32; flat.rx = 0.04; if (show > 1.4 && !flat.t.alive) { flat.t.bringToLife('tropical'); } else if (show > 19) { show = 0; flat.t.settle(); setTimeout(() => { if (mode === 'splash') flat.t.clear(); }, 700); } }
  else if (!drag) { flat.ry += flat.vy; flat.vy *= 0.94; if (mode === 'alive' && !CALM) flat.ry += Math.sin(time * 0.35) * 0.0012; }
  flat.ry = Math.min(Math.max(flat.ry, -0.95), 0.95);
  g.rotation.set(flat.rx, flat.ry, 0); flat.cam.position.set(flat.ox, flat.oy, flat.z); flat.t.update(dt, time); flat.renderer.render(flat.scene, flat.cam); if (capture && mode !== 'splash') capture.frame(); fpsN++; fpsT += dt; flushDiag(false);
}

// ---------------------------------------------------------------- AR stage
const TS = {}; let root = null, active = null, renderer = null, last = 0;
const tp = new THREE.Vector3(), tq = new THREE.Quaternion(), off = new THREE.Vector3(), look = new THREE.Vector3(), extra = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0); let snap = true, seen = false;
function arScene({ scene, camera: c, renderer: r }) {
  camera = c; renderer = r; r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NoToneMapping;
  camera.position.set(0, 0, 0); camera.quaternion.identity(); XR8.XrController.updateCameraProjectionMatrix({ origin: camera.position, facing: camera.quaternion });
  root = new THREE.Group(); root.visible = false; scene.add(root);
  tattoo = createTattoo(art, { calm: CALM, depth: PICTURE ? 0.02 : undefined }); tattoo.onEvent = onTattoo; root.add(tattoo.group); tattoo.setPixelHeight(canvas.height);
  for (const [name, [x0, y0, x1, y1]] of Object.entries(TARGETS)) {
    // the engine sees a flat picture; the arm is round. Its plane sits at the average height of the skin it shows.
    let z = 0, n = 0; for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) { const x = Math.max(x0, 100) + (Math.min(x1, 690) - Math.max(x0, 100)) * i / 12, s = tattoo.surf(x, y0 + (y1 - y0) * j / 12); z += s.p.z; n++; }
    const U = tattoo.U; TS[name] = { h: (y1 - y0) * U, off: new THREE.Vector3(-((x0 + x1) / 2 - ART_W / 2) * U, -(ART_H / 2 - (y0 + y1) / 2) * U, -z / n), tracked: false, at: 0, since: 0, gap: 40, lostAt: -1e9, p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 };
    diag.targets[name] = { found: 0, lost: 0, firstFoundS: null, trackedS: 0 };
    if (DEBUG) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry((x1 - x0) * U, (y1 - y0) * U)), new THREE.LineBasicMaterial({ color: 0x00ff88 })); e.position.copy(TS[name].off).negate(); tattoo.group.add(e); }
  }
  // compile every shader now, on the first frame, not in the middle of the animation
  try { r.compile(scene, camera); } catch (e) { console.warn('compile', e); }
}
function onTarget(d) {
  const t = TS[d.name]; if (!t) return; const now = performance.now();
  t.p.set(d.position.x, d.position.y, d.position.z); t.q.set(d.rotation.x, d.rotation.y, d.rotation.z, d.rotation.w); t.s = d.scale * (d.scaledHeight || 1) / t.h;
  if (!t.tracked) { t.since = now; const g = diag.targets[d.name]; g.found++; g.firstFoundS ??= +((Date.now() - diag.t0) / 1000).toFixed(1); } else t.gap += (Math.min(Math.max(now - t.at, 8), 400) - t.gap) * 0.2;
  t.tracked = true; t.at = now;
}
const lose = (n) => { const t = TS[n]; if (t && t.tracked) { t.tracked = false; t.lostAt = performance.now(); diag.targets[n].lost++; } };
function arTick(dt) {
  const now = performance.now();
  for (const n in TS) { const t = TS[n]; if (t.tracked && now - t.at > Math.min(Math.max(t.gap * 3, STALE_MIN), STALE_MAX)) lose(n); if (t.tracked) diag.targets[n].trackedS += dt; }
  // one picture drives the tattoo at a time: keep it while it is seen, prefer the whole tattoo once it has settled
  const cur = active && TS[active], full = TS['tattoo-full'];
  if (!cur || !cur.tracked) { const next = Object.keys(TS).find((n) => TS[n].tracked); if (next) active = next; } else if (active !== 'tattoo-full' && full.tracked && now - full.since > 400) active = 'tattoo-full';
  const t = active && TS[active], shown = !!t && (t.tracked || now - t.lostAt < GRACE_MS);
  if (t && t.tracked) {
    // which way we look at it, in the arm's own frame; then the round-arm correction (see TURN)
    look.copy(camera.position).sub(t.p).applyQuaternion(tq.copy(t.q).invert()); const yaw = Math.min(Math.max(Math.atan2(-look.x, look.z), -0.5), 0.5);
    off.copy(t.off); off.z -= SINK * Math.abs(yaw); extra.setFromAxisAngle(UP, yaw * TURN); off.applyQuaternion(extra);
    tq.copy(t.q); tp.copy(t.p).add(off.multiplyScalar(t.s).applyQuaternion(tq)); tq.multiply(extra);
    const c = (v) => Math.min(Math.max(v, 0.5), 1), aP = snap ? 1 : c(root.position.distanceTo(tp) / t.s / 0.0015), aR = snap ? 1 : c(root.quaternion.angleTo(tq) / 0.03), aS = snap ? 1 : c(Math.abs(root.scale.x - t.s) / t.s / 0.02);
    root.position.lerp(tp, aP); root.quaternion.slerp(tq, aR); root.scale.setScalar(THREE.MathUtils.lerp(root.scale.x, t.s, aS)); snap = false;
  }
  root.visible = shown; if (!shown) snap = true;
  if (shown) { tattoo.update(dt, now / 1000); if (!seen) { if (mode === 'ready' || !everFound) tattoo.sweep(); if (!everFound) { everFound = true; sound.note(523, 0, 0.8, 0.12, 'sine'); sound.note(784, 0.1, 0.9, 0.1, 'sine'); buzz(12); setMode('ready'); } } }
  if (shown !== seen) { seen = shown; refresh(); }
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
  if (lost) hint(everFound ? 'Point back at the tattoo' : 'Point at the tattoo');
  else if (mode === 'ready') hint('Color it, or bring it to life');
  else if (colouring) hint(hintFor > performance.now() || !T().coloured ? (tool === 'fill' ? 'Tap a petal or leaf' : 'Paint with your finger') : '');
  else if (mode === 'alive') hint(hintFor > performance.now() ? 'Tap a flower' : '');
  else hint('');
}
function setMode(m) { mode = m; document.body.dataset.mode = m; hintFor = performance.now() + 7000; if (m === 'alive') hintFor += 6000; refresh(); if (stage === 'flat') flatSize(); }
setInterval(() => { if (mode !== 'splash') refresh(); }, 500);

$('b-left').onclick = () => {
  if (mode === 'color') { if (T().undo()) { sound.note(220, 0, 0.3, 0.15); buzz(6); } refresh(); return; }
  if (T().alive) T().settle(); setMode('color');
};
$('b-right').onclick = () => {
  const t = T(); sound.init(); endDrag();
  if (mode === 'alive') { t.settle(); setTimeout(() => { if (mode === 'alive') t.bringToLife(); }, 750); } else t.bringToLife();
  diag.lives++; setMode('alive');
};
const SWATCHES = [['Hibiscus red', '#f5265e'], ['Coral', '#ff6a3d'], ['Marigold', '#ffb01f'], ['Lemon', '#ffe45c'], ['Cream', '#fff3dc'], ['Leaf', '#35b85c'], ['Jungle', '#0e7a55'],
  ['Teal', '#12b5b0'], ['Sky', '#6fd0ff'], ['Ocean', '#1c5fd6'], ['Violet', '#7a4bf0'], ['Orchid', '#ee55c8'], ['Night', '#17324a'], ['Eraser, back to ink', null]];
for (const [name, c] of SWATCHES) {
  const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.setAttribute('aria-label', name); b.setAttribute('aria-checked', String(c === colour)); b.innerHTML = c ? `<i style="--c:${c}"></i>` : '<i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><path d="m8.5 19.5-5-5L14 4l6.5 6.5-9 9z"/><path d="m9 9 6.5 6.5M8.5 19.5H21"/></svg></i>'; if (!c) b.className = 'era';
  b.onclick = () => { colour = c; for (const o of $('swatches').children) o.setAttribute('aria-checked', String(o === b)); buzz(5); }; $('swatches').append(b);
}
for (const [k, L] of Object.entries(LOOKS)) {
  const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(k === 'tropical')); b.innerHTML = `<span>${L.chip.map((c) => `<i style="--c:${c}"></i>`).join('')}</span>${L.label}`;
  b.onclick = () => { for (const o of $('looks').children) o.setAttribute('aria-checked', String(o === b)); T().bringToLife(k); buzz(8); }; $('looks').append(b);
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
  else if (mode === 'alive') T().poke(d.part.group);
  refresh();
}
for (const el of [canvas, flat.canvas]) { el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', endDrag); el.addEventListener('contextmenu', (e) => e.preventDefault()); }

// options
const sheet = (id, open) => { $(id).hidden = !open; };
$('b-opts').onclick = () => { $('o-swap').querySelector('b').textContent = stage === 'ar' ? 'Without the camera' : 'Use the camera'; $('o-swap').querySelector('span').textContent = stage === 'ar' ? 'Color it on a 3D arm' : 'Point at the tattoo'; $('o-swap').hidden = !PHONE; sheet('opts', true); $('o-close').focus(); };
$('o-close').onclick = () => sheet('opts', false);
$('o-sound').onclick = () => { sound.set(!sound.on); $('o-sound').setAttribute('aria-pressed', String(sound.on)); $('o-sound').lastElementChild.textContent = sound.on ? 'On' : 'Off'; };
$('o-clear').onclick = () => { const t = T(); const go = () => t.clear(); if (t.alive) { t.settle(); setTimeout(go, 650); } else go(); sheet('opts', false); setMode('ready'); };
$('o-swap').onclick = () => { sheet('opts', false); if (stage === 'ar') { location.search = '?flat'; } else startAR(); };
addEventListener('keydown', (e) => { if (e.key === 'Escape') { sheet('opts', false); sheet('shot', false); } });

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
function startFlat() { sound.init(); stage = diag.stage = 'flat'; flat.t.settle(); flat.t.clear(); for (let i = 0; i < 20; i++) flat.t.update(0.05, i); flat.ry = 0; flat.rx = 0; if (!capture) makeCapture(flat.canvas); $('splash').classList.add('gone'); setTimeout(() => { $('splash').hidden = true; }, 400); $('hud').hidden = false; setMode('ready'); flat.t.sweep(); }

function iosCamera() {   // iPhone: the engine's own request can open a stream that never delivers a frame
  const md = navigator.mediaDevices; if (!IOS || !md || md.__ink) return; md.__ink = true; const ask = md.getUserMedia.bind(md);
  md.getUserMedia = async (c) => { if (!c || !c.video) return ask(c); try { return await ask({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } }); } catch (e) { if (e.name === 'NotAllowedError') throw e; return ask(c); } };
}
function sizeCanvas() { const w = Math.round(innerWidth * DRAW_DPR), h = Math.round(innerHeight * DRAW_DPR); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; if (tattoo) tattoo.setPixelHeight(h); } }
const xrReady = new Promise((ok) => (window.XR8 ? ok() : addEventListener('xrloaded', () => ok(), { once: true })));
const targetData = Promise.all(Object.keys(TARGETS).map((n) => fetch(`./targets/${n}.json`).then((r) => { if (!r.ok) throw new Error(n + ' ' + r.status); return r.json(); }))); targetData.catch(() => {});
async function startAR() {
  $('b-start').disabled = true; $('b-start').textContent = 'Starting…'; sound.init();
  try { if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission(); } catch (e) { /* optional */ }
  let data; try { await xrReady; data = await targetData; } catch (e) { showError('Could not load the tattoo', 'Check your connection and try again.'); return; }
  iosCamera(); sizeCanvas(); addEventListener('resize', sizeCanvas); addEventListener('orientationchange', () => setTimeout(sizeCanvas, 300));
  XR8.XrController.configure({ disableWorldTracking: true, imageTargetData: data });
  const dog = setTimeout(() => { if (!cameraUp) showError('The camera didn\'t start', 'Close other apps or tabs using the camera, allow camera access for this site, then try again.'); }, 15000);
  XR8.addCameraPipelineModules([XR8.GlTextureRenderer.pipelineModule(), XR8.Threejs.pipelineModule(), XR8.XrController.pipelineModule(), XR8.CanvasScreenshot.pipelineModule(), {
    name: PAGE,
    onStart: () => arScene(XR8.Threejs.xrScene()),
    onUpdate: () => { const n = performance.now(), dt = Math.min((n - (last || n)) / 1000, 0.05); last = n; if (root) arTick(dt); flushDiag(false); },
    onRender: () => { if (capture && stage === 'ar') capture.frame(); },
    onCameraStatusChange: ({ status }) => {
      if (status === 'hasVideo' && !cameraUp) {
        cameraUp = true; clearTimeout(dog); stage = diag.stage = 'ar'; flat.on = false; flat.canvas.style.display = 'none'; setTimeout(() => { if (flat.renderer) { removeEventListener('resize', flatSize); flat.renderer.dispose(); flat.renderer.forceContextLoss(); flat.renderer = null; } }, 80);
        capture = null; makeCapture(canvas); $('splash').classList.add('gone'); setTimeout(() => { $('splash').hidden = true; }, 400); $('hud').hidden = false; setMode('find');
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
  try { art = await loadArt(import.meta.url); } catch (e) { console.error(e); showError('Could not load the tattoo', 'Check your connection and try again.'); return; }
  bar.style.width = '70%'; flatInit();
  if (PHONE && !params.has('flat')) {
    try { await Promise.race([xrReady.then(() => targetData), new Promise((_, no) => setTimeout(() => no(new Error('engine timeout')), 25000))]); $('b-start').textContent = 'Open the camera'; $('b-start').onclick = startAR; } catch (e) { diag.errors.push(String(e.message)); $('b-start').textContent = 'Color it'; $('b-start').onclick = startFlat; }
    $('b-flat').hidden = false; $('b-flat').onclick = startFlat;
  } else {
    $('b-start').textContent = 'Color it here'; $('b-start').onclick = startFlat;
    if (!PHONE) { const url = location.origin + location.pathname; try { $('qr').innerHTML = await window.QRCode.toString(url, { type: 'svg', margin: 0 }); $('desk').hidden = false; } catch (e) { console.warn('qr', e); } }
  }
  bar.style.width = '100%'; $('load').classList.add('done'); $('b-start').disabled = false;
})();

// ---------------------------------------------------------------- test log (previews / localhost, or ?diag): GET /api/ar/kc-diag?limit=20
let sentAt = 0;
function flushDiag(force) {
  const n = performance.now(); if (!LOG_ON || mode === 'splash' || (!force && n - sentAt < 10000)) return; sentAt = n;
  const body = JSON.stringify({ ...diag, fps: fpsT ? +(fpsN / fpsT).toFixed(1) : null, mode, coloured: T() ? T().coloured : 0, screen: [innerWidth, innerHeight, devicePixelRatio], note: params.get('note') || '' });
  try { if (!(navigator.sendBeacon && navigator.sendBeacon('/api/ar/kc-diag', new Blob([body], { type: 'application/json' })))) fetch('/api/ar/kc-diag', { method: 'POST', body, keepalive: true }); } catch (e) { /* offline */ }
}
addEventListener('pagehide', () => flushDiag(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) flushDiag(true); });
addEventListener('error', (e) => diag.errors.push(String(e.message).slice(0, 200)));
if (params.has('test')) window.__ink = { TS, diag, flat, flatStep, setMode, get T() { return T(); }, get mode() { return mode; }, get seen() { return seen; }, get active() { return active; }, get root() { return root; }, get camera() { return camera; } };
