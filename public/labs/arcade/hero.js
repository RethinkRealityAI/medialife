// The splash hero: the arcade table with the four games on it, turning slowly. Its own small renderer, thrown away the
// moment the camera (or the 3D view) starts.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { REDUCED, ease } from './kit.js';

/** createHero(canvas, slab (the table top mesh), minis [Group]) -> { stop() } */
export function createHero(canvas, slab, minis, { onReady, still } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: !!still });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30), spin = new THREE.Group();
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), 0.04); pm.dispose();
  scene.environment = env.texture; scene.environmentIntensity = 0.6;
  const sun = new THREE.DirectionalLight(0xffffff, 2.5); sun.position.set(1.2, 3, 1.4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.01; sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -1.2, right: 1.2, top: 1.3, bottom: -1.2, near: 0.5, far: 6 });
  const top = new THREE.Mesh(slab.geometry, slab.material); top.receiveShadow = true;
  scene.add(spin, sun, new THREE.HemisphereLight(0xffffff, 0x4a5058, 0.8)); spin.add(top);
  minis.forEach((m, i) => { const a = (i / minis.length) * Math.PI * 2 + Math.PI / 4; m.position.set(Math.sin(a) * 0.52, 0, Math.cos(a) * 0.52); m.rotation.y = a; m.scale.setScalar(1.28); spin.add(m); });
  let raf = 0, w = 0, h = 0, t0 = performance.now(), n = 0, dead = false;
  function draw(t) {
    const W = canvas.clientWidth, H = canvas.clientHeight; if (!W || !H) return;
    if (W !== w || H !== h) { w = W; h = H; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    const d = Math.max(3.75 / Math.min(1, camera.aspect), 3.9); camera.position.set(0, d * 0.5, d * 0.87); camera.lookAt(0, 0.12, 0);
    spin.rotation.y = 0.35 + t * (REDUCED ? 0.05 : 0.22);
    minis.forEach((m, i) => { const k = (t * 0.55 + i * 0.25) % 1; m.position.y = REDUCED || k > 0.22 ? 0 : Math.sin(ease.inOut(k / 0.22) * Math.PI) * 0.12; });   // one after the other, a little hop
    renderer.render(scene, camera); if (++n === 2 && onReady) onReady();
  }
  const loop = () => { if (dead) return; raf = requestAnimationFrame(loop); if (!document.hidden) draw((performance.now() - t0) / 1000); };
  loop();
  return { draw, stop() { if (dead) return; dead = true; cancelAnimationFrame(raf); minis.forEach((m) => m.removeFromParent()); env.dispose(); renderer.dispose(); renderer.forceContextLoss(); } };
}
