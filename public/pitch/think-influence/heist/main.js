// Brainrot Heist: from the mystery pack (image target) to a game on your floor (world tracking), one engine session.
//
//  1. find     Point at the Steal a Brainrot x PhatMojo pack. Rays burst behind it and Bananito Bandito jumps out of
//              the box. (No pack: "Play without it" skips straight to the floor.)
//  2. found    "Start the heist".
//  3. grow     Bananito leaves the pack and floats out in front of the phone.
//  4. placing  "Point at the floor": your base hovers over a ring, pinch to size it, "Drop your base".
//  5. drop     The base slams down, Bananito hops onto the first pedestal (your first steal is free), 3-2-1.
//  6. play     45 seconds. Brainrots walk the red carpet: tap one to steal it into your base ($/s). Raiders run in to
//              take your best one: tap them first. A Secret brainrot walks out near the end.
//  7. end      Your base, your $/s, and the in-game reward the pack unlocks (demo code). Steal again / Move base.
//
// The engine is 8th Wall's distributed engine binary (Niantic Spatial licence): image targets and SLAM in one session,
// the target pose in the same world frame as the floor (pattern from /evade/bobo-hoops/, immersive skill).
import * as THREE from 'three';
import { createHeist, addLights, money, RARITY } from './world.js?v=2';
import { ColaCapture } from '/evade/cola-run-lab/assets/capture-core.js?v=4';

window.THREE = THREE;
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const LIVE_SITE = /(^|\.)medialife\.ai$/i.test(location.hostname);
const PHONE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const easeOutBack = (x) => { x = clamp(x, 0, 1); const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const easeInOut = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* none */ } };
const store = { get(k, d) { try { const v = localStorage.getItem('brainrot-heist-' + k); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('brainrot-heist-' + k, String(v)); } catch (e) { /* none */ } } };

const BASE_MIN = 0.45, BASE_MAX = 1.6;
let baseW = clamp(+store.get('base', 0.65) || 0.65, BASE_MIN, BASE_MAX);   // the base's width on the floor, metres
const CAM_H = 1.3;

// ---------------------------------------------------------------- sound (made here, no files)
const sound = {
  ctx: null, on: store.get('sound', '1') === '1', master: null,
  init() { try { this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)(); this.ctx.resume(); if (!this.master) { this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination); } } catch (e) { /* no audio */ } },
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
    const f1 = this.ctx.createBiquadFilter(); f1.type = 'highpass'; f1.frequency.value = hp; const f2 = this.ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp;
    s.connect(f1).connect(f2).connect(g).connect(this.master); s.start(this.ctx.currentTime + when);
  },
  burst() { this.tone(180, 900, 0.5, 0.14, 'sawtooth'); this.noise(0.6, 0.1, 800, 9000); [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.12, 0.06, 'square', 0.25 + i * 0.07)); },
  boing() { this.tone(300, 900, 0.18, 0.12, 'triangle'); },
  thud() { this.tone(120, 40, 0.35, 0.3, 'sine'); this.noise(0.25, 0.14, 60, 900); },
  click() { this.tone(1200, 900, 0.05, 0.05, 'triangle'); },
  steal(r) { const n = { common: 2, rare: 3, epic: 3, legendary: 4, mythic: 4, secret: 5 }[r] || 2; [784, 988, 1175, 1568, 2093].slice(0, n).forEach((f, i) => this.tone(f, f, 0.1, 0.06, 'square', i * 0.05)); this.noise(0.15, 0.05, 2000, 9000); },
  coin() { this.tone(1568, 2093, 0.08, 0.05, 'square'); },
  alarm() { for (let i = 0; i < 4; i++) this.tone(880, 660, 0.16, 0.06, 'square', i * 0.2); },
  bonk() { this.tone(220, 80, 0.2, 0.2, 'square'); this.noise(0.12, 0.1, 400, 3000); },
  lost() { this.tone(500, 180, 0.5, 0.1, 'sawtooth'); },
  secret() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone(f, f * 1.01, 0.22, 0.05, 'triangle', i * 0.09)); },
  tick() { this.tone(1000, 1000, 0.05, 0.04, 'square'); },
  go() { this.tone(660, 1320, 0.3, 0.1, 'square'); },
  end() { [784, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.16, 0.07, 'square', i * 0.12)); },
};

// ---------------------------------------------------------------- loading
const getJson = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(r.status + ' ' + u); return r.json(); });
const assets = getJson('targets/sabr-pack.json').then((t) => [t]);
const xrReady = new Promise((res) => (window.XR8 ? res() : window.addEventListener('xrloaded', () => res(), { once: true })));
let loaded = false;
Promise.all([assets, xrReady]).then(() => { loaded = true; $('b-start').disabled = false; $('b-start').textContent = 'Start'; $('load').hidden = true; })
  .catch((e) => showError('Couldn\'t load the heist', String((e && e.message) || e)));
setTimeout(() => { if (!window.XR8) showError('The AR engine didn\'t load', 'Check your connection and try again.'); }, 30000);

// the splash hero: the same base, playing itself
let dio = null;
import('./diorama.js?v=2').then(({ mountDiorama }) => { if (!started) dio = mountDiorama($('hero'), { auto: true, floor: null }); }).catch(() => { /* the splash still works */ });

// ---------------------------------------------------------------- scene
let scene, camera, renderer, canvas = $('cam');
const H = createHeist(THREE, { roundSecs: 45 });
const world = new THREE.Group();                // the base on the floor (metres): scale = baseW
const A = new THREE.Group();                    // follows the pack (units: the pack's height = 1)
let hero = null;                                // Bananito: pops out of the pack, then rides to the base
const rays = new THREE.Group();
const reticle = new THREE.Group();
const ray = new THREE.Raycaster(), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion();

function buildScene(xr) {
  ({ scene, camera, renderer } = xr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  addLights(THREE, scene);
  camera.position.set(0, CAM_H, 0); camera.quaternion.identity();
  XR8.XrController.updateCameraProjectionMatrix({ origin: camera.position, facing: camera.quaternion });
  scene.add(A); A.visible = false;
  // the pack burst: flat yellow and white rays behind the box
  const rm = [new THREE.MeshBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false })];
  for (let i = 0; i < 16; i++) { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.07, 1, 0, 0.07, 1, 0], 3)); const m = new THREE.Mesh(g, rm[i % 2]); m.rotation.z = (i / 16) * Math.PI * 2; rays.add(m); }
  rays.position.set(0, 0.05, -0.01); rays.scale.setScalar(0.001); A.add(rays);
  hero = H.makeCharacter('bananito'); hero.visible = false; A.add(hero);
  // the base
  world.add(H.root); world.visible = false; scene.add(world);
  // floor ring
  const ringM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 56), ringM), dot = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), ringM);
  for (const m of [ring, dot]) { m.rotation.x = -Math.PI / 2; reticle.add(m); }
  reticle.visible = false; scene.add(reticle);
  H.warm(renderer, camera);
}

// ---------------------------------------------------------------- image target
let TGT = null;
const pose = { tracked: false, at: 0, p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, gap: 40 };
function onTarget(d) {
  if (d.name !== 'sabr-pack') return;
  pose.q.set(d.rotation.x, d.rotation.y, d.rotation.z, d.rotation.w); pose.p.set(d.position.x, d.position.y, d.position.z);
  pose.s = d.scale * (d.scaledHeight || 1);                                          // the pack's height in world units
  const now = performance.now(); if (pose.tracked) pose.gap += (clamp(now - pose.at, 8, 400) - pose.gap) * 0.2; else diag.found++;
  pose.tracked = true; pose.at = now;
}
function onLost(d) { if (d.name === 'sabr-pack' && pose.tracked) { pose.tracked = false; diag.lost++; } }
let snap = true;
function tickTarget(now) {
  if (pose.tracked && now - pose.at > clamp(pose.gap * 3, 120, 300)) pose.tracked = false;
  if (mode !== 'find' && mode !== 'found') return;
  const on = pose.tracked;
  if (on) {
    if (snap) { A.position.copy(pose.p); A.quaternion.copy(pose.q); A.scale.setScalar(pose.s); snap = false; }
    else { A.position.lerp(pose.p, 0.6); A.quaternion.slerp(pose.q, 0.6); A.scale.setScalar(lerp(A.scale.x, pose.s, 0.5)); }
    if (mode === 'find') found();
  } else snap = true;
  A.visible = on;
  $('b-go').hidden = !(mode === 'found' && on && reveal.t > 1.2);
  if (mode === 'found') hint(on ? '' : 'Point at the pack');
}

// ---------------------------------------------------------------- the flow
let mode = 'idle';
function setMode(m) {
  mode = m; $('hud').dataset.mode = m; diag.steps.push([m, Math.round(performance.now())]);
  $('b-move').hidden = !(m === 'play' || m === 'count' || m === 'drop' || m === 'over');
  $('b-nopack').hidden = m !== 'find';
  $('b-place').hidden = m !== 'placing';
  $('board').hidden = !(m === 'play' || m === 'count' || m === 'over');
  if (m !== 'found') $('b-go').hidden = true;
  $('size').hidden = m !== 'placing';
}
const reveal = { t: 0 };
function found() {
  setMode('found'); reveal.t = 0; hint('');
  hero.visible = true; hero.position.set(0, -0.2, 0.02); hero.scale.setScalar(0.001); hero.rotation.set(0, 0, 0);
  sound.burst(); buzz([30, 40, 60]);
  postStep('found');
}
function tickReveal(dt) {
  if (mode !== 'found') return;
  reveal.t += dt; const t = reveal.t;
  // rays grow and spin behind the pack
  rays.scale.setScalar(0.6 * easeOutBack(t / 0.5)); rays.rotation.z += dt * 0.9;
  // Bananito jumps out of the box and lands standing up at its front, then bobs and waves
  const k = clamp(t / 0.7, 0, 1);
  hero.scale.setScalar(0.3 * easeOutBack(k));
  hero.position.set(0, lerp(-0.1, 0.22, easeInOut(k)) + Math.sin(k * Math.PI) * 0.3, lerp(0.02, 0.16, k));
  hero.rotation.y = (1 - k) * Math.PI * 2;
  if (t > 0.7) { const b = hero.userData.body; b.position.y = Math.abs(Math.sin(t * 6)) * 0.06; b.rotation.z = Math.sin(t * 6) * 0.1; }
  if (t > 0.72 && !reveal.boing) { reveal.boing = true; sound.boing(); }
  if (t > 1.2 && !reveal.hinted) { reveal.hinted = true; }
}
// Bananito leaves the pack: same place on screen, then floats to a comfortable distance in front of the phone
const fly = { t: -1, from: new THREE.Vector3(), to: new THREE.Vector3(), s0: 1, s1: 1 };
function takeOff() {
  if (mode !== 'found') return;
  sound.click(); buzz(15);
  scene.attach(hero); A.visible = false;
  hero.getWorldPosition(fly.from); fly.s0 = hero.scale.x;
  setMode('placing'); fly.t = 0; hint('Point at the floor');
  postStep('heist');
}
function skipPack() {
  sound.init(); sound.click();
  scene.add(hero); hero.visible = true; A.visible = false;
  camera.getWorldDirection(_v); fly.from.copy(camera.position).addScaledVector(_v, 0.6); fly.s0 = 0.001; hero.position.copy(fly.from); hero.scale.setScalar(0.001);
  setMode('placing'); fly.t = 0; hint('Point at the floor');
  postStep('nopack');
}
// where the base hovers while placing; Bananito hovers above its first pedestal
function tickFloor(dt) {
  if (mode !== 'placing') { reticle.visible = false; return; }
  let ok = false;
  if (testFloor) ok = true;
  else {
    ray.setFromCamera(new THREE.Vector2(0, -0.2), camera);
    if (ray.ray.intersectPlane(floorPlane, hit)) { const d = hit.distanceTo(camera.position); ok = d > 0.4 && d < 6; }
    if (ok) { if (!reticle.visible) reticle.position.copy(hit); else reticle.position.lerp(hit, 1 - Math.exp(-14 * dt)); reticle.position.y = 0.002; }
  }
  reticle.visible = ok; reticle.scale.setScalar(baseW * 0.62);
  world.visible = ok;
  if (ok) {
    world.position.copy(reticle.position); world.position.y = 0.03 + Math.sin(performance.now() / 300) * 0.01;
    world.rotation.y = Math.atan2(camera.position.x - world.position.x, camera.position.z - world.position.z);
    world.scale.setScalar(baseW);
  }
  $('b-place').disabled = !ok;
  $('size').textContent = `Base ${Math.round(baseW * 100)} cm wide · pinch to resize`;
  // Bananito: from where he was to above the base, shrinking to his game size
  if (fly.t >= 0) {
    fly.t += dt;
    const k = easeInOut(fly.t / 0.9);
    if (ok) { world.updateMatrixWorld(true); const s = H.slots[0]; fly.to.set(s.x, s.y + 0.25, s.z); world.localToWorld(fly.to); fly.s1 = H.CH * baseW; }
    else { camera.getWorldDirection(_v); fly.to.copy(camera.position).addScaledVector(_v, 0.7); fly.to.y -= 0.12; fly.s1 = 0.1; }
    hero.position.lerpVectors(fly.from, fly.to, k); hero.scale.setScalar(lerp(fly.s0, fly.s1, k));
    hero.rotation.set(0, world.rotation.y + Math.sin(performance.now() / 500) * 0.3, 0);
    if (k >= 1) { fly.from.copy(hero.position); fly.t = 0.9; fly.s0 = hero.scale.x; hero.position.copy(fly.to); hero.scale.setScalar(fly.s1); }
  }
}
const drop = { t: -1, y0: 0 };
function placeBase() {
  if (mode !== 'placing' || !reticle.visible) return;
  sound.click(); store.set('base', baseW.toFixed(2));
  drop.t = 0; drop.y0 = world.position.y + 0.25 * baseW; world.position.y = drop.y0;
  setMode('drop'); hint(''); fly.t = -1;
  postStep('placed');
}
function tickDrop(dt) {
  if (mode !== 'drop') return;
  drop.t += dt;
  const k = clamp(drop.t / 0.32, 0, 1);
  world.position.y = lerp(drop.y0, 0, k * k);
  if (k >= 1 && !drop.landed) { drop.landed = true; sound.thud(); buzz(60); world.scale.set(baseW * 1.06, baseW * 0.86, baseW * 1.06); H.poof(new THREE.Vector3(0, 0.03, 0.05), 0xffffff, 16, 0.7); }
  if (drop.landed) world.scale.lerp(_v.setScalar(baseW), 1 - Math.exp(-12 * dt));
  if (drop.t > 1.0) countdown();
}

const cd = { t: -1, n: 4 };
function countdown() {
  if (mode !== 'drop') return;
  setMode('count'); cd.t = 0; cd.n = 4; drawBoard(true);
}
function tickCount(dt) {
  if (mode !== 'count') return;
  cd.t += dt; const n = 3 - Math.floor(cd.t / 0.7);
  if (n !== cd.n) { cd.n = n; if (n > 0) { banner(String(n)); sound.tick(); } else { banner('Steal!', 'gold'); sound.go(); buzz(30); startPlay(); } }
}
function startPlay() {
  H.start(); setMode('play'); hint('Tap a brainrot to steal it');
  setTimeout(() => { if (mode === 'play') hint(''); }, 3500);
  // the pack's brainrot is your first: it walks out first, right in front of you
  if (hero.parent && hero.visible) { hero.getWorldPosition(_v); H.root.worldToLocal(_v); hero.visible = false; hero.parent.remove(hero); H.gift('bananito', _v); }
  if (capture && capture.status === 'idle' && autoRec) capture.toggle();
}
let autoRec = false;

// game events -> sound, pops, HUD
H.on((type, p) => {
  if (type === 'steal') { sound.steal(p.def.rarity); buzz(p.def.rarity === 'common' ? 12 : [20, 30, 40]); diag.steals++; if (['legendary', 'mythic', 'secret'].includes(p.def.rarity)) banner(RARITY[p.def.rarity].label + '!', p.def.rarity === 'secret' ? 'gold' : 'red'); }
  if (type === 'home') sound.coin();
  if (type === 'raider') { const now = performance.now(); if (now - (window.__rAt || 0) > 2500) { window.__rAt = now; banner(p.n > 1 ? 'Raiders!' : 'Raider!', 'red'); sound.alarm(); buzz([60, 60, 60]); } }
  if (type === 'bonk') { sound.bonk(); buzz(40); }
  if (type === 'lost') { sound.lost(); banner('Stolen back!', 'red'); }
  if (type === 'secret') { banner('Secret brainrot!', 'gold'); sound.secret(); buzz([40, 40, 40, 40]); }
  if (type === 'end') endGame(p);
});
function endGame(p) {
  setMode('over'); sound.end(); hint('');
  if (capture && capture.status === 'recording') capture.toggle();
  setTimeout(() => {
    $('end-ps').textContent = money(p.perSec) + '/s';
    $('end-line').textContent = `${p.stolen.length} brainrot${p.stolen.length === 1 ? '' : 's'} in your base` + (p.bonks ? ` · ${p.bonks} raider${p.bonks === 1 ? '' : 's'} bonked` : '');
    const ul = $('end-crew'); ul.innerHTML = '';
    for (const d of [...p.stolen].sort((a, b) => b.inc - a.inc)) { const li = document.createElement('li'); li.textContent = d.name; li.style.setProperty('--c', RARITY[d.rarity].col); ul.appendChild(li); }
    const best = p.best && p.best.rarity === 'secret' ? 'Golden Bandito trail' : p.perSec >= 2000 ? 'Mythic frost aura' : p.perSec >= 500 ? 'Legendary pizza boost' : 'Bandito mask emote';
    $('end-reward').textContent = best;
    $('end-code').textContent = 'PM-' + rnd4() + '-' + rnd4();
    $('end').hidden = false; $('b-again').focus();
    const bestEver = +store.get('best', 0); if (p.perSec > bestEver) store.set('best', Math.round(p.perSec));
  }, 900);
  postStep('end', { ps: Math.round(p.perSec), n: p.stolen.length });
}
const rnd4 = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
function again() { $('end').hidden = true; H.reset(); setMode('drop'); drop.t = 1.01; countdown(); }
function moveBase() {
  $('end').hidden = true; closeOpts();
  if (!(mode === 'play' || mode === 'count' || mode === 'over' || mode === 'drop')) return;
  H.reset(); H.state.running = false;
  hero.visible = true; scene.add(hero); camera.getWorldDirection(_v); fly.from.copy(camera.position).addScaledVector(_v, 0.7); fly.s0 = 0.08; hero.position.copy(fly.from); hero.scale.setScalar(0.08); fly.t = 0;
  drop.landed = false; setMode('placing'); hint('Point at the floor');
}
function rescan() {
  closeOpts(); $('end').hidden = true; H.reset(); world.visible = false; scene.remove(hero); A.add(hero); hero.visible = false;
  rays.scale.setScalar(0.001); reveal.boing = false; snap = true; setMode('find'); hint('Point at the pack');
}

// ---------------------------------------------------------------- HUD
function hint(text) { if ($('hint').textContent !== (text || '')) $('hint').textContent = text || ''; }
let banT = 0;
function banner(text, cls = '') { const b = $('banner'); b.hidden = false; b.className = cls; b.textContent = text; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; clearTimeout(banT); banT = setTimeout(() => { b.hidden = true; }, 2200); }
let boardAt = 0;
function drawBoard(force) {
  const now = performance.now(); if (!force && now - boardAt < 100) return; boardAt = now;
  const S = H.state; $('cash').textContent = money(S.cash); $('ps').textContent = money(S.perSec) + '/s';
  const left = Math.max(0, Math.ceil(H.ROUND - S.time)); $('clock').textContent = String(left); $('board').classList.toggle('low', S.running && left <= 10);
}

// ---------------------------------------------------------------- input: tap to steal, pinch to size the base
const tapNdc = new THREE.Vector2();
const touches = new Map(); let pinch = null;
canvas.addEventListener('pointerdown', (e) => {
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
  if (touches.size === 2 && mode === 'placing') { const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), w: baseW }; }
});
canvas.addEventListener('pointermove', (e) => {
  const t = touches.get(e.pointerId); if (!t) return; t.x = e.clientX; t.y = e.clientY;
  if (pinch && touches.size === 2) { const [a, b] = [...touches.values()]; baseW = clamp(pinch.w * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(20, pinch.d), BASE_MIN, BASE_MAX); }
});
const endPointer = (e) => {
  const t = touches.get(e.pointerId); touches.delete(e.pointerId);
  if (touches.size < 2) pinch = null;
  if (!t || e.type === 'pointercancel') return;
  if (performance.now() - t.t > 600) return;
  if (mode === 'play') {
    tapNdc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(tapNdc, camera);
    diag.taps++;
    if (H.tap(ray)) popAt(e.clientX, e.clientY);
  }
};
canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);
function popAt(x, y) { const el = document.createElement('div'); el.className = 'pop'; el.textContent = 'Stolen!'; el.style.left = x + 'px'; el.style.top = y + 'px'; $('pops').appendChild(el); setTimeout(() => el.remove(), 1000); }

// ---------------------------------------------------------------- frame
let testFloor = false;
function tick(dt) {
  const now = performance.now();
  tickTarget(now); tickReveal(dt); tickFloor(dt); tickDrop(dt); tickCount(dt);
  H.update(mode === 'play' || mode === 'over' || mode === 'drop' || mode === 'count' ? dt : 0);
  if (mode === 'play') drawBoard();
  diag.fpsN++;
  if ((!LIVE_SITE || params.has('diag')) && now - (diag.drawAt || 0) > 500) drawDiag(now);
}

// ---------------------------------------------------------------- options
const optsEl = $('opts');
function openOpts() { optsEl.hidden = false; $('b-opts').setAttribute('aria-expanded', 'true'); optsEl.querySelector('.x').focus(); }
function closeOpts() { optsEl.hidden = true; $('b-opts').setAttribute('aria-expanded', 'false'); }
$('b-opts').onclick = openOpts; optsEl.querySelector('.x').onclick = closeOpts; optsEl.querySelector('.scrim').onclick = closeOpts;
$('o-sound').setAttribute('aria-checked', String(sound.on));
$('o-sound').onclick = () => { sound.on = !sound.on; store.set('sound', sound.on ? '1' : '0'); $('o-sound').setAttribute('aria-checked', String(sound.on)); };
$('o-move').onclick = moveBase; $('o-restart').onclick = rescan;
$('b-go').onclick = takeOff; $('b-place').onclick = placeBase; $('b-nopack').onclick = skipPack;
$('b-move').onclick = moveBase; $('b-end-move').onclick = moveBase; $('b-again').onclick = again;
$('b-code').onclick = () => { try { navigator.clipboard.writeText($('end-code').textContent); $('b-code').querySelector('small').textContent = 'Copied'; } catch (e) { /* no clipboard */ } };
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeOpts(); });
function showError(title, body) { $('err-title').textContent = title; $('err-body').textContent = body; $('error').hidden = false; diag.errors.push(`${title}: ${body}`.slice(0, 200)); }
$('err-retry').onclick = () => location.reload();

// ---------------------------------------------------------------- recorder (Cola Run's shutter, bottom centre)
let capture = null;
function mountRecorder() {
  try {
    capture = new ColaCapture({ canvas, host: document.body, endpoint: location.origin, globeUrl: '', source: 'brainrot-heist', audioContext: sound.ctx, connectAudio: (dest) => { if (!sound.master) return () => {}; sound.master.connect(dest); return () => sound.master.disconnect(dest); }, isXR: () => false, on: (n, p) => { if (n === 'error') diag.errors.push(`rec ${p.stage}: ${p.message}`); } });
    Object.assign(capture.settings, { corner: 'bottomCenter', accent: '#ffd400', brandTitle: 'BRAINROT HEIST', brandTagline: 'Steal a Brainrot × PhatMojo · MEDIALIFE demo', sendEnabled: false, keepTitle: 'Nice heist! Keep the clip?', clipTitle: 'Brainrot Heist clip', filePrefix: 'brainrot-heist', hintText: 'Record your heist', backLabel: 'Back to the heist' });
    capture.apply();
  } catch (e) { diag.errors.push('rec: ' + String(e && e.message).slice(0, 100)); }
}

// ---------------------------------------------------------------- 8th Wall pipeline
const DPR = clamp(+params.get('dpr') || 1.5, 1, 3);
function sizeCanvas() { const dpr = Math.min(devicePixelRatio || 1, DPR), w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } }
let last = 0, camStartAt = 0, built = false, started = false, lastTrack = '';
const appModule = () => ({
  name: 'brainrot-heist',
  onStart: () => { buildScene(XR8.Threejs.xrScene()); built = true; $('hud').hidden = false; setMode('find'); hint('Point at the pack'); mountRecorder(); },
  onUpdate: () => { const now = performance.now(); const dt = Math.min((now - (last || now)) / 1000, 0.05); last = now; if (built) tick(dt); flushDiag(false); },
  onRender: () => { if (built && capture) capture.frame(); },
  onCameraStatusChange: ({ status }) => {
    diag.steps.push(['cam:' + status, Math.round(performance.now())]);
    if (status === 'hasVideo') { camStartAt = performance.now(); $('splash').classList.add('gone'); setTimeout(() => { $('splash').hidden = true; }, 600); }
    if (status === 'requesting') hint('Allow camera and motion access to begin');
    if (status === 'failed') camFailed('failed');
  },
  onException: (e) => {
    const msg = String((e && e.message) || (typeof e === 'object' ? JSON.stringify(e) : e));
    diag.errors.push('XR: ' + msg.slice(0, 200)); flushDiag(true, true);
    if (!camStartAt && /session manager|not supported|unsupported|device/i.test(msg)) return openOnPhone();
    if (e && e.type === 'permission') return showError('Motion access is needed', 'The heist uses your phone\'s motion sensors to keep your base on the floor. Allow motion and orientation access, then try again.');
    showError('Something went wrong', msg);
  },
  listeners: [
    { event: 'reality.imagefound', process: ({ detail }) => onTarget(detail) },
    { event: 'reality.imageupdated', process: ({ detail }) => onTarget(detail) },
    { event: 'reality.imagelost', process: ({ detail }) => onLost(detail) },
    { event: 'reality.trackingstatus', process: ({ detail }) => { lastTrack = detail.status; } },
  ],
});
function start() {
  if (!loaded || started) return; started = true;
  $('b-start').disabled = true; $('b-start').textContent = 'Starting…';
  sound.init();
  if (dio) { dio.dispose(); dio = null; }
  sizeCanvas(); addEventListener('resize', sizeCanvas);
  assets.then((tdata) => {
    TGT = tdata;
    XR8.XrController.configure({ disableWorldTracking: false, scale: 'responsive', imageTargetData: tdata });
    XR8.addCameraPipelineModules([XR8.GlTextureRenderer.pipelineModule(), XR8.Threejs.pipelineModule(), XR8.XrController.pipelineModule(), appModule()]);
    setTimeout(() => { if (!camStartAt) camFailed('no video after 15 s'); }, 15000);
    XR8.run({ canvas, allowedDevices: params.has('desktop') ? XR8.XrConfig.device().ANY : XR8.XrConfig.device().MOBILE_AND_HEADSETS, cameraConfig: { direction: XR8.XrConfig.camera().BACK }, verbose: params.has('verbose') });
  });
}
$('b-start').onclick = start;
function camFailed(why) {
  if (camStartAt || diag.camFailed) return; diag.camFailed = why; flushDiag(true, true);
  showError('The camera didn\'t start', 'Allow camera and motion access for this site, close other apps that use the camera, then tap Try again. A laptop can\'t run this one: open it on your phone.');
}

// ---------------------------------------------------------------- test log (previews and local dev only, or ?diag)
const SID = 'bh-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
const diag = { page: 'brainrot-heist', sid: SID, found: 0, lost: 0, fpsN: 0, taps: 0, steals: 0, errors: [], steps: [], note: params.get('note') || '' };
function postStep() { /* pitch demo: no platform events */ }
let flushAt = 0;
function flushDiag(force, always = false) {
  const now = performance.now(); if (!force && now - flushAt < 10000) return; flushAt = now;
  if ((!camStartAt && !always) || params.has('nolog') || (LIVE_SITE && !params.has('diag'))) return;
  const body = JSON.stringify({ ...diag, mode, baseCm: Math.round(baseW * 100), track: lastTrack, secs: Math.round((now - (camStartAt || now)) / 1000), fps: camStartAt ? +(diag.fpsN / Math.max((now - camStartAt) / 1000, 1)).toFixed(1) : 0, screen: [innerWidth, innerHeight, devicePixelRatio], ua: navigator.userAgent });
  try { if (!(navigator.sendBeacon && navigator.sendBeacon('/api/ar/kc-diag', new Blob([body], { type: 'application/json' })))) fetch('/api/ar/kc-diag', { method: 'POST', body, keepalive: true }); } catch (e) { /* offline */ }
}
addEventListener('pagehide', () => flushDiag(true));
addEventListener('error', (e) => { diag.errors.push(String(e.message).slice(0, 200)); });
function drawDiag(now) {
  diag.drawAt = now; if (!params.has('diag') && !params.has('test')) return; const el = $('diagp'); el.hidden = false;
  const fps = camStartAt ? diag.fpsN / Math.max((now - camStartAt) / 1000, 1) : 0;
  el.textContent = `${mode} · track ${lastTrack || '-'} · pack ${pose.tracked ? 'on' : 'off'} · fps ${fps.toFixed(0)} · base ${Math.round(baseW * 100)} cm` + (diag.errors.length ? `\nerr: ${diag.errors.slice(-1)[0].slice(0, 70)}` : '');
}
if (params.has('test')) window.__hz = {
  get mode() { return mode; }, get pose() { return pose.tracked; }, H, diag, camera: () => camera, scene: () => scene,
  go: takeOff, place: placeBase, skip: skipPack,
  floorAt(dz) { testFloor = true; camera.getWorldDirection(_v2); _v2.y = 0; _v2.normalize(); reticle.position.set(camera.position.x + _v2.x * dz, 0.002, camera.position.z + _v2.z * dz); },
  tapScreen(x, y) { tapNdc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(tapNdc, camera); return H.tap(ray); },
  walkerScreens() { return H.state.walkers.filter((w) => w.state === 'walk').map((w) => { const p = new THREE.Vector3(); w.hit.getWorldPosition(p); p.project(camera); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight, w.def.id]; }); },
};

// computers: a QR to open it on the phone
function qrInto(el) { try { window.QRCode && QRCode.toString(location.href.replace(/[?#].*$/, ''), { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }, (err, svg) => { if (!err) el.innerHTML = svg; }); } catch (e) { /* no QR */ } }
if (!PHONE && !params.has('desktop')) { $('desk').hidden = false; qrInto($('qr')); }
function openOnPhone() {
  try { window.XR8 && XR8.stop(); } catch (e) { /* stopped */ }
  $('err-title').textContent = 'Open the heist on your phone';
  $('err-body').textContent = 'This device can\'t put the base on your floor. Scan the code with your phone\'s camera to play there.';
  $('err-qr').hidden = false; qrInto($('err-qr')); $('err-retry').hidden = true; $('error').hidden = false;
  $('splash').hidden = false; $('splash').classList.remove('gone');
}
