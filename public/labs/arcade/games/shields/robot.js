// Shield Down: the robot that stands where a player stands. Its head is their phone, the rest follows: the body hangs
// under the head, legs bend when they duck, feet step after them, the blaster points where they aim.
import { THREE, C, roundedBox, drawTex, mesh, flat, clamp } from '../../kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const UP = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
const shared = (x) => { x.userData.shared = true; return x; };
/** One geometry from many: [[geometry, colour, x, y, z, rx, ry, rz], ...]. Colour null = the player's colour (white, tinted by the material pair). */
export function fuse(parts) {
  const list = parts.map(([geo, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); g.translate(x, y, z);
    const n = g.attributes.position.count, a = new Float32Array(n * 3); col.set(c); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  });
  const out = mergeGeometries(list, false); list.forEach((g) => g.dispose()); return out;
}
export const paint = () => { if (!paint.m) paint.m = shared(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05 })); return paint.m; };
const cyl = (r0, r1, h, n = 24) => new THREE.CylinderGeometry(r0, r1, h, n), ball = (r) => new THREE.SphereGeometry(r, 20, 14), tor = (r, t) => new THREE.TorusGeometry(r, t, 10, 28);
const SHELL = 0xf3efe6, SHELL2 = 0xd9d6cd, DARK = 0x1d2127, MID = 0x3d4550, METAL = 0x8f99a5;

/** The blaster: grip at the origin, barrel along -z, muzzle at z = MUZZLE. */
export const MUZZLE = -0.27;
export function blasterGeometry(c) {
  return fuse([
    [roundedBox(0.062, 0.085, 0.2, 0.018), SHELL, 0, 0.052, -0.03], [roundedBox(0.068, 0.034, 0.15, 0.012), c, 0, 0.1, -0.035], [roundedBox(0.044, 0.1, 0.05, 0.014), DARK, 0, -0.02, 0.035, 0.28],
    [cyl(0.027, 0.03, 0.12, 20), DARK, 0, 0.055, -0.17, Math.PI / 2], [cyl(0.039, 0.039, 0.024, 20), c, 0, 0.055, -0.155, Math.PI / 2], [cyl(0.039, 0.036, 0.03, 20), c, 0, 0.055, -0.225, Math.PI / 2], [cyl(0.03, 0.033, 0.03, 20), SHELL, 0, 0.055, -0.25, Math.PI / 2], [cyl(0.017, 0.017, 0.012, 16), DARK, 0, 0.055, -0.263, Math.PI / 2],
    [cyl(0.024, 0.024, 0.075, 18), c, 0, 0.012, -0.075, Math.PI / 2], [ball(0.024), c, 0, 0.012, -0.112], [roundedBox(0.012, 0.024, 0.03, 0.004), DARK, 0, 0.128, -0.085], [roundedBox(0.03, 0.02, 0.016, 0.004), DARK, 0, 0.126, 0.03],
    [cyl(0.03, 0.03, 0.07, 20), MID, 0, 0.055, 0.075, 0, 0, Math.PI / 2],
  ]);
}
const L = { thigh: 0.35, shin: 0.36, arm: 0.21, fore: 0.21 };
function limb(r0, r1, len, c, joint) { return [[cyl(r1, r0, len, 16), c, 0, len / 2, 0], [ball(r0 * 1.32), joint, 0, 0, 0]]; }
const parts = new Map();
function kit(c) {                          // the pieces for one colour, made once
  if (parts.has(c)) return parts.get(c);
  const k = {
    head: fuse([
      [roundedBox(0.3, 0.235, 0.235, 0.075, 4), SHELL], [roundedBox(0.245, 0.158, 0.03, 0.05, 3), DARK, 0, -0.004, -0.108],
      [cyl(0.052, 0.052, 0.03, 24), c, -0.156, 0, 0, 0, 0, Math.PI / 2], [cyl(0.052, 0.052, 0.03, 24), c, 0.156, 0, 0, 0, 0, Math.PI / 2], [cyl(0.03, 0.03, 0.02, 20), DARK, -0.176, 0, 0, 0, 0, Math.PI / 2], [cyl(0.03, 0.03, 0.02, 20), DARK, 0.176, 0, 0, 0, 0, Math.PI / 2],
      [roundedBox(0.07, 0.03, 0.18, 0.014), c, 0, 0.12, 0], [cyl(0.007, 0.009, 0.09, 10), MID, 0.09, 0.15, 0.04, 0, 0, -0.12], [ball(0.02), c, 0.096, 0.2, 0.04], [cyl(0.05, 0.06, 0.06, 20), MID, 0, -0.14, 0.01],
    ]),
    torso: fuse([
      [roundedBox(0.33, 0.27, 0.225, 0.07, 3), SHELL, 0, 0.03, 0], [roundedBox(0.2, 0.13, 0.03, 0.03, 2), c, 0, 0.05, -0.108], [cyl(0.034, 0.034, 0.016, 6), DARK, 0, 0.05, -0.126, Math.PI / 2, 0, 0], [cyl(0.02, 0.02, 0.018, 6), SHELL, 0, 0.05, -0.13, Math.PI / 2, 0, 0],
      [roundedBox(0.24, 0.08, 0.17, 0.03, 2), DARK, 0, -0.135, 0], [roundedBox(0.2, 0.2, 0.07, 0.028, 2), MID, 0, 0.03, 0.135], [cyl(0.03, 0.03, 0.17, 16), c, -0.055, 0.035, 0.185], [cyl(0.03, 0.03, 0.17, 16), c, 0.055, 0.035, 0.185],
      [ball(0.072), DARK, -0.19, 0.09, 0], [ball(0.072), DARK, 0.19, 0.09, 0], [roundedBox(0.12, 0.075, 0.15, 0.036, 3), c, -0.215, 0.135, 0, 0, 0, 0.32], [roundedBox(0.12, 0.075, 0.15, 0.036, 3), c, 0.215, 0.135, 0, 0, 0, -0.32],
    ]),
    hips: fuse([[roundedBox(0.23, 0.11, 0.17, 0.045, 3), SHELL], [roundedBox(0.07, 0.085, 0.18, 0.02), c, 0, -0.01, 0], [ball(0.058), DARK, -0.095, -0.035, 0], [ball(0.058), DARK, 0.095, -0.035, 0]]),
    thigh: fuse([...limb(0.044, 0.04, L.thigh, MID, DARK), [roundedBox(0.105, 0.17, 0.115, 0.036, 2), SHELL, 0, 0.17, 0]]),
    shin: fuse([...limb(0.04, 0.034, L.shin, MID, DARK), [roundedBox(0.1, 0.075, 0.115, 0.03, 2), c, 0, 0.012, -0.018], [roundedBox(0.115, 0.2, 0.13, 0.042, 2), SHELL, 0, 0.21, 0]]),
    foot: fuse([[roundedBox(0.13, 0.075, 0.22, 0.034, 3), c, 0, 0.0375, -0.03], [roundedBox(0.136, 0.026, 0.226, 0.012), DARK, 0, 0.013, -0.03], [cyl(0.04, 0.045, 0.05, 16), DARK, 0, 0.085, 0.01]]),
    arm: fuse([...limb(0.036, 0.034, L.arm, MID, DARK)]),
    fore: fuse([...limb(0.034, 0.03, L.fore, MID, DARK), [cyl(0.052, 0.044, 0.12, 20), SHELL, 0, 0.12, 0], [cyl(0.054, 0.053, 0.022, 20), c, 0, 0.175, 0], [roundedBox(0.07, 0.065, 0.065, 0.024, 2), DARK, 0, 0.215, 0]]),
    gun: blasterGeometry(c),
  };
  for (const g of Object.values(k)) shared(g); parts.set(c, k); return k;
}
// ---- the face: white shapes on a clear sheet, one row per mood, tinted with the player's colour
const MOODS = ['calm', 'aim', 'hit', 'out', 'happy']; let faceTex = null; const faceGeo = [];
function face() {
  if (faceTex) return; const W = 256, H = 160;
  faceTex = shared(drawTex(W, H * MOODS.length, (g) => {
    g.lineCap = 'round'; g.lineJoin = 'round'; g.fillStyle = g.strokeStyle = '#ffffff'; g.lineWidth = 17;
    const eyes = (row, f) => { for (const s of [-1, 1]) { g.save(); g.translate(W / 2 + s * 58, H * (row + 0.5)); f(s); g.restore(); } };
    eyes(0, () => { g.beginPath(); g.roundRect(-20, -34, 40, 68, 20); g.fill(); });
    eyes(1, (s) => { g.beginPath(); g.moveTo(-30, s > 0 ? 2 : -24); g.lineTo(30, s > 0 ? -24 : 2); g.lineTo(26, 24); g.lineTo(-26, 24); g.closePath(); g.fill(); });
    eyes(2, (s) => { g.beginPath(); g.moveTo(-20 * s, -24); g.lineTo(16 * s, 0); g.lineTo(-20 * s, 24); g.stroke(); });
    eyes(3, () => { g.beginPath(); g.moveTo(-20, -20); g.lineTo(20, 20); g.moveTo(20, -20); g.lineTo(-20, 20); g.stroke(); });
    eyes(4, () => { g.beginPath(); g.moveTo(-26, 14); g.quadraticCurveTo(0, -36, 26, 14); g.stroke(); });
  }));
  MOODS.forEach((_, i) => { const p = new THREE.PlaneGeometry(0.21, 0.131); p.rotateY(Math.PI); const uv = p.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / MOODS.length); faceGeo.push(shared(p)); });
}
const a = new THREE.Vector3(), b = new THREE.Vector3(), c3 = new THREE.Vector3(), d = new THREE.Vector3(), f = new THREE.Vector3(), r = new THREE.Vector3(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), O = new THREE.Vector3();
/** Two bones from p to t, bending toward `bend`. Moves t in if it is out of reach. */
function reach(up, lo, p, t, l1, l2, bend) {
  a.copy(t).sub(p); let n = a.length(); const max = (l1 + l2) * 0.995; if (n > max) { t.copy(p).addScaledVector(a, max / n); n = max; } if (n < 0.02) n = 0.02; a.normalize();
  const x = clamp((l1 * l1 - l2 * l2 + n * n) / (2 * n), -l1, l1), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); b.copy(bend).addScaledVector(a, -bend.dot(a)).normalize();
  c3.copy(p).addScaledVector(a, x).addScaledVector(b, h); up.position.copy(p); up.quaternion.setFromUnitVectors(UP, d.copy(c3).sub(p).normalize()); lo.position.copy(c3); lo.quaternion.setFromUnitVectors(UP, d.copy(t).sub(c3).normalize());
}
const flatFwd = (out, quat) => { out.set(0, 0, -1).applyQuaternion(quat); const y = out.y; out.y = 0; if (out.lengthSq() < 0.02) out.set(0, y > 0 ? -1 : 1, 0).applyQuaternion(quat).setY(0); return out.normalize(); };

export function createRobot(color) {
  face(); const c = new THREE.Color(color).getHex(), k = kit(c), m = paint(), root = new THREE.Group(), M = {}, add = (n, g, cast = true) => { M[n] = mesh(g, m, { cast, receive: true }); root.add(M[n]); return M[n]; };
  add('head', k.head); add('torso', k.torso); add('hips', k.hips); for (const s of ['l', 'r']) { add('thigh' + s, k.thigh); add('shin' + s, k.shin); add('foot' + s, k.foot); add('arm' + s, k.arm, false); add('fore' + s, k.fore); } add('gun', k.gun);
  const faceM = new THREE.MeshBasicMaterial({ map: faceTex, color: c, transparent: true, depthWrite: false, toneMapped: false }), faces = faceGeo.map((g, i) => { const x = new THREE.Mesh(g, faceM); x.position.set(0, -0.004, -0.1255); x.visible = !i; M.head.add(x); return x; });
  const at = new THREE.Vector3(0, 1.32, 0), hq = new THREE.Quaternion(), yaw = new THREE.Quaternion(), foot = [new THREE.Vector3(), new THREE.Vector3()], from = [new THREE.Vector3(), new THREE.Vector3()], step = [1, 1], want = [new THREE.Vector3(), new THREE.Vector3()], fwd = new THREE.Vector3(0, 0, -1), hip = new THREE.Vector3(), chest = new THREE.Vector3(), hand = new THREE.Vector3(), aimD = new THREE.Vector3(0, 0, -1), muzzle = new THREE.Vector3(), bend = new THREE.Vector3();
  let fresh = true, mood = 0, raise = 0, kick = 0, slump = 0, joy = 0;
  const R = {
    root, head: at, muzzle, set mood(n) { const i = Math.max(0, MOODS.indexOf(n)); if (i !== mood) { faces[mood].visible = false; faces[mood = i].visible = true; } },
    recoil() { kick = 1; }, jump() { fresh = true; },
    /** p, quat: their phone in arena space. aiming, out, happy: flags. */
    update(dt, p, quat, { aiming = false, out = false, happy = false } = {}) {
      const e = (n) => (fresh ? 1 : 1 - Math.exp(-n * dt)); slump += ((out ? 1 : 0) - slump) * e(5); raise += ((aiming ? 1 : 0.35) - raise) * e(10); kick *= Math.exp(-14 * dt); joy = happy ? joy + dt : 0;
      at.lerp(p, e(16)); hq.slerp(quat, e(14)); flatFwd(f, hq); fwd.lerp(f, e(7)); fwd.y = 0; fwd.normalize(); r.set(-fwd.z, 0, fwd.x); yaw.setFromUnitVectors(O.set(0, 0, -1), fwd); O.set(0, 0, 0);
      if (fwd.z > 0.999) yaw.setFromAxisAngle(UP, Math.PI);
      const hop = happy ? Math.abs(Math.sin(joy * 7)) * 0.09 : 0, hy = Math.max(0.52, at.y) - slump * Math.max(0, at.y - 0.74) + hop;
      M.head.position.set(at.x, hy, at.z).addScaledVector(fwd, slump * 0.1); M.head.quaternion.copy(hq); if (slump > 0.01) M.head.quaternion.slerp(q.copy(yaw).multiply(new THREE.Quaternion().setFromAxisAngle(d.set(1, 0, 0), -0.75)), slump);
      chest.set(at.x, hy - 0.315, at.z).addScaledVector(fwd, -0.03); const low = clamp((1.2 - hy) / 0.5, 0, 1); chest.addScaledVector(fwd, -0.05 * low);
      hip.set(chest.x, Math.max(0.2, chest.y - 0.24), chest.z).addScaledVector(fwd, -0.03 - 0.12 * low);
      M.torso.position.copy(chest); m4.lookAt(O, fwd, UP); d.copy(chest).sub(hip).normalize(); q.setFromUnitVectors(UP, d); M.torso.quaternion.copy(q).multiply(yaw); M.hips.position.copy(hip); M.hips.quaternion.copy(yaw);
      // feet: planted until the body has moved away from them, then one steps
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1; want[i].set(hip.x, 0, hip.z).addScaledVector(r, s * 0.125).addScaledVector(fwd, 0.06 + low * 0.05 + (i ? -0.05 : 0.05)); if (fresh) { foot[i].copy(want[i]); step[i] = 1; }
        if (step[i] >= 1 && step[1 - i] >= 1 && foot[i].distanceTo(want[i]) > 0.1) { step[i] = 0; from[i].copy(foot[i]); }
        if (step[i] < 1) { step[i] = Math.min(1, step[i] + dt / 0.17); foot[i].lerpVectors(from[i], want[i], step[i]); }
        const n = i ? 'r' : 'l', F = M['foot' + n]; F.position.copy(foot[i]); F.position.y = Math.sin(step[i] * Math.PI) * 0.07 + hop; F.quaternion.copy(yaw);
        chestless(hip, s, i, n);
      }
      // the right hand holds the blaster where they aim, the left steadies it
      aimD.set(0, 0, -1).applyQuaternion(hq); if (slump > 0.01) aimD.lerp(d.copy(fwd).multiplyScalar(0.3).addScaledVector(UP, -1), slump).normalize();
      hand.copy(chest).addScaledVector(r, 0.13).addScaledVector(UP, -0.06 + raise * 0.12 - slump * 0.15).addScaledVector(aimD, 0.27 + raise * 0.06 - kick * 0.07); if (happy) hand.copy(chest).addScaledVector(r, 0.24).addScaledVector(UP, 0.36);
      M.gun.position.copy(hand); d.copy(hand).add(happy ? UP : aimD); m4.lookAt(hand, d, happy ? r : UP); M.gun.quaternion.setFromRotationMatrix(m4); if (kick > 0.02) M.gun.quaternion.multiply(q.setFromAxisAngle(d.set(1, 0, 0), kick * 0.25));
      muzzle.set(0, 0.055, MUZZLE).applyQuaternion(M.gun.quaternion).add(hand);
      f.copy(chest).addScaledVector(r, 0.2).addScaledVector(UP, 0.08); bend.copy(UP).multiplyScalar(-1).addScaledVector(r, 0.7); d.copy(hand); wrist.copy(hand); reach(M.armr, M.forer, f, wrist, L.arm, L.fore, bend);
      f.copy(chest).addScaledVector(r, -0.2).addScaledVector(UP, 0.08); bend.copy(UP).multiplyScalar(-1).addScaledVector(r, -0.7); if (happy) wrist.copy(chest).addScaledVector(r, -0.24).addScaledVector(UP, 0.4); else wrist.copy(hand).addScaledVector(aimD, 0.1).addScaledVector(UP, -0.03); reach(M.arml, M.forel, f, wrist, L.arm, L.fore, bend);
      fresh = false;
    },
  };
  const wrist = new THREE.Vector3(), ankle = new THREE.Vector3(), hipJ = new THREE.Vector3();
  function chestless(h, s, i, n) { hipJ.copy(h).addScaledVector(r, s * 0.095).addScaledVector(UP, -0.035); ankle.copy(M['foot' + n].position).addScaledVector(UP, 0.1); bend.copy(fwd).addScaledVector(r, s * 0.35); reach(M['thigh' + n], M['shin' + n], hipJ, ankle, L.thigh, L.shin, bend); }
  return R;
}
