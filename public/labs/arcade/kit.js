// MEDIALIFE Live AR Arcade: the shared kit every game draws with (materials, easing, tweens, labels, confetti,
// sound, haptics). House rules live here: flat colours only (no gradients), one light rig, one palette.
import * as THREE from 'three';

export { THREE };
export const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
export const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const C = {
  bg: 0x0b0d10, slab: 0x15181d, slab2: 0x20252c, line: 0x3a424d,
  ivory: 0xf3efe6, char: 0x1d2127, white: 0xffffff,
  blue: 0x19affe, magenta: 0xff37ae, gold: 0xffc933, green: 0x35d07f, orange: 0xff7a2f, violet: 0x8f6bff, red: 0xff4b4b,
};
/** Player colours, handed out in join order. */
export const PLAYER_COLORS = ['#19affe', '#ff37ae', '#ffc933', '#35d07f', '#ff7a2f', '#8f6bff'];

// ---------------------------------------------------------------- easing
export const ease = {
  linear: (x) => x,
  out: (x) => 1 - Math.pow(1 - x, 3),
  in: (x) => x * x * x,
  inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  back: (x) => { const c = 1.7; x -= 1; return 1 + (c + 1) * x * x * x + c * x * x; },
  bounce: (x) => {
    const n = 7.5625, d = 2.75;
    if (x < 1 / d) return n * x * x;
    if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
    if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
    return n * (x -= 2.625 / d) * x + 0.984375;
  },
};

// ---------------------------------------------------------------- tweens (stepped by the app, one clock)
const tweens = new Set();
/** tween(ms, k => ..., { ease, delay, done }) -> { stop() }. k runs 0..1 (eased); the last call is exactly 1. */
export function tween(ms, fn, o = {}) {
  const t = { ms: Math.max(1, ms), fn, ease: o.ease || ease.out, wait: o.delay || 0, done: o.done, at: 0, dead: false };
  t.stop = () => { t.dead = true; tweens.delete(t); };
  tweens.add(t);
  return t;
}
export function stepTweens(dt) {
  for (const t of [...tweens]) {
    if (t.dead) continue;
    let d = dt * 1000;
    if (t.wait > 0) { t.wait -= d; if (t.wait > 0) continue; d = -t.wait; }
    t.at += d;
    const k = Math.min(1, t.at / t.ms);
    t.fn(k >= 1 ? 1 : t.ease(k));
    if (k >= 1) { tweens.delete(t); t.dead = true; t.done && t.done(); }
  }
}

// ---------------------------------------------------------------- materials and geometry
const mats = new Map();
/** A lit, cached material. Do not mutate the result; pass { own: true } for a private copy you may change. */
export function mat(color, o = {}) {
  const { own, ...p } = o;
  const key = color + JSON.stringify(p);
  if (!own && mats.has(key)) return mats.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...p });
  if (!own) { mats.set(key, m); m.userData.shared = true; }
  return m;
}
/** An unlit flat colour (markers, outlines). */
export function flat(color, o = {}) {
  const { own, ...p } = o;
  const key = 'f' + color + JSON.stringify(p);
  if (!own && mats.has(key)) return mats.get(key);
  const m = new THREE.MeshBasicMaterial({ color, transparent: (p.opacity ?? 1) < 1, depthWrite: (p.opacity ?? 1) >= 1, toneMapped: false, ...p });
  if (!own) { mats.set(key, m); m.userData.shared = true; }
  return m;
}
export function mesh(geo, material, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, material); m.castShadow = cast; m.receiveShadow = receive; return m;
}
/** A box with rounded edges (three's RoundedBoxGeometry idea: a segmented box pushed onto a rounded shell). */
export function roundedBox(w, h, d, r = 0.02, seg = 2) {
  const s = seg * 2 + 1; r = Math.min(w / 2, h / 2, d / 2, r);
  const g = new THREE.BoxGeometry(1, 1, 1, s, s, s).toNonIndexed();
  const box = new THREE.Vector3(w, h, d).divideScalar(2).subScalar(r);
  const pos = g.attributes.position.array, nor = g.attributes.normal.array, uv = g.attributes.uv.array;
  const v = new THREE.Vector3(), n = new THREE.Vector3(), half = 0.5 / s, faceTris = pos.length / 6;
  for (let i = 0, j = 0; i < pos.length; i += 3, j += 2) {
    v.fromArray(pos, i); n.copy(v);
    n.x -= Math.sign(n.x) * half; n.y -= Math.sign(n.y) * half; n.z -= Math.sign(n.z) * half; n.normalize();
    pos[i] = box.x * Math.sign(v.x) + n.x * r; pos[i + 1] = box.y * Math.sign(v.y) + n.y * r; pos[i + 2] = box.z * Math.sign(v.z) + n.z * r;
    n.toArray(nor, i);
    const side = Math.floor(i / faceTris), x = pos[i], y = pos[i + 1], z = pos[i + 2];
    if (side < 2) { uv[j] = z / d + 0.5; uv[j + 1] = y / h + 0.5; } else if (side < 4) { uv[j] = x / w + 0.5; uv[j + 1] = z / d + 0.5; } else { uv[j] = x / w + 0.5; uv[j + 1] = y / h + 0.5; }
  }
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
/** A flat ring lying on the table (y up). */
export const ring = (r0, r1, material, seg = 48) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, seg), material); m.rotation.x = -Math.PI / 2; return m; };
export const disc = (r, material, seg = 48) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, seg), material); m.rotation.x = -Math.PI / 2; return m; };
/** Free everything under an object (cached materials and textures marked shared are kept). */
export function disposeTree(o) {
  o.traverse((x) => {
    if (x.geometry && !x.geometry.userData?.shared) x.geometry.dispose();
    for (const m of [].concat(x.material || [])) if (m && !m.userData.shared) { if (m.map && !m.map.userData?.shared) m.map.dispose(); m.dispose(); }
    if (x.isInstancedMesh) x.dispose();
  });
  o.removeFromParent();
}

// ---------------------------------------------------------------- text
const FONT = '"Space Grotesk", system-ui, sans-serif';
/** A name tag / number that always faces the phone. label('Dapo', { h, color, bg }) -> Sprite with .set(text). */
export function label(text, { h = 0.09, color = '#ffffff', bg = '#0b0d10', pad = 18, onTop = false } = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: !onTop, depthWrite: false, toneMapped: false }));
  if (onTop) s.renderOrder = 50;
  s.raycast = () => {};
  let cur = null;
  s.set = (t, col = color, back = bg) => {
    const key = `${t}|${col}|${back}`; if (key === cur) return s; cur = key;
    g.font = `700 52px ${FONT}`; const w = Math.ceil(g.measureText(t).width) + pad * 2, H = 76;
    c.width = Math.max(H, w); c.height = H;
    if (back) { g.fillStyle = back; g.beginPath(); g.roundRect(0, 0, c.width, H, 18); g.fill(); }
    g.font = `700 52px ${FONT}`; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, c.width / 2, H / 2 + 3);
    tex.dispose(); tex.needsUpdate = true;
    s.scale.set(h * c.width / H, h, 1);
    return s;
  };
  return s.set(text);
}
/** A canvas-drawn texture: draw(ctx, w, h). Flat strokes only, no gradients. */
export function drawTex(w, h, draw, { repeat } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

// ---------------------------------------------------------------- confetti (one pooled InstancedMesh per scene root)
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
export class Confetti {
  constructor(max = 220) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.25), new THREE.MeshBasicMaterial({ toneMapped: false }), max);
    this.mesh.frustumCulled = false; this.mesh.raycast = () => {}; this.max = max; this.i = 0;
    this.bits = Array.from({ length: max }, () => ({ life: 0 }));
    _m.makeScale(0, 0, 0); for (let i = 0; i < max; i++) { this.mesh.setMatrixAt(i, _m); this.mesh.setColorAt(i, _c.set(0xffffff)); }
  }
  /** burst(position, colour or [colours], count, { speed, size, up }) in table units. */
  burst(pos, colors = Object.values(PLAYER_COLORS), n = 40, { speed = 1.1, size = 0.022, up = 1.1 } = {}) {
    if (REDUCED) n = Math.ceil(n / 3);
    colors = [].concat(colors);
    for (let k = 0; k < n; k++) {
      const b = this.bits[this.i]; const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
      Object.assign(b, { life: 1.1 + Math.random() * 0.7, x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(a) * v, vy: up * (0.5 + Math.random()), vz: Math.sin(a) * v, r: Math.random() * 6, s: size * (0.6 + Math.random() * 0.8) });
      this.mesh.setColorAt(this.i, _c.set(colors[k % colors.length])); this.i = (this.i + 1) % this.max;
    }
    this.mesh.instanceColor.needsUpdate = true;
  }
  step(dt) {
    let any = false;
    this.bits.forEach((b, i) => {
      if (b.life <= 0) return; any = true; b.life -= dt;
      b.vy -= 2.6 * dt; b.vx *= 1 - 1.2 * dt; b.vz *= 1 - 1.2 * dt; b.x += b.vx * dt; b.y = Math.max(0.01, b.y + b.vy * dt); b.z += b.vz * dt; b.r += dt * 7;
      const s = b.life <= 0 ? 0 : b.s * Math.min(1, b.life * 3);
      _m.compose(_p.set(b.x, b.y, b.z), _q.setFromEuler(_e.set(b.r, b.r * 0.7, 0)), _s.setScalar(s)); this.mesh.setMatrixAt(i, _m);
    });
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- sound (synthesised, no files) and haptics
const store = { get(k, d) { try { const v = localStorage.getItem('arcade-' + k); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('arcade-' + k, v); } catch (e) { /* private mode */ } } };
export { store };
export const sfx = {
  ctx: null, out: null, on: store.get('sound', '1') !== '0', last: {},
  init() {   // inside a tap
    try { this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)(); this.ctx.resume(); if (!this.out) { this.out = this.ctx.createGain(); this.out.gain.value = this.on ? 1 : 0; this.out.connect(this.ctx.destination); } } catch (e) { /* no audio */ }
  },
  setOn(v) { this.on = v; store.set('sound', v ? '1' : '0'); if (this.out) this.out.gain.value = v ? 1 : 0; },
  gate(k, ms) { const n = performance.now(); if (n - (this.last[k] || 0) < ms) return false; this.last[k] = n; return true; },
  tone(f0, f1, dur, vol = 0.15, type = 'sine', when = 0) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime + when, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, vol, hp, lp, when = 0) {
    if (!this.ctx || !this.on) return;
    if (!this.nb) { const n = this.ctx.sampleRate; this.nb = this.ctx.createBuffer(1, n, n); const d = this.nb.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
    const t = this.ctx.currentTime + when, s = this.ctx.createBufferSource(); s.buffer = this.nb; s.loop = true;
    const f1 = this.ctx.createBiquadFilter(); f1.type = 'highpass'; f1.frequency.value = hp;
    const f2 = this.ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(Math.max(0.0002, vol), t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f1).connect(f2).connect(g).connect(this.out); s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.02);
  },
  tap() { this.tone(520, 700, 0.06, 0.08, 'triangle'); },
  no() { this.tone(200, 150, 0.14, 0.12, 'square'); },
  lift() { this.tone(300, 520, 0.09, 0.08, 'triangle'); },
  place(v = 1) { if (this.gate('pl', 30)) { this.noise(0.05, 0.35 * v, 500, 3200); this.tone(210, 120, 0.08, 0.28 * v, 'triangle'); } },       // piece on a board
  wood(v = 1) { if (this.gate('wd', 25)) { this.noise(0.035, 0.3 * v, 700, 4200); this.tone(620 + Math.random() * 160, 380, 0.05, 0.16 * v, 'triangle'); } },
  clack(v = 1) { if (this.gate('ck', 25)) { this.noise(0.03, 0.3 * v, 1800, 9000); this.tone(1300, 900, 0.03, 0.12 * v, 'square'); } },
  capture() { this.noise(0.12, 0.4, 300, 5000); this.tone(300, 90, 0.2, 0.3, 'triangle'); },
  turn() { this.tone(660, 660, 0.08, 0.1, 'triangle'); this.tone(990, 990, 0.12, 0.1, 'triangle', 0.09); },
  gem() { this.tone(1200, 1800, 0.09, 0.12, 'triangle'); this.tone(1800, 2400, 0.12, 0.08, 'triangle', 0.07); },
  crash() { for (let i = 0; i < 9; i++) this.noise(0.06, 0.4, 300, 3800, i * 0.055 + Math.random() * 0.03); this.tone(120, 45, 0.5, 0.4, 'triangle'); },
  zap(v = 1) { this.tone(1500, 260, 0.13, 0.13 * v, 'square'); this.noise(0.04, 0.16 * v, 2500, 9000); },
  tink(v = 1) { if (this.gate('tk', 30)) { this.tone(1900 + Math.random() * 300, 1200, 0.06, 0.1 * v, 'triangle'); this.noise(0.03, 0.14 * v, 3000, 9000); } },
  shatter(v = 1) { if (this.gate('sh', 40)) { this.noise(0.18, 0.4 * v, 1200, 8000); this.tone(700, 140, 0.18, 0.2 * v, 'triangle'); for (let i = 0; i < 3; i++) this.tone(1500 + Math.random() * 1500, 900, 0.05, 0.06 * v, 'triangle', 0.04 + i * 0.045); } },
  mend() { this.tone(500, 1000, 0.12, 0.13, 'triangle'); this.tone(1000, 1500, 0.1, 0.1, 'triangle', 0.1); },
  jam() { this.tone(260, 70, 0.4, 0.3, 'sawtooth'); this.noise(0.25, 0.3, 200, 2400); },
  hot() { this.noise(0.5, 0.16, 2500, 9000); this.tone(420, 200, 0.2, 0.08, 'square'); },
  fall() { this.tone(700, 90, 0.6, 0.18, 'sine'); },
  win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.22, 0.16, 'triangle', i * 0.11)); },
  lose() { [392, 330, 262].forEach((f, i) => this.tone(f, f * 0.98, 0.26, 0.14, 'triangle', i * 0.15)); },
  join() { this.tone(440, 880, 0.14, 0.12, 'triangle'); this.tone(880, 1320, 0.16, 0.1, 'triangle', 0.1); },
};
export const buzz = (p = 8) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* no haptics */ } };
