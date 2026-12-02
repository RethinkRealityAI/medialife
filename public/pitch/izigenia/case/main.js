// Case Files: a booth detective game from ONE QR on the flyer (IZIGENIA x MEDIALIFE proof of concept).
//
//  1. flyer    Scan the flyer: Nova (lead detective) rises out of it as a hologram and briefs you (voice + captions).
//              When she says the first letter, a clue tile floats beside her: take it.
//  2. hunt     Three witness panels stand around the booth (image targets). Scan each in any order: the witness
//              steps out, talks, and hands over a letter. "No booth here?" lets them appear on the flyer instead.
//  3. solve    Unscramble the four letters (MOON), then accuse the witness who has the shard (Orbi).
//  4. file     Name, email, favourite talent, opt-in: that is the booth's data capture (Netlify form).
//  5. badge    A Detective badge to save, then a photo with Nova on the flyer (shutter bottom centre).
//
// Engine: open-source 8th Wall (MIT, vendored) image targets, plain three.js. Characters are 2D cut-outs with a
// Live2D-style idle (breathing, sway, talk bounce from the voice level) in one shader, compiled at load.
import * as THREE from 'three';

window.THREE = THREE;
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const LIVE_SITE = /(^|\.)medialife\.ai$/i.test(location.hostname);
const PHONE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const easeOutBack = (x) => { x = clamp(x, 0, 1); const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* none */ } };
const KEY = 'izi-case-v1';
const store = { get() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* private mode */ } } };

// ---------------------------------------------------------------- the cast (ORIGINAL demo characters)
// line: the voice file; words: [text, start s] from the voice generator (drives the captions); give: when the
// letter tile appears (s). col: the character's colour on the HUD.
const CAST = {
  nova: { name: 'NOVA', role: 'Lead detective', col: '#35E0F0', letter: 'N', target: 'iz-flyer', h: 0.78, aspect: 664 / 1400, give: 7.8,
    line: 'vo/nova-intro.mp3', words: [['Detective,', 0.41], ['you', 0.88], ['made', 1.12], ['it!', 1.44], ['Someone', 2], ['stole', 2.44], ['the', 2.72], ['Star', 2.96], ['Shard', 3.2], ['right', 3.6], ['off', 3.84], ['our', 4.04], ['stage!', 4.4], ['I', 5.12], ['found', 5.28], ['one', 5.6], ['letter', 5.92], ['scratched', 6.16], ['on', 6.56], ['the', 6.68], ['case…', 6.8], ['N.', 7.76], ['Three', 8.68], ['friends', 8.88], ['saw', 9.28], ['something.', 9.72], ['Find', 10.44], ['their', 10.64], ['clue', 10.8], ['panels', 11.04], ['at', 11.4], ['our', 11.52], ['booth!', 11.68]] },
  rook: { name: 'ROOK', role: 'Night guard', col: '#E0384E', letter: 'O', target: 'iz-rook', h: 0.66, aspect: 738 / 1400, give: 7.8,
    line: 'vo/rook.mp3', words: [['I', 0], ['guarded', 0.24], ['the', 0.64], ['stage', 0.96], ['all', 1.28], ['night.', 1.68], ['Nobody', 2.48], ['walked', 2.96], ['past', 3.36], ['me…', 3.6], ['but', 4.68], ['something', 5.04], ['floated', 5.6], ['by.', 6.16], ['Your', 6.96], ['letter', 7.12], ['is', 7.52], ['O.', 7.84], ['Stay', 8.56], ['sharp,', 8.88], ['detective.', 9.28]] },
  pip: { name: 'PIP', role: 'Inventor', col: '#FFD23F', letter: 'M', target: 'iz-pip', h: 0.62, aspect: 657 / 1400, give: 7.5,
    line: 'vo/pip.mp3', words: [['Ooh,', 0.08], ['a', 0.72], ['detective!', 0.8], ['My', 2.08], ['scanner', 2.32], ['caught', 2.88], ['a', 3.12], ['sleepy', 3.4], ['little', 3.68], ['hum', 4], ['near', 4.4], ['the', 4.56], ['shard', 4.72], ['at', 5.04], ['midnight.', 5.2], ["Here's", 6.16], ['your', 6.48], ['letter:', 6.72], ['M!', 7.52]] },
  orbi: { name: 'ORBI', role: 'Stargazer', col: '#9C7BFF', letter: 'O', target: 'iz-orbi', h: 0.64, aspect: 860 / 1393, give: 9.1,
    line: 'vo/orbi.mp3', words: [['(yawns)', 0], ['Mmm…', 1.2], ['five', 2.4], ['more', 2.64], ['minutes…', 3.2], ['I', 4.12], ['dreamed', 4.32], ['I', 4.72], ['was', 4.92], ['hugging', 5.12], ['something', 5.52], ['warm', 6.08], ['and', 6.64], ['shiny…', 6.88], ['Here.', 8], ['Take', 8.76], ['an', 8.96], ['O…', 9.12], ['zzz.', 10.19]] },
};
const SOLVED_LINE = { line: 'vo/nova-solved.mp3', words: [['(gasps)', 0], ['Case', 0.72], ['closed!', 1.04], ['You', 2.12], ['cracked', 2.32], ['it,', 2.68], ['detective.', 2.8], ['Now', 3.88], ['smile,', 4.08], ["let's", 4.8], ['take', 5.12], ['a', 5.28], ['photo', 5.52], ['together!', 5.76]] };
const ORDER = ['nova', 'rook', 'pip', 'orbi'];
const WITNESSES = ['rook', 'pip', 'orbi'];
const ANSWER = 'MOON', CULPRIT = 'orbi';
const TARGETS = ORDER.map((id) => ({ name: CAST[id].target, json: `targets/${CAST[id].target}.json`, who: id }));
const BY_TARGET = Object.fromEntries(TARGETS.map((t) => [t.name, t.who]));

// ---------------------------------------------------------------- progress (survives a reload at the booth)
let S = Object.assign({ got: [], home: false, solved: false, filed: false, t0: 0, secs: 0, name: '' }, store.get());
const save = () => store.set(S);

// ---------------------------------------------------------------- sound: one AudioContext, voice through an analyser
const sound = {
  ctx: null, on: localStorage.getItem('izi-sound') !== '0', master: null, an: null, buf: {}, src: null, lvl: 0, data: null,
  init() {
    try {
      this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)(); this.ctx.resume();
      if (!this.master) {
        this.master = this.ctx.createGain(); this.master.gain.value = this.on ? 1 : 0; this.master.connect(this.ctx.destination);
        this.an = this.ctx.createAnalyser(); this.an.fftSize = 512; this.an.connect(this.master); this.data = new Uint8Array(this.an.fftSize);
        const b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(0);   // iOS unlock
      }
    } catch (e) { /* no audio */ }
  },
  async load(url) { if (this.buf[url]) return this.buf[url]; const r = await fetch(url); const ab = await r.arrayBuffer(); this.buf[url] = await new Promise((res, rej) => this.ctx.decodeAudioData(ab, res, rej)); return this.buf[url]; },
  async play(url) {
    this.stop(); if (!this.ctx) return null;
    try { const b = await this.load(url); const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.an); s.start(); this.src = s; s.t0 = this.ctx.currentTime; return s; } catch (e) { diag.errors.push('audio ' + url); return null; }
  },
  stop() { if (this.src) { try { this.src.stop(); } catch (e) { /* stopped */ } this.src = null; } },
  time() { return this.src ? this.ctx.currentTime - this.src.t0 : -1; },
  level() { if (!this.an || !this.src) { this.lvl *= 0.85; return this.lvl; } this.an.getByteTimeDomainData(this.data); let s = 0; for (let i = 0; i < this.data.length; i++) { const v = (this.data[i] - 128) / 128; s += v * v; } const rms = Math.sqrt(s / this.data.length); this.lvl += (Math.min(1, rms * 5) - this.lvl) * 0.35; return this.lvl; },
  setOn(v) { this.on = v; localStorage.setItem('izi-sound', v ? '1' : '0'); if (this.master) this.master.gain.value = v ? 1 : 0; },
  tone(f0, f1, dur, vol = 0.15, type = 'sine', when = 0) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime + when, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  rise() { this.tone(220, 880, 0.6, 0.08, 'sawtooth'); [659, 880, 1175].forEach((f, i) => this.tone(f, f, 0.12, 0.05, 'triangle', 0.35 + i * 0.07)); },
  clue() { [880, 1175, 1568].forEach((f, i) => this.tone(f, f * 1.02, 0.12, 0.07, 'square', i * 0.06)); },
  tap() { this.tone(1200, 900, 0.05, 0.05, 'triangle'); },
  bad() { this.tone(300, 160, 0.3, 0.1, 'square'); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, f, 0.18, 0.07, 'triangle', i * 0.1)); },
  snap() { this.tone(2400, 1200, 0.06, 0.08, 'square'); },
};

// ---------------------------------------------------------------- loading
const getJson = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(r.status + ' ' + u); return r.json(); });
const targetData = Promise.all(TARGETS.map((t) => getJson(t.json)));
const tex = {};
const texLoader = new THREE.TextureLoader();
const textures = Promise.all(ORDER.map((id) => new Promise((res, rej) => texLoader.load(`chars/${id}.webp`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; tex[id] = t; res(); }, undefined, rej))));
const fonts = document.fonts ? document.fonts.load('400 64px "Dela Gothic One"').catch(() => {}) : Promise.resolve();
const xrReady = new Promise((res) => (window.XR8 ? res() : addEventListener('xrloaded', () => res(), { once: true })));
let loaded = false;
Promise.all([targetData, textures, xrReady, fonts]).then(() => { loaded = true; $('b-start').disabled = false; $('b-start').textContent = S.got.length ? 'Continue the case' : 'Start the case'; $('load').hidden = true; })
  .catch((e) => showError('Couldn\'t load the case', String((e && e.message) || e)));
setTimeout(() => { if (!window.XR8) showError('The AR engine didn\'t load', 'Check your connection and try again.'); }, 30000);

// ---------------------------------------------------------------- the hologram character material
// One shader for every character: texture + reveal sweep from the feet up with a bright edge, scanlines while it
// materialises, and a Live2D-ish idle: breathing (chest), hair/top sway, and a talk bounce driven by the voice.
function holoMaterial(map, col) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { map: { value: map }, uT: { value: 0 }, uReveal: { value: 0 }, uHolo: { value: 1 }, uTalk: { value: 0 }, uOp: { value: 1 }, uCol: { value: new THREE.Color(col) }, uPhase: { value: Math.random() * 6 } },
    vertexShader: `
      uniform float uT, uTalk, uPhase; varying vec2 vUv;
      void main() {
        vUv = uv; vec3 p = position; float h = uv.y;
        float br = sin(uT * 2.1 + uPhase);
        float chest = smoothstep(0.35, 0.62, h) * (1.0 - smoothstep(0.62, 0.9, h));
        p.x *= 1.0 + 0.014 * br * chest;
        p.y += (0.006 * br + 0.018 * uTalk) * h;
        p.x += (sin(uT * 1.3 + uPhase) * 0.012 + sin(uT * 7.0) * 0.004 * uTalk) * h * h;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D map; uniform float uT, uReveal, uHolo, uOp; uniform vec3 uCol; varying vec2 vUv;
      void main() {
        vec4 c = texture2D(map, vUv);
        if (c.a < 0.04 || vUv.y > uReveal) discard;
        float edge = 1.0 - smoothstep(0.0, 0.035, uReveal - vUv.y);
        float scan = step(0.5, fract(vUv.y * 90.0 - uT * 3.0)) * uHolo;
        vec3 col = mix(c.rgb, uCol, max(edge * 0.95, scan * 0.28 + uHolo * 0.25));
        gl_FragColor = vec4(col, c.a * uOp * (1.0 - uHolo * 0.25));
        #include <colorspace_fragment>
      }`,
  });
}

// a clue letter tile: a flat yellow card with the letter (canvas texture), both sides
function letterTex(ch) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#0D1026'; roundRect(g, 0, 0, 256, 256, 44); g.fill();
  g.fillStyle = '#FFD23F'; roundRect(g, 12, 12, 232, 232, 36); g.fill();
  g.fillStyle = '#0D1026'; g.font = '400 170px "Dela Gothic One", "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 128, 140);
  g.font = '700 22px "JetBrains Mono", monospace'; g.fillText('CLUE', 128, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

// ---------------------------------------------------------------- scene
let scene, camera, renderer;
const canvas = $('cam');
const TS = {};                // per target: anchor + tracking state
const ACT = {};               // per character: { group, mesh, mat, tile, frame, bits, state }
const ray = new THREE.Raycaster(), tapNdc = new THREE.Vector2();

function buildActor(id) {
  const C = CAST[id], g = new THREE.Group(); g.visible = false;
  // units: 1 = the height of the print it stands on; origin = print centre, +z out of the print
  const H = C.h, W = H * C.aspect;
  const geo = new THREE.PlaneGeometry(W, H, 1, 32); geo.translate(0, H / 2, 0);
  const mat = holoMaterial(tex[id], C.col);
  const mesh = new THREE.Mesh(geo, mat); mesh.position.set(0, -0.5, 0.08); mesh.renderOrder = 3; g.add(mesh);
  // the case-file frame: a cyan outline that lifts off the print edges, then fades
  const fm = new THREE.LineBasicMaterial({ color: C.col, transparent: true, opacity: 1, depthWrite: false });
  const fr = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[-0.375, -0.5], [0.375, -0.5], [0.375, 0.5], [-0.375, 0.5]].map(([x, y]) => new THREE.Vector3(x, y, 0))), fm);
  const frames = [0, 1, 2].map(() => { const f = fr.clone(); f.material = fm.clone(); g.add(f); return f; });
  // a flat glowing disc under the feet
  const disc = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.2, 48), new THREE.MeshBasicMaterial({ color: C.col, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; disc.position.set(0, -0.5, 0.08); disc.renderOrder = 2; g.add(disc);
  // confetti squares (flat colours)
  const bits = new THREE.Group(); const cols = [0x35e0f0, 0xff3d8b, 0xffd23f, 0xffffff];
  for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.018), new THREE.MeshBasicMaterial({ color: cols[i % 4], side: THREE.DoubleSide, transparent: true, depthWrite: false })); m.userData.v = new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.4 + Math.random() * 0.9, 0.2 + Math.random() * 0.5); m.userData.r = Math.random() * 10; bits.add(m); }
  g.add(bits);
  // the letter tile
  const tile = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshBasicMaterial({ map: letterTex(C.letter), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  tile.position.set(0, -0.5 + H + 0.11, 0.14); tile.userData.y = -0.5 + H + 0.11; tile.visible = false; tile.renderOrder = 4; tile.userData.id = id; g.add(tile);
  // a bigger invisible hit box around the tile
  const hit = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ visible: false })); tile.add(hit); hit.userData.id = id;
  return { id, group: g, mesh, mat, frames, disc, bits, tile, hit, t: -1, talk: false, line: null, gave: false, wait: false };
}

function buildScene(xr) {
  ({ scene, camera, renderer } = xr);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  camera.position.set(0, 0, 0); camera.quaternion.identity();
  XR8.XrController.updateCameraProjectionMatrix({ origin: camera.position, facing: camera.quaternion });
  for (const t of TARGETS) {
    const anchor = new THREE.Group(); anchor.visible = false; scene.add(anchor);
    TS[t.name] = { name: t.name, anchor, tracked: false, at: 0, gap: 40, lostAt: -1e9, snap: true, p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, who: null };
  }
  for (const id of ORDER) ACT[id] = buildActor(id);
  // compile every shader now, never at the moment something appears (pitfall: compile stalls = black camera)
  const warm = new THREE.Group(); scene.add(warm);
  for (const id of ORDER) { const a = ACT[id]; warm.add(a.group); a.group.visible = true; a.tile.visible = true; a.mat.uniforms.uReveal.value = 1; }
  warm.position.set(0, 0, -3);
  try { renderer.compile(scene, camera); } catch (e) { /* compiles on first draw */ }
  for (const id of ORDER) { const a = ACT[id]; a.group.visible = false; a.tile.visible = false; a.mat.uniforms.uReveal.value = 0; }
  scene.remove(warm);
}

// which character stands on which print right now
function castFor(target) {
  if (target === 'iz-flyer') {
    if (S.solved) return 'nova';
    if (!S.got.includes('nova')) return 'nova';
    if (S.home) { const next = WITNESSES.find((w) => !S.got.includes(w)); return next || 'nova'; }
    return 'nova';
  }
  return BY_TARGET[target];
}
function mount(t) {
  const id = castFor(t.name);
  if (t.who === id && ACT[id].group.parent === t.anchor) return;
  if (t.who && ACT[t.who].group.parent === t.anchor) { t.anchor.remove(ACT[t.who].group); ACT[t.who].group.visible = false; }
  // a character can stand on one print at a time
  const a = ACT[id];
  if (a.group.parent && a.group.parent !== t.anchor) {
    // the character was standing on another print: that print no longer owns it (a stale owner hid it every frame)
    for (const o of Object.values(TS)) if (o !== t && o.who === id) o.who = null;
    a.group.parent.remove(a.group); a.t = -1;
  }
  t.anchor.add(a.group); t.who = id;
}

// ---------------------------------------------------------------- tracking
function onTarget(d) {
  const t = TS[d.name]; if (!t) return;
  t.p.set(d.position.x, d.position.y, d.position.z); t.q.set(d.rotation.x, d.rotation.y, d.rotation.z, d.rotation.w);
  t.s = d.scale * (d.scaledHeight || 1);                       // 1 unit = the print's height
  const now = performance.now();
  if (!t.tracked) { t.snap = true; t.foundAt = now; diag.found[d.name] = (diag.found[d.name] || 0) + 1; }
  else t.gap += (clamp(now - t.at, 8, 400) - t.gap) * 0.2;
  t.tracked = true; t.at = now;
}
function onLost(d) { const t = TS[d.name]; if (t && t.tracked) { t.tracked = false; t.lostAt = performance.now(); diag.lost++; } }
function follow(t) {
  const a = t.anchor;
  const aP = t.snap ? 1 : clamp(a.position.distanceTo(t.p) / t.s / 0.004, 0.5, 1);
  const aR = t.snap ? 1 : clamp(a.quaternion.angleTo(t.q) / 0.03, 0.5, 1);
  const aS = t.snap ? 1 : 0.6; t.snap = false;
  a.position.lerp(t.p, aP); a.quaternion.slerp(t.q, aR); a.scale.setScalar(lerp(a.scale.x, t.s, aS));
}

// ---------------------------------------------------------------- a character appears, talks, gives a clue
function appear(a) {
  if (!a) return;
  if (a.t >= 0 && a.group.visible) return;
  a.t = 0; a.gave = false; a.mat.uniforms.uReveal.value = 0; a.mat.uniforms.uHolo.value = 1; a.tile.visible = false; a.tile.userData.fly = 0;
  a.bits.children.forEach((m) => { m.position.set(0, -0.45, 0.14); m.material.opacity = 1; });
  sound.rise(); buzz([20, 30, 40]);
  const id = a.id;
  const fresh = !S.got.includes(id) || (id === 'nova' && S.solved && !S.saidSolved);
  if (fresh && !(speaking && speaking.a === a)) setTimeout(() => { if (a.group.visible && a.t >= 0) speak(a); }, 900);
  else hint(id === 'nova' && S.solved ? 'Smile for your photo with Nova' : `${CAST[id].name} already gave you a clue · tap to replay`);
  if (!S.t0) { S.t0 = Date.now(); save(); }
  postStep('found', { who: id });
}
let speaking = null;
async function speak(a) {
  const id = a.id; const L = (id === 'nova' && S.solved) ? SOLVED_LINE : CAST[id];
  if (speaking && speaking.a !== a) speaking.a.talk = false;      // cut the previous voice: one speaker at a time
  if (L === SOLVED_LINE) { S.saidSolved = true; save(); }
  speaking = { a, L, at: performance.now() }; a.talk = true;
  showCaption(id, L.words);
  const s = await sound.play(L.line);
  speaking.audio = !!s; speaking.at = performance.now();
  if (s) s.onended = () => { if (speaking && speaking.a === a) endSpeech(); };
  else setTimeout(() => { if (speaking && speaking.a === a) endSpeech(); }, (L.words[L.words.length - 1][1] + 1.2) * 1000);
}
function endSpeech() {
  const a = speaking && speaking.a; speaking = null; if (a) a.talk = false;
  setTimeout(() => { if (!speaking) $('cap').hidden = true; }, 1600);
  if (a && !S.got.includes(a.id) && !a.gave) giveClue(a);
}
function speechTime() { if (!speaking) return -1; const t = sound.time(); return t >= 0 && speaking.audio ? t : (performance.now() - speaking.at) / 1000; }
function giveClue(a) {
  if (a.gave || S.got.includes(a.id)) return;
  if (pending && pending !== a) collect(pending);                  // earned but not tapped: bank it, don't drop it
  a.gave = true; a.tile.visible = true; a.tile.scale.setScalar(0.001); a.tile.userData.t = 0;
  sound.clue(); buzz(30);
  $('b-collect').hidden = false; $('b-home').hidden = true; $('b-collect').textContent = `Take ${CAST[a.id].name}'s clue: ${CAST[a.id].letter}`; pending = a;
  hint('Tap the clue');
}
let pending = null;
function collect(a) {
  a = a || pending; if (!a || S.got.includes(a.id)) return;
  pending = null; $('b-collect').hidden = true;
  // fly the tile from where it is on screen into its slot on the board
  const p = new THREE.Vector3(); a.tile.getWorldPosition(p); p.project(camera);
  const onScreen = a.group.visible && a.tile.visible && Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1;
  const x = onScreen ? (p.x + 1) / 2 * innerWidth : innerWidth / 2, y = onScreen ? (1 - p.y) / 2 * innerHeight : innerHeight / 2;
  const slot = $('board').children[ORDER.indexOf(a.id)].querySelector('.lt').getBoundingClientRect();
  const el = document.createElement('div'); el.className = 'ft'; el.textContent = CAST[a.id].letter; el.style.left = x + 'px'; el.style.top = y + 'px'; $('fly').appendChild(el);
  requestAnimationFrame(() => { el.style.transform = `translate(${slot.left + slot.width / 2 - x}px, ${slot.top + slot.height / 2 - y}px) scale(.7)`; });
  setTimeout(() => { el.remove(); S.got.push(a.id); save(); drawBoard(a.id); nextStep(); }, 720);
  a.tile.visible = false; sound.tap(); buzz(15);
  postStep('clue', { who: a.id, n: S.got.length + 1 });
}
function nextStep() {
  const left = WITNESSES.filter((w) => !S.got.includes(w));
  if (S.got.length >= 4 && !S.solved) { hint(''); $('b-solve').hidden = false; $('b-home').hidden = true; sound.win(); return; }
  if (S.home) { hint(left.length ? `Point at the flyer to meet ${CAST[left[0]].name}` : ''); remountFlyer(); }
  else hint(left.length ? `Find ${left.length} witness${left.length > 1 ? 'es' : ''} at the booth` : '');
  $('b-home').hidden = S.home || S.solved || !S.got.includes('nova') || !left.length;
}
function remountFlyer() { const t = TS['iz-flyer']; if (t && t.who && castFor('iz-flyer') !== t.who) { ACT[t.who].group.visible = false; ACT[t.who].t = -1; t.onStage = false; } }   // tick re-casts and re-appears it

// ---------------------------------------------------------------- per frame
function tickActor(a, dt, time, show) {
  if (!show) { a.group.visible = false; return; }
  a.group.visible = true;
  if (a.t < 0) a.t = 0;
  a.t += dt; const t = a.t, U = a.mat.uniforms;
  U.uT.value = time;
  U.uReveal.value = clamp(t / 0.9, 0, 1) * 1.04;
  U.uHolo.value = 1 - clamp((t - 0.7) / 0.6, 0, 1) * 0.9;   // keeps a faint hologram shimmer
  const lv = a.talk ? sound.level() : 0; U.uTalk.value += ((a.talk ? 0.25 + lv : 0) - U.uTalk.value) * 0.3;
  const k = easeOutBack(t / 0.55);
  a.mesh.scale.set(lerp(0.7, 1, clamp(k, 0, 1.2)), lerp(0.2, 1, clamp(k, 0, 1.2)), 1);
  a.mesh.position.y = -0.5 + Math.sin(time * 1.6) * 0.006;
  a.frames.forEach((f, i) => { const ft = clamp((t - i * 0.12) / 0.9, 0, 1); f.position.z = ft * 0.12; f.scale.setScalar(1 + ft * 0.08); f.material.opacity = (1 - ft) * 0.9; f.visible = ft < 1; });
  a.disc.material.opacity = 0.35 + Math.sin(time * 3) * 0.1; { const k = clamp(t / 0.5, 0, 1) * a.mesh.geometry.parameters.width * 3; a.disc.scale.set(k, k, 1); }
  a.bits.children.forEach((m) => { if (t > 1.6) { m.visible = false; return; } m.visible = true; const v = m.userData.v; m.position.set(v.x * t, -0.45 + v.y * t - 0.6 * t * t, 0.14 + v.z * t * 0.4); m.rotation.set(m.userData.r * t, m.userData.r * t * 0.7, 0); m.material.opacity = 1 - t / 1.6; });
  if (a.tile.visible) {
    a.tile.userData.t += dt; const tt = a.tile.userData.t;
    a.tile.scale.setScalar(easeOutBack(tt / 0.5));
    a.tile.rotation.y = Math.sin(time * 1.8) * 0.5; a.tile.position.y = a.tile.userData.y + Math.sin(time * 2.4) * 0.02;
  }
  // the letter shows up the moment the character says it
  if (a === (speaking && speaking.a) && !a.gave && !S.got.includes(a.id) && speechTime() >= CAST[a.id].give) giveClue(a);
}
function tick(dt) {
  const now = performance.now(), time = now / 1000;
  // ONE print on stage at a time: the one found most recently. Two prints can be "tracked" together (the witness
  // panels share a layout, and the engine holds a lost target for a moment), which stacked two characters on one spot.
  let stage = null;
  for (const t of Object.values(TS)) {
    if (t.tracked && now - t.at > clamp(t.gap * 3, 120, 300)) { t.tracked = false; t.lostAt = now; }
    t.live = t.tracked || now - t.lostAt < 120;
    if (t.tracked) follow(t);
    if (!t.live) t.snap = true;
    if (t.live && (!stage || (t.foundAt || 0) > (stage.foundAt || 0))) stage = t;
  }
  const any = !!stage;
  for (const t of Object.values(TS)) {
    const on = t === stage;
    if (on && !t.onStage) { mount(t); appear(ACT[t.who]); }       // becomes the stage: cast, rise, talk
    t.onStage = on; t.anchor.visible = on;
  }
  for (const id of ORDER) { const a = ACT[id]; const owner = Object.values(TS).find((t) => t.who === id && a.group.parent === t.anchor); tickActor(a, dt, time, !!owner && owner.onStage); }
  // characters that lost their print: stop their reveal so they rise again next time; keep talking (voice) though
  for (const id of ORDER) { const a = ACT[id]; const p = a.group.parent; if (p && !p.visible && a.t >= 0 && !(speaking && speaking.a === a)) a.t = -1; }
  $('guide').classList.toggle('off', any || photoMode);
  if (!any && !speaking && !anySheet()) hint(lookHint());
  else if (any && $('hint').textContent === lookHint()) hint('');
  if (speaking) drawCaption(speechTime());
  diag.fpsN++;
  if ((!LIVE_SITE || params.has('diag')) && now - (diag.drawAt || 0) > 500) drawDiag(now);
}
function lookHint() {
  if (photoMode || S.solved) return 'Point at the flyer';
  if (!S.got.includes('nova')) return 'Point at the flyer';
  if (S.home) return 'Point at the flyer';
  return S.got.length >= 4 ? '' : 'Point at a witness panel';
}
const anySheet = () => !$('solve').hidden || !$('shot').hidden || !$('opts').hidden;

// ---------------------------------------------------------------- HUD
function hint(text) { if ($('hint').textContent !== (text || '')) $('hint').textContent = text || ''; }
function drawBoard(pop) {
  const ol = $('board'); ol.innerHTML = '';
  for (const id of ORDER) {
    const C = CAST[id], li = document.createElement('li'); if (S.got.includes(id)) li.className = 'got';
    li.innerHTML = `<span class="pf" style="--c:${C.col}"><img src="chars/${id}.webp" alt=""></span><span class="lt">${S.got.includes(id) ? C.letter : '?'}</span>`;
    li.setAttribute('aria-label', `${C.name}: ${S.got.includes(id) ? 'letter ' + C.letter : 'not found yet'}`);
    if (pop !== id) li.querySelector('.lt').style.animation = 'none';
    ol.appendChild(li);
  }
}
let capWords = [];
function showCaption(id, words) {
  $('cap').hidden = false; $('cap').style.setProperty('--c', CAST[id].col); $('cap-who').textContent = CAST[id].name;
  $('cap-txt').innerHTML = ''; capWords = words.map(([w, t]) => { const s = document.createElement('span'); s.textContent = w + ' '; $('cap-txt').appendChild(s); return [s, t]; });
}
function drawCaption(t) { for (const [s, at] of capWords) s.classList.toggle('on', t >= at - 0.05); }

// ---------------------------------------------------------------- input: tap a tile (or the character to replay)
canvas.addEventListener('pointerup', (e) => {
  if (!scene) return;
  const r = canvas.getBoundingClientRect();
  tapNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(tapNdc, camera);
  const tiles = ORDER.map((id) => ACT[id]).filter((a) => a.tile.visible && a.group.visible).map((a) => a.hit);
  const h = ray.intersectObjects(tiles, false)[0];
  if (h) return collect(ACT[h.object.userData.id]);
  const bodies = ORDER.map((id) => ACT[id]).filter((a) => a.group.visible && a.t > 1).map((a) => a.mesh);
  const b = ray.intersectObjects(bodies, false)[0];
  if (b && !speaking && !photoMode) { const a = ORDER.map((id) => ACT[id]).find((x) => x.mesh === b.object); if (a) { speak(a); } }
});

// ---------------------------------------------------------------- solve: unscramble, accuse, file, badge
let pick = [];
function openSolve() {
  $('b-solve').hidden = true; sound.tap(); $('solve').hidden = false; showStep(S.solved ? (S.filed ? 'badge' : 'file') : 'word');
  if (!S.solved) buildWord();
  postStep('solve');
}
function showStep(step) { for (const s of $('solve').querySelectorAll('section')) s.hidden = s.dataset.step !== step; if (step === 'badge') drawBadge(); const f = $('solve').querySelector(`[data-step="${step}"] input:not([type=hidden]), [data-step="${step}"] button`); f && setTimeout(() => f.focus({ preventScroll: true }), 50); }
function buildWord() {
  pick = []; $('sv-msg').textContent = '';
  const letters = ORDER.map((id) => CAST[id].letter);   // N O M O, shuffled so it never starts solved
  let sh; do { sh = letters.map((l, i) => [l, Math.random(), i]).sort((a, b) => a[1] - b[1]); } while (sh.map((x) => x[0]).join('') === ANSWER);
  const tiles = $('sv-tiles'); tiles.innerHTML = '';
  for (const [l, , i] of sh) { const b = document.createElement('button'); b.textContent = l; b.dataset.i = i; b.setAttribute('aria-label', 'Letter ' + l); b.onclick = () => { if (pick.length >= 4) return; pick.push([l, b]); b.disabled = true; sound.tap(); drawSlots(); }; tiles.appendChild(b); }
  drawSlots();
}
function drawSlots() {
  const sl = $('sv-slots'); sl.className = 'slots'; sl.innerHTML = '';
  for (let i = 0; i < 4; i++) { const s = document.createElement('span'); if (pick[i]) { s.textContent = pick[i][0]; s.className = 'f'; } sl.appendChild(s); }
  if (pick.length === 4) {
    const w = pick.map((p) => p[0]).join('');
    if (w === ANSWER) { sl.classList.add('ok'); sound.win(); buzz([30, 40, 60]); $('sv-msg').textContent = 'MOON! Someone hugged it like a moon…'; setTimeout(() => { showStep('who'); buildSus(); }, 1300); postStep('word'); }
    else { sl.classList.add('bad'); sound.bad(); buzz(80); $('sv-msg').textContent = `${w}? Not quite. Try again.`; setTimeout(() => { pick.forEach((p) => { p[1].disabled = false; }); pick = []; drawSlots(); }, 900); diag.wrong++; }
  }
}
$('sv-clear').onclick = () => { pick.forEach((p) => { p[1].disabled = false; }); pick = []; drawSlots(); };
function buildSus() {
  const box = $('sv-sus'); box.innerHTML = ''; $('sv-msg2').textContent = '';
  const alibi = { rook: 'Rook was guarding the door all night. Not him!', pip: 'Pip was busy with her scanner. Not her!' };
  for (const id of WITNESSES) {
    const b = document.createElement('button'); b.style.setProperty('--c', CAST[id].col);
    b.innerHTML = `<img src="chars/${id}.webp" alt="">${CAST[id].name}`;
    b.onclick = () => {
      if (id === CULPRIT) { sound.win(); buzz([40, 40, 80]); S.solved = true; S.secs = Math.round((Date.now() - (S.t0 || Date.now())) / 1000); save(); $('b-home').hidden = true; showStep('file'); postStep('solved', { secs: S.secs }); }
      else { sound.bad(); b.classList.add('no'); b.disabled = true; $('sv-msg2').textContent = alibi[id]; diag.wrong++; }
    };
    box.appendChild(b);
  }
}
$('sv-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target; $('f-secs').value = String(S.secs); $('f-route').value = S.home ? 'flyer-only' : 'booth';
  const btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Filing…';
  try { await fetch('/__forms.html', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(new FormData(f)).toString() }); } catch (err) { diag.errors.push('form'); }
  S.name = String(new FormData(f).get('detective') || 'Detective').slice(0, 24); S.filed = true; save();
  btn.disabled = false; btn.textContent = 'Close the case';
  sound.win(); showStep('badge'); postStep('filed');
});
function drawBadge() {
  const c = $('badge'), g = c.getContext('2d'), W = c.width, H = c.height;
  g.fillStyle = '#0D1026'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(53,224,240,.18)'; for (let y = 20; y < H; y += 36) for (let x = 20; x < W; x += 36) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
  g.fillStyle = '#FFD23F'; g.fillRect(0, 0, W, 120);
  g.fillStyle = '#0D1026'; g.font = '400 54px "Dela Gothic One", sans-serif'; g.textAlign = 'left'; g.fillText('CASE FILES', 44, 82);
  g.font = '700 26px "JetBrains Mono", monospace'; g.textAlign = 'right'; g.fillText('CASE 01', W - 44, 76);
  const img = tex.nova && tex.nova.image; if (img) { const h = 760, w = h * img.width / img.height; g.drawImage(img, W - w - 10, 250, w, h); }
  g.textAlign = 'left'; g.fillStyle = '#F6F7FB'; g.font = '700 28px "JetBrains Mono", monospace'; g.fillText('DETECTIVE', 50, 220);
  g.font = '400 76px "Dela Gothic One", sans-serif'; const name = (S.name || 'Detective').toUpperCase(); let fs = 76; while (g.measureText(name).width > W - 100 && fs > 30) { fs -= 4; g.font = `400 ${fs}px "Dela Gothic One", sans-serif`; } g.fillText(name, 50, 300);
  g.save(); g.translate(240, 640); g.rotate(-0.18); g.strokeStyle = '#FF3D8B'; g.lineWidth = 10; roundRect(g, -190, -70, 380, 140, 18); g.stroke(); g.fillStyle = '#FF3D8B'; g.font = '400 62px "Dela Gothic One", sans-serif'; g.textAlign = 'center'; g.fillText('SOLVED', 0, 22); g.restore();
  g.fillStyle = '#F6F7FB'; g.font = '700 30px "JetBrains Mono", monospace'; g.textAlign = 'left';
  const m = Math.floor(S.secs / 60), s = S.secs % 60;
  g.fillText('THE STOLEN STAR SHARD', 50, 820); g.fillText(`SOLVED IN ${m}:${String(s).padStart(2, '0')}`, 50, 866); g.fillText('CULPRIT: ORBI (ASLEEP)', 50, 912);
  g.fillStyle = '#FFD23F'; g.fillRect(0, H - 110, W, 110); g.fillStyle = '#0D1026'; g.font = '700 26px "JetBrains Mono", monospace'; g.fillText('IZIGENIA · OFFKAI EXPO', 44, H - 46); g.textAlign = 'right'; g.fillText('ACTIVATED BY MEDIALIFE', W - 44, H - 46);
}
async function saveBlob(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Case Files' }); return; } catch (e) { /* cancelled */ } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
$('b-save').onclick = () => $('badge').toBlob((b) => b && saveBlob(b, 'case-files-badge.png'), 'image/png');

// ---------------------------------------------------------------- photo with Nova
let photoMode = false;
function enterPhoto() {
  $('solve').hidden = true; photoMode = true; $('shutter').hidden = false; $('b-solve').hidden = true; hint('Point at the flyer');
  const t = TS['iz-flyer']; if (t) { if (t.who && t.who !== 'nova') { ACT[t.who].group.visible = false; ACT[t.who].t = -1; } S.saidSolved = false; mount(t); if (t.tracked) { ACT.nova.t = -1; appear(ACT.nova); } }
  postStep('photo');
}
$('b-photo').onclick = enterPhoto;
$('shutter').onclick = async () => {
  try {
    sound.snap(); $('flash').style.opacity = 1; setTimeout(() => { $('flash').style.opacity = 0; }, 120);
    const b64 = await XR8.CanvasScreenshot.takeScreenshot();
    const img = new Image(); img.src = 'data:image/jpeg;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const bh = Math.round(c.height * 0.07); g.fillStyle = '#FFD23F'; g.fillRect(0, c.height - bh, c.width, bh);
    g.fillStyle = '#0D1026'; g.font = `400 ${Math.round(bh * 0.45)}px "Dela Gothic One", sans-serif`; g.textBaseline = 'middle'; g.fillText('CASE FILES · SOLVED', bh * 0.4, c.height - bh / 2);
    g.textAlign = 'right'; g.font = `700 ${Math.round(bh * 0.28)}px "JetBrains Mono", monospace`; g.fillText((S.name || '').toUpperCase(), c.width - bh * 0.4, c.height - bh / 2);
    $('shot-img').src = c.toDataURL('image/jpeg', 0.9); $('shot').hidden = false; postStep('shot');
  } catch (e) { diag.errors.push('photo ' + String(e && e.message).slice(0, 60)); }
};
$('shot-close').onclick = () => { $('shot').hidden = true; };
$('shot-save').onclick = async () => { const blob = await (await fetch($('shot-img').src)).blob(); saveBlob(blob, `case-files-${Date.now()}.jpg`); };

// ---------------------------------------------------------------- options
const optsEl = $('opts');
function openOpts() { optsEl.hidden = false; $('b-opts').setAttribute('aria-expanded', 'true'); optsEl.querySelector('.x').focus(); }
function closeOpts() { optsEl.hidden = true; $('b-opts').setAttribute('aria-expanded', 'false'); }
$('b-opts').onclick = openOpts; optsEl.querySelector('.x').onclick = closeOpts; optsEl.querySelector('.scrim').onclick = closeOpts;
$('o-sound').setAttribute('aria-checked', String(sound.on));
$('o-sound').onclick = () => { sound.setOn(!sound.on); $('o-sound').setAttribute('aria-checked', String(sound.on)); };
function goHome() { closeOpts(); if (S.home) return; S.home = true; save(); sound.tap(); $('b-home').hidden = true; nextStep(); postStep('home'); }
$('o-home').onclick = goHome; $('b-home').onclick = goHome;
$('o-restart').onclick = () => { S = { got: [], home: false, solved: false, filed: false, t0: 0, secs: 0, name: '' }; save(); location.reload(); };
$('b-collect').onclick = () => collect();
$('b-solve').onclick = openSolve;
addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeOpts(); if (!$('shot').hidden) $('shot').hidden = true; } });
function showError(title, body) { $('err-title').textContent = title; $('err-body').textContent = body; $('error').hidden = false; diag.errors.push(`${title}: ${body}`.slice(0, 200)); flushDiag(true, true); }
$('err-retry').onclick = () => location.reload();

// ---------------------------------------------------------------- engine
const DPR = clamp(+params.get('dpr') || 1.5, 1, 3);
function sizeCanvas() { const dpr = Math.min(devicePixelRatio || 1, DPR), w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } }
let last = 0, camStartAt = 0, started = false;
const appModule = () => ({
  name: 'izigenia-case',
  onStart: () => {
    buildScene(XR8.Threejs.xrScene()); $('hud').hidden = false; drawBoard();
    if (S.solved && S.filed) { photoMode = true; $('shutter').hidden = false; }
    else if (S.got.length >= 4 && !S.solved) $('b-solve').hidden = false;
    else if (S.solved) { $('b-solve').hidden = false; $('b-solve').textContent = 'File your report'; }
    if (S.got.includes('nova') && !S.solved) nextStep(); else hint('Point at the flyer');
  },
  onUpdate: () => { const now = performance.now(); const dt = Math.min((now - (last || now)) / 1000, 0.05); last = now; if (scene) tick(dt); flushDiag(false); },
  onCameraStatusChange: ({ status }) => {
    diag.steps.push(['cam:' + status, Math.round(performance.now())]);
    if (status === 'hasVideo') { camStartAt = performance.now(); $('splash').classList.add('gone'); setTimeout(() => { $('splash').hidden = true; }, 600); }
    if (status === 'requesting') hint('Allow camera access to begin');
    if (status === 'failed') camFailed('failed');
  },
  onException: (e) => {
    const msg = String((e && e.message) || (typeof e === 'object' ? JSON.stringify(e) : e));
    diag.errors.push('XR: ' + msg.slice(0, 200)); flushDiag(true, true);
    if (!camStartAt && /session manager|not supported|unsupported|device/i.test(msg)) return openOnPhone();
    showError('Something went wrong', msg);
  },
  listeners: [
    { event: 'reality.imagefound', process: ({ detail }) => onTarget(detail) },
    { event: 'reality.imageupdated', process: ({ detail }) => onTarget(detail) },
    { event: 'reality.imagelost', process: ({ detail }) => onLost(detail) },
    { event: 'reality.imageloading', process: ({ detail }) => { diag.loading = (detail.imageTargets || []).map((t) => t.name); } },
    { event: 'reality.imagescanning', process: ({ detail }) => { diag.scanning = (detail.imageTargets || []).map((t) => t.name + ':' + (t.type || '')); } },
  ],
});
async function start() {
  if (!loaded || started) return; started = true;
  $('b-start').disabled = true; $('b-start').textContent = 'Starting…';
  sound.init(); ORDER.forEach((id) => sound.load(CAST[id].line).catch(() => {})); sound.load(SOLVED_LINE.line).catch(() => {});
  sizeCanvas(); addEventListener('resize', sizeCanvas);
  const data = await targetData;
  XR8.XrController.configure({ disableWorldTracking: true, imageTargetData: data });
  XR8.addCameraPipelineModules([XR8.GlTextureRenderer.pipelineModule(), XR8.Threejs.pipelineModule(), XR8.XrController.pipelineModule(), XR8.CanvasScreenshot.pipelineModule(), appModule()]);
  setTimeout(() => { if (!camStartAt) camFailed('no video after 15 s'); }, 15000);
  XR8.run({ canvas, allowedDevices: XR8.XrConfig.device().ANY, cameraConfig: { direction: XR8.XrConfig.camera().BACK }, verbose: params.has('verbose') });
}
$('b-start').onclick = start;
function camFailed(why) {
  if (camStartAt || diag.camFailed) return; diag.camFailed = why; flushDiag(true, true);
  showError('The camera didn\'t start', 'Allow camera access for this site, close other apps that use the camera, then tap Try again.');
}

// ---------------------------------------------------------------- test log (previews and local dev only, or ?diag)
const diag = { page: 'izigenia-case', sid: 'iz-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8), found: {}, lost: 0, fpsN: 0, wrong: 0, errors: [], steps: [], note: params.get('note') || '' };
function postStep(step, extra) { diag.steps.push([step, Math.round(performance.now()), extra || null]); }
let flushAt = 0;
function flushDiag(force, always = false) {
  const now = performance.now(); if (!force && now - flushAt < 10000) return; flushAt = now;
  if ((!camStartAt && !always) || params.has('nolog') || (LIVE_SITE && !params.has('diag'))) return;
  const body = JSON.stringify({ ...diag, got: S.got, solved: S.solved, secs: Math.round((now - (camStartAt || now)) / 1000), fps: camStartAt ? +(diag.fpsN / Math.max((now - camStartAt) / 1000, 1)).toFixed(1) : 0, screen: [innerWidth, innerHeight, devicePixelRatio], ua: navigator.userAgent });
  try { if (!(navigator.sendBeacon && navigator.sendBeacon('/api/ar/kc-diag', new Blob([body], { type: 'application/json' })))) fetch('/api/ar/kc-diag', { method: 'POST', body, keepalive: true }); } catch (e) { /* offline */ }
}
addEventListener('pagehide', () => flushDiag(true));
addEventListener('error', (e) => { diag.errors.push(String(e.message).slice(0, 200)); });
function drawDiag(now) {
  diag.drawAt = now; if (!params.has('diag') && !params.has('test')) return; const el = $('diagp'); el.hidden = false;
  const fps = camStartAt ? diag.fpsN / Math.max((now - camStartAt) / 1000, 1) : 0;
  el.textContent = `got ${S.got.join(',') || '-'} · ${Object.values(TS).filter((t) => t.tracked).map((t) => t.name).join(',') || 'none'} · fps ${fps.toFixed(0)}` + (diag.errors.length ? `\nerr: ${diag.errors.slice(-1)[0].slice(0, 70)}` : '');
}
if (params.has('test')) window.__iz = { get S() { return S; }, TS, ACT, diag, collect, openSolve, enterPhoto, camera: () => camera, speak: (id) => speak(ACT[id]), fake: (name, d) => onTarget({ name, ...d }), lose: (name) => onLost({ name }) };

// computers: a QR to open it on the phone
function qrInto(el) { try { window.QRCode && QRCode.toString(location.href.replace(/[?#].*$/, ''), { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }, (err, svg) => { if (!err) el.innerHTML = svg; }); } catch (e) { /* no QR */ } }
if (!PHONE && !params.has('desktop')) { $('desk').hidden = false; qrInto($('qr')); }
function openOnPhone() {
  try { window.XR8 && XR8.stop(); } catch (e) { /* stopped */ }
  $('err-title').textContent = 'Open the case on your phone';
  $('err-body').textContent = 'This device can\'t scan the flyer. Scan the code with your phone\'s camera to play there.';
  $('err-qr').hidden = false; qrInto($('err-qr')); $('err-retry').hidden = true; $('error').hidden = false;
  $('splash').hidden = false; $('splash').classList.remove('gone');
}
