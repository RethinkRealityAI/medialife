// Live AR Arcade: the 3D host. One table, two ways to see it:
//   AR    8th Wall's engine binary (world tracking): find a table or the floor, place, pinch, twist, Move
//   flat  the same table with an orbit camera, for computers and phones without a camera
// Table space (README): top at y = 0, radius 1, +z toward seat 0. Everything here is metres outside `stage.table`.
//
//   world                          re-added to whichever scene is live (the engine makes its own scene)
//    ├ marker                      the ring on the real surface while placing
//    └ anchor                      on the real surface; scale = metres per table unit; turned to face the player
//       ├ shadow                   soft contact shadow on the real surface
//       ├ sunRig (sun + target)    the light turns with the player's side, never with the pieces
//       └ table (stage.table)      slab + whatever the app adds; turned by the seat yaw
//    └ arena (stage.arena)          life-size games (setArena): metres, floor at y = 0, laid out so that your spot is under
//                                   your phone and the middle lies toward the table you placed. Rays and cam() then speak
//                                   arena space, the table top is put away, and pinch / twist rest
//
// Practice followed (8thwall-world-tracking-handoff.md): settle gate before Place, projection inverse refreshed before
// every ray, sizes from the projection matrix, environment map and shader warm-up only once tracking has settled.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { worldHealth } from '/evade/xr/world-health.js';
import { C, clamp, ease, REDUCED } from './kit.js';

window.THREE = THREE; // XR8.Threejs.pipelineModule() looks for a global THREE

const qs = new URLSearchParams(location.search);
const PHONE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const CAM_H = 1.3;                 // camera start height: with responsive scale 1 unit is about 1 m on a floor
const SLAB = 0.07;                 // table top thickness, table units
const SIZE = [0.45, 2.5];          // pinch range, times the default size
const RADIUS = [0.16, 0.8];        // default radius limits, metres
const AIM = new THREE.Vector2(0, -0.12);   // where the table rides: just below the middle of the screen
const TAP_PX = 14, TAP_MS = 500;
const WARM_LAYER = 31;
const FLAT_BG = 0x8d8578;
const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0);
const HINT = {
  allow: 'Allow camera and motion access',
  settle: 'Hold still a moment, finding the floor…',
  slow: 'Move slowly side to side',
  aim: 'Point at a table or the floor',
  place: 'Pinch to size, then tap Place',
  limited: 'Move slowly so it can see the table again',
};
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------------------------------------------------------------- the table top (one mesh, one material)
// Turned from a profile, with hand-set normals (flat top, soft edge) and the two inlays as bands of the same surface, so
// nothing can z-fight. The rim dips in at +z and -z: the seat notches, and the inlays follow them.
function slabGeometry() {
  const P = [], col = { top: new THREE.Color(C.slab), rim: new THREE.Color(C.slab2), blue: new THREE.Color(C.blue), mag: new THREE.Color(C.magenta) };
  const pt = (r, y, nr, ny, c) => P.push({ r, y, nr, ny, c });
  const band = (r0, r1, c) => { pt(r0, 0, 0, 1, c); pt(r1, 0, 0, 1, c); };
  band(0, 0.9, col.top); band(0.9, 0.955, col.top); band(0.955, 0.966, col.blue); band(0.966, 0.976, col.rim);
  const R = 0.024;                                                    // the soft top edge
  const edge = (d, c) => { const a = d * Math.PI / 180; pt(0.976 + Math.sin(a) * R, -R + Math.cos(a) * R, Math.sin(a), Math.cos(a), c); };
  for (const d of [0, 18, 36]) edge(d, col.rim); for (const d of [36, 50, 64]) edge(d, col.mag); for (const d of [64, 77, 90]) edge(d, col.rim);
  for (let i = 0; i <= 3; i++) { const a = (i / 3) * Math.PI / 2; pt(0.985 + Math.cos(a) * 0.015, -SLAB + 0.015 - Math.sin(a) * 0.015, Math.cos(a), -Math.sin(a), col.rim); }
  pt(0.6, -SLAB, 0, -1, col.top);
  // angles: even all round, finer at the notches
  const HALF = 0.17, A = [];
  const add = (a0, a1, n) => { for (let i = 0; i < n; i++) A.push(a0 + (a1 - a0) * i / n); };
  add(-HALF, HALF, 14); add(HALF, Math.PI - HALF, 46); add(Math.PI - HALF, Math.PI + HALF, 14); add(Math.PI + HALF, TAU - HALF, 46); A.push(TAU - HALF);
  const pos = [], nor = [], color = [], idx = [], n = P.length;
  for (const a of A) {                                                // a = 0 is +z
    const d = Math.min(Math.abs(wrapPi(a)), Math.abs(wrapPi(a - Math.PI)));
    const dip = d < HALF ? 0.034 * Math.pow(Math.cos((d / HALF) * Math.PI / 2), 2) : 0, s = Math.sin(a), c = Math.cos(a);
    for (const p of P) {
      const r = p.r - dip * clamp((p.r - 0.9) / 0.055, 0, 1);
      pos.push(s * r, p.y, c * r); nor.push(s * p.nr, p.ny, c * p.nr); color.push(p.c.r, p.c.g, p.c.b);
    }
  }
  for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < n - 1; j++) {
    const a = i * n + j, b = a + 1, c = a + n, d = c + 1;
    if (P[j].r === P[j + 1].r && P[j].y === P[j + 1].y) continue;     // a colour change, no surface
    if (P[j].r > 0) idx.push(a, b, c);
    idx.push(b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

// one colour (black), alpha worked out per pixel: solid under the disc, soft past its edge
function contactShadow() {
  const n = 128, W = 1.4, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2) * W;
    const k = clamp((W - 0.02 - r) / (W - 0.02 - 0.86), 0, 1);
    data[(y * n + x) * 4 + 3] = Math.round(255 * k * k * (3 - 2 * k));
  }
  const tex = new THREE.DataTexture(data, n, n); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, W * 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.002; m.renderOrder = -2; m.raycast = () => {};
  return m;
}

function placeMarker() {
  const g = new THREE.Group();
  const m = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false });
  const ivory = m(C.ivory, 0.95), dark = m(C.bg, 0.45);
  const add = (r0, r1, mat, a0 = 0, len = TAU, order = 1) => { const x = new THREE.Mesh(new THREE.RingGeometry(r0, r1, len === TAU ? 72 : 16, 1, a0, len), mat); x.rotation.x = -Math.PI / 2; x.renderOrder = order; x.raycast = () => {}; g.add(x); };
  add(1.07, 1.125, dark, 0, TAU, 0); add(1.08, 1.105, ivory);
  for (let i = 0; i < 4; i++) add(1.15, 1.19, ivory, i * Math.PI / 2 - 0.16, 0.32);
  g.visible = false;
  return g;
}

const CSS = 'canvas[data-arcade-stage]{position:fixed!important;inset:0!important;width:100%!important;height:100%!important;touch-action:none!important;display:block;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}';

export function createStage({ canvas, page = 'arcade' }) {
  if (!document.getElementById('arcade-stage-css')) { const s = document.createElement('style'); s.id = 'arcade-stage-css'; s.textContent = CSS; document.head.appendChild(s); }

  // ---------------------------------------------------------------- persistent scene content
  const world = new THREE.Group(), anchor = new THREE.Group(), table = new THREE.Group(), sunRig = new THREE.Group(), arena = new THREE.Group();
  const slab = new THREE.Mesh(slabGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
  slab.receiveShadow = true; slab.name = 'table-top';
  const shadow = contactShadow(), marker = placeMarker();
  const hemi = new THREE.HemisphereLight(0xffffff, 0x6a6058, 0.9);
  const sun = new THREE.DirectionalLight(0xffffff, 2.3);
  const SUN = new THREE.Vector3(0.9, 3.1, 0.75), HALF_H = 1, MID = HALF_H + SLAB;    // light direction; middle of the lit volume
  sun.position.copy(SUN).setY(SUN.y + MID); sun.target.position.set(0, MID, 0);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004;
  hemi.layers.enable(WARM_LAYER); sun.layers.enable(WARM_LAYER);
  sunRig.add(sun, sun.target);
  table.name = 'table'; table.position.y = SLAB; table.add(slab);
  anchor.add(shadow, sunRig, table); world.add(hemi, anchor, marker, arena); arena.visible = false; arena.name = 'arena';
  anchor.visible = false;

  // the shadow camera's box, in table units: a cylinder of radius 1, height 2 (a good tower gets to 1.8), seen from the light
  const len = SUN.length(), sinE = SUN.y / len, cosE = Math.hypot(SUN.x, SUN.z) / len;
  const BOX = { h: 1.04, v: sinE + HALF_H * cosE + 0.03, near: len - (cosE + HALF_H * sinE) - 0.05, far: len + (cosE + HALF_H * sinE) + 0.05 };
  let fitted = 0;
  function fitSun(s) {                                                // the box is in metres: it has to follow the table's size
    if (Math.abs(s - fitted) < fitted * 0.004) return; fitted = s;
    Object.assign(sun.shadow.camera, { left: -BOX.h * s, right: BOX.h * s, top: BOX.v * s, bottom: -BOX.v * s, near: BOX.near * s, far: BOX.far * s });
    sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = 0.007 * s;
  }

  // ---------------------------------------------------------------- state
  let mode = null, state = 'idle', scene = null, camera = null, renderer = null, env = null;
  let wh = null, tracking = '', hintNow = '', bg = FLAT_BG, clock = 0, lastT = 0;
  let base = 0.35, sized = false, sizeK = 1, turn = 0, faceYaw = 0;   // metres per unit = base * sizeK; yaw = faceYaw + turn
  let seatYaw = 0, seatNow = 0;                                       // wanted and shown
  let aimOk = false, seen = false, land = 1, limitedAt = 0;
  const aimAt = new THREE.Vector3();
  const rect = { left: 0, top: 0, width: 1, height: 1 };
  const measure = () => { const r = canvas.getBoundingClientRect(); rect.left = r.left; rect.top = r.top; rect.width = r.width || 1; rect.height = r.height || 1; };

  const stage = {
    THREE, table, arena, setArena, eye, onPointer: null, onFrame: null, onRendered: null, onHint: null, onState: null,
    get canvas() { return canvas; }, get mode() { return mode; }, get state() { return state; },
    get scene() { return scene; }, get camera() { return camera; }, get renderer() { return renderer; },
    get scale() { return mode === 'ar' ? base * sizeK : 1; },
    get fps() { return mode === 'ar' && wh ? wh.fps : fps; },
    get canPlace() { return mode === 'ar' && state === 'placing' && aimOk && settledRun; },
    get tracking() { return tracking; },
    preload, startAR, startFlat, setBackground, setSeatYaw, setHeight, setInset, place, move, cam, rayAt, toScreen, photo, warm, health,
  };
  function setState(s) { if (s === state) return; state = s; stage.onState && stage.onState(s); }
  function hint(t) { if (t === hintNow) return; hintNow = t; stage.onHint && stage.onHint(t); }
  function health() { return wh && mode === 'ar' ? { mode, ...wh.snapshot(), shadows: shadowLevel } : { mode, fpsNow: fps, tracking: '', shadows: shadowLevel }; }

  // ---------------------------------------------------------------- rays and projections (table space)
  const _ndc = new THREE.Vector2(), _inv = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), caster = new THREE.Raycaster();
  // The engine writes projectionMatrix and leaves its inverse stale: refresh it before every screen -> world ray.
  function worldRay(ndc) {
    camera.updateMatrixWorld(); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    caster.setFromCamera(ndc, camera); return caster.ray;
  }
  const space = () => (home ? arena : table);                         // what rays, cam() and toScreen() are measured in
  function toTable() { const o = space(); o.updateWorldMatrix(true, false); return _inv.copy(o.matrixWorld).invert(); }
  function ndcOf(x, y) { return _ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1); }
  function rayInto(x, y, out) { if (!camera) return out; return out.copy(worldRay(ndcOf(x, y))).applyMatrix4(toTable()); }
  function rayAt(x, y) { return rayInto(x, y, new THREE.Ray()); }
  const camOut = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), ray: new THREE.Ray() };
  function cam() {
    if (!camera) return camOut;
    camOut.ray.copy(worldRay(_ndc.set(0, 0))).applyMatrix4(toTable());
    camOut.pos.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(_inv);
    space().matrixWorld.decompose(_v, _q, _s); camOut.quat.copy(_q.invert()).multiply(camera.quaternion);
    return camOut;
  }
  function toScreen(p, out = {}) {
    if (!camera) { out.x = out.y = 0; out.behind = true; return out; }
    const o = space(); o.updateWorldMatrix(true, false); camera.updateMatrixWorld();
    _v.copy(p).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    out.behind = _v.z > -0.001; _v.applyMatrix4(camera.projectionMatrix);
    out.x = rect.left + (_v.x + 1) / 2 * rect.width; out.y = rect.top + (1 - _v.y) / 2 * rect.height;
    return out;
  }

  // ---------------------------------------------------------------- placement
  const plane = new THREE.Plane(UP.clone(), 0), hits = [], heights = [];
  const NEAR_PTS = [[-0.09, 0.02], [0.09, 0.02], [0, 0.07], [0, -0.06], [-0.06, 0.06], [0.06, -0.05], [-0.13, 0], [0.13, 0]];
  let ptI = 0, surfY = 0;
  // Table or floor? The floor is y = 0. A desk shows up as tracked points above it: take the median height of the last
  // 0.9 s when most points are up there and agree (a wall's points are spread over many heights, so they don't).
  function surfaceHeight(now, dt) {
    const ax = (AIM.x + 1) / 2, ay = (1 - AIM.y) / 2, cy = camera.position.y;
    for (let i = 0; i < 4; i++) {
      const o = i ? NEAR_PTS[ptI++ % NEAR_PTS.length] : null;
      try {
        const h = XR8.XrController.hitTest(ax + (o ? o[0] : 0), ay + (o ? o[1] : 0), ['FEATURE_POINT']);
        for (const a of h) if (a.distance > 0.15 && a.distance < 5 && a.position.y < cy - 0.12) { hits.push({ y: a.position.y, d: a.distance, t: now }); break; }
      } catch (e) { /* not tracking yet */ }
    }
    while (hits.length && (now - hits[0].t > 900 || hits.length > 160)) hits.shift();
    let want = 0;
    heights.length = 0; let dist = 0;
    for (const h of hits) if (h.y > 0.1) { heights.push(h.y); dist += h.d; }
    if (heights.length >= 8 && heights.length > hits.length * 0.55) {
      heights.sort((a, b) => a - b); dist /= heights.length;
      const mid = heights[heights.length >> 1], spread = heights[Math.floor(heights.length * 0.8)] - heights[Math.floor(heights.length * 0.2)];
      if (spread < Math.max(0.05, dist * 0.09)) want = mid;
    }
    surfY += (want - surfY) * damp(REDUCED ? 14 : 9, dt); if (Math.abs(want - surfY) < 0.002) surfY = want;
    return surfY;
  }
  // The table's width = 90% of what the screen shows at that distance. From the projection matrix: under the engine
  // camera.fov and camera.aspect are not the real ones.
  const fitRadius = (depth) => { const e = camera.projectionMatrix.elements; return clamp(0.9 * depth * Math.min(1 / e[0], 1.15 / e[5]), RADIUS[0], RADIUS[1]); };

  let settledRun = false, envAt = 0, runAt = 0;
  // Settled once per run, then latched, so a small stall later can't flick Place off under a finger. The first settle
  // builds the environment map and compiles everything on the table; the latch waits for the settle after that.
  function ready(now) {
    if (settledRun) return true;
    if (!env) { if (wh.settled() || (tracking === 'NORMAL' && now - runAt > 9000)) { wh.busy('env'); buildEnv(0.55); wh.busy(); envAt = now; warm(); } return false; }
    if (warming || !wh.settled()) return false;
    return (settledRun = true);
  }
  function tickPlacing(now, dt) {
    if (!ready(now)) {
      aimOk = false; marker.visible = false; if (!sized) anchor.visible = false;
      hint(tracking !== 'NORMAL' && now - runAt > 8000 ? HINT.slow : HINT.settle); return;
    }
    plane.constant = -surfaceHeight(now, dt);
    const hit = worldRay(AIM).intersectPlane(plane, _v), d = hit ? _v.distanceTo(camera.position) : 0;
    aimOk = !!hit && d > 0.2 && d < 6 * CAM_H;
    marker.visible = aimOk;
    if (aimOk) {
      const first = !seen; seen = true; aimAt.copy(_v);
      if (!sized) { const depth = Math.abs(_s.copy(_v).applyMatrix4(camera.matrixWorldInverse).z), r = fitRadius(depth); base = first ? r : base + (r - base) * damp(6, dt); }
      const yaw = Math.atan2(camera.position.x - _v.x, camera.position.z - _v.z);
      if (first) { anchor.position.copy(_v); faceYaw = yaw; }
      anchor.position.lerp(_v, damp(16, dt)); faceYaw += wrapPi(yaw - faceYaw) * damp(10, dt);
      anchor.visible = true;
      marker.position.copy(anchor.position); marker.position.y = plane.constant * -1 + 0.002;
      marker.rotation.y += dt * (REDUCED ? 0.2 : 0.7); marker.scale.setScalar(base * sizeK);
    }
    hint(aimOk ? HINT.place : HINT.aim);
  }
  function place() {
    if (!stage.canPlace) return false;
    sized = true; land = 0; marker.visible = false; limitedAt = 0; hint(''); if (home) fitArena(); setState('placed'); return true;
  }
  function move() {
    if (mode !== 'ar' || state !== 'placed') return false;
    dropGesture(); hits.length = 0; surfY = anchor.position.y; land = 1; aimOk = false; setState('placing'); return true;
  }
  function setSeatYaw(rad, animate = true) {
    seatYaw = rad || 0;
    if (mode === 'flat') { orbit.az = orbit.azNow + wrapPi(-seatYaw - orbit.azNow); }
    if (!animate) { seatNow = seatYaw; orbit.az = orbit.azNow = -seatYaw; }
  }
  // ---------------------------------------------------------------- the arena: a life-size game around the player
  let home = null; const ARENA_R = 2.3;                               // home = { a, r }: my spot, angle and distance from the middle
  function setArena(h) {
    const was = home; home = h ? { a: h.a, r: h.r } : null;
    if (home && was && was.a === home.a && was.r === home.r) return;
    if (!home && !was) return;
    if (!!home !== !!was) {
      (home ? arena : anchor).add(sunRig); sunRig.scale.setScalar(home ? ARENA_R : 1); sunRig.position.y = home ? -SLAB * ARENA_R : 0; sunRig.rotation.y = 0; fitted = 0;
      if (mode === 'flat') { if (!home) camera.fov = 38; insetNow = -1; sizeFlat(); }
    }
    if (home) fitArena();
  }
  /** My spot goes under my phone, the middle toward the table I placed: two people either side of one table face each other. */
  function fitArena() {
    if (!home || !camera) return;
    if (mode === 'flat') { arena.position.set(0, 0, 0); arena.rotation.y = 0; sunRig.rotation.y = home.a; return; }
    const at = land < 1 ? aimAt : anchor.position; _v.copy(at).sub(camera.position).setY(0);
    if (_v.length() < 0.3) { _v.set(0, 0, -1).applyQuaternion(camera.quaternion).setY(0); if (_v.length() < 0.1) _v.set(0, 0, -1); }
    _v.normalize(); arena.rotation.y = Math.atan2(-_v.x, -_v.z) - home.a; sunRig.rotation.y = home.a;
    arena.position.set(camera.position.x + _v.x * home.r, clamp(0, camera.position.y - 1.55, camera.position.y - 1.15), camera.position.z + _v.z * home.r);   // sitting or tall: the floor is where it feels right
  }
  const eyeAt = { pos: new THREE.Vector3(0, 1.35, 1.6), look: new THREE.Vector3(0, 0.9, 0), fov: 60 };
  /** The 3D view's camera in the arena: where my head is and where it looks. fov = the angle the short side of the screen sees. */
  function eye(pos, look, fov = 48) { eyeAt.pos.copy(pos); eyeAt.look.copy(look); eyeAt.fov = fov; }
  function tickEye() {
    const t = Math.tan(THREE.MathUtils.degToRad(eyeAt.fov / 2)), v = 2 * THREE.MathUtils.radToDeg(Math.atan(camera.aspect < 1 ? t / camera.aspect : t * 1.15)); if (Math.abs(camera.fov - v) > 0.05) { camera.fov = Math.min(88, v); camera.updateProjectionMatrix(); }
    camera.position.copy(eyeAt.pos); camera.lookAt(eyeAt.look); camera.updateMatrixWorld();
  }

  // where everything stands this frame
  let hover = 0;                                                      // 1 = riding the aim, 0 = standing on the surface
  function layout(dt) {
    const away = !!home && state === 'placed'; arena.visible = away; slab.visible = shadow.visible = !away;
    scene.environmentRotation.y = mode === 'flat' ? -seatNow : faceYaw + turn;   // reflections turn with the light
    seatNow += wrapPi(seatYaw - seatNow) * damp(REDUCED ? 14 : 5, dt); if (Math.abs(wrapPi(seatYaw - seatNow)) < 1e-4) seatNow = seatYaw;
    if (mode === 'flat') {                                            // the camera walks round to the seat; the light goes with it
      anchor.position.set(0, 0, 0); anchor.rotation.y = 0; anchor.scale.setScalar(1); anchor.visible = true;
      table.rotation.y = 0; table.position.y = SLAB; table.scale.setScalar(1); if (!home) sunRig.rotation.y = -seatNow; fitSun(home ? ARENA_R : 1); shadow.material.opacity = 0.42; return;
    }
    let s = 1, lift = 0;
    if (state === 'placing') hover += (1 - hover) * damp(10, dt);
    else if (land < 1) {                                              // it lands: down onto the surface with a small settle
      land = Math.min(1, land + dt / (REDUCED ? 0.2 : 0.45)); hover = 1 - (REDUCED ? ease.out(land) : ease.back(land));
      anchor.position.lerp(aimAt, damp(20, dt)); if (land === 1) { hover = 0; anchor.position.copy(aimAt); }
    } else hover = 0;
    s = 1 - 0.1 * hover; lift = Math.max(0, hover) * 0.09;
    const r = base * sizeK;
    anchor.scale.setScalar(r); anchor.rotation.y = faceYaw + turn; table.rotation.y = seatNow; if (!home) sunRig.rotation.y = 0;
    table.scale.setScalar(s); table.position.y = SLAB * s + lift; fitSun(home ? ARENA_R : r);
    shadow.material.opacity = 0.45 - 0.2 * clamp(hover, 0, 1);
  }

  // ---------------------------------------------------------------- fingers and mouse
  // One finger is the game's (or, in the 3D view, the orbit's if the game doesn't want it). Two are always the stage's.
  const pts = new Map(), mouse = { x: 0, y: 0, any: false };
  let one = null, two = null, spent = false;                          // spent: a two-finger gesture isn't over until every finger is up
  const hoverEv = { type: 'hover', ray: new THREE.Ray(), x: 0, y: 0, dx: 0, dy: 0 }, moveEv = { type: 'move', ray: new THREE.Ray(), x: 0, y: 0, dx: 0, dy: 0 };
  function send(type, x, y, ev) {
    if (!stage.onPointer || !camera) return false;
    ev = ev || { type, ray: new THREE.Ray(), x, y, dx: 0, dy: 0 };
    rayInto(x, y, ev.ray); ev.x = x; ev.y = y; ev.dx = one ? x - one.x : 0; ev.dy = one ? y - one.y : 0;
    try { return !!stage.onPointer(ev); } catch (e) { console.error(e); return false; }
  }
  function dropGesture() { if (one && one.live) { one.live = false; send('cancel', one.lx, one.ly); } one = null; if (pts.size) spent = true; two = null; }
  const pair = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x) }; };
  function onDown(e) {
    if (!mode) return; measure();
    if (e.pointerType === 'mouse' && pts.has(e.pointerId)) return;    // another button of the same mouse
    try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* synthetic or old */ }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); mouse.x = e.clientX; mouse.y = e.clientY; mouse.any = true;
    if (home && state === 'placed' && pts.size > 1) return;           // a second thumb: the first one keeps firing
    if (pts.size >= 2) {
      dropGesture(); spent = true;
      if (pts.size === 2) { const p = pair(); two = { d: Math.max(20, p.d), a: p.a, s: sizeK, r: turn, dist: orbit.dist, az: orbit.az }; }
      return;
    }
    if (spent) return;
    one = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), far: 0, turn, az: orbit.az, el: orbit.el, live: false, own: false };
    if (state === 'placed' && !(e.button > 0)) { one.live = true; const o = one, own = send('down', e.clientX, e.clientY); if (one === o) one.own = own; }
  }
  function onMove(e) {
    if (!pts.has(e.pointerId)) { if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.any = true; } return; }
    const p = pts.get(e.pointerId); p.x = e.clientX; p.y = e.clientY; mouse.x = p.x; mouse.y = p.y;
    if (two && pts.size === 2 && !(home && state === 'placed')) {
      const q = pair(), k = Math.max(20, q.d) / two.d, da = wrapPi(q.a - two.a);
      if (mode === 'ar') { sizeK = clamp(two.s * k, SIZE[0], SIZE[1]); turn = two.r - da; }      // clockwise on screen = clockwise from above
      else { orbit.dist = clamp(two.dist / k, ZOOM[0], ZOOM[1]); orbit.az = two.az + da; }
    } else if (one && one.id === e.pointerId) {
      const dx = p.x - one.x, dy = p.y - one.y; one.lx = p.x; one.ly = p.y; one.far = Math.max(one.far, Math.hypot(dx, dy));
      if (one.own) send('move', p.x, p.y, moveEv);
      else if (mode === 'flat') { orbit.az = one.az - dx * 0.008; orbit.el = clamp(one.el + dy * 0.006, EL[0], EL[1]); }
      else if (state === 'placing' && one.far > TAP_PX) turn = one.turn + dx / Math.max(320, innerWidth) * TAU;
    }
  }
  function onUp(e) {
    if (!pts.delete(e.pointerId)) return;
    const o = one && one.id === e.pointerId ? one : null, ok = e.type === 'pointerup';
    if (o) {
      const tap = ok && o.far < TAP_PX && performance.now() - o.t < TAP_MS;
      if (o.live) { o.live = false; send(ok ? 'up' : 'cancel', ok ? e.clientX : o.lx, ok ? e.clientY : o.ly); if (tap && state === 'placed') send('tap', e.clientX, e.clientY); }
      else if (tap && state === 'placing') place();                   // a tap on the picture places too
      one = null;
    }
    if (pts.size < 2) two = null;
    if (!pts.size) spent = false;
  }
  function onWheel(e) {
    if (mode !== 'flat') return; e.preventDefault();
    orbit.dist = clamp(orbit.dist * Math.exp(clamp(e.deltaY * (e.deltaMode === 1 ? 18 : 1), -240, 240) * (e.ctrlKey ? 0.01 : 0.0011)), ZOOM[0], ZOOM[1]);
  }
  const noMenu = (e) => e.preventDefault();
  const EVENTS = [['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onUp], ['lostpointercapture', onUp], ['wheel', onWheel, { passive: false }], ['contextmenu', noMenu]];
  function bind() { canvas.dataset.arcadeStage = ''; for (const [n, f, o] of EVENTS) canvas.addEventListener(n, f, o); measure(); }
  function freshCanvas() {                                            // a new element: the old one's WebGL context belongs to someone else
    const c = canvas.cloneNode(false); c.removeAttribute('style'); c.width = 300; c.height = 150;
    for (const [n, f, o] of EVENTS) canvas.removeEventListener(n, f, o);
    pts.clear(); one = two = null; spent = false;
    if (canvas.parentNode) canvas.replaceWith(c); canvas = c; used = false; bind();
  }
  let used = false;                                                   // the canvas has (or may have) a WebGL context
  bind();

  // ---------------------------------------------------------------- every frame (both modes), before drawing
  let fps = 0, fpsT = 0, fpsN = 0, slow = 0, shadowLevel = 0, odd = false, quietUntil = 0, oldMap = null;
  function frame(now) {
    const dt = clamp((now - (lastT || now - 16)) / 1000, 0.001, 0.1); lastT = now; clock += dt;
    if (!fpsT) fpsT = now; fpsN++;
    if (now - fpsT >= 1000) { fps = Math.round(fpsN * 1000 / (now - fpsT)); fpsN = 0; fpsT = now; easeOff(now); }
    measure();
    if (mode === 'flat') { if (home) tickEye(); else tickOrbit(dt); }
    else if (state === 'placing') tickPlacing(now, dt);
    else if (state === 'placed') {
      if (tracking && tracking !== 'NORMAL') limitedAt = limitedAt || now; else limitedAt = 0;
      hint(limitedAt && now - limitedAt > 1500 ? HINT.limited : '');
    }
    layout(dt); world.updateMatrixWorld();
    if (state === 'placed' && !pts.size) { const flat = mode === 'flat' && mouse.any; send('hover', flat ? mouse.x : rect.left + rect.width / 2, flat ? mouse.y : rect.top + rect.height / 2, hoverEv); }
    if (stage.onFrame) { try { stage.onFrame(dt, clock); } catch (e) { console.error(e); } }
    warmStep();
    if (oldMap && --oldMap.n <= 0) { oldMap.map && oldMap.map.dispose(); oldMap = null; }   // later: the engine may still have it bound this frame
    if (shadowLevel >= 2) { odd = !odd; if (odd) renderer.shadowMap.needsUpdate = true; }
  }
  // Under 30 fps for 5 s: a smaller shadow map; still slow: draw shadows every other frame; the 3D view then drops pixels.
  function easeOff(now) {
    if (warming || now < quietUntil || state !== 'placed' || document.hidden) { slow = 0; return; }
    slow = fps < 30 ? slow + 1 : 0; if (slow < 5) return; slow = 0;
    if (shadowLevel === 0) { shadowLevel = 1; sun.shadow.mapSize.set(512, 512); oldMap = { map: sun.shadow.map, n: 4 }; sun.shadow.map = null; }
    else if (shadowLevel === 1) { shadowLevel = 2; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; }
    else if (mode === 'flat' && flatDpr > 1) { flatDpr = 1; sizeFlat(); }
  }
  function adopt(sc, cm, rd) {
    scene = sc; camera = cm; renderer = rd; env = null; warmed.clear(); lastT = 0; fpsT = 0;
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; shadowLevel = 0; slow = 0; sun.shadow.mapSize.set(1024, 1024);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    scene.add(world);
  }
  function buildEnv(intensity) {
    const pm = new THREE.PMREMGenerator(renderer); env = pm.fromScene(new RoomEnvironment(), 0.04); pm.dispose(); glTidy();
    scene.environment = env.texture; scene.environmentIntensity = intensity;
  }
  // The engine shares three's GL context and restores the program it found bound: never leave a deleted one there, and
  // leave the pixel-store flags at their defaults.
  function glTidy() {
    try { renderer.state.useProgram(null); const gl = renderer.getContext(); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); } catch (e) { /* lost context */ }
  }

  // ---------------------------------------------------------------- warm-up
  // Everything under the table is compiled, uploaded and drawn once into a single pixel (shadow pass too), hidden pieces
  // included, a few things per frame. Things already warm are skipped, so calling it after adding a game is cheap.
  const warmed = new Set(); let warming = null, warmAgain = false;
  function warm() {
    if (!renderer) return Promise.resolve();                          // nothing to do yet: the stage warms the table itself once it runs
    if (warming) { warmAgain = true; return warming.promise; }
    let done; const promise = new Promise((r) => { done = r; });
    warming = { promise, done, step: 'wait', tex: [], objs: [], n: 1, jobs: 0, since: 0 };
    return promise;
  }
  const matKey = (o, m) => `${m.id}.${m.version}.${o.isInstancedMesh ? (o.instanceColor ? 2 : 1) : 0}${o.isSkinnedMesh ? 's' : ''}${o.morphTargetInfluences ? 'm' : ''}${o.receiveShadow ? 'r' : ''}${o.castShadow ? 'c' : ''}`;
  function collect(w) {
    const texSeen = new Set(), objSeen = new Set(); w.tex = []; w.objs = []; w.compile = [];
    world.traverse((o) => {
      if (!o.material || !(o.isMesh || o.isSprite || o.isLine || o.isPoints)) return;
      const ms = [].concat(o.material); let key = 'g' + (o.geometry ? o.geometry.id : 0), fresh = false;
      for (const m of ms) {
        if (!m) continue; const k = matKey(o, m); key += '|' + k; if (!warmed.has(k)) fresh = true;
        for (const p in m) { const t = m[p]; if (t && t.isTexture) { const tk = `t${t.id}.${t.version}`; if (!texSeen.has(tk) && !warmed.has(tk) && !t.isRenderTargetTexture && t.image && t.version > 0) { texSeen.add(tk); w.tex.push([t, tk]); } } }
      }
      if (o.isInstancedMesh) key += 'i' + o.id;
      if (warmed.has(key) || objSeen.has(key)) return; objSeen.add(key); w.objs.push([o, key]); if (fresh) w.compile.push([o, ms.map((m) => matKey(o, m))]);
    });
  }
  function warmStep() {
    const w = warming; if (!w || !env) return;                        // the environment map comes first: it changes every shader
    const t0 = performance.now();
    if (w.step === 'wait') { collect(w); w.step = 'compile'; if (wh && mode === 'ar') wh.busy('warm'); return; }
    if (w.step === 'compile') {                                       // ask for the programs; the browser builds them in parallel where it can
      while (w.compile.length && performance.now() - t0 < 12) {
        const [o, keys] = w.compile.shift(); if (keys.every((k) => warmed.has(k))) continue; keys.forEach((k) => warmed.add(k));
        w.jobs++; const end = () => { w.jobs--; }; try { renderer.compileAsync(o, camera, scene).then(end, end); } catch (e) { end(); }
      }
      if (!w.compile.length) { w.step = 'tex'; w.since = t0; } return;
    }
    if (w.step === 'tex') {
      while (w.tex.length && performance.now() - t0 < 10) { const [t, k] = w.tex.shift(); try { renderer.initTexture(t); warmed.add(k); } catch (e) { /* not ready: uploads when shown */ } }
      if (!w.tex.length && (!w.jobs || t0 - w.since > 4000)) w.step = 'draw'; return;
    }
    if (w.objs.length) {
      drawOnce(w.objs.splice(0, w.n)); const ms = performance.now() - t0;
      w.n = ms < 14 ? Math.min(64, w.n * 2) : ms > 45 ? Math.max(1, w.n >> 1) : w.n; return;
    }
    if (warmAgain) { warmAgain = false; w.step = 'wait'; return; }
    glTidy(); warming = null; quietUntil = t0 + 3000; lastT = 0; if (wh && mode === 'ar') wh.busy(); w.done();
  }
  function drawOnce(list) {
    const undo = [], mask = camera.layers.mask;
    for (const [o, key] of list) {
      warmed.add(key); undo.push([o, o.layers.mask, o.frustumCulled]); o.layers.enable(WARM_LAYER); o.frustumCulled = false;
    }
    const shown = [];
    for (const [o] of list) for (let p = o; p; p = p.parent) if (!p.visible) { p.visible = true; shown.push(p); }
    camera.layers.set(WARM_LAYER); renderer.shadowMap.needsUpdate = true;
    renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1);
    try { renderer.render(scene, camera); } catch (e) { console.warn('warm', e); }
    renderer.setScissorTest(false); camera.layers.mask = mask;
    for (const p of shown) p.visible = false;
    for (const [o, m, f] of undo) { o.layers.mask = m; o.frustumCulled = f; }
    renderer.shadowMap.needsUpdate = true;
  }
  const dropWarm = () => { if (warming) { const w = warming; warming = null; warmAgain = false; w.done(); } };

  // ---------------------------------------------------------------- AR
  function preload() {
    if (window.XR8) return Promise.resolve(window.XR8);
    return new Promise((res, rej) => {
      const t = setTimeout(() => rej(err('timeout', 'The AR engine didn\'t load')), 30000);
      addEventListener('xrloaded', () => { clearTimeout(t); res(window.XR8); }, { once: true });
    });
  }
  function err(code, msg) { const e = new Error(msg); e.code = code; return e; }
  let boot = null, resizeOn = false, configured = false;
  function startAR() {
    // iPhone: both must be asked inside the tap, before anything async
    let asked = null;
    try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) asked = DeviceOrientationEvent.requestPermission(); } catch (e) { /* none */ }
    try { if (window.DeviceMotionEvent && DeviceMotionEvent.requestPermission) DeviceMotionEvent.requestPermission().catch(() => {}); } catch (e) { /* none */ }
    if (mode === 'ar') { asked && asked.catch(() => {}); return Promise.resolve(stage); }
    if (boot) { asked && asked.catch(() => {}); return boot.promise; }
    const b = boot = { video: false, built: false, over: false, status: '' };
    b.promise = new Promise((res, rej) => { b.res = res; b.rej = rej; });
    if (asked) asked.then((r) => { if (r === 'denied') fail(b, 'motion', 'Motion access was refused'); }, () => {});
    if (!PHONE && !qs.has('desktop')) { fail(b, 'unsupported', 'AR needs a phone'); return b.promise; }
    if (window.XR8) runEngine(b); else preload().then(() => { if (!b.over) runEngine(b); }, () => fail(b, 'timeout', 'The AR engine didn\'t load'));
    return b.promise;
  }
  function runEngine(b) {
    try {
      if (mode === 'flat') stopFlat();
      if (used) freshCanvas();
      used = true;
      const post = /deploy-preview|netlify\.app/.test(location.hostname) || qs.has('diag');
      // world-health keeps one canvas for good; this one always means the live element
      if (!wh) wh = worldHealth({ page, canvas: { get width() { return canvas.width; }, set width(v) { canvas.width = v; }, get height() { return canvas.height; }, set height(v) { canvas.height = v; } }, hd: true, baseDpr: 2, post });
      else wh.restart();
      wh.sizeCanvas(); listenResize();
      // once per page: after a start that failed the engine still counts as run and refuses these two (it keeps them)
      if (!configured) { XR8.XrController.configure({ disableWorldTracking: false, scale: 'responsive' }); configured = true; }
      XR8.CanvasScreenshot.configure({ maxDimension: 1920, jpgCompression: 92 });
      XR8.clearCameraPipelineModules();
      XR8.addCameraPipelineModules([XR8.GlTextureRenderer.pipelineModule(), XR8.Threejs.pipelineModule(), XR8.XrController.pipelineModule(), wh.module, XR8.CanvasScreenshot.pipelineModule(), arModule(b)]);
      watchdog(b); hint(HINT.allow);
      XR8.run({
        canvas, allowedDevices: qs.has('desktop') ? XR8.XrConfig.device().ANY : XR8.XrConfig.device().MOBILE_AND_HEADSETS,
        cameraConfig: { direction: XR8.XrConfig.camera().BACK }, verbose: qs.has('verbose'),
      });
    } catch (e) { fail(b, /session manager|not supported|unsupported|device/i.test(String(e && e.message)) ? 'unsupported' : 'camera', String((e && e.message) || e)); }
  }
  // 15 s with no picture is a dead camera, but not while the permission question may still be on screen (45 s then)
  function watchdog(b) {
    const t0 = performance.now(); let known = false, streamAt = 0;
    try { navigator.permissions.query({ name: 'camera' }).then((p) => { known = p.state === 'granted'; }, () => {}); } catch (e) { /* not in this browser */ }
    b.timer = setInterval(() => {
      const now = performance.now(); if (b.status === 'hasStream' && !streamAt) streamAt = now;
      if (now - (streamAt || t0) > (streamAt || known ? 15000 : 45000)) { if (streamAt) wh.cameraStuck(); fail(b, 'timeout', 'The camera sent no picture'); }
    }, 500);
  }
  function fail(b, code, msg) {
    if (b.over) return; b.over = true; clearInterval(b.timer); if (boot === b) boot = null;
    setTimeout(() => { stopAR(); hint(''); b.rej(err(code, msg)); }, 0);
  }
  function stopAR() {
    if (window.XR8) { try { XR8.stop(); } catch (e) { /* not running */ } try { XR8.clearCameraPipelineModules(); } catch (e) { /* none */ } }
    dropWarm(); if (mode === 'ar') mode = null; world.removeFromParent(); marker.visible = false; scene = camera = renderer = null; tracking = ''; settledRun = false; env = null;
    if (state !== 'idle') setState('idle');
  }
  function arrive(b) {
    if (b.over || !b.video || !b.built) return;
    b.over = true; clearInterval(b.timer); boot = null; mode = 'ar'; runAt = performance.now(); hint(HINT.settle); setState('placing'); b.res(stage);
  }
  const arModule = (b) => ({
    name: 'arcade-stage',
    onStart: () => {
      const xr = XR8.Threejs.xrScene();
      adopt(xr.scene, xr.camera, xr.renderer); settledRun = false; seen = false; anchor.visible = false; sized = false; hits.length = 0; surfY = 0; hover = 1;
      camera.position.set(0, CAM_H, 0); camera.quaternion.identity();
      XR8.XrController.updateCameraProjectionMatrix({ origin: camera.position, facing: camera.quaternion });
      b.built = true; arrive(b);
    },
    onUpdate: ({ processCpuResult }) => {
      const r = processCpuResult && processCpuResult.reality; if (r && r.trackingStatus) tracking = r.trackingStatus;
      if (mode === 'ar' && renderer) frame(performance.now());
    },
    onRender: () => { if (mode === 'ar' && stage.onRendered) stage.onRendered(); },   // after three has drawn: the recorder reads the canvas here
    onCameraStatusChange: ({ status, reason }) => {
      b.status = status;                                              // hasVideo comes again after a pause: arrive() ignores it
      if (status === 'hasVideo') { b.video = true; arrive(b); }
      if (status === 'failed') fail(b, 'camera', reason || 'The camera didn\'t start');
    },
    onException: (e) => {                                             // a plain object, not an Error
      const msg = String((e && e.message) || (typeof e === 'object' ? JSON.stringify(e) : e));
      if (b.over) { console.error('XR', msg); return; }
      fail(b, e && e.type === 'permission' ? (/camera|video/i.test(e.permission || '') ? 'camera' : 'motion') : /session manager|not supported|unsupported|device/i.test(msg) ? 'unsupported' : 'camera', msg);
    },
    listeners: [{ event: 'reality.trackingstatus', process: ({ detail }) => { tracking = detail.status; } }],
  });

  function listenResize() {
    if (resizeOn) return; resizeOn = true;
    const fit = () => { if (mode === 'flat') sizeFlat(); else if (wh && (mode === 'ar' || boot)) wh.sizeCanvas(); measure(); };
    addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 300));
  }

  // ---------------------------------------------------------------- the 3D view
  const EL = [0.08, 1.5], ZOOM = [0.42, 1.9], orbit = { az: 0, el: 0.66, dist: 1, azNow: 0, elNow: 0.66, distNow: 1.25, fit: 4, h: 0.6, y: SLAB + 0.27, yNow: SLAB + 0.27, fitNow: 0 };   // dist: times the distance that fits the table
  let raf = 0, flatDpr = Math.min(devicePixelRatio || 1, 2);
  function sizeFlat() {
    renderer.setPixelRatio(flatDpr); renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); insetNow = -1;
    fitOrbit();
  }
  let inset = 0, insetNow = -1;
  /** How many pixels at the bottom of the 3D view a panel covers: the table moves up into what is left. */
  function setInset(px = 0) { px = Math.min(px, innerHeight * 0.55); if (Math.abs(px - inset) < 2) return; inset = px; if (mode === 'flat') fitOrbit(); }
  function fitOrbit() { const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), room = 1 - inset / innerHeight; orbit.fit = Math.max(1.22 / (tv * camera.aspect), (1.04 + 0.4 * orbit.h) / (tv * Math.min(1, room + 0.18))); if (!orbit.fitNow) orbit.fitNow = orbit.fit; }
  /** How tall the game on the table is (table units): the 3D view frames it. AR needs nothing. */
  function setHeight(h = 0.6) { orbit.h = clamp(h, 0.2, 1.8); orbit.y = SLAB + 0.45 * orbit.h; if (mode === 'flat') fitOrbit(); }
  function tickOrbit(dt) {
    const k = damp(two || (one && !one.own) ? 22 : REDUCED ? 14 : 5.5, dt);
    orbit.azNow += (orbit.az - orbit.azNow) * k; orbit.elNow += (orbit.el - orbit.elNow) * k; orbit.distNow += (orbit.dist - orbit.distNow) * damp(10, dt);
    orbit.fitNow += (orbit.fit - orbit.fitNow) * damp(4, dt); orbit.yNow += (orbit.y - orbit.yNow) * damp(4, dt);
    if (Math.abs(insetNow - inset) > 0.5) { insetNow = insetNow < 0 ? inset : insetNow + (inset - insetNow) * damp(6, dt); camera.setViewOffset(innerWidth, innerHeight, 0, insetNow / 2, innerWidth, innerHeight); }
    const d = orbit.fitNow * orbit.distNow, y = orbit.yNow;
    camera.position.set(Math.sin(orbit.azNow) * Math.cos(orbit.elNow) * d, y + Math.sin(orbit.elNow) * d, Math.cos(orbit.azNow) * Math.cos(orbit.elNow) * d);
    camera.lookAt(0, y, 0); camera.updateMatrixWorld();
  }
  function setBackground(hex) { bg = hex; if (mode === 'flat' && scene) scene.background = new THREE.Color(bg); }
  async function startFlat() {
    if (mode === 'flat') return stage;
    if (boot) { const b = boot; b.promise.catch(() => {}); fail(b, 'timeout', 'Stopped for the 3D view'); await b.promise.catch(() => {}); }
    if (mode === 'ar') { dropGesture(); stopAR(); }
    if (used) freshCanvas();
    used = true;
    const rd = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    adopt(new THREE.Scene(), new THREE.PerspectiveCamera(38, 1, 0.05, 40), rd);
    scene.background = new THREE.Color(bg); mode = 'flat'; marker.visible = false; if (home) fitArena();
    sizeFlat(); listenResize(); orbit.az = orbit.azNow = -seatYaw; seatNow = seatYaw; buildEnv(0.55);
    const loop = () => { if (mode !== 'flat') return; raf = requestAnimationFrame(loop); frame(performance.now()); renderer.render(scene, camera); stage.onRendered && stage.onRendered(); };
    hint(''); setState('placed'); loop(); warm();
    return stage;
  }
  function stopFlat() {
    cancelAnimationFrame(raf); dropGesture(); dropWarm(); mode = null; world.removeFromParent(); if (env) env.dispose();
    const r = renderer; scene = camera = renderer = null; env = null; r.dispose(); r.forceContextLoss(); setState('idle');
  }

  // ---------------------------------------------------------------- photo
  async function photo() {
    if (!renderer) throw err('idle', 'Nothing to photograph yet');
    const c = document.createElement('canvas');
    if (mode === 'flat') {
      renderer.render(scene, camera);                                 // the drawing is only readable in the same task
      c.width = canvas.width; c.height = canvas.height; c.getContext('2d').drawImage(canvas, 0, 0); return c;
    }
    const img = new Image(); img.src = 'data:image/jpeg;base64,' + await XR8.CanvasScreenshot.takeScreenshot(); await img.decode();
    c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); return c;
  }

  Object.defineProperty(stage, 'debug', { value: { world, anchor, sun, slab, shadow, marker, orbit, get sizeK() { return sizeK; }, get turn() { return turn; }, get surfY() { return surfY; }, get warming() { return !!warming; }, get settled() { return settledRun; } } });
  return stage;
}
