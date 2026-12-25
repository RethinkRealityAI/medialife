// The stage on its own: ?flat starts the 3D view at once, ?desktop lets the engine run on a computer (simulator only).
// window.__s: { stage, log: [events], hints, states, dots, V(x, y, z), aimAt(x, y) where a screen point meets the table top }
import { createStage } from '../stage.js';
import * as kit from '../kit.js';
const { THREE } = kit, $ = (id) => document.getElementById(id), q = new URLSearchParams(location.search);
const stage = createStage({ canvas: $('c'), page: 'arcade-stage-test' });
const S = window.__s = { stage, THREE, log: [], hints: [], states: [], frames: 0, ownBox: true, V: (x, y, z) => new THREE.Vector3(x, y, z) };
// content built before start: a tall tower of blocks, a ball at seat 0's right, a cone at seat 1, a hidden piece
const wood = [0xe2b77c, 0xd4a468].map((c) => kit.mat(c)), block = kit.roundedBox(0.3, 0.09, 0.1, 0.012);
const blocks = new THREE.Group(); for (let l = 0; l < 16; l++) for (let i = -1; i < 2; i++) { const b = kit.mesh(block, wood[(l + i + 2) % 2]); b.position.set(l % 2 ? i * 0.1 : 0, 0.045 + l * 0.09, l % 2 ? 0 : i * 0.1); b.rotation.y = l % 2 ? Math.PI / 2 : 0; blocks.add(b); } stage.table.add(blocks);
const ball = kit.mesh(new THREE.SphereGeometry(0.09, 32, 20), kit.mat(kit.C.blue)); ball.position.set(0.55, 0.09, 0.55); stage.table.add(ball);
const cone = kit.mesh(new THREE.ConeGeometry(0.1, 0.24, 32), kit.mat(kit.C.magenta)); cone.position.set(-0.5, 0.12, -0.6); stage.table.add(cone);
stage.setHeight(1.45);
const secret = kit.mesh(new THREE.TorusGeometry(0.12, 0.04, 16, 40), kit.mat(kit.C.gold, { metalness: 0.5, roughness: 0.3 })); secret.position.set(-0.55, 0.2, 0.45); secret.visible = false; stage.table.add(secret);
const tag = kit.label('Seat 1'); tag.position.set(0, 0.12, 0.8); stage.table.add(tag);
const dot = kit.disc(0.03, kit.flat(kit.C.gold), 24); dot.position.y = 0.004; stage.table.add(dot);
Object.assign(S, { blocks, ball, cone, secret, dot });
const top = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), at = new THREE.Vector3(), rc = new THREE.Raycaster();
S.aimAt = (x, y) => { const p = stage.rayAt(x, y).intersectPlane(top, new THREE.Vector3()); return p && p.toArray().map((v) => +v.toFixed(4)); };
// table-space picking: the ray hits the ball? (a game would test its own shapes)
const sphere = new THREE.Sphere();
stage.onPointer = (e) => {
  if (e.type === 'hover') { S.hover = (S.hover || 0) + 1; S.hoverXY = [e.x, e.y]; if (e.ray.intersectPlane(top, at) && at.length() < 1) dot.position.set(at.x, 0.004, at.z); return false; }
  const on = !!e.ray.intersectSphere(sphere.set(ball.position, 0.13), at); S.log.push([e.type, Math.round(e.x), Math.round(e.y), Math.round(e.dx), Math.round(e.dy), on]);
  if (e.type === 'move') { if (e.ray.intersectPlane(top, at) && at.length() < 0.9) ball.position.set(at.x, 0.09, at.z); }
  return e.type === 'down' && on;
};
stage.onHint = (t) => { S.hints.push(t); $('hint').textContent = t; };
stage.onState = (s) => S.states.push(s);
stage.onFrame = (dt) => { S.frames++; S.dt = dt; kit.stepTweens(dt); $('b-place').disabled = !stage.canPlace; $('log').textContent = `${stage.mode} ${stage.state} ${stage.tracking} fps ${stage.fps} scale ${stage.scale.toFixed(3)} calls ${stage.renderer.info.render.calls} programs ${stage.renderer.info.programs.length}`; };
$('b-ar').onclick = () => { S.ar = 'starting'; stage.startAR().then(() => { S.ar = 'ok'; }, (e) => { S.ar = e.code + ': ' + e.message; $('log').textContent = S.ar; }); };
$('b-flat').onclick = () => stage.startFlat().then(() => { S.flat = 'ok'; });
$('b-place').onclick = () => stage.place(); $('b-move').onclick = () => stage.move();
let seat = 0; $('b-seat').onclick = () => { seat ^= 1; stage.setSeatYaw(seat * Math.PI); };
$('b-photo').onclick = async () => { const c = await stage.photo(); S.photo = c; };
stage.preload().then(() => { S.engine = true; }, (e) => { S.engine = e.message; });
if (q.has('flat')) $('b-flat').click();
S.ready = true;
