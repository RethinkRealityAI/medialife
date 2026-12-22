// The Train Street keychain. On the print: the picture opens like a pair of shutters onto a real 3D street behind it
// (a depth-only wall with a window cut in it hides the rest) and the train rushes out at you.
// In the room: the whole street, with the train running through two postcard gates. Tap the train for the horn, tap the
// houses to switch the lanterns on. Body space: 1 unit = the street's length, centred, ground on y = 0, mouth at +z.
import * as THREE from 'three';
import { buildStreet, buildTrain, buildGate } from './street.js';

const L = 2.6, CARS = 2, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const WIN = { x: -0.0003, y: -0.00084, w: 0.0495, h: 0.0367 };          // the picture inside its frame, metres

export function makeTrain(C) {
  const S = 0.0345;                                                      // print scale: metres per street unit
  const def = {
    id: 'train', target: 'vn-train', name: 'Train Street', action: 'Put the street in your room', find: 'Point at the train keychain', again: 'Point at the train keychain', free: 'No keychain? Place the street',
    w: 0.0548, h: 0.050, frameH: 0.0731, thumb: 'art/thumb-train.webp', noSil: true, revealS: 3.1,
    size: 0.9, min: 0.4, max: 4, sizes: [['Table', 0.6], ['Floor', 1.2], ['Walk in', 3.5]], foot: 0.4, yawOff: 0.5, shadowR: null,
    playAction: 'Send the train', tipText: 'Tap the train or houses',
  };
  let body, inner, street, train, gates, occ, doors = [], night = 0, nightTo = 0, horned = false;
  const clipB = new THREE.Plane(), clipF = new THREE.Plane(), run = { t: 99, wait: 1.5 };
  const LEN = 0.95 + CARS * 0.93, START = -L - 0.2, sync = { z: START };

  def.build = (data, scene) => {
    body = def.body = new THREE.Group(); inner = new THREE.Group(); inner.scale.setScalar(1 / L); inner.position.z = 0.5; body.add(inner);
    street = buildStreet(L); train = buildTrain(CARS); gates = new THREE.Group();
    const back = buildGate(true), front = buildGate(false); back.position.z = -L - 0.02; front.position.z = 0.1; gates.add(front); def.back = back;
    front.children.forEach((m, i) => { if (i >= 3) m.visible = false; });         // the near gate is open: no sky board
    inner.add(street, train, gates, back);
    for (const m of train.userData.mats) { m.clippingPlanes = [clipB, clipF]; }
    def.meshes = [...train.userData.tapMeshes, ...street.userData.tapMeshes];
    // the wall with the window
    const o = 0.09, sh = new THREE.Shape([new THREE.Vector2(-o, -o), new THREE.Vector2(o, -o), new THREE.Vector2(o, o), new THREE.Vector2(-o, o)]), hx = WIN.w / 2, hy = WIN.h / 2;
    sh.holes.push(new THREE.Path([new THREE.Vector2(WIN.x - hx, WIN.y - hy), new THREE.Vector2(WIN.x - hx, WIN.y + hy), new THREE.Vector2(WIN.x + hx, WIN.y + hy), new THREE.Vector2(WIN.x + hx, WIN.y - hy)]));
    occ = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ colorWrite: false })); occ.renderOrder = -10; occ.frustumCulled = false; def.A.add(occ);
    // draw order: wall (-10), street (-9), then the wall's depth is wiped (-8) so keychains lying next to this one aren't cut
    const wipe = new THREE.Mesh(occ.geometry, new THREE.ShaderMaterial({ vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}', fragmentShader: 'void main(){gl_FragColor=vec4(0.);}', colorWrite: false, depthFunc: THREE.AlwaysDepth }));
    wipe.renderOrder = -8; wipe.frustumCulled = false; occ.add(wipe); body.traverse((m) => { if (m.isMesh) m.renderOrder = -9; });
    // the sky behind the houses, so the window never shows the table through the street
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), new THREE.MeshBasicMaterial({ color: 0x58b4dd, toneMapped: false })); sky.position.set(0, 1, -L - 0.08); sky.renderOrder = -9; def.sky = sky; inner.add(sky);
    // the picture itself, in two halves on hinges
    const tex = data.trainArt; tex.colorSpace = THREE.SRGBColorSpace; const wood = new THREE.MeshBasicMaterial({ color: 0x0c4d76, side: THREE.BackSide, toneMapped: false });
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(WIN.w / 2, WIN.h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + (s > 0 ? 0.5 : 0)); g.translate(-s * WIN.w / 4, 0, 0);
      const h = new THREE.Group(); h.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })), new THREE.Mesh(g, wood)); h.position.set(WIN.x + s * WIN.w / 2, WIN.y, 0.0004); def.A.add(h); doors.push({ h, s });
    }
  };
  def.warm = () => {};
  function clips(front) { inner.updateWorldMatrix(true, false); clipB.setComponents(0, 0, 1, L + 0.02).applyMatrix4(inner.matrixWorld); clipF.setComponents(0, 0, -1, front).applyMatrix4(inner.matrixWorld); }
  function put(z, dt) { train.userData.roll((z - START) / 0.062); sync.z = z; train.position.z = z; train.visible = z > -L - 0.02; }
  function mode(room) { gates.visible = room; def.sky.visible = !room; def.back.visible = room; occ.visible = !room; doors.forEach((d) => { d.h.visible = !room; }); }
  const lights = (dt) => { night += (nightTo - night) * Math.min(1, dt * 5); street.userData.lights(night); train.userData.head(0.12 + night * 0.9); };

  // ---------------------------------------------------------------- on the print. u: seconds since it was found
  def.stage = (u, t, dt, ready) => {
    mode(false); body.visible = u > 0.85; body.rotation.set(0, 0, 0); body.scale.setScalar(S * L); body.position.set(WIN.x, WIN.y - WIN.h / 2 - 0.0002, -S * (L / 2 + 0.12));   // a touch back: only the train may cross the frame
    const o = ready ? 1 : ease((u - 0.95) / 0.8); doors.forEach((d) => { d.h.visible = u > 0.9 || ready; d.h.rotation.y = d.s * -o * 2.75; d.h.position.z = 0.0004 + o * 0.0004; });
    // out it comes: rushes from the far end, brakes with its nose well clear of the frame, rolls back in, again
    const c = ready ? 1.3 + (t - def.readyAt) : u - 1.7, P = 7.5, k = ((c % P) + P) % P;
    let z = START; if (c > 0) { if (k < 1.5) z = lerp(START, 0.9, 1 - Math.pow(1 - k / 1.5, 2.4)); else if (k < 4.2) z = 0.9 + Math.sin((k - 1.5) * 9) * 0.012 * Math.exp(-(k - 1.5) * 2); else z = lerp(0.9, START, ease((k - 4.2) / 2.4)); }
    if (c > 0 && k < 0.3) { if (!horned) { horned = true; C.sound.train(); C.buzz(20); } } else horned = false;
    if (!ready) nightTo = 0; put(z); clips(50); lights(dt);
  };

  // ---------------------------------------------------------------- in the room
  def.hold = (t, dt) => { mode(true); put(START); clips(0.1); lights(dt); };
  def.land = () => { run.t = 99; run.wait = 0.6; };
  def.send = () => { if (run.t < DUR) { C.sound.horn(); return; } run.t = 0; C.sound.train(); C.buzz(20); C.track('vn_train', {}); };
  const DUR = 5.2;
  def.play = (dt) => {
    const b = body, p = def.placed; b.position.copy(p.pos); b.rotation.set(0, p.yaw, 0); b.scale.setScalar(def.size); mode(true);
    if (run.t < DUR) { run.t += dt; put(lerp(START, LEN + 0.2, run.t / DUR)); if (run.t >= DUR) { run.wait = 7; put(START); } } else { put(START); run.wait -= dt; if (run.wait <= 0) def.send(); }
    clips(0.1); lights(dt);
  };
  def.tap = (h) => { if (train.userData.tapMeshes.includes(h.object)) { C.sound.horn(); C.buzz(15); C.pop('Tu tu!', h.point); if (!def.onPrint && run.t >= DUR) def.send(); } else { nightTo = nightTo ? 0 : 1; C.sound.click(); C.buzz(8); C.track('vn_lights', { on: nightTo }); } };
  def.leave = () => { nightTo = 0; };
  def.quiet = () => {};
  def.dbg = () => ({ z: sync.z, night, runT: run.t });
  return def;
}
