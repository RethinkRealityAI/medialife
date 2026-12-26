// The visitors: butterflies that circle the arm and a hummingbird that goes from stop to stop.
import * as THREE from 'three';
import { V, smooth, hex, paintGeo } from '../tattoo.js';

const INK = hex('#1c2628');
function wingGeo(pts, col, edgeCol, k = 0.84) {
  const mkS = (q) => { const s = new THREE.Shape(); s.moveTo(q[0][0], q[0][1]); s.splineThru(q.slice(1).map((p) => new THREE.Vector2(p[0], p[1]))); return s; };
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  return [paintGeo(new THREE.ShapeGeometry(mkS(pts), 8), edgeCol), paintGeo(new THREE.ShapeGeometry(mkS(pts.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k])), 8), col)];
}

/** ys: the height (metres, 0 = middle of the art) each butterfly keeps to */
export function makeButterflies(k, ys, scale = 1) {
  const { group, mat, toon } = k, butterflies = [];
    function butterfly(size, seed) {
    const g = new THREE.Group(), m = toon(), wings = []; m.userData.k = seed % 3; g.visible = false; group.add(g);
    const up = [[0, 0], [0.12, 0.45], [0.55, 0.86], [0.98, 0.8], [0.92, 0.38], [0.5, 0.06], [0, 0]], low = [[0, 0], [0.45, 0.02], [0.72, -0.25], [0.6, -0.62], [0.3, -0.6], [0.08, -0.2], [0, 0]];
    for (const side of [1, -1]) { const w = new THREE.Group(); w.scale.set(side * size, size, size); for (const s of [up, low]) { const [e, c] = wingGeo(s, [1, 1, 1], INK); w.add(new THREE.Mesh(e, mat)); for (const z of [0.012, -0.012]) { const i = new THREE.Mesh(c, m); i.position.z = z; w.add(i); } }
      for (const z of [0.022, -0.022]) for (const [x, y, r] of [[0.72, 0.64, 0.07], [0.44, -0.36, 0.06]]) { const d = new THREE.Mesh(paintGeo(new THREE.CircleGeometry(r, 12), hex('#fff6df')), mat); d.position.set(x, y, z); w.add(d); }
      g.add(w); wings.push([w, side]); }
    const body = new THREE.Mesh(paintGeo(new THREE.CapsuleGeometry(0.06 * size, 0.55 * size, 4, 8), INK), mat); g.add(body);
    butterflies.push({ g, wings, m, seed, s: 0 }); return g;
  }
  ys.forEach((y, i) => butterfly([0.0125, 0.0095, 0.011, 0.0088][i % 4] * scale, i + 1));
  return {
    fly() { butterflies.forEach((b, i) => { b.t0 = k.now + i * 0.35; b.on = true; }); }, leave() { for (const b of butterflies) b.on = false; },
    update(dt, time) {
      const now = k.now, tmpV = V(0, 0, 0), tmpA = V(0, 0, 0), tmpM = new THREE.Matrix4();
      butterflies.forEach((b, i) => {
        b.s += ((b.on && now >= b.t0 ? 1 : 0) - b.s) * Math.min(1, dt * 3); b.g.visible = b.s > 0.02; if (!b.g.visible) return;
        const t = time * (0.42 + 0.06 * i) * (i % 2 ? -1 : 1) + i * 1.9, y = ys[i];
        const pos = (q, out) => out.set(Math.sin(q) * (0.056 + 0.008 * Math.sin(q * 2.3 + i)), y + 0.022 * Math.sin(q * 1.7 + i * 2) + 0.003 * Math.sin(q * 11), Math.cos(q) * 0.055 - 0.008);
        pos(t, b.g.position); pos(t + (i % 2 ? -0.08 : 0.08), tmpV);
        const dir = tmpV.sub(b.g.position).normalize(), out = tmpA.set(b.g.position.x, 0, b.g.position.z + 0.01).normalize(), right = dir.clone().cross(out).normalize();
        tmpM.makeBasis(right, dir, right.clone().cross(dir)); b.g.quaternion.setFromRotationMatrix(tmpM); b.g.scale.setScalar(b.s);
        const flap = Math.sin(time * 15 + i * 2) * 0.75 + 0.3; for (const [w, side] of b.wings) w.rotation.y = -side * flap;
        const c = k.looks[k.look].chip[i % 2 ? 1 : 0]; b.m.uniforms.uTint.value.setRGB(...hex(c));
      });
    },
  };
}

/** stops: [art x, art y, side x, side y] places to hover at, looking at that point */
export function makeBird(k, stops) {
  const { group, mat, surf, calm } = k; let birdOn = -1;
  const bird = new THREE.Group(); bird.visible = false; group.add(bird); const birdWings = [], birdTail = new THREE.Group(); let birdS = 0;
  {  // hummingbird: beak along +x, 1 unit = the body length
    const teal = hex('#0f9f8f'), deep = hex('#0b5f73'), pink = hex('#f0286f'), cream = hex('#fff1d6');
    const prof = [[0, -0.5], [0.05, -0.46], [0.12, -0.3], [0.17, -0.08], [0.17, 0.1], [0.135, 0.25], [0.105, 0.33], [0.125, 0.42], [0.12, 0.5], [0.075, 0.575], [0.02, 0.6], [0, 0.6]].map((p) => new THREE.Vector2(...p));
    const body = new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(40).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), 26); body.rotateZ(-Math.PI / 2); paintGeo(body, teal);
    { const p = body.attributes.position, c = body.attributes.color; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const belly = y < -0.03 + 0.02 * Math.sin(x * 40); c.setXYZ(i, ...(x > 0.24 && x < 0.47 && y < 0.02 ? pink : belly && x < 0.26 ? cream : x < -0.3 ? deep : teal)); }
      for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + 0.16 * smooth(-0.1, 0.6, x) - 0.1 * smooth(0.1, -0.5, x)); } body.computeVertexNormals(); }
    bird.add(new THREE.Mesh(body, mat));
    const beak = new THREE.Mesh(paintGeo(new THREE.ConeGeometry(0.022, 0.52, 8).rotateZ(-Math.PI / 2), INK), mat); beak.position.set(0.82, 0.15, 0); bird.add(beak);
    for (const z of [0.1, -0.1]) { const e = new THREE.Mesh(paintGeo(new THREE.SphereGeometry(0.026, 10, 8), INK), mat); e.position.set(0.47, 0.2, z); bird.add(e); const h = new THREE.Mesh(paintGeo(new THREE.SphereGeometry(0.009, 6, 6), [1.4, 1.4, 1.4]), mat); h.position.set(0.482, 0.212, z * 1.22); bird.add(h); }
    const feather = (l, w) => [[0, 0], [l * 0.3, w * 0.75], [l * 0.8, w * 0.7], [l, 0], [l * 0.8, -w * 0.25], [l * 0.3, -w * 0.3], [0, 0]];
    birdTail.position.set(-0.44, -0.08, 0); bird.add(birdTail);
    for (let i = -2; i <= 2; i++) { const [e, c] = wingGeo(feather(0.42 - Math.abs(i) * 0.05, 0.1), i % 2 ? pink : deep, INK, 0.8), f = new THREE.Group(); f.add(new THREE.Mesh(e, mat)); for (const z of [0.004, -0.004]) { const q = new THREE.Mesh(c, mat); q.position.z = z; f.add(q); } f.rotation.set(Math.PI / 2, 0, 0); const h = new THREE.Group(); h.add(f); h.rotation.set(0, Math.PI + i * 0.2, -0.18); birdTail.add(h); }
    for (const side of [1, -1]) {
      const w = new THREE.Group(); w.position.set(0.12, 0.13, side * 0.1); bird.add(w);
      for (let i = 0; i < 6; i++) { const [e, c] = wingGeo(feather(0.78 - i * 0.085, 0.13), i % 2 ? hex('#17b7a4') : hex('#0c7f86'), INK, 0.86), f = new THREE.Group(); f.add(new THREE.Mesh(e, mat)); for (const z of [0.004, -0.004]) { const q = new THREE.Mesh(c, mat); q.position.z = z; f.add(q); } f.rotation.x = Math.PI / 2; f.position.y = i * 0.003; const h = new THREE.Group(); h.add(f); h.rotation.y = side * (-Math.PI / 2 - 0.15 - i * 0.2); w.add(h); }
      birdWings.push([w, side]);
    }
    bird.scale.setScalar(0.001);
  }
  // ---------------------------------------------------------------- flight
  const STOPS = stops.map(([x, y, sx, sy]) => { const s = surf(x, y); return { look: s.p.clone().addScaledVector(s.n, 0.012), at: s.p.clone().addScaledVector(s.n, 0.03).add(V(sx * 0.036, sy * 0.036, 0)) }; });
  const HOVER = 2.4, FLY = 1.9, tmpV = V(0, 0, 0), tmpA = V(0, 0, 0), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), birdQ = new THREE.Quaternion(), birdP = V(0, 0, 0.05);
  function birdAt(t, out) {
    const c = HOVER + FLY, i = Math.floor(t / c), k = t - i * c, a = STOPS[i % STOPS.length], b = STOPS[(i + 1) % STOPS.length];
    if (k < HOVER) { out.copy(a.at); const sip = Math.max(0, Math.sin(k / HOVER * Math.PI * 2 - 0.6)); out.lerp(a.look, sip * 0.18); out.y += Math.sin(t * 3) * 0.0012; return a.look; }
    const u = smooth(0, 1, (k - HOVER) / FLY); out.lerpVectors(a.at, b.at, u);
    if (i % 2) { const f = Math.sin(u * Math.PI); out.z += f * 0.03; out.x += Math.sin(u * Math.PI * 2) * 0.02; }     // across the front...
    else { const s0 = Math.sign(a.at.x || 1), ang = u * Math.PI * 2, R = 0.062; const e = smooth(0, 0.18, u) * smooth(1, 0.82, u); const cx = Math.sin(ang) * R * s0, cz = Math.cos(ang) * R - 0.012; out.x += (cx - out.x) * e; out.z += (cz - out.z) * e; }   // ...or right round the arm
    return null;
  }
  return {
    fly() { birdOn = k.now; }, leave() { birdOn = -1; },
    update(dt, time) {
      const now = k.now, alive = k.alive;
      const bOn = birdOn >= 0 && alive; birdS += ((bOn ? 1 : 0) - birdS) * Math.min(1, dt * 3.5); bird.visible = birdS > 0.02;
      if (bird.visible) {
        if (bOn) {
          const t = now - birdOn, face = birdAt(t, tmpA); const vel = tmpV.copy(tmpA).sub(birdP); birdP.lerp(tmpA, Math.min(1, dt * 9 + (t < 0.1 ? 1 : 0)));
          const f = face ? V(0, 0, 0).copy(face).sub(birdP).normalize() : vel.lengthSq() > 1e-9 ? vel.clone().normalize() : V(1, 0, 0);
          const up = V(0, 1, 0).addScaledVector(V(0, 0, 1), 0.35).normalize(), z = f.clone().cross(up).normalize(), y = z.clone().cross(f);
          tmpM.makeBasis(f, y, z); tmpQ.setFromRotationMatrix(tmpM); birdQ.slerp(tmpQ, Math.min(1, dt * 7));
        }
        bird.position.copy(birdP); bird.quaternion.copy(birdQ); bird.scale.setScalar(0.03 * birdS);
        for (const [w, side] of birdWings) w.rotation.x = -side * (Math.sin(time * (calm ? 22 : 46)) * 0.85 + 0.25);
        birdTail.rotation.z = Math.sin(time * 2.6) * 0.12;
      }
    },
  };
}
