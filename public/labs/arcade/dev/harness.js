// One game, no network, plain 3D: ?game=tower&n=2&me=0&bot (seat 1.. = the house) &lag=80 (ms, view behind rules)
// window.__h: { rules, view, as(i) switch player, intent(pid, msg), pump(seconds) step the rules fast, cam, renderer }
import * as THREE from 'three';
import * as kit from '../kit.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const q = new URLSearchParams(location.search), id = q.get('game') || 'four', n = +(q.get('n') || 2), lag = +(q.get('lag') || 60);
const R = await import(`../games/${id}/rules.js`), W = await import(`../games/${id}/view.js`);
if (R.load) await R.load(); if (W.load) await W.load();
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8d8578);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(1.4, 3, 1.2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.01;
Object.assign(sun.shadow.camera, { left: -1.3, right: 1.3, top: 1.8, bottom: -1.3, near: 0.5, far: 7 }); scene.add(sun);
const table = new THREE.Group(); scene.add(table);
const slab = kit.mesh(new THREE.CylinderGeometry(1, 1, 0.05, 72), kit.mat(kit.C.slab)); slab.position.y = -0.0255; table.add(slab);
const confetti = new kit.Confetti(); table.add(confetti.mesh);
const camera = new THREE.PerspectiveCamera(45, 1, 0.02, 30); let az = 0, el = 0.62, dist = +(q.get('dist') || 3.6), ty = +(q.get('ty') || 0.35);
const size = () => { renderer.setPixelRatio(+(q.get('dpr') || 1)); renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }; addEventListener('resize', size); size();
const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: ['Dapo', 'Alex', 'Sofia', 'James'][i] || 'P' + i, color: kit.PLAYER_COLORS[i], on: true }));
let me = +(q.get('me') || 0); const H = {}; const later = (f) => setTimeout(f, lag / 2);
const api = { changed: () => { const g = JSON.parse(JSON.stringify(rules.g)); later(() => { const p = H.g || null; H.g = g; view && view.state(g, p); }); }, fx: (a, d) => later(() => view && view.fx && view.fx(a, d)), over: (r) => later(() => { H.over = r; H.text = 'OVER ' + JSON.stringify(r); }), players: () => players, name: (p) => (players.find((x) => x.id === p) || { name: 'The house' }).name, now: () => performance.now() };
const seats = players.slice(0, R.meta.max).map((p) => p.id); if (q.has('bot')) for (let i = 1; i < R.meta.max; i++) if (R.meta.kind === 'versus') seats[i] = 'bot';
const rules = R.createRules(api); let view = null;
const ray = new THREE.Raycaster(), inv = new THREE.Matrix4(), mouse = new THREE.Vector2(0, 0);
const rayAt = (x, y) => { ray.setFromCamera(mouse.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1), camera); table.updateMatrixWorld(); return ray.ray.clone().applyMatrix4(inv.copy(table.matrixWorld).invert()); };
const ctx = { get me() { return players[me].id; }, seat: () => seats.indexOf(players[me].id), seats: () => seats, players: () => players, player: (p) => players.find((x) => x.id === p) || { name: 'The house', color: '#8a94a0' },
  send: (m) => { const p = players[me].id, c = JSON.parse(JSON.stringify(m)); later(() => rules.intent(p, c)); }, sendFast: (m) => ctx.send(m), ar: false,
  cam: () => ({ pos: camera.position.clone(), quat: camera.quaternion.clone(), ray: rayAt(innerWidth / 2, innerHeight / 2) }), aim: (v) => { H.aim = v; }, reduced: kit.REDUCED, confetti,
  hud: { hint: (t) => { H.hint = t; }, toast: (t) => { H.toast = t; }, meter: (v, l) => { H.meter = v == null ? '' : `${l || ''} ${(v * 100).toFixed(0)}%`; }, crosshair: (b) => { H.cross = b; }, score: (t) => { H.score = t; },
    actions: (a) => { const el2 = document.getElementById('a'); el2.innerHTML = ''; for (const b of a || []) { const x = document.createElement('button'); x.textContent = b.label; x.id = 'act-' + b.id; x.disabled = !!b.disabled; x.onpointerdown = () => { kit.sfx.init(); view.action(b.id, 'down'); }; x.onpointerup = () => { view.action(b.id, 'up'); view.action(b.id, 'tap'); }; el2.append(x); } } } };
view = W.createView(ctx); table.add(view.root); rules.start(seats, null); api.changed(); if (rules.snapFull) { const s = rules.snapFull(); later(() => view.snap(s, true)); }
let down = null, last = { x: innerWidth / 2, y: innerHeight / 2 };
const ev = (type, e) => ({ type, ray: rayAt(e.clientX, e.clientY), x: e.clientX, y: e.clientY, dx: down ? e.clientX - down.x : 0, dy: down ? e.clientY - down.y : 0 });
canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); kit.sfx.init(); down = { x: e.clientX, y: e.clientY, t: performance.now(), az, el }; down.own = view.pointer(ev('down', e)); };
canvas.onpointermove = (e) => { last = { x: e.clientX, y: e.clientY }; if (!down) return; if (down.own) view.pointer(ev('move', e)); else { az = down.az - (e.clientX - down.x) * 0.008; el = kit.clamp(down.el + (e.clientY - down.y) * 0.006, 0.05, 1.5); } };
canvas.onpointerup = (e) => { if (!down) return; const d = down, tap = Math.hypot(e.clientX - d.x, e.clientY - d.y) < 14 && performance.now() - d.t < 500; view.pointer(ev('up', e)); down = null; if (tap) view.pointer(ev('tap', e)); };
canvas.onwheel = (e) => { dist = kit.clamp(dist * (1 + e.deltaY * 0.001), 1.2, 8); };
let t0 = performance.now(), snapAt = 0;
function frame(dt, now) {
  rules.tick(Math.min(0.1, dt)); if (rules.snap && now - snapAt > 50) { snapAt = now; const s = rules.snap(); if (s) { const c = JSON.parse(JSON.stringify(s)); later(() => view.snap(c, false)); } }
  camera.position.set(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist + ty, Math.cos(az) * Math.cos(el) * dist); camera.lookAt(0, ty, 0); camera.updateMatrixWorld();
  if (!down) view.pointer({ type: 'hover', ray: rayAt(last.x, last.y), x: last.x, y: last.y, dx: 0, dy: 0 });
  kit.stepTweens(dt); confetti.step(dt); view.update(dt, now / 1000); renderer.render(scene, camera);
  document.getElementById('h').textContent = `${id} · me ${ctx.me} · turn ${H.g && H.g.turn} · ${H.hint || ''} · ${H.score || ''} · ${H.meter || ''} · ${H.text || ''} · ${renderer.info.render.calls} calls`;
}
renderer.setAnimationLoop((now) => { if (H.paused) return; const dt = Math.min(0.1, (now - t0) / 1000); t0 = now; frame(dt, now); });
window.__h = Object.assign(H, { rules, view, kit, THREE, renderer, scene, camera, table, rayAt, seats, players, as: (i) => { me = i; }, look: (a, e2, d) => { az = a; el = e2; if (d) dist = d; }, intent: (p, m) => rules.intent(p, m), pump: (s) => { for (let i = 0; i < s * 60; i++) rules.tick(1 / 60); }, frame, ready: true });
