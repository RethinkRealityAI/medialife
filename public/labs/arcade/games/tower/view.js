// Teeter, every phone's side: draws the streamed tower, turns pointing / leaning / dragging into a pull, and makes it feel heavy.
import { THREE, C, clamp, lerp, tween, flat, mesh, roundedBox, disposeTree, label, drawTex, sfx, buzz } from '../../kit.js';
import { blocked } from './rules.js';

export const V = {                        // what to touch after a phone test
  L: 0.36, H: 0.072, W: 0.12,             // block, table units
  delay: 100,                             // ms behind the newest snapshot
  leash: 0.16,                            // how far the hand can run ahead of a stuck block
  turnFollow: 0.6,                        // how much turning the phone (not moving it) swings the block, 0..1
  awayGain: 1.25,                         // finger up / down -> away / towards, compared with sideways
  gold: 0.45, red: 0.78,                  // strain steps
};
const N = 54, P = 1e4, Q = 2e3, K = 16;

// ---------------------------------------------------------------- wood
const ROWS = 8;
let wood = null, geo = null;
function grain(g) {                        // one atlas: 8 rows, long grain on the left, end grain on the right. Flat strokes only
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), dark = ['#c98f52', '#bf8346', '#d39c5f', '#b97c40'];
  g.fillStyle = '#dfb27a'; g.fillRect(0, 0, 1024, 2048);
  for (let r = 0; r < ROWS; r++) {
    const y0 = r * 256; g.save(); g.beginPath(); g.rect(0, y0, 706, 256); g.clip();
    for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#e6bd88' : '#d8a970'; const y = y0 + rnd() * 250, h = 10 + rnd() * 34; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(230, y + rnd() * 26 - 13, 470, y + rnd() * 26 - 13, 706, y + rnd() * 10); g.lineTo(706, y + h); g.bezierCurveTo(470, y + h + rnd() * 20, 230, y + h - rnd() * 20, 0, y + h); g.fill(); }
    const ky = y0 + 60 + rnd() * 130, kx = 120 + rnd() * 460;
    for (let i = 0; i < 21; i++) {
      const y = y0 + (i + 0.5) * 12.2 + rnd() * 5, bend = clamp(1 - Math.abs(y - ky) / 90, 0, 1) * 16 * Math.sign(y - ky); g.strokeStyle = dark[(rnd() * 4) | 0]; g.lineWidth = 1.5 + rnd() * 2.6;
      g.beginPath(); g.moveTo(-5, y + rnd() * 6); g.bezierCurveTo(kx - 160, y, kx - 60, y + bend, kx, y + bend); g.bezierCurveTo(kx + 60, y + bend, kx + 160, y, 712, y + rnd() * 6); g.stroke();
    }
    if (r % 3 === 0) { g.fillStyle = '#a96d35'; g.beginPath(); g.ellipse(kx, ky, 17, 6, 0, 0, 7); g.fill(); g.fillStyle = '#8f5827'; g.beginPath(); g.ellipse(kx, ky, 9, 3, 0, 0, 7); g.fill(); }
    g.restore(); g.save(); g.beginPath(); g.rect(714, y0, 310, 256); g.clip();   // end grain: growth rings
    g.fillStyle = '#c8935a'; g.fillRect(714, y0, 310, 256); const cx = 760 + rnd() * 210, cy = y0 + 250 + rnd() * 90;
    for (let i = 0; i < 17; i++) { g.strokeStyle = i % 2 ? '#a8713c' : '#b67f48'; g.lineWidth = 3 + rnd() * 3.5; g.beginPath(); g.ellipse(cx, cy, 26 + i * 21 + rnd() * 5, 20 + i * 19, 0.08, 0, 7); g.stroke(); }
    g.strokeStyle = '#a06a37'; g.lineWidth = 2; for (let i = 0; i < 3; i++) { const a = -2.4 + rnd() * 1.7; g.beginPath(); g.moveTo(cx + Math.cos(a) * 60, cy + Math.sin(a) * 60); g.lineTo(cx + Math.cos(a) * 330, cy + Math.sin(a) * 330); g.stroke(); }
    if (r >= 5) {                          // a small printed mark, centred on the end
      const mx = 869, my = y0 + 128; g.lineCap = 'round'; g.lineWidth = 17;
      if (r === 5) { g.strokeStyle = '#19affe'; g.beginPath(); g.arc(mx, my, 33, 0, 7); g.stroke(); g.fillStyle = '#ff37ae'; g.beginPath(); g.arc(mx, my, 12, 0, 7); g.fill(); }
      if (r === 6) { g.strokeStyle = '#ff37ae'; g.beginPath(); g.moveTo(mx - 30, my + 28); g.lineTo(mx, my - 28); g.lineTo(mx + 30, my + 28); g.closePath(); g.lineJoin = 'round'; g.stroke(); }
      if (r === 7) { g.fillStyle = '#19affe'; g.beginPath(); g.roundRect(mx - 44, my - 34, 40, 68, 8); g.fill(); g.fillStyle = '#ff37ae'; g.beginPath(); g.roundRect(mx + 4, my - 34, 40, 68, 8); g.fill(); }
    }
    g.restore();
  }
}
function prep() {
  if (wood) return;
  const map = drawTex(1024, 2048, grain); map.userData.shared = true;
  wood = new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0 }); wood.userData.shared = true;
  wood.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aRow;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.y += aRow;'); };
  geo = roundedBox(V.L, V.H, V.W, 0.0065, 1); geo.userData.shared = true;
  const p = geo.attributes.position, uv = geo.attributes.uv, per = p.count / 6, row = 1 / ROWS;
  for (let i = 0; i < p.count; i++) {
    const side = Math.floor(i / per), x = p.getX(i) / V.L + 0.5, y = p.getY(i) / V.H + 0.5, z = p.getZ(i) / V.W + 0.5; let u, v;
    if (side < 2) { u = 0.704 + z * 0.288; v = 0.13 + y * 0.74; } else if (side < 4) { u = 0.004 + x * 0.68; v = 0.04 + z * 0.92; } else { u = 0.004 + x * 0.68; v = (side === 4 ? 0.04 : 0.4) + y * 0.55; }
    uv.setXY(i, u, v * row);
  }
}
const TONES = [0xffffff, 0xf0dfc9, 0xd9bea1].map((c) => new THREE.Color(c));
const hash = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
function blocks(n) {                       // every block in one draw call
  prep(); const g = geo.clone(); g.userData = {}; const rows = new Float32Array(n);
  for (let i = 0; i < n; i++) rows[i] = Math.floor(hash(i) * ROWS) / ROWS;
  g.setAttribute('aRow', new THREE.InstancedBufferAttribute(rows, 1));
  const m = new THREE.InstancedMesh(g, wood, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  for (let i = 0; i < n; i++) m.setColorAt(i, TONES[Math.floor(hash(i + 99) * 3)]);
  return m;
}
/** The twelve edges of a block as solid bars: reads over any camera picture. */
function edges(l, h, w, t) {
  const out = [], add = (a, b, c, x, y, z) => out.push(new THREE.BoxGeometry(a, b, c).toNonIndexed().translate(x, y, z).attributes.position.array);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { add(l + t, t, t, 0, a * h / 2, b * w / 2); add(t, h + t, t, a * l / 2, 0, b * w / 2); add(t, t, w + t, a * l / 2, b * h / 2, 0); }
  const all = new Float32Array(out.reduce((n, a) => n + a.length, 0)); let o = 0; for (const a of out) { all.set(a, o); o += a.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(all, 3)); g.computeBoundingSphere(); return g;
}

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color(), _c2 = new THREE.Color(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _o = new THREE.Vector3(), _iq = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), WHITE = new THREE.Color(0xffffff);

export async function load() { prep(); }

export function createMini() {
  const layers = 9, s = 0.56, root = new THREE.Group(), m = blocks(layers * 3 + 1); let i = 0;
  const put = (x, y, z, yaw) => { m.setMatrixAt(i++, _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, yaw), _s.setScalar(1))); };
  for (let l = 0; l < layers; l++) for (let k = 0; k < 3; k++) {
    const a = l % 2 ? Math.PI / 2 : 0, off = (k - 1) * V.W, slide = l === 5 && k === 1 ? 0.17 : (hash(i) - 0.5) * 0.02, lean = Math.sin(l * 0.8) * 0.008 + l * 0.003, yaw = a + (hash(i + 5) - 0.5) * 0.05;
    put((l % 2 ? off : slide) + lean, (l + 0.5) * V.H, (l % 2 ? slide : off), yaw);
  }
  put(0.03, (layers + 0.5) * V.H, 0.02, Math.PI / 2 + 0.16);
  m.scale.setScalar(s); m.raycast = () => {}; root.add(m); root.rotation.y = 0.5; return root;
}

export function createView(ctx) {
  const root = new THREE.Group(), im = blocks(N); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.raycast = () => {}; root.add(im);
  // markers, all made now so nothing compiles mid-game
  const solo = (color, o = {}) => flat(color, { own: true, ...o });
  const outM = solo(C.white), outDarkM = flat(C.bg, { side: THREE.BackSide }), out = new THREE.Group(); out.visible = false; root.add(out);
  const e1 = mesh(edges(V.L + 0.006, V.H + 0.006, V.W + 0.006, 0.0085), outM, { cast: false, receive: false }), e0 = mesh(edges(V.L + 0.006, V.H + 0.006, V.W + 0.006, 0.0145), outDarkM, { cast: false, receive: false }); out.add(e0, e1);
  const ghost = new THREE.Group(), ghostFill = solo(C.white, { opacity: 0.5 }), ghostLine = flat(C.white); ghost.visible = false; root.add(ghost);
  ghost.add(mesh(new THREE.BoxGeometry(V.L * 0.98, V.H * 0.94, V.W * 0.94), ghostFill, { cast: false, receive: false }), mesh(edges(V.L, V.H, V.W * 0.98, 0.009), ghostLine, { cast: false, receive: false }));
  const free = new THREE.InstancedMesh(edges(V.L * 0.96, V.H * 0.5, V.W * 0.86, 0.005), flat(C.white), 3); free.frustumCulled = false; free.visible = false; free.raycast = () => {}; root.add(free);
  const ropeM = solo(C.white), cyl = new THREE.CylinderGeometry(0.4, 1, 1, 10, 1).translate(0, 0.5, 0), ropeOut = mesh(cyl, new THREE.MeshBasicMaterial({ color: C.bg, side: THREE.BackSide, toneMapped: false }), { cast: false, receive: false }), ropeIn = mesh(cyl, ropeM, { cast: false, receive: false });
  const ball = new THREE.SphereGeometry(1, 16, 12), knob = mesh(ball, ropeM, { cast: false, receive: false }), knobOut = mesh(ball, ropeOut.material, { cast: false, receive: false }), pin = mesh(ball, ropeM, { cast: false, receive: false }), rope = new THREE.Group(); rope.visible = false; rope.add(ropeOut, ropeIn, knob, knobOut, pin); root.add(rope);
  const tag = label('', { h: 0.075, onTop: true }); tag.visible = false; root.add(tag);

  // -------------------------------------------------------------- streamed motion: a short history per block, drawn a little late
  const T = new Float64Array(N * K), H = new Float32Array(N * K * 7), head = new Int8Array(N), len = new Uint8Array(N), cur = new Float32Array(N * 7), spd = new Float32Array(N);
  let epoch = null, lastN = -1, lastT = 0, off = null, late = 0, dirty = true, live = false, hand = null;
  for (let i = 0; i < N; i++) { cur[i * 7 + 1] = -9; cur[i * 7 + 6] = 1; }
  const tail = (i) => i * K + head[i];
  function push(i, t, x, y, z, a, b, c, w) {
    if (len[i] && t <= T[tail(i)]) t = T[tail(i)] + 0.01;
    head[i] = (head[i] + 1) % K; if (len[i] < K) len[i]++; const o = tail(i); T[o] = t; const h = o * 7; H[h] = x; H[h + 1] = y; H[h + 2] = z; H[h + 3] = a; H[h + 4] = b; H[h + 5] = c; H[h + 6] = w;
  }
  const again = (i, t) => { const h = tail(i) * 7; push(i, t, H[h], H[h + 1], H[h + 2], H[h + 3], H[h + 4], H[h + 5], H[h + 6]); };
  function add(a, t, before) {
    const i = a[0], l = Math.hypot(a[4], a[5], a[6], a[7]) || 1; if (!(i >= 0 && i < N)) return;
    let v = 0; if (len[i]) { const o = tail(i), h = o * 7; if (T[o] < before) again(i, before); const dt = Math.max(16, t - T[tail(i)]) / 1000; v = Math.hypot(a[1] / P - H[h], a[2] / P - H[h + 1], a[3] / P - H[h + 2]) / dt; }
    push(i, t, a[1] / P, a[2] / P, a[3] / P, a[4] / l, a[5] / l, a[6] / l, a[7] / l);
    const hit = spd[i] - v; spd[i] = v; if (live && hit > 0.22 && a[2] > -P && !(g && g.held === i)) knock(hit);
  }
  let knocks = 0; const knock = (v) => { if (++knocks > 3) return; const k = clamp((v - 0.1) / 1.6, 0.12, 1); if (Math.random() < 0.7) sfx.wood(k); else sfx.place(k); };
  function sample(now) {
    let moved = false;
    for (let i = 0; i < N; i++) {
      if (!len[i]) continue; let b = tail(i), a = b, n = len[i]; const base = i * K;
      while (n > 1 && T[b] > now) { a = b; b = base + ((b - base + K - 1) % K); n--; }
      const k = a === b || T[b] >= now ? (T[b] >= now ? 0 : 1) : clamp((now - T[b]) / (T[a] - T[b]), 0, 1), x = b * 7, y = a * 7, c = i * 7;
      const sg = H[x + 3] * H[y + 3] + H[x + 4] * H[y + 4] + H[x + 5] * H[y + 5] + H[x + 6] * H[y + 6] < 0 ? -1 : 1; let ch = false;
      for (let j = 0; j < 7; j++) { const v = H[x + j] + (H[y + j] * (j > 2 ? sg : 1) - H[x + j]) * k; if (Math.abs(v - cur[c + j]) > 1e-6) { cur[c + j] = v; ch = true; } }
      if (ch || dirty) { moved = true; const Y = cur[c + 1], s = Y < -0.03 ? clamp(1 + (Y + 0.03) / 0.22, 0, 1) : 1; _q.set(cur[c + 3], cur[c + 4], cur[c + 5], cur[c + 6]).normalize(); im.setMatrixAt(i, _m.compose(_p.set(cur[c], Y, cur[c + 2]), _q, _s.setScalar(s || 1e-5))); }
    }
    if (moved) im.instanceMatrix.needsUpdate = true; dirty = false;
  }
  /** Nearest block along a ray: boxes in their own space, no garbage. Leaves the hit point in _o. */
  function pick(ray) {
    let best = Infinity, id = -1;
    for (let i = 0; i < N; i++) {
      const c = i * 7; if (cur[c + 1] < -0.1) continue; _iq.set(-cur[c + 3], -cur[c + 4], -cur[c + 5], cur[c + 6]).normalize();
      _a.copy(ray.origin); _a.x -= cur[c]; _a.y -= cur[c + 1]; _a.z -= cur[c + 2]; _a.applyQuaternion(_iq); _d.copy(ray.direction).applyQuaternion(_iq);
      let t0 = 0, t1 = best; const h0 = V.L / 2, h1 = V.H / 2, h2 = V.W / 2;
      for (let j = 0; j < 3; j++) { const o = j ? (j > 1 ? _a.z : _a.y) : _a.x, d = j ? (j > 1 ? _d.z : _d.y) : _d.x, h = j ? (j > 1 ? h2 : h1) : h0; if (Math.abs(d) < 1e-7) { if (Math.abs(o) > h) { t1 = -1; break; } continue; } const u = (-h - o) / d, v = (h - o) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
      if (t0 < t1 && t0 < best) { best = t0; id = i; }
    }
    if (id >= 0) _o.copy(ray.origin).addScaledVector(ray.direction, best); return id;
  }

  // -------------------------------------------------------------- state
  let g = null, hover = -1, hoverWhy = '', hoverAt = new THREE.Vector3(), pend = -1, pendT = 0, slot = 1, slotT = 0, dropped = false, lit = -1, litK = 0, hintK = null, actK = null, scoreK = null, crossK = null, meterK = null;
  let pull = null, sideways = false, strain = 0, sendT = 0, sent = '', drag = null, scrape = 0, bucket = 0;
  const wantV = new THREE.Vector3(), farV = new THREE.Vector3(), local = new THREE.Vector3(), grabV = new THREE.Vector3(), slotV = new THREE.Vector3();
  const mine = () => !!g && g.turn === ctx.me, myPick = () => mine() && g.phase === 'pick' && pend < 0, myPull = () => mine() && g.phase === 'pull' && g.held != null, myPlace = () => mine() && g.phase === 'place';
  const hint = (t) => { if (t !== hintK) ctx.hud.hint(hintK = t); }, score = (t) => { if (t !== scoreK) ctx.hud.score(scoreK = t); }, cross = (b) => { if (b !== crossK) ctx.hud.crosshair(crossK = b); }, meter = (v) => { const k = v == null ? null : Math.round(v * 50); if (k !== meterK) { meterK = k; ctx.hud.meter(v, 'Strain'); } };
  const acts = (k, list) => { if (k !== actK) { actK = k; ctx.hud.actions(list); } };
  const poseOf = (i, p, q) => { const c = i * 7; p.set(cur[c], cur[c + 1], cur[c + 2]); q.set(cur[c + 3], cur[c + 4], cur[c + 5], cur[c + 6]).normalize(); };

  function grab(i, at) {
    if (!myPick()) return; const why = blocked(g.layers, i);
    if (why) { sfx.no(); buzz(20); hint('The top rows stay put'); hoverWhy = why; return; }
    pend = i; pendT = 0; grabV.copy(at); startPull(i, at); sfx.lift(); buzz(14); ctx.send({ k: 'grab', i, p: ints(at) });
  }
  const ints = (v) => [Math.round(v.x * P), Math.round(v.y * P), Math.round(v.z * P)];
  /** Tie the grab point to this phone. */
  function startPull(i, at) {
    poseOf(i, _p, _q); local.copy(at).sub(_p).applyQuaternion(_iq.copy(_q).invert()); const cam = ctx.cam();
    pull = { id: i, start: at.clone(), pos: cam.pos.clone(), rel: at.clone().sub(cam.pos).applyQuaternion(cam.quat.clone().invert()), shift: new THREE.Vector3(), now: at.clone() };
    wantV.copy(at); strain = 0; drag = null; sent = ''; tick0.copy(at); bucket = 0;
  }
  const tick0 = new THREE.Vector3(), lastDir = new THREE.Vector3();
  function drawPull(dt) {                 // where my hand wants the grab point, this frame
    const cam = ctx.cam(), w = wantV.copy(pull.start);
    if (ctx.ar) { _a.copy(pull.rel).applyQuaternion(cam.quat).add(cam.pos); w.add(cam.pos).sub(pull.pos).lerp(_a, V.turnFollow); }
    w.add(pull.shift);
    if (!ctx.ar && !drag) { _b.copy(w).sub(pull.now).multiplyScalar(1 - Math.exp(-dt * 9)); pull.shift.sub(_b); w.sub(_b); }   // finger lifted: ease off
    _b.copy(w).sub(pull.now); const d = _b.length(); if (d > V.leash) { _b.multiplyScalar(1 - V.leash / d); pull.shift.sub(_b); w.sub(_b); }
    sendT += dt; if (sendT < 0.05 || g.phase !== 'pull') return; const p = ints(w), k = p.join(); if (k === sent && sendT < 0.3) return; sent = k; sendT = 0; ctx.sendFast({ k: 't', p });
  }
  function slotAt(ray) {                  // the free place nearest to where I point
    if (!g.slots) return -1; const f = g.slots.find(Boolean); if (!f) return -1;
    const y = f[1] / P, t = (y - ray.origin.y) / ray.direction.y; if (t > 0 && t < 12) _a.copy(ray.origin).addScaledVector(ray.direction, t); else _a.copy(ray.origin).addScaledVector(ray.direction, Math.max(0, _b.set(0, y, 0).sub(ray.origin).dot(ray.direction)));
    if (Math.hypot(_a.x, _a.z) > 0.9) return -1; let best = 1e9, id = -1; g.slots.forEach((s, k) => { if (!s) return; const d = Math.hypot(s[0] / P - _a.x, s[2] / P - _a.z); if (d < best) { best = d; id = k; } }); return id;
  }
  function aimSlot(k) {
    if (k < 0 || k === slot || !g.slots[k] || dropped) return; slot = k; slotT = 0; sfx.tap(); buzz(6); ctx.send({ k: 'slot', s: k }); }
  function drop() { if (!myPlace() || dropped) return; dropped = true; ctx.send({ k: 'drop', s: slot }); buzz(12); ui(); }

  function ui() {
    if (!g) return; const p = g.turn && ctx.player(g.turn), them = p && !mine() ? p.name : '';
    score(g.left != null ? `${g.left} s left` : `${g.levels} levels`);
    if (g.phase === 'fallen') { cross(false); acts('', []); meter(null); return hint(''); }
    if (g.phase === 'settle') { cross(false); acts('', []); meter(null); return hint('Hold your breath'); }
    if (!mine()) { cross(false); acts('', []); if (g.phase !== 'pull') meter(null); return hint(them ? (g.phase === 'pick' ? `${them} picks a block` : g.phase === 'pull' ? `${them} is pulling` : `${them} is placing`) : ''); }
    if (g.phase === 'pick' && pend < 0) { cross(ctx.ar); meter(null); const ok = hover >= 0 && !hoverWhy; acts('g' + (ctx.ar ? +ok : ''), ctx.ar ? [{ id: 'grab', label: 'Grab', primary: true, disabled: !ok }] : []); return hint(hover >= 0 && hoverWhy ? 'The top rows stay put' : ctx.ar ? 'Aim, then tap to grab' : 'Tap a block to grab'); }
    if (g.phase === 'place') { cross(ctx.ar); meter(null); acts('d' + dropped, [{ id: 'drop', label: 'Drop', primary: true, disabled: dropped }]); return hint(dropped ? 'Hold your breath' : ctx.ar ? 'Aim at a slot, drop it' : 'Tap a slot, drop it'); }
    cross(false); acts('r' + g.mine, [{ id: 'release', label: g.mine ? 'Yours now' : 'Let go', disabled: !!g.mine }]);
    if (bucket >= 3) return hint('Easy, the tower is moving'); if (bucket === 2) return hint(g.mine ? 'Slower, it is rubbing' : 'Tight. Try another?');
    hint(`${ctx.ar ? 'Lean back or drag' : 'Drag'} slowly ${sideways ? 'sideways' : ctx.ar ? '' : 'down'}`.trim());
  }

  return {
    root,
    state(n, prev) {
      const first = !g || !prev, was = g; g = n;
      if (n.rest && (first || !was.rest || was.moves !== n.moves || was.turn !== n.turn || was.phase !== 'pick' && n.phase === 'pick')) {   // the settled tower, sent for sure: heals anything the fast channel lost
        for (const a of n.rest) { const i = a[0]; if (!len[i]) add(a, lastT || 1, 0); else if (n.phase === 'pick') { const h = tail(i) * 7; if (Math.abs(H[h] * P - a[1]) + Math.abs(H[h + 1] * P - a[2]) + Math.abs(H[h + 2] * P - a[3]) > 12) add(a, Math.max(lastT, T[tail(i)] + 60), lastT); } }
        spd.fill(0);
      }
      if (n.phase === 'pull') { if (pend >= 0) pend = -1; if (mine() && (!pull || pull.id !== n.held)) { poseOf(n.held, _p, _q); if (hand) _p.set(hand[1] / P, hand[2] / P, hand[3] / P); startPull(n.held, _p.clone()); } if (mine() && n.mine && was && !was.mine) { ctx.hud.toast('No going back. Pull it out'); buzz([20, 40, 20]); } } else { if (pull && pend < 0) pull = null; drag = null; hand = null; }
      if (n.phase === 'place' && (!was || was.phase !== 'place')) { slot = n.slot; slotT = 0; dropped = false; hover = -1; if (!first) { sfx.lift(); if (mine()) buzz(20); } }
      if (n.phase === 'place' && !mine()) slot = n.slot; if (n.phase !== 'pick') hover = -1;
      if (n.phase !== 'place') dropped = false;
      if (!first && was.phase === 'settle' && n.phase === 'pick' && n.moves && was.moves === n.moves) { const top = n.layers[n.layers.length - 1].filter((x) => x != null).pop(); if (top != null) { poseOf(top, _p, _q); _p.y += 0.05; ctx.confetti.burst(_p, (ctx.player(was.turn) || {}).color || '#ffffff', 14, { speed: 0.5, up: 0.6 }); } if (mine()) sfx.turn(); }
      free.visible = ghost.visible = n.phase === 'place' && !!n.slots;
      if (free.visible) n.slots.forEach((s, k) => { if (s) { _p.set(s[0] / P, s[1] / P - V.H * 0.2, s[2] / P); _q.set(0, s[3] / Q, 0, s[4] / Q).normalize(); } free.setMatrixAt(k, _m.compose(_p, _q, _s.setScalar(s ? 1 : 1e-5))); free.instanceMatrix.needsUpdate = true; });
      const holder = n.holder && ctx.player(n.holder); tag.visible = !!holder && n.holder !== ctx.me; if (tag.visible) tag.set(holder.name, '#0b0d10', holder.color);
      if (n.phase === 'place' && n.turn) ghostFill.color.set((ctx.player(n.turn) || {}).color || '#ffffff');
      ui();
    },
    snap(s, full) {
      if (!s || !s.b) return; const at = performance.now(); if (s.e === epoch && s.n <= lastN && !full) return;
      if (full && epoch !== s.e) { len.fill(0); off = null; } else if (full && s.b.length === N && s.t > lastT + 1500) { len.fill(0); } else if (epoch !== s.e) { const back = s.t - V.delay - 20; for (let i = 0; i < N; i++) if (len[i]) { const c = i * 7; len[i] = 0; push(i, back, cur[c], cur[c + 1], cur[c + 2], cur[c + 3], cur[c + 4], cur[c + 5], cur[c + 6]); } off = null; lastT = back; }
      const o = at - s.t; if (off == null || o < off) { off = o; late = 0; } else if (o > off + 160 && ++late > 4) off += (o - off) * 0.3; else { off += 0.4; if (o <= off + 160) late = 0; }
      const before = lastT; epoch = s.e; lastN = s.n; lastT = s.t; live = !full; knocks = 0; for (const a of s.b) add(a, s.t, before);
      hand = s.h || null; if (hand) { const i = hand[0], h = tail(i) * 7; if (pull && pull.id === i) pull.now.set(hand[1] / P, hand[2] / P, hand[3] / P); if (len[i]) local.set(hand[1] / P - H[h], hand[2] / P - H[h + 1], hand[3] / P - H[h + 2]).applyQuaternion(_iq.set(-H[h + 3], -H[h + 4], -H[h + 5], H[h + 6])); farV.set(hand[4] / P, hand[5] / P, hand[6] / P); }
    },
    fx(name, d) {
      if (name === 'crash') { sfx.crash(); buzz([70, 40, 140]); ctx.hud.toast(`${d.who || 'Someone'} toppled it`); pull = null; pend = -1; }
      if (name === 'grab' && d.by !== ctx.me) sfx.lift();
      if (name === 'release') sfx.wood(0.3);
      if (name === 'drop') tween(V.delay + 70, () => {}, { done: () => { sfx.place(0.8); sfx.wood(0.6); if (mine()) buzz(16); } });
      if (name === 'time') ctx.hud.toast(`Time is up for ${d.who}`);
    },
    update(dt, t) {
      if (off != null || dirty) sample(off == null ? 0 : performance.now() - off - V.delay); if (!g) return;
      if (pend >= 0 && (pendT += dt) > 1.5) { pend = -1; pull = null; ui(); }
      // ------------------------------------------------ the outline: what I point at, or what is held
      const held = g.phase === 'pull' || g.phase === 'place' ? g.held : pend >= 0 ? pend : null, show = held != null ? held : myPick() ? hover : -1;
      if (show !== lit) { if (lit >= 0) im.setColorAt(lit, TONES[Math.floor(hash(lit + 99) * 3)]); lit = show; litK = 0; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
      out.visible = lit >= 0;
      if (lit >= 0) {
        poseOf(lit, out.position, out.quaternion); const bad = held == null && !!hoverWhy, col = held != null ? (ctx.player(g.holder || ctx.me) || {}).color || '#ffffff' : bad ? '#8a94a0' : '#ffffff'; outM.color.set(col);
        if (litK < 1) { litK = Math.min(1, litK + dt * 7); const b = TONES[Math.floor(hash(lit + 99) * 3)]; _c.copy(b).multiplyScalar(lerp(1, bad ? 0.72 : 1.32, litK)); im.setColorAt(lit, _c); im.instanceColor.needsUpdate = true; }
      }
      // ------------------------------------------------ the pull line
      const live = (g.phase === 'pull' && g.held != null) || (pend >= 0 && pull); rope.visible = !!live; if (tag.visible && g.held != null) { poseOf(g.held, _p, _q); tag.position.set(_p.x, _p.y + 0.11, _p.z); }
      if (live) {
        const me = mine() && pull, want = hand ? hand[7] / 100 : 0; strain += (want - strain) * (1 - Math.exp(-dt * 14)); if (me) drawPull(dt);
        poseOf(g.held != null ? g.held : pend, _p, _q); grabV.copy(local).applyQuaternion(_q).add(_p);
        if (!me) slotV.lerp(farV, 1 - Math.exp(-dt * 12)); else slotV.copy(wantV); if (!me && slotV.distanceToSquared(grabV) > 0.2) slotV.copy(grabV);
        const k = strain < V.gold ? strain / V.gold : 1, r = clamp((strain - V.red + 0.05) / 0.08, 0, 1); ropeM.color.copy(WHITE).lerp(_c2.set(C.gold), k * k); if (r > 0) ropeM.color.lerp(_c2.set(C.red), r);
        // in AR my line starts at my phone; everyone else sees the short stretch between the block and the hand
        const th = 0.0055 + strain * 0.004, end = _d.copy(slotV); if (me && ctx.ar) { const cam = ctx.cam(); end.set(0, -0.34, -0.7).applyQuaternion(cam.quat).add(cam.pos); }
        _a.copy(end).sub(grabV); const l = Math.max(1e-4, _a.length()); _q.setFromUnitVectors(UP, _a.divideScalar(l)); if (strain > V.red && !ctx.reduced) end.x += Math.sin(t * 90) * 0.002;
        for (const [m, w] of [[ropeOut, th + 0.0045], [ropeIn, th]]) { m.position.copy(grabV); m.quaternion.copy(_q); m.scale.set(w, l, w); }
        pin.position.copy(grabV); pin.scale.setScalar(0.014); knob.position.copy(slotV); knobOut.position.copy(slotV); knob.scale.setScalar(0.02); knobOut.scale.setScalar(0.0255);
        const b = strain > V.red ? 3 : strain > V.gold ? 2 : strain > 0.12 ? 1 : 0; meter(strain);
        if (b !== bucket) { if (me && b > bucket) buzz(b * 12); bucket = b; if (me) ui(); }
        const mv = grabV.distanceTo(tick0); if (mv > 0.014) { tick0.copy(grabV); if (mv < 0.12) { if (me) buzz(4 + b * 3); if (sfx.gate('scr', 60)) sfx.noise(0.1, 0.05 + 0.1 * b, 380, 1500 + b * 300); } }
        if (b >= 2 && sfx.gate('creak', b > 2 ? 150 : 330)) { const f = 95 + Math.random() * 60; sfx.tone(f, f * 0.8, 0.13, b > 2 ? 0.1 : 0.05, 'sawtooth'); sfx.noise(0.05, 0.06, 900, 2600); if (me && b > 2) buzz(16); }
      } else { strain = 0; bucket = 0; }
      // ------------------------------------------------ the place it will go
      if (ghost.visible && g.slots && g.slots[slot]) {
        const s = g.slots[slot]; slotT += dt; _p.set(s[0] / P, s[1] / P, s[2] / P); _q.set(0, s[3] / Q, 0, s[4] / Q).normalize(); const k = slotT <= dt * 1.5 && ctx.reduced ? 1 : 1 - Math.exp(-dt * 16);
        if (ghost.position.distanceToSquared(_p) > 0.3) ghost.position.copy(_p); ghost.position.lerp(_p, k); ghost.quaternion.copy(_q); ghost.scale.setScalar(ctx.reduced ? 1 : 1 + 0.02 * Math.sin(t * 5));
      }
    },
    pointer(e) {
      if (!g) return false;
      if (e.type === 'hover') {
        if (myPick()) {
          const i = pick(e.ray), why = i >= 0 ? blocked(g.layers, i) : ''; if (i >= 0) { hoverAt.copy(_o); ctx.aim(hoverAt); } else if (hover >= 0) ctx.aim(null);
          if (i !== hover || why !== hoverWhy) { if (i >= 0 && i !== hover && !why) buzz(3); hover = i; hoverWhy = why; litK = 0; ui(); }
        } else { if (myPlace() && !dropped && (ctx.ar || lastDir.distanceToSquared(e.ray.direction) > 1e-7)) aimSlot(slotAt(e.ray));   // a resting mouse must not undo a tap
          lastDir.copy(e.ray.direction); if (hover >= 0) { hover = -1; ctx.aim(null); } }
        return false;
      }
      if (e.type === 'down') { if (!myPull() || !pull) return false; const c = ctx.cam(); drag = { ...screen(e.ray, c) }; return true; }
      if (e.type === 'move' && drag && pull) {
        const c = ctx.cam(), s = screen(e.ray, c), depth = Math.max(0.2, _a.copy(pull.now).sub(c.pos).dot(_b.set(0, 0, -1).applyQuaternion(c.quat))), dx = (s.x - drag.x) * depth, dy = (s.y - drag.y) * depth * V.awayGain; drag = s;
        _a.set(1, 0, 0).applyQuaternion(c.quat); _a.y = 0; _a.normalize(); _b.set(_a.z, 0, -_a.x);          // right along the table, and away from me
        pull.shift.addScaledVector(_a, dx).addScaledVector(_b, dy); return true;
      }
      if (e.type === 'up' || e.type === 'cancel') { const d = !!drag; drag = null; return d; }
      if (e.type === 'tap') {
        if (myPick()) { let i = pick(e.ray); if (i < 0 && ctx.ar && hover >= 0) { i = hover; _o.copy(hoverAt); } if (i >= 0) { hover = i; side(i); grab(i, _o.clone()); ui(); } return i >= 0; }
        if (myPlace()) { const k = ctx.ar ? slot : slotAt(e.ray); if (k >= 0 && k !== slot) aimSlot(k); else if (k >= 0) drop(); return true; }
      }
      return false;
    },
    action(id, phase) {
      if (phase !== 'tap') return;
      if (id === 'grab' && myPick() && hover >= 0) { const at = hoverAt.clone(); side(hover); grab(hover, at); ui(); }
      if (id === 'release' && myPull() && !g.mine) { ctx.send({ k: 'rel' }); pull = null; }
      if (id === 'drop') drop();
    },
    dispose() { ctx.hud.meter(null); ctx.hud.actions([]); ctx.hud.crosshair(false); ctx.aim(null); disposeTree(root); },
    debug: { cur, get hover() { return hover; }, get pull() { return pull; }, get strain() { return strain; } },
  };
  /** A ray as a point on this phone's screen, in tangent units: free of the phone's own movement. */
  function screen(ray, c) { _a.copy(ray.direction).applyQuaternion(_iq.copy(c.quat).invert()); return { x: _a.x / -_a.z, y: _a.y / -_a.z }; }
  /** Does this block run across my view (so it slides out sideways)? */
  function side(i) { poseOf(i, _p, _q); _a.set(1, 0, 0).applyQuaternion(_q); const c = ctx.cam(); _b.set(1, 0, 0).applyQuaternion(c.quat); sideways = Math.abs(_a.dot(_b)) > 0.7; }
}
