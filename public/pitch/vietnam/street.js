// Hanoi Train Street, modelled from the keychain's picture: yellow, red, teal and pink houses, striped awnings, lanterns,
// the Le Duan street sign, and the red and blue train. Street units: 2 wide (x -1..1), y up, street runs from z = 0 to -L.
import * as THREE from 'three';
import { Kit, flat, poly, decal, FONT } from './kit.js';

const TEAL = '#1596a6', TEALD = '#0e7484', RED = '#c9303a', REDD = '#a92430', YEL = '#f3b91b', PINK = '#ee8f8d', PINKL = '#f6b3a8', CREAM = '#f7ead2', BLUE = '#12689a', BLUED = '#0c4d76', SKY = '#58b4dd';
const IN = 0.46;                                 // house fronts face the track at x = +-IN

function shutters(k, g, sd, z, y, w, h, c, lit = true) {       // a window with shutters on a track-side wall
  const x = sd * (IN - 0.012);
  k.box(CREAM, 0.03, h + 0.05, w + 0.05, x, y, z); (lit ? g : k).box(SKY, 0.034, h, w, x, y, z); k.box(CREAM, 0.038, h, 0.012, x, y, z);
  k.box(c, 0.03, h + 0.03, w * 0.5, x - sd * 0.012, y, z - w * 0.78); k.box(c, 0.03, h + 0.03, w * 0.5, x - sd * 0.012, y, z + w * 0.78);
}
function awning(k, sd, z, y, len, a, b) {
  const n = 8; for (let i = 0; i < n; i++) k.box(i % 2 ? a : b, 0.17, 0.014, len / n, sd * (IN - 0.07), y, z - len / 2 + len / n * (i + 0.5), [0, 0, sd * 0.55]);
}
function balcony(k, sd, z, y, len, c, green) {
  k.box(c, 0.16, 0.025, len, sd * (IN - 0.075), y, z); k.box(c, 0.014, 0.018, len, sd * (IN - 0.15), y + 0.15, z);
  for (let i = 0; i <= 9; i++) k.box(c, 0.011, 0.15, 0.011, sd * (IN - 0.15), y + 0.08, z - len / 2 + len * i / 9);
  for (let i = 0; i < green; i++) {
    const zz = z - len * 0.42 + len * 0.84 * (i / Math.max(green - 1, 1)); k.ball('#2f9a55', 0.045, sd * (IN - 0.15), y + 0.03 - (i % 2) * 0.03, zz, [0.8, 1.2, 1]);
    k.ball(i % 2 ? '#f08a24' : '#f6c945', 0.02, sd * (IN - 0.18), y + 0.02, zz + 0.02, [1, 1, 1], 0);
  }
}
function house(k, g, sd, z0, len, h, wall, o) {
  const z = z0 - len / 2, W = 1 - IN;
  k.box(wall, W, h, len - 0.015, sd * (IN + W / 2), h / 2, z);
  k.box(o.trim || CREAM, W + 0.05, 0.04, len + 0.01, sd * (IN + W / 2 - 0.012), h, z);
  if (o.roof) k.box(o.roof, W + 0.16, 0.05, len + 0.05, sd * (IN + W / 2 - 0.05), h + 0.045, z, [0, 0, -sd * 0.08]);
  // door + ground floor
  k.box(o.door || TEAL, 0.03, 0.4, 0.13, sd * (IN - 0.008), 0.24, z - len * 0.22); k.box(o.door || TEAL, 0.03, 0.4, 0.13, sd * (IN - 0.008), 0.24, z - len * 0.22 + 0.145);
  if (len > 0.6) shutters(k, g, sd, z + len * 0.24, 0.3, 0.15, 0.22, o.shut || TEAL);
  for (const f of len > 0.6 ? [-0.24, 0.24] : [0]) shutters(k, g, sd, z + len * f, h * 0.7, 0.14, 0.22, o.shut || TEAL);
  // outer side and the two ends (seen when the street stands in your room)
  for (const f of [-0.25, 0.25]) for (const y of [0.32, h * 0.72]) { k.box(CREAM, 0.02, 0.24, 0.18, sd * 1.002, y, z + len * f); g.box(SKY, 0.024, 0.2, 0.14, sd * 1.002, y, z + len * f); k.box(o.shut || TEAL, 0.024, 0.2, 0.06, sd * 1.006, y, z + len * f - 0.11); k.box(o.shut || TEAL, 0.024, 0.2, 0.06, sd * 1.006, y, z + len * f + 0.11); }
  if (o.end) { k.box(CREAM, 0.24, 0.26, 0.02, sd * 0.74, h * 0.68, z0 - 0.006); g.box(SKY, 0.2, 0.22, 0.026, sd * 0.74, h * 0.68, z0 - 0.006); k.box(o.shut || TEAL, 0.08, 0.24, 0.03, sd * 0.74 - 0.15, h * 0.68, z0 - 0.004); k.box(o.shut || TEAL, 0.08, 0.24, 0.03, sd * 0.74 + 0.15, h * 0.68, z0 - 0.004); k.box(o.door || TEAL, 0.24, 0.42, 0.02, sd * 0.74, 0.25, z0 - 0.004); }
  if (o.awn) awning(k, sd, z + (len > 0.6 ? len * 0.1 : 0), 0.56, len * 0.72, ...o.awn);
  if (o.balc) balcony(k, sd, z, h * 0.53, len * 0.84, o.balc, o.green || 0);
}
const lanternAt = (g, k, x, y, z, c, r = 0.045) => { g.ball(c, r, x, y, z, [1, 0.86, 1], 2); k.cyl('#d9a321', r * 0.42, r * 0.42, 0.014, x, y + r * 0.86, z); k.cyl('#d9a321', r * 0.42, r * 0.42, 0.014, x, y - r * 0.86, z); k.cyl('#d9a321', 0.006, 0.012, 0.05, x, y - r * 1.4, z, undefined, 6); };

export function buildStreet(L, { base = true } = {}) {
  const root = new THREE.Group(), k = new Kit(), g = new Kit(), lan = new Kit();
  // ground: pavement, stones, sleepers, rails
  if (base) k.box('#7d3f33', 2.06, 0.06, L + 0.06, 0, -0.075, -L / 2);
  k.box('#e9c9a6', 2, 0.05, L, 0, -0.025, -L / 2); k.box('#f6e3c8', 0.13, 0.05, L, -0.4, 0.015, -L / 2); k.box('#f6e3c8', 0.13, 0.05, L, 0.4, 0.015, -L / 2);
  k.box('#8a5044', 0.66, 0.02, L, 0, 0.004, -L / 2);
  for (let i = 0, z = -0.06; z > -L + 0.05; i++, z -= 0.135) {
    k.box(i % 3 ? '#e98a4a' : '#f3b48a', 0.1, 0.02, 0.12, -0.275, 0.012, z); k.box(i % 3 === 1 ? '#f3b48a' : '#e98a4a', 0.1, 0.02, 0.12, 0.275, 0.012, z - 0.03);
    k.box('#4d2c2b', 0.4, 0.022, 0.05, 0, 0.022, z); k.box('#4d2c2b', 0.4, 0.022, 0.05, 0, 0.022, z - 0.0675);
  }
  for (const x of [-0.135, 0.135]) { k.box('#d5cdc9', 0.024, 0.03, L, x, 0.046, -L / 2); }
  // houses, left then right, front to back; repeats for a longer street
  const left = [[0.78, 1.16, YEL, { shut: TEAL, door: RED, awn: ['#fff7e6', YEL], roof: RED, end: 1 }], [0.74, 1.42, TEAL, { shut: '#8fe0e2', door: TEALD, balc: '#2ab7c4', green: 4, trim: TEALD }], [0.62, 1.08, PINK, { shut: RED, door: RED, roof: '#e8a13a' }]];
  const right = [[0.7, 1.22, RED, { shut: YEL, door: YEL, balc: REDD, green: 6, end: 1 }], [0.8, 1.04, PINKL, { shut: '#fff', door: TEAL, awn: ['#fff7e6', RED], roof: RED }], [0.64, 1.36, TEALD, { shut: YEL, door: RED, balc: '#2ab7c4', green: 3 }]];
  for (const [sd, list] of [[-1, left], [1, right]]) for (let z = 0, i = 0; z > -L + 0.2; i++) { const [len, h, wall, o] = list[i % 3], l = Math.min(len, L + z); house(k, g, sd, z, l, h, wall, { ...o, end: i === 0 }); z -= l; }
  // pink cladding lines
  for (let y = 0.08; y < 1; y += 0.07) k.box('#e58f86', 0.012, 0.012, 0.76, IN - 0.004, y, -1.1);
  // street life: flower pot, cafe table and stool, lamps
  k.cyl('#c8562e', 0.055, 0.04, 0.09, -0.4, 0.085, -0.16); for (const [x, y] of [[-0.42, 0.22], [-0.37, 0.24], [-0.4, 0.28]]) { k.cyl('#2f9a55', 0.006, 0.006, y - 0.12, x, (y + 0.12) / 2, -0.16); for (let i = 0; i < 5; i++) k.ball('#fff', 0.018, x + Math.cos(i * 1.257) * 0.022, y + Math.sin(i * 1.257) * 0.022, -0.155, [1, 1, 0.5], 0); k.ball(YEL, 0.012, x, y, -0.145, [1, 1, 1], 0); }
  k.box(YEL, 0.13, 0.015, 0.13, 0.4, 0.19, -0.9); for (const a of [-0.045, 0.045]) for (const b of [-0.045, 0.045]) k.box('#2b2b33', 0.01, 0.15, 0.01, 0.4 + a, 0.112, -0.9 + b);
  for (const z of [-0.74, -1.06]) { k.cyl(RED, 0.045, 0.05, 0.08, 0.4, 0.08, z); } k.cyl('#6b3a1e', 0.014, 0.011, 0.03, 0.38, 0.213, -0.92); k.cyl('#fff', 0.016, 0.012, 0.026, 0.43, 0.211, -0.88);
  // lantern strings over the track
  const cs = ['#f04a3a', '#ffc22e', '#ff7a2e', '#f04a3a', '#38b6a4'];
  for (let z = -0.42, j = 0; z > -L + 0.1; z -= 0.72, j++) for (let i = 0; i < 5; i++) { const u = (i + 0.5) / 5, x = -IN + u * IN * 2, y = 1.0 - Math.sin(u * Math.PI) * 0.07; lanternAt(lan, k, x, y - 0.03, z, cs[(i + j) % 5]); if (i < 4) { const u2 = (i + 1.5) / 5; k.box('#3b2a2a', 0.2, 0.006, 0.006, -IN + (u + u2) / 2 * IN * 2, y + 0.02, z); } }
  const body = k.mesh(), glowMat = flat({ emissive: '#ffb84a', emissiveIntensity: 0, roughness: 0.35 }), lanMat = flat({ emissive: '#ff8a3a', emissiveIntensity: 0.15, roughness: 0.6 });
  const glow = g.mesh(glowMat), lanterns = lan.mesh(lanMat);
  // the Le Duan sign, as on the print
  const sign = decal(0.42, 420, 215, (c, w, h) => { c.fillStyle = '#1467b8'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 7; c.strokeRect(9, 9, w - 18, h - 18); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `700 50px ${FONT}`; c.fillText('PHỐ', w / 2, 78); c.font = `800 74px ${FONT}`; c.fillText('LÊ DUẨN', w / 2, 160); }, { side: THREE.DoubleSide, solid: true });
  sign.position.set(0.72, 1.02, 0.03);
  root.add(body, glow, lanterns, sign);
  root.userData = { lights(kv) { glowMat.emissiveIntensity = kv * 0.95; lanMat.emissiveIntensity = 0.15 + kv * 0.85; }, tapMeshes: [body, glow, lanterns] };
  return root;
}

// the train: nose at z = 0 facing +z, cars behind it
export function buildTrain(cars = 2) {
  const root = new THREE.Group(), k = new Kit(), g = new Kit(), wh = [], Wd = 0.5, H0 = 0.12;
  const prof = (w, h, r) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - r); s.bezierCurveTo(w / 2, h - r * 0.25, w * 0.3, h, 0, h); s.bezierCurveTo(-w * 0.3, h, -w / 2, h - r * 0.25, -w / 2, h - r); s.closePath(); return s; };
  // locomotive
  const LL = 0.95; k.shape(BLUE, prof(Wd, 0.68, 0.24), LL - 0.04, 0, H0, -LL, undefined, 0.012);
  k.shape(RED, prof(Wd - 0.05, 0.56, 0.1), 0.035, 0, H0 + 0.0, -0.045, undefined, 0.008);
  k.box('#f3dcd2', Wd - 0.03, 0.085, 0.05, 0, H0 + 0.045, -0.018); k.box(BLUED, Wd + 0.02, 0.06, LL - 0.02, 0, H0 - 0.015, -LL / 2);
  const Zf = 0.006;                                // things on the red front
  for (const x of [-0.125, 0.125]) { k.shape('#fdf3ea', rr(0.165, 0.135, 0.028), 0.02, x, 0.545, Zf - 0.012); g.shape('#6cc0e6', rr(0.125, 0.096, 0.016), 0.02, x, 0.545, Zf - 0.006); }
  k.shape('#fdf3ea', rr(0.066, 0.062, 0.014), 0.02, 0, 0.592, Zf - 0.012); k.shape('#5aa9d2', rr(0.046, 0.042, 0.01), 0.02, 0, 0.592, Zf - 0.007);
  k.shape('#fdf3ea', poly([[-0.145, 0.445], [-0.128, 0.445], [0, 0.3], [0.128, 0.445], [0.145, 0.445], [0, 0.25]]), 0.012, 0, 0, Zf - 0.004);
  for (const x of [-1, 1]) for (const y of [0.4, 0.375]) k.box('#fdf3ea', 0.055, 0.012, 0.012, x * 0.2, y, Zf);
  for (const x of [-0.115, -0.065, 0.065, 0.115]) k.cyl('#1c2026', 0.017, 0.017, 0.03, x, H0 + 0.045, 0.014, [Math.PI / 2, 0, 0]);
  g.cyl('#ffd23c', 0.036, 0.036, 0.05, 0, 0.735, -0.012, [Math.PI / 2, 0, 0], 20); k.cyl('#fdf3ea', 0.046, 0.046, 0.03, 0, 0.735, -0.016, [Math.PI / 2, 0, 0], 20);
  // cowcatcher
  k.box(BLUE, 0.38, 0.03, 0.05, 0, H0 - 0.005, 0.03); for (let i = -4; i <= 4; i++) k.box('#1b7bb0', 0.026, 0.095, 0.02, i * 0.042, H0 - 0.052, 0.055, [-0.5, 0, 0]);
  const side = (z0, len, loco) => {
    for (const sd of [-1, 1]) {
      const x = sd * (Wd / 2 + 0.006); k.box(loco ? RED : '#c62f39', 0.014, loco ? 0.2 : 0.07, len - 0.06, x, loco ? 0.33 : 0.36, z0 - len / 2); k.box('#fdf3ea', 0.016, 0.02, len - 0.06, x, loco ? 0.24 : 0.31, z0 - len / 2);
      if (!loco) k.box('#fdf3ea', 0.014, 0.14, len - 0.06, x, 0.22, z0 - len / 2);
      const n = loco ? 3 : 5; for (let i = 0; i < n; i++) { const z = z0 - len * (i + 0.7) / (n + 0.4); k.box('#fdf3ea', 0.016, 0.145, 0.115, x, 0.53, z); g.box('#6cc0e6', 0.02, 0.115, 0.085, x, 0.53, z); }
    }
  };
  side(-0.02, LL - 0.04, true);
  for (let c = 0; c < cars; c++) {
    const z0 = -LL - 0.05 - c * 0.93; k.shape('#1b7bb0', prof(Wd - 0.02, 0.64, 0.2), 0.86, 0, H0, z0 - 0.87, undefined, 0.01); k.box('#2b2b33', 0.06, 0.05, 0.09, 0, 0.17, z0 + 0.03); side(z0 - 0.01, 0.86, false); k.box(BLUED, Wd, 0.05, 0.86, 0, H0 - 0.01, z0 - 0.435);
    k.box('#d7e7ee', 0.2, 0.03, 0.5, 0, 0.775, z0 - 0.43);
  }
  const mat = flat({ roughness: 0.75 }), gm = flat({ emissive: '#ffd98a', emissiveIntensity: 0.12, roughness: 0.25 });
  const body = k.mesh(mat), glow = g.mesh(gm);
  const wk = new Kit(); wk.cyl('#22313c', 0.062, 0.062, 0.035, 0, 0, 0, [0, 0, Math.PI / 2], 18); wk.cyl('#8fd0ea', 0.036, 0.036, 0.042, 0, 0, 0, [0, 0, Math.PI / 2], 12); wk.box('#22313c', 0.044, 0.1, 0.014); const wg = wk.mesh(mat);
  const zs = [-0.16, -0.3, -0.66, -0.8]; for (let c = 0; c < cars; c++) for (const z of [-0.14, -0.28, -0.58, -0.72]) zs.push(-LL - 0.05 - c * 0.93 + z);
  const inst = new THREE.InstancedMesh(wg.geometry, mat, zs.length * 2); inst.frustumCulled = false;
  const plate = decal(0.115, 230, 60, (c, w, h) => { c.fillStyle = '#17324a'; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, 26); c.fill(); c.fillStyle = '#fff'; c.font = `800 38px ${FONT}`; c.textAlign = 'center'; c.fillText('D19E', w / 2, 44); }, { solid: true }); plate.position.set(0, 0.452, Zf + 0.014);
  root.add(body, glow, inst, plate);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), ax = new THREE.Vector3(1, 0, 0), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  root.userData = {
    length: LL + cars * 0.93, mats: [mat, gm, plate.material], tapMeshes: [body, glow],
    roll(a) { q.setFromAxisAngle(ax, a); zs.forEach((z, i) => [-1, 1].forEach((s, j) => inst.setMatrixAt(i * 2 + j, m.compose(p.set(s * 0.2, 0.108, z), q, one)))); inst.instanceMatrix.needsUpdate = true; },
    head(v) { gm.emissiveIntensity = v; },
  };
  root.userData.roll(0); return root;
}
function rr(w, h, r) { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s; }

// the two postcard frames the train runs through in the room: the keychain's barrier posts, sky and HANOI VIETNAM band
export function buildGate(back) {
  const g = new THREE.Group(), k = new Kit();
  for (const sd of [-1, 1]) { for (let i = 0; i < 8; i++) k.cyl(i % 2 ? '#fff' : RED, 0.03, 0.03, 0.125, sd * 0.36, 0.06 + i * 0.125, 0, undefined, 12); k.box(PINKL, 0.12, 0.1, 0.1, sd * 0.36, 0.05, 0); }
  k.box(RED, 0.8, 0.13, 0.05, 0, 1.03, 0);
  const t = decal(0.72, 720, 110, (c, w, h) => { c.fillStyle = '#fff4dd'; c.font = `900 82px ${FONT}`; c.textAlign = 'center'; c.fillText('HÀ NỘI', w / 2, 85); }); t.position.set(0, 1.03, 0.027);
  const t2 = t.clone(); t2.rotation.y = Math.PI; t2.position.z = -0.027;
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.96), new THREE.MeshBasicMaterial({ color: '#58b4dd', side: THREE.DoubleSide, toneMapped: false })); sky.position.set(0, 0.49, -0.012);
  const cl = new Kit(); for (const [x, y, r] of [[-0.18, 0.78, 0.07], [-0.1, 0.8, 0.09], [-0.01, 0.77, 0.06], [0.2, 0.62, 0.05], [0.26, 0.64, 0.06]]) cl.add(new THREE.CircleGeometry(r, 18), '#d7eef8', [x, y, 0]);
  const clouds = cl.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false })); clouds.position.z = back ? -0.008 : 0.016; const c2 = clouds.clone(); c2.position.z = back ? -0.016 : 0.008;
  g.add(k.mesh(), t, t2, sky, clouds, c2); return g;
}
