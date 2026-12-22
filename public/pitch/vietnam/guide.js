// The map keychain. On the print: Vietnam rises out of the picture and the girl in the ao dai waves and says hello.
// In the room: a map you can walk round. Tap a landmark and she hops there, says its name and tells you one thing
// about it; collect all six stamps. Body space: 1 unit = the map plate's height, plate flat on y = 0, north = -z.
import * as THREE from 'three';
import { buildMap, PLACES, PLATE } from './vmap.js';

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, U = 1 / PLATE.h;
const back = (x) => { x = clamp(x, 0, 1); return 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2); };

export function makeGuide(C) {
  const S = 0.0520 * PLATE.h;                                            // print scale: metres per body unit
  const def = {
    id: 'map', target: 'vn-map', name: 'Vietnam map', action: 'Put the map in your room', find: 'Point at the map keychain', again: 'Point at the map keychain', free: 'No keychain? Place the map',
    w: 0.0466, h: 0.068, frameH: 0.068, sil: 'art/sil-map.png', thumb: 'art/thumb-map.webp', revealS: 2.6,
    size: 0.8, min: 0.35, max: 3, sizes: [['Table', 0.6], ['Floor', 1.2], ['Walk on', 2.8]], foot: 0.55, yawOff: 0, shadowR: null, tipText: 'Tap a place on the map',
  };
  let body, inner, map, girl, girlG, mix, spots;
  const hop = { t: 9, from: new THREE.Vector3(), to: new THREE.Vector3(), id: null }, done = new Set(), HOME = new THREE.Vector3(-0.27, 0.012, 0.3);
  let hello = false, onPrintNow = true;

  def.build = (data) => {
    body = def.body = new THREE.Group(); inner = new THREE.Group(); inner.scale.setScalar(U); inner.position.set(-PLATE.x * U, 0.033 * U, -PLATE.z * U); body.add(inner);
    map = buildMap(data.map); inner.add(map); spots = map.userData.spots;
    girl = data.girl.scene; girlG = new THREE.Group(); girlG.add(girl); inner.add(girlG); const gm = []; girl.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.userData.girl = 1; gm.push(o); } });
    mix = new THREE.AnimationMixer(girl); const a = mix.clipAction(data.girl.animations[0]); a.play();
    // taps on her use a simple capsule: raycasting a skinned mesh every tap is slow
    const cap = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1, 4, 8), new THREE.MeshBasicMaterial({ visible: false })); cap.position.y = 0.85; cap.userData.girl = 1; girlG.add(cap);
    def.meshes = [cap, ...Object.values(spots).flatMap((s) => s.taps)];
  };
  def.warm = () => {};
  const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _w = new THREE.Vector3();
  function labels(k) { inner.updateWorldMatrix(true, false); inner.getWorldQuaternion(_q).invert().multiply(C.camera().quaternion); for (const s of Object.values(spots)) { s.label.quaternion.copy(_q); s.label.scale.setScalar(Math.max(0.001, k)); } }
  function rise(f) { PLACES.forEach((P, i) => { const s = spots[P.id]; let k = clamp((f - i * 0.12) / 0.5, 0, 1); k = Math.max(0.001, back(k)); let sq = 1; if (s.bounce >= 0) { s.bounce += 0.045; sq = 1 + Math.sin(s.bounce * 9) * 0.3 * Math.exp(-s.bounce * 4); if (s.bounce > 1.2) s.bounce = -1; } s.s.scale.set(1.12 * k * (2 - sq), 1.12 * k * sq, 1.12 * k * (2 - sq)); }); }

  // ---------------------------------------------------------------- on the print
  def.stage = (u, t, dt, ready) => {
    const f = ready ? 9 : u - 0.9; onPrintNow = true; body.visible = f > 0; if (f <= 0) return;
    const r = back(f / 0.7); body.position.set(0, -0.0032, 0.0008 + 0.003 * r); body.rotation.set(Math.PI / 2 + (ready ? Math.sin(t * 0.8) * 0.05 : 0), 0, 0); body.scale.set(S, S * Math.max(0.03, clamp(r, 0, 1.1)), S);
    map.userData.tick(t); rise(f - 0.4); labels(clamp((f - 1) / 0.4, 0, 1));
    // she stands up in front of the picture, as on the keychain
    const g = back((f - 0.6) / 0.6); girlG.position.set(-0.22, 0.12, 0.47); girlG.rotation.set(-Math.PI / 2, 0, 0); girlG.scale.setScalar(Math.max(0.001, 0.4 * g)); mix.update(dt);
    if (f > 0.9 && !hello) { hello = true; C.voice('welcome'); C.sound.popout(); }
    if (!ready && u < 1) hello = false;
  };

  // ---------------------------------------------------------------- in the room
  function pose(t, dt, h) { map.userData.tick(t); rise(9); labels(1); mix.update(dt); girlG.scale.setScalar(0.2); if (h) return; }
  def.hold = (t, dt) => { if (onPrintNow) { onPrintNow = false; girlG.position.copy(HOME); hop.to.copy(HOME); hop.t = 9; } girlG.rotation.set(0, 0, 0); pose(t, dt); C.card(null); };
  def.land = () => { hello = true; C.voice('welcome'); };
  const beside = (s) => new THREE.Vector3(s.P.at[0] - (s.P.sea ? 0.1 : 0.095), s.P.sea ? 0.012 : 0.052, -s.P.at[1] + 0.055);
  def.go = (id) => {
    const s = spots[id]; if (!s) return; s.bounce = 0; hop.from.copy(girlG.position); hop.to.copy(beside(s)); hop.t = 0; hop.id = id; C.sound.whoosh(); C.buzz(12);
    const fresh = !done.has(id); if (fresh) { done.add(id); s.label.userData.paint(true); }
    C.voice(id); C.card({ title: s.P.name, body: s.P.fact, n: done.size, of: PLACES.length }); C.track('vn_place_tap', { id, n: done.size });
    if (fresh) { C.sound.pick(done.size); if (done.size === PLACES.length) setTimeout(() => { C.sound.win(); C.voice('tuyetvoi'); C.confetti(body.position, def.size); }, 1300); }
  };
  def.play = (dt, t) => {
    const p = def.placed; body.position.copy(p.pos); body.rotation.set(0, p.yaw, 0); body.scale.setScalar(def.size); pose(t, dt);
    if (hop.t < 1) { hop.t = Math.min(1, hop.t + dt / 0.7); const k = hop.t; girlG.position.lerpVectors(hop.from, hop.to, k); girlG.position.y += Math.sin(k * Math.PI) * 0.22; if (k >= 1) { C.sound.bump(); C.buzz(10); } }
    // she always turns to face you
    inner.worldToLocal(_p.copy(C.camera().position)); const want = Math.atan2(_p.x - girlG.position.x, _p.z - girlG.position.z); let d = want - girlG.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); girlG.rotation.set(0, girlG.rotation.y + d * Math.min(1, dt * 6), 0);
  };
  def.tap = (h) => { if (h.object.userData.girl) { C.voice('welcome'); C.buzz(10); C.pop('Xin chào!', h.point); return; } if (!def.onPrint) def.go(h.object.userData.place); else { spots[h.object.userData.place].bounce = 0; C.voice(h.object.userData.place); } };
  def.leave = () => { C.card(null); onPrintNow = true; };
  def.away = () => C.card(null);
  def.reset = () => { done.clear(); for (const s of Object.values(spots)) s.label.userData.paint(false); };
  def.quiet = () => {};
  def.dbg = () => ({ done: done.size, at: hop.id, girl: girlG.position.toArray() });
  return def;
}
