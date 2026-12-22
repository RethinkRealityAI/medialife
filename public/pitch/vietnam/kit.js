// Small modelling kit: flat-coloured parts merged into one vertex-coloured mesh (one draw call per group).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const FONT = '"Be Vietnam Pro",system-ui,sans-serif';
export const flat = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, ...o });
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();

export class Kit {
  constructor() { this.geos = []; }
  add(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(m4.compose(p.set(...pos), q.setFromEuler(e.set(...rot)), s.set(...scl)));
    col.set(color); const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.geos.push(g); return this;
  }
  box(c, w, h, d, x = 0, y = 0, z = 0, rot) { return this.add(new THREE.BoxGeometry(w, h, d), c, [x, y, z], rot); }
  cyl(c, rt, rb, h, x = 0, y = 0, z = 0, rot, seg = 14) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), c, [x, y, z], rot); }
  ball(c, r, x = 0, y = 0, z = 0, scl = [1, 1, 1], detail = 1) { return this.add(new THREE.IcosahedronGeometry(r, detail), c, [x, y, z], [0, 0, 0], scl); }
  cone(c, r, h, x = 0, y = 0, z = 0, rot, seg = 4) { return this.add(new THREE.ConeGeometry(r, h, seg), c, [x, y, z], rot); }
  shape(c, shape, depth, x = 0, y = 0, z = 0, rot, bevel = 0) {
    return this.add(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 }), c, [x, y, z], rot);
  }
  mesh(mat) { const g = mergeGeometries(this.geos); this.geos = []; const m = new THREE.Mesh(g, mat || flat()); m.frustumCulled = false; return m; }
}
export function poly(pts) { const sh = new THREE.Shape(); pts.forEach(([x, y], i) => sh[i ? 'lineTo' : 'moveTo'](x, y)); sh.closePath(); return sh; }
export function roundRect(w, h, r) {
  const x = w / 2, y = h / 2, sh = new THREE.Shape(); sh.moveTo(-x + r, -y); sh.lineTo(x - r, -y); sh.absarc(x - r, -y + r, r, -Math.PI / 2, 0); sh.lineTo(x, y - r); sh.absarc(x - r, y - r, r, 0, Math.PI / 2);
  sh.lineTo(-x + r, y); sh.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); sh.lineTo(-x, -y + r); sh.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return sh;
}
export function star(r = 1, inner = 0.382) { const a = []; for (let i = 0; i < 10; i++) { const t = i / 10 * Math.PI * 2 + Math.PI / 2, k = i % 2 ? r * inner : r; a.push([Math.cos(t) * k, Math.sin(t) * k]); } return poly(a); }
// a flat picture drawn on a canvas -> plane (w wide)
export function decal(w, px, py, draw, opt = {}) {
  const c = document.createElement('canvas'); c.width = px; c.height = py; const g = c.getContext('2d'); draw(g, px, py);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * py / px), new THREE.MeshBasicMaterial({ map: t, transparent: !opt.solid, alphaTest: opt.solid ? 0.5 : 0.02, side: opt.side || THREE.FrontSide, toneMapped: false }));
  m.frustumCulled = false; m.userData.redraw = (fn) => { g.clearRect(0, 0, px, py); fn(g, px, py); t.needsUpdate = true; }; return m;
}
// the red flag with the gold star, as a waving cloth: hoist edge at x = 0, cloth runs to -x
export function flag(w, h, letters) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#da251d'; g.fillRect(0, 0, 384, 256); g.fillStyle = '#ffd21f'; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 29 : 76; g.lineTo(192 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.fill();
  if (letters) { g.fillStyle = '#fff'; g.font = `800 27px ${FONT}`; g.textAlign = 'center'; [...letters].forEach((l, i) => g.fillText(l, 40, 42 + i * 33)); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(w, h, 14, 5); geo.translate(-w / 2, 0, 0); const base = geo.attributes.position.array.slice();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8 })); m.frustumCulled = false;
  m.userData.wave = (time, k = 1) => {
    const a = geo.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) { const u = -base[i] / w; a[i + 2] = Math.sin(u * 7 - time * 7) * 0.075 * w * u * k; a[i + 1] = base[i + 1] + Math.sin(u * 5 - time * 5) * 0.02 * w * u - u * u * 0.03 * w; }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  };
  m.userData.wave(0); return m;
}
