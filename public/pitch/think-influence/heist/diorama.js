// The Brainrot Heist as a live diorama on a web page (the proposal hero): the same world as the AR game, on a
// flat-colour stage. Click a brainrot to steal it, click a raider to bonk him. Drag to turn the base.
import * as THREE from 'three';
import { createHeist, addLights, money, RARITY } from './world.js?v=2';

export function mountDiorama(host, ui = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 30);
  addLights(THREE, scene);
  const H = createHeist(THREE, { roundSecs: 45 });
  const stage = new THREE.Group(); scene.add(stage); stage.add(H.root);
  // a flat floor disc under it (no gradients)
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.25, 64), new THREE.MeshBasicMaterial({ color: ui.floor || 0x16171f }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.002; if (ui.floor !== null) stage.add(floor);
  H.warm(renderer, camera);
  H.state.auto = !!ui.auto; H.idle(true);

  let yaw = -0.32, tilt = 0.62, dist = 2.55, drag = null, moved = 0, userAt = 0;
  function place() {
    const t = new THREE.Vector3(0, 0.08, 0);
    camera.position.set(Math.sin(yaw) * Math.cos(tilt) * dist, Math.sin(tilt) * dist, Math.cos(yaw) * Math.cos(tilt) * dist).add(t);
    camera.lookAt(t);
  }
  function size() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    dist = w / h < 1 ? 3.9 : 2.7; camera.updateProjectionMatrix(); place();
  }
  new ResizeObserver(size).observe(host); size();

  const el = renderer.domElement; el.style.touchAction = 'pan-y'; el.style.cursor = 'grab';
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  el.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw }; moved = 0; });
  addEventListener('pointermove', (e) => {
    if (drag && e.pointerType === 'mouse') { const dx = e.clientX - drag.x; moved = Math.max(moved, Math.abs(dx)); yaw = drag.yaw - dx * 0.006; yaw = Math.max(-1.1, Math.min(1.1, yaw)); place(); userAt = performance.now(); }
    else if (!drag) { const r = el.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); if (Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1) { ray.setFromCamera(ndc, camera); const hov = hoverHit(); el.style.cursor = hov ? 'pointer' : 'grab'; } }
  });
  addEventListener('pointerup', (e) => {
    if (!drag) return; const was = drag; drag = null;
    if (moved > 6) return;
    const r = el.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera); if (H.tap(ray)) { userAt = performance.now(); H.state.auto = false; ui.onSteal && ui.onSteal(); }
    void was;
  });
  function hoverHit() { const list = H.state.walkers.filter((w) => w.state === 'walk').map((w) => w.hit); for (const r of H.state.raiders) list.push(r.hit); return ray.intersectObjects(list, false).length > 0; }

  // HUD hooks
  H.on((type, p) => {
    if (type === 'steal' && ui.onEvent) ui.onEvent('steal', p);
    if (ui.onEvent) ui.onEvent(type, p);
  });

  let last = 0, visible = true, raf = 0, hudAt = 0, dead = false, paused = !!ui.paused, dropT = -1;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf && !dead) raf = requestAnimationFrame(loop); }, { threshold: 0.01 }).observe(host);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function loop(now) {
    raf = 0; if (!visible || dead) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    if (paused) { raf = requestAnimationFrame(loop); return; }
    if (dropT >= 0) {                                  // the base drops in from above, squashes, settles
      dropT += dt; const k = Math.min(1, dropT / 0.45);
      stage.position.y = (1 - k * k) * 0.9;
      if (k >= 1 && !stage.userData.landed) { stage.userData.landed = true; stage.scale.set(1.08, 0.82, 1.08); H.poof(new THREE.Vector3(0, 0.04, 0.05), 0xffffff, 22, 0.9); ui.onLand && ui.onLand(); }
      if (stage.userData.landed) { stage.scale.lerp(new THREE.Vector3(1, 1, 1), 1 - Math.exp(-10 * dt)); if (dropT > 1.4) { dropT = -1; stage.scale.set(1, 1, 1); } }
    }
    if (!drag && !reduced && !H.state.running && now - userAt > 4000) { yaw += dt * 0.05 * Math.sign(Math.sin(now / 9000) || 1); yaw = Math.max(-0.9, Math.min(0.9, yaw)); place(); }
    H.update(dt); renderer.render(scene, camera);
    if (ui.onHud && now - hudAt > 120) { hudAt = now; ui.onHud({ cash: H.state.cash, perSec: H.state.perSec, count: H.state.stolen.length }); }
    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);
  return { H, renderer, camera, scene, money, RARITY, pause(v) { paused = v; last = 0; }, dropIn() { paused = false; last = 0; dropT = 0; stage.userData.landed = false; stage.position.y = 0.9; }, dispose() { dead = true; cancelAnimationFrame(raf); try { renderer.dispose(); renderer.forceContextLoss(); } catch (e) { /* gone */ } el.remove(); } };
}
