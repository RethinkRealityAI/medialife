// The 3D map from the third keychain. Units: 1 = the mainland's north-south length. Built lying flat: x east, z south, y up.
// Outline: Natural Earth 10m (public domain), models/map.json from scripts/build-vietnam/build_map.py.
import * as THREE from 'three';
import { Kit, flat, poly, roundRect, decal, flag, FONT } from './kit.js';

export const PLATE = { w: 0.9, h: 1.18, x: 0.04, z: 0.035 };
const TOP = 0.05;                                 // land height
export const PLACES = [
  { id: 'hanoi', name: 'Hà Nội', at: [-0.03, 0.345], fact: 'The capital for more than a thousand years. The red pavilion is Khuê Văn Các, at the Temple of Literature.' },
  { id: 'halong', name: 'Vịnh Hạ Long', at: [0.13, 0.285], sea: true, fact: 'Limestone islands rising out of a green sea. A UNESCO World Heritage Site since 1994.' },
  { id: 'hue', name: 'Huế', at: [0.052, 0.085], fact: 'The old imperial city on the Perfume River. Its monuments joined the UNESCO list in 1993.' },
  { id: 'danang', name: 'Đà Nẵng', at: [0.215, 0.035], sea: true, fact: 'Beaches, mountains and the Golden Bridge, held up by two giant stone hands.' },
  { id: 'hoian', name: 'Hội An', at: [0.128, -0.085], fact: 'The lantern town. The whole Ancient Town has been on the UNESCO list since 1999.' },
  { id: 'saigon', name: 'Sài Gòn', at: [0.045, -0.335], fact: 'Ho Chi Minh City: skyscrapers, scooters and the clock tower of Bến Thành Market.' },
];
const MODELS = {
  hanoi(k) { for (const x of [-1, 1]) for (const z of [-1, 1]) k.box('#fbeee0', 0.012, 0.06, 0.012, x * 0.024, 0.03, z * 0.024); k.box('#c9303a', 0.066, 0.034, 0.066, 0, 0.076, 0); for (const r of [0, Math.PI / 2]) k.cyl('#ffd23c', 0.012, 0.012, 0.07, 0, 0.077, 0, [Math.PI / 2, 0, r], 14); k.cone('#a3392c', 0.062, 0.02, 0, 0.102, 0, [0, Math.PI / 4, 0]); k.box('#c9303a', 0.034, 0.014, 0.034, 0, 0.117, 0); k.cone('#a3392c', 0.042, 0.024, 0, 0.135, 0, [0, Math.PI / 4, 0]); },
  halong(k) { for (const [x, z, r, h] of [[-0.03, 0.01, 0.02, 0.075], [0.004, -0.024, 0.017, 0.055], [0.034, 0.004, 0.022, 0.09], [0.008, 0.03, 0.014, 0.04]]) { k.add(new THREE.CylinderGeometry(r * 0.62, r, h, 7), '#8d9a8c', [x, h / 2, z]); k.ball('#3d9a56', r * 0.8, x, h, z, [1, 0.6, 1]); } },
  hue(k) { k.box('#c98a5a', 0.11, 0.034, 0.045, 0, 0.017, 0); for (const x of [-0.034, 0, 0.034]) k.box('#5a2f22', 0.014, 0.022, 0.047, x, 0.011, 0); k.box('#c9303a', 0.074, 0.02, 0.03, 0, 0.044, 0); k.cone('#f3b91b', 0.056, 0.016, 0, 0.062, 0, [0, Math.PI / 4, 0]); k.box('#c9303a', 0.046, 0.014, 0.02, 0, 0.072, 0); k.cone('#f3b91b', 0.038, 0.018, 0, 0.088, 0, [0, Math.PI / 4, 0]); },
  danang(k) { k.add(new THREE.TorusGeometry(0.075, 0.0045, 6, 26, Math.PI * 0.72), '#f2b72c', [0, 0.012, 0], [0, 0, Math.PI * 0.14]); k.add(new THREE.TorusGeometry(0.075, 0.0025, 6, 26, Math.PI * 0.72), '#ffd86a', [0, 0.022, 0], [0, 0, Math.PI * 0.14]); for (const x of [-0.034, 0.034]) { k.cyl('#a9aaa2', 0.0085, 0.013, 0.05, x, 0.025, 0.004, undefined, 8); k.box('#b6b7ae', 0.022, 0.026, 0.012, x, 0.058, 0.008); for (let i = 0; i < 4; i++) k.box('#b6b7ae', 0.0045, 0.024, 0.0055, x - 0.0088 + i * 0.0058, 0.078, 0.002, [-0.5, 0, 0]); } },
  hoian(k, g) { k.box('#8a5a34', 0.1, 0.006, 0.05, 0, 0.003, 0); for (const x of [-0.044, 0.044]) k.cyl('#6b3a1e', 0.003, 0.003, 0.085, x, 0.0425, 0, undefined, 6); k.box('#6b3a1e', 0.094, 0.004, 0.004, 0, 0.083, 0); [['#f04a3a', -0.028], ['#ffc22e', 0], ['#38b6a4', 0.028]].forEach(([c, x], i) => g.ball(c, 0.0135, x, 0.064 - (i % 2) * 0.008, 0, [1, 1.15, 1], 2)); g.ball('#ff7a2e', 0.011, -0.014, 0.036, 0.004, [1, 1.2, 1], 2); g.ball('#e65a9a', 0.011, 0.016, 0.034, 0.004, [1, 1.2, 1], 2); },
  saigon(k) { k.add(new THREE.CylinderGeometry(0.008, 0.02, 0.15, 10), '#3aa0c8', [0.024, 0.075, -0.01]); k.cyl('#dfeaf0', 0.024, 0.024, 0.005, 0.034, 0.1, -0.01, undefined, 18); k.box('#2b7ea6', 0.022, 0.1, 0.022, -0.036, 0.05, -0.016); k.box('#8fc6dd', 0.018, 0.07, 0.018, -0.012, 0.035, -0.022); k.box('#f0cf8e', 0.07, 0.022, 0.026, -0.012, 0.011, 0.022); k.box('#f0cf8e', 0.02, 0.052, 0.02, -0.012, 0.026, 0.024); k.cone('#b3502e', 0.019, 0.016, -0.012, 0.06, 0.024, [0, Math.PI / 4, 0]); k.cyl('#fff', 0.007, 0.007, 0.004, -0.012, 0.042, 0.035, [Math.PI / 2, 0, 0], 16); },
};
export function buildMap(data) {
  const root = new THREE.Group(), k = new Kit(), g = new Kit(), Rx = [-Math.PI / 2, 0, 0];
  k.shape('#7d3f33', roundRect(PLATE.w + 0.03, PLATE.h + 0.03, 0.075), 0.022, PLATE.x, -0.03, PLATE.z, Rx);
  k.shape('#168fae', roundRect(PLATE.w, PLATE.h, 0.065), 0.02, PLATE.x, -0.012, PLATE.z, Rx);
  for (const p of data.foam2) k.shape('#3fb0c6', poly(p), 0.003, 0, 0.008, 0, Rx);
  for (const p of data.foam) k.shape('#f7ead2', poly(p), 0.008, 0, 0.008, 0, Rx);
  for (const p of data.land) k.shape('#5fbf6b', poly(p), TOP - 0.012, 0, 0.012, 0, Rx);
  // hills along the Truong Son range and the north, trees
  for (const [x, y, r] of [[-0.12, 0.38, 0.04], [-0.17, 0.34, 0.035], [-0.09, 0.43, 0.032], [-0.2, 0.4, 0.026], [0.03, 0.42, 0.028], [-0.05, 0.22, 0.022], [0.075, -0.03, 0.02], [0.085, -0.13, 0.03], [0.1, -0.18, 0.034], [0.13, -0.22, 0.028], [0.07, -0.2, 0.022]]) k.cone('#3f9f58', r, r * 1.5, x, TOP + r * 0.7, -y, [0, x * 20, 0], 6);
  for (let i = 0; i < 26; i++) { const a = [[-0.07, 0.3], [-0.15, 0.42], [0.0, 0.4], [0.11, -0.27], [0.09, -0.3], [-0.02, -0.39], [-0.05, -0.42], [0.15, -0.16]][i % 8]; const x = a[0] + Math.sin(i * 7.3) * 0.02, y = a[1] + Math.cos(i * 5.1) * 0.018; k.ball('#2f8a4a', 0.008, x, TOP + 0.007, -y, [1, 1.2, 1], 0); }
  // Hoang Sa and Truong Sa, as printed on the keychain
  for (const [cx, cy, n] of [[0.36, 0.045, 7], [0.37, -0.3, 8]]) for (let i = 0; i < n; i++) k.cyl('#f7ead2', 0.006 + (i % 3) * 0.002, 0.008 + (i % 3) * 0.002, 0.012, cx + Math.cos(i * 2.4) * 0.012 * Math.sqrt(i + 1), 0.012, -(cy + Math.sin(i * 2.4) * 0.012 * Math.sqrt(i + 1)), undefined, 7);
  root.add(k.mesh());
  const text = (t, w, x, y, c = '#0c4d5e', px = 512) => { const d = decal(w, px, 96, (cx, W, H) => { cx.fillStyle = c; cx.textAlign = 'center'; cx.font = `800 70px ${FONT}`; cx.fillText(t, W / 2, 74, W - 10); }); d.rotation.x = -Math.PI / 2; d.position.set(x, 0.0095, -y); root.add(d); return d; };
  text('HOÀNG SA', 0.17, 0.36, 0.1); text('TRƯỜNG SA', 0.19, 0.36, -0.235); text('VIỆT NAM', 0.4, 0.04, -0.575, '#fff4dd', 420);
  // landmarks: each its own group so it can pop up, bounce and be tapped
  const glowMat = flat({ emissive: '#ff8a3a', emissiveIntensity: 0.4 }), solid = flat(), spots = {};
  for (const P of PLACES) {
    const s = new THREE.Group(), a = new Kit(), b = new Kit(); MODELS[P.id](a, b); const m = a.mesh(solid); s.add(m); const taps = [m]; if (b.geos.length) { const l = b.mesh(glowMat); s.add(l); taps.push(l); }
    const y = P.sea ? 0.01 : TOP; s.position.set(P.at[0], y, -P.at[1]); s.scale.setScalar(1.12);
    const label = decal(0.2, 440, 110, () => {}, { side: THREE.DoubleSide }); label.userData.paint = (done) => label.userData.redraw((c, W, H) => { c.font = `800 48px ${FONT}`; const w = Math.min(W - 6, c.measureText(P.name).width + 92); c.fillStyle = done ? '#ffd21f' : '#da251d'; c.beginPath(); c.roundRect((W - w) / 2, 14, w, 78, 39); c.fill(); c.fillStyle = done ? '#1b1b1b' : '#fff'; c.textAlign = 'center'; c.fillText(P.name, W / 2 + 18, 70); c.font = '44px system-ui'; c.fillText(done ? '✓' : '★', W / 2 - w / 2 + 36, 69); });
    label.userData.paint(false); label.position.set(P.at[0], y + 0.185 + (P.id === 'hue' ? 0.0 : 0), -P.at[1]); label.renderOrder = 5;
    const hit = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 0.05; s.add(hit); taps.push(hit);
    taps.push(label); for (const t of taps) t.userData.place = P.id; root.add(s, label); spots[P.id] = { P, s, label, taps, bounce: -1, y };
  }
  // boats and the flag
  const boat = (fn, x, y) => { const b = new Kit(), gr = new THREE.Group(); fn(b); gr.add(b.mesh(solid)); gr.position.set(x, 0.012, -y); root.add(gr); return gr; };
  const junk = (b) => { b.box('#6b3a1e', 0.06, 0.012, 0.02, 0, 0.006, 0); b.box('#6b3a1e', 0.014, 0.012, 0.02, -0.026, 0.016, 0); for (const [x, h] of [[-0.014, 0.042], [0.012, 0.05]]) { b.cyl('#4a2814', 0.0014, 0.0014, h + 0.012, x, h / 2 + 0.012, 0, undefined, 5); b.shape('#c9303a', poly([[0, 0], [0.02, 0.004], [0.022, h * 0.72], [0.002, h]]), 0.0025, x - 0.009, 0.015, 0); } };
  const ship = (b) => { b.box('#fff', 0.07, 0.012, 0.02, 0, 0.007, 0); b.box('#c9303a', 0.07, 0.004, 0.021, 0, 0.002, 0); b.box('#fff', 0.046, 0.01, 0.016, -0.004, 0.018, 0); b.box('#dfeaf0', 0.03, 0.008, 0.014, -0.006, 0.027, 0); b.cyl('#c9303a', 0.004, 0.005, 0.014, -0.012, 0.037, 0, undefined, 8); };
  const boats = [boat(junk, 0.26, 0.33), boat(junk, 0.31, 0.22), boat(ship, 0.33, -0.1)]; boats[1].scale.setScalar(0.75);
  const fl = flag(0.13, 0.087); const pole = new Kit().cyl('#b98a4a', 0.003, 0.004, 0.24, 0, 0.12, 0, undefined, 8).ball('#ffd21f', 0.007, 0, 0.243, 0).mesh(solid); const fg = new THREE.Group(); fl.position.y = 0.19; fg.add(pole, fl); fg.position.set(0.42, 0.0, 0.52); root.add(fg);
  root.userData = { spots, boats, tick(t) { boats.forEach((b, i) => { b.position.y = 0.012 + Math.sin(t * 1.6 + i * 2) * 0.0018; b.rotation.z = Math.sin(t * 1.3 + i) * 0.05; b.position.x += Math.cos(t * 0.25 + i) * 0.00006; }); fl.userData.wave(t, 0.8); } };
  return root;
}
