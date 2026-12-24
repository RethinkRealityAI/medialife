// Crowned skull: the king awakens. Colour runs in, the skull swells out of the skin, the crown lifts off, turns once in the air and
// drops onto his head (he squashes, gold dust flies), fire lights the sockets, he laughs embers, and his treasure spirals up round the arm.
// The skull, jaw, crown, side pieces, stones and coins are modelled in Blender: scripts/build-living-ink/blender/king.py
import * as THREE from 'three';
import { V, clamp, smooth, hex } from '../tattoo.js';

export const model = true;
// gold, gold2, gem, gem2 also paint the loose stones and coins; flame = four flat fire colours, edge to core
export const looks = {
  royal: { label: 'Royal', chip: ['#f2b21d', '#e0245e', '#6a22b8'],
    bone: '#f6e6c6', tooth: '#fffdf2', socket: '#2a0f45', glow: '#ff4a1f', gold: '#ffab1c', gold2: '#ffc33a', gem: '#e8174f', gem2: '#1fa8ff', velvet: '#7a22c8', dark: '#6a1fb4', drop: '#e0184c', MED: '#8a1546', fire: '#ff5a1f', flame: ['#e8260f', '#ff7a14', '#ffc62e', '#fff6cf'] },
  inferno: { label: 'Inferno', chip: ['#ff3d1f', '#ffb01f', '#4a1010'],
    bone: '#ffe0ae', tooth: '#fff4d8', socket: '#47060f', glow: '#ff7a12', gold: '#ff8a1c', gold2: '#ffb52e', gem: '#ff2320', gem2: '#fff1dc', velvet: '#b80f22', dark: '#94101f', drop: '#ff3d1f', MED: '#6e0d16', fire: '#ff7a1f', flame: ['#d81a0a', '#ff5a12', '#ffb01f', '#fff2b0'] },
  toxic: { label: 'Toxic', chip: ['#9be82a', '#17c9b0', '#3b1a78'],
    bone: '#dcfbd6', tooth: '#ffffff', socket: '#1b1050', glow: '#7dff2e', gold: '#17c9b0', gold2: '#a6f02e', gem: '#ff3fc0', gem2: '#ff9d2e', velvet: '#5a2ae0', dark: '#4423c4', drop: '#ff3fc0', MED: '#2c1a86', fire: '#8df52a', flame: ['#0fa36b', '#3fdc3c', '#b6ff2e', '#fbffd0'] },
};

// the crown's ring over the drawing (same numbers as in king.py): middle, half width, rise of the front, slant, depth, middle's height off the skin
const CX = 453, W = 316, B = 127, SL = 0.06, D = 165, ZC = -80, HX = 450, HY = 900;

export default function scene(k) {
  const { U, byName, surf, around } = k, TAU = Math.PI * 2, calm = k.calm ? 0.45 : 1;

  // ---------------------------------------------------------------- pieces
  /** Lays a modelled piece round the arm: its height leaves the skin at every point, so nothing stands off sideways. flat(x, y, mesh) may move where a point lies in the drawing. */
  const bare = [];                                      // smooth gold and stones carry no ink when open, but still do while they lie in the drawing
  function fit(P, { wrap = true, flat } = {}) {
    P.frame.updateMatrix(); const inv = P.frame.matrix.clone().invert(), v = V(0, 0, 0), n = V(0, 0, 0), t = V(0, 0, 0), up = V(0, 1, 0), m = new THREE.Matrix4();
    for (const o of P.body.children) { const fin = o.material.uniforms.uFin.value; if (!fin.w) bare.push([fin, P]); const g = o.geometry, p = g.attributes.position, f = g.attributes.aFlat, a = g.attributes.aArt, N = g.attributes.normal = g.attributes.normal.clone();
      for (let i = 0; i < p.count; i++) {
        const x = a.getX(i), y = a.getY(i);
        if (wrap) { const s = surf(x, y, p.getZ(i)); v.copy(s.p).applyMatrix4(inv); p.setXYZ(i, v.x, v.y, v.z); t.crossVectors(up, s.n).normalize(); m.makeBasis(t, up, s.n); n.fromBufferAttribute(N, i).applyMatrix4(m).transformDirection(inv); N.setXYZ(i, n.x, n.y, n.z); }
        const q = flat && flat(x, y, o, p.getZ(i) / U); if (q) { a.setXY(i, q[0], q[1]); v.copy(surf(q[0], q[1], 0.0004).p).applyMatrix4(inv); f.setXYZ(i, v.x, v.y, v.z); }
      } }
    return P;
  }
  const isPart = (o, n) => o.material.uniforms.uPart.value === n;
  const ringY = (x, h) => -(h + B * Math.sqrt(Math.max(0, 1 - ((x - CX) / W) ** 2)) + SL * (x - CX));

  // what moves him: sway, nod, the thump of the crown, laughter
  let laughAt = -9, laughLen = 1.7, nextLaugh = 0, hitAt = -9, hitBig = 1, hop = null, fuel = 0, power = 0, treasure = -1, nextGlint = 0;
  const laughing = () => { const a = k.now - laughAt; return a > 0 && a < laughLen ? smooth(0, 0.22, a) * smooth(laughLen, laughLen - 0.45, a) : 0; };
  const jawOpen = (t) => { const l = laughing(), a = k.now - laughAt; return Math.max(l * (0.5 + 0.5 * Math.abs(Math.cos(a * 8.2 * (k.calm ? 0.6 : 1)))), 0.07 + 0.05 * Math.sin(t * 1.9)); };
  const thump = () => { const a = k.now - hitAt; return a >= 0 && a < 1.1 ? Math.exp(-a * 5.5) * Math.cos(a * 17) * hitBig * calm : 0; };
  function head(g, o, t, kick = 0) {
    const l = laughing() * calm, a = k.now - laughAt, h = thump() * o;
    g.rotation.set((-0.03 - 0.07 * l + 0.012 * Math.sin(t * 1.3)) * o, (Math.sin(t * 0.7) * 0.055 + Math.sin(t * 0.31) * 0.03) * o, (Math.sin(t * 0.9) * 0.012 + Math.sin(a * 16.4) * 0.022 * l) * o);
    g.position.set(0, (-0.0028 * h + 0.0012 * l * Math.abs(Math.cos(a * 8.2))) * o, (0.0022 + 0.0008 * Math.sin(t * 1.3)) * o + 0.0018 * kick * o); g.scale.set(1 + 0.045 * h, 1 - 0.065 * h, 1 + 0.04 * h);
  }
  const mouth = fit(k.solid('M', [HX, HY], { parts: 'M', pose: (g, o, t) => { head(g, o, t); g.position.z += 8 * U * o; } }), { flat: (x, y) => [clamp(x, 232, 640), clamp(y, 1048, 1186)] });
  const jaw = fit(k.solid('J', [HX, HY], { parts: 'J', pose: (g, o, t) => { head(g, o, t); const j = jawOpen(t) * o; g.position.y -= 58 * U * j; g.rotation.x += 0.035 * j; } }), { flat: (x, y, o) => (isPart(o, 0) && y < 1040 ? [clamp(x, 172, 698), Math.max(y, x < 450 ? 1040 : 1040 - (x - 654) * 0.5)] : null) });
  const skull = fit(k.solid('S', [HX, HY], { parts: 'S', pose: (g, o, t, kick) => head(g, o, t, kick) }), { flat: (x, y, o) => (isPart(o, byName.BONE.id) ? [clamp(x, 146, 762), Math.max(y, ringY(x, -789) + 12)] : isPart(o, -1) ? [519, 1078] : null) });

  // the crown: a whole ring. The far half of it folds through the front half when it lies in the drawing.
  const ghost = { open: 0 };
  const fold = (x, y, o, z) => {
    let X = (x - CX) / W, Z = (z - ZC) / D; const h = -y - B * Z - SL * W * X, r = Math.min(1, Math.hypot(X, Z)); let a = Math.atan2(X, Z); if (Math.abs(a) > 1.27) a = (a - Math.sign(a) * Math.PI) * 1.27 / (Math.PI - 1.27); X = r * Math.sin(a); Z = r * Math.cos(a); return [CX + W * X, -(h + B * Z + SL * W * X)]; };
  const crown = fit(k.solid('C', [HX, HY], { parts: 'C', pose: crownPose }), { wrap: false, flat: fold });
  crown.body.matrixAutoUpdate = false; for (const p of k.parts) if (p.plate === crown) p.plate = ghost;      // its drawing stays on the skin, dimmed, instead of a black hole
  const band = fit(k.solid('BAND', [HX, HY], { pose: (g) => ride(band, g) }), { wrap: false, flat: fold }); band.body.matrixAutoUpdate = false;
  // six regular pieces stand in for the drawn front while it is turned away, and close the far side
  const sixths = Array.from({ length: 6 }, (_, i) => { const o = k.prop('SEG'); o.matrixAutoUpdate = false; o.visible = false; crown.inner.add(o); return { o, far: i > 1 && i < 5, m: new THREE.Matrix4().makeRotationY(-0.16 + i * Math.PI / 3).scale(V(1 / W / U, 1 / U, 1 / W / U)) }; });
  function ride(P, g) { g.position.copy(crown.inner.position); g.rotation.copy(crown.inner.rotation); g.scale.copy(crown.inner.scale); P.body.matrix.copy(crown.body.matrix); P.body.matrixWorldNeedsUpdate = true; }
  const ring = (m, w, b, sl, d, x, y, z) => m.set(w * U, 0, 0, x * U, sl * w * U, U, b * U, y * U, 0, 0, d * U, z * U, 0, 0, 0, 1), home = ring(new THREE.Matrix4(), W, B, SL, D, CX - HX, HY, ZC).invert(), turn = new THREE.Matrix4(), air = { up: 0, spin: 0, tip: 0 };
  /** where the crown is on its flight: a dip, up, one turn, a pause at the top, and down hard */
  function flight() {
    air.up = air.spin = air.tip = 0; if (!hop) return; const a = (k.now - hop.t0) / hop.secs; if (a >= 1) { hop = null; return; }
    air.up = a < 0.14 ? -0.07 * Math.sin(a / 0.14 * Math.PI) : a < 0.6 ? 1 - (1 - (a - 0.14) / 0.46) ** 3 : a < 0.8 ? 1 : 1 - ((a - 0.8) / 0.2) ** 2; air.spin = smooth(0.12, 0.84, a) * TAU * hop.turns; air.tip = Math.sin(clamp(a, 0, 1) * Math.PI * 3) * 0.07 * smooth(1, 0.8, a);
  }
  function crownPose(g, o, t, kick) {
    head(g, o, t); flight(); ghost.open = 0.16 * clamp(o * 3, 0, 1); const u = air.up * o, w = clamp(u * 1.5, 0, 1), b = thump(), H = hop ? hop.high : 0;
    ring(crown.body.matrix, W, B + (-70 - B) * w, SL * (1 - w), D + 62 * w, CX - HX, HY + H * u + (hop ? 0 : 5 * Math.max(0, -b) + 11 * laughing() * calm * Math.abs(Math.sin((k.now - laughAt) * 8.2))) * o, ZC + (ZC * -1 + 185) * w * Math.min(1, H / 120));
    crown.body.matrix.multiply(turn.makeRotationY(air.spin)); const away = Math.cos(air.spin) < 0.8, high = !!hop && u > 0.02;
    for (const s of sixths) { s.o.visible = high && (away || s.far); if (s.o.visible) { s.o.matrix.multiplyMatrices(crown.body.matrix, s.m); s.o.matrixWorldNeedsUpdate = true; } }
    if (away && high) crown.body.visible = false; crown.body.matrix.multiply(home); crown.body.matrixWorldNeedsUpdate = true; g.rotation.x *= 0.25; g.position.z += 0.0016 * o * laughing(); g.rotation.z += air.tip + kick * 0;
  }
  function jump(high, secs, turns) { if (k.calm) high *= 0.6; hop = { t0: k.now, secs, high, turns }; const big = secs > 1.2; k.later(secs, () => { if (!k.alive) return; hitAt = k.now; hitBig = big ? 1 : 0.6; dust(big ? 46 : 24); glint(); }); }

  // beside him
  const tail = (n, at, s) => fit(k.solid(n, at, { parts: [n], pose: (g, o, t) => { const f = Math.sin(t * 1.5 + s), b = thump(); g.rotation.set(0.05 * f * o, 0.09 * Math.sin(t * 1.1 + s * 2) * o, (0.045 * f + 0.02 * Math.sin(t * 2.7 + s) + 0.07 * b * Math.sign(s)) * o * calm); g.position.z = 0.0012 * o; } }));
  tail('SL', [250, 436], 1); tail('SR', [612, 390], -2);
  fit(k.solid('MED', [54, 800], { parts: ['MED'], pose: (g, o, t, kick) => { g.rotation.set(0, (0.1 * Math.sin(t * 0.9) + Math.sin(kick * 9) * 0.3 * kick) * o, 0.03 * Math.sin(t * 1.2) * o); g.position.z = 0.0012 * o; } }));
  for (const [n, at, s] of [['D1', [48, 1030], 0], ['D2', [158, 1142], 2]]) fit(k.solid(n, at, { parts: [n], pose: (g, o, t) => { const d = Math.max(0, Math.sin(t * 1.3 + s)); g.scale.set(1 - 0.05 * d * o, 1 + 0.07 * d * o, 1 + 0.05 * o * Math.sin(t * 2.2 + s)); g.rotation.z = 0.05 * Math.sin(t * 1.3 + s) * o; } }));
  fit(k.solid('FL', [826, 1010], { parts: ['FL'], pose: (g, o, t) => { g.scale.set(1 + 0.05 * Math.sin(t * 7) * o, 1 + (0.04 * Math.sin(t * 5.3) + 0.04 * Math.sin(t * 8.1)) * o, 1); g.rotation.z = 0.035 * Math.sin(t * 3.7) * o; } }));

  // ---------------------------------------------------------------- fire: two tongues in each socket, one down the throat
  const EYES = [[294, 876, 58, 150], [612, 868, 66, 158]], fires = [];
  EYES.forEach(([x, y, w, l], e) => { fires.push({ f: k.flame(w * U), x, y, l, e, s: e * 3 }, { f: k.flame(w * 0.5 * U), x: x + (e ? 34 : -34), y: y - 4, l: l * 0.62, e, s: e * 3 + 1.4 }); });
  const throat = k.flame(105 * U), from = V(0, 0, 0), dir = V(0, 0, 0), q = V(0, 0, 0);

  // ---------------------------------------------------------------- treasure: cut stones and coins on a chain round the arm, low in front, high behind
  const loot = Array.from({ length: 15 }, (_, i) => { const kind = ['RUBY', 'COIN', 'BLUE', 'COIN', 'COIN'][i % 5], o = k.prop(kind); o.visible = false; k.group.add(o); return { o, i, coin: kind === 'COIN', s: 0, size: (kind === 'COIN' ? 1.2 : 1.45) * (0.86 + (i * 7 % 5) * 0.08) }; });

  // ---------------------------------------------------------------- glints: flat four-pointed stars that always face you
  const starGeo = new THREE.BufferGeometry(); { const p = [0, 0, 0]; for (let i = 0; i <= 8; i++) { const a = i / 8 * TAU, r = i % 2 ? 0.17 : 1; p.push(Math.sin(a) * r, Math.cos(a) * r, 0); } starGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const ix = []; for (let i = 1; i <= 8; i++) ix.push(0, i + 1, i); starGeo.setIndex(ix); }
  const stars = Array.from({ length: 5 }, () => { const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uS: { value: 0 }, uA: { value: 0 } }, vertexShader: 'uniform float uS, uA; void main(){ vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.); float c = cos(uA), s = sin(uA); p.xy += mat2(c, s, -s, c) * position.xy * uS * length(modelMatrix[0].xyz); p.z += .006 * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'void main(){ gl_FragColor = vec4(1., .99, .93, 1.); }' }), o = new THREE.Mesh(starGeo, m); o.visible = false; o.renderOrder = 4; o.frustumCulled = false; k.group.add(o); return { o, m, t0: -9, d: 0.6, r: 0.006, at: null }; }); let si = 0;
  /** at(progress 0..1, out) says where it is */
  function star(at, r = 0.006, d = 0.6, wait = 0) { const s = stars[si++ % stars.length]; s.at = at; s.r = r; s.d = d; s.t0 = k.now + wait; }
  /** a point on the front of the crown, in the tattoo's space, wherever the crown is */
  function onCrown(x, y, lift, out) { const X = (x - CX) / W; out.set((x - HX) * U, (HY - y) * U, (ZC + D * Math.sqrt(Math.max(0, 1 - X * X)) + lift) * U).applyMatrix4(crown.body.matrix); crown.inner.updateMatrix(); return out.applyMatrix4(crown.inner.matrix).applyMatrix4(crown.frame.matrix); }
  function glint() { star((u, out) => { const x = 175 + 560 * u; onCrown(x, ringY(x, -770), 26, out); }, 0.0085, 1.1); star((u, out) => onCrown(382, 70, 26, out), 0.007, 0.5, 0.95); star((u, out) => onCrown(717, 322, 26, out), 0.0055, 0.5, 1.15); }
  function dust(n) { const c = [k.looks[k.look].gold, k.looks[k.look].gold2, '#fff6df']; for (let i = 0; i < n; i++) { const a = (i / n - 0.5) * Math.PI * 1.15, x = CX + W * Math.sin(a); onCrown(clamp(x, 140, 766), ringY(x, -789), 12, q); dir.set(Math.sin(a) * 0.075, 0.004 + Math.random() * 0.012, Math.cos(a) * 0.05).multiplyScalar(0.7 + Math.random() * 0.5); k.spark(q, dir, c[i % 3], 0.0009 + Math.random() * 0.0012, 0.7 + Math.random() * 0.6, -0.03); } }
  const laugh = (secs = 1.7) => { laughAt = k.now; laughLen = secs; nextLaugh = k.now + 8 + Math.random() * 3; k.emit('laugh'); };

  return {
    mid: [430, 480], hint: ['Tap a tooth, eye or gem', 'Tap the skull or crown'],
    begin() {
      const L = k.looks[k.look]; hop = null; laughAt = hitAt = -9; nextLaugh = nextGlint = 1e9; treasure = -1;
      k.spread(430, 860, 0, 1.3); for (const { f } of fires) f.colours(L.flame); throat.colours(L.flame);
      k.later(1.35, () => { for (const [P, s, w] of [[crown, 1.0, 0], [band, 1.0, 0], [skull, 1.1, 0.08], [jaw, 1.1, 0.2], [mouth, 0.7, 0.75]]) k.setOpen(P, 1, s, w); k.wave(); k.emit('wave'); k.burst(450, 700, 18, [L.gold2, '#fff6df']); });
      k.later(2.0, () => { for (const [n, w] of [['SL', 0], ['SR', 0.12], ['MED', 0.25], ['D1', 0.4], ['D2', 0.5], ['FL', 0.35]]) k.setOpen(byName[n].plate, 1, 0.9, w); });
      k.later(2.3, () => { jump(150, 1.75, 1); k.emit('mandala'); });
      k.later(4.4, () => { fuel = 1; k.emit('fire'); for (const [x, y] of EYES) k.burst(x, y, 14, [L.flame[1], L.flame[2]], 0.05); });
      k.later(5.0, () => laugh(2.1));
      k.later(5.9, () => { treasure = k.now; k.emit('bloom', 'E'); nextGlint = k.now + 3.2; });
    },
    settle() { fuel = 0; treasure = -1; hop = null; laughAt = hitAt = -9; k.setOpen(skull, 0, 0.42); k.setOpen(jaw, 0, 0.42); k.setOpen(mouth, 0, 0.3); for (const s of stars) s.t0 = -9; },
    poke(g, part) {
      if (g === 'C') {
        if (part?.kind === 'gem' || part?.kind === 'gem2') { const [x, y] = part.c; star((u, out) => onCrown(x, y, 34, out), 0.012, 0.7); star((u, out) => onCrown(x + 16, y - 20, 34, out), 0.006, 0.5, 0.18); onCrown(x, y, 30, q); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; k.spark(q, dir.set(Math.cos(a) * 0.045, Math.sin(a) * 0.045, 0.02), i % 2 ? k.colourOf(part) : '#ffffff', 0.0013, 0.7); } k.emit('bloom', 'C'); return; }
        if (!hop) { jump(78, 0.95, 1); k.emit('bloom', 'B'); } return;
      }
      if (g === 'X') { if (part?.plate) { part.plate.open = 0.45; k.setOpen(part.plate, 1, 0.9); part.plate.kick = 1; k.burst(part.c[0], part.c[1], 10, [k.colourOf(part), k.looks[k.look].gold2]); k.emit('bloom', 'D'); } return; }
      skull.kick = 1; laugh(1.9); if (part) k.burst(part.c[0], part.c[1], 10, [k.colourOf(part), k.looks[k.look].flame[2]]);
    },
    update(dt, time) {
      for (const [fin, P] of bare) fin.w = 1 - smooth(0.06, 0.4, P.open);
      const now = k.now, alive = k.alive, L = k.looks[k.look], fun = laughing();
      if (alive && now > nextLaugh) laugh(1.5); if (alive && now > nextGlint) { nextGlint = now + 5.5; glint(); }
      // fire
      power += ((fuel && alive ? 1 : 0) - power) * Math.min(1, dt * (fuel ? 5 : 11)); const roar = 1 + 0.75 * fun;
      for (const { f, x, y, l, e, s } of fires) { if (power > 0.03) { skull.inner.updateMatrix(); from.copy(skull.point(x, y, 26 * U)); dir.set((Math.sin(time * 2.1 + s) * 0.14 + (e ? 0.1 : -0.1)) * l * U, l * U * roar * (0.92 + 0.12 * Math.sin(time * 3.3 + s)), l * U * 0.62); } f.aim(from, dir, power); f.colours(L.flame); }
      const j = power * (0.55 + 0.45 * fun); if (j > 0.03) { from.copy(jaw.point(425, 1212, 30 * U)); dir.set(Math.sin(time * 1.7) * 14 * U, (84 + 60 * fun) * U, (10 + 50 * fun) * U); } throat.aim(from, dir, j); throat.colours(L.flame);
      if (power > 0.4) {
        let n = (k.calm ? 4 : 9) * dt * (1 + fun * 3); for (n = Math.floor(n + Math.random()); n > 0; n--) { const [x, y] = EYES[Math.random() * 2 | 0]; from.copy(skull.point(x + (Math.random() - 0.5) * 90, y - 40, 40 * U)); k.spark(from, dir.set((Math.random() - 0.5) * 0.016, 0.02 + Math.random() * 0.02, 0.012 + Math.random() * 0.014), L.flame[1 + (Math.random() * 3 | 0)], 0.0006 + Math.random() * 0.0009, 0.7 + Math.random() * 0.7, 0.05); }
        n = fun * jawOpen(time) * (k.calm ? 14 : 48) * dt; for (n = Math.floor(n + Math.random()); n > 0; n--) { from.copy(jaw.point(300 + Math.random() * 270, 1160, 40 * U)); k.spark(from, dir.set((Math.random() - 0.5) * 0.05, 0.004 + Math.random() * 0.02, 0.05 + Math.random() * 0.04), L.flame[1 + (Math.random() * 3 | 0)], 0.0008 + Math.random() * 0.0012, 0.8 + Math.random() * 0.8, 0.06); }
      }
      // treasure
      for (const r of loot) {
        const age = treasure >= 0 && alive ? now - treasure - r.i * 0.09 : -1; r.s += ((age > 0 ? 1 : 0) - r.s) * Math.min(1, dt * (age > 0 ? 6 : 10)); r.o.visible = r.s > 0.02; if (!r.o.visible) continue;
        const rise = 1 - (1 - clamp(age / 2.6, 0, 1)) ** 3, a = r.i / loot.length * TAU + time * 0.32 * calm - (1 - rise) * 9, y = 975 + 340 * Math.cos(a) * rise + (1 - rise) * 380 + 12 * Math.sin(time * 1.7 + r.i * 2);
        if (age > 0) around(y, a, 0.013 + 0.012 * Math.sin(rise * Math.PI) + 0.0015 * Math.sin(time * 1.3 + r.i), r.o.position);
        r.o.rotation.set(r.coin ? 0.25 : -1.1, a + time * (r.coin ? 1.9 : 0.5) + r.i, r.coin ? 0.15 : time * 0.9 + r.i); r.o.scale.setScalar(r.s * r.size);
      }
      for (const s of stars) { const u = (now - s.t0) / s.d; s.o.visible = u > 0 && u < 1 && alive; if (!s.o.visible) continue; s.at(u, s.o.position); s.m.uniforms.uS.value = s.r * Math.sin(u * Math.PI); s.m.uniforms.uA.value = u * 1.4; }
    },
  };
}
