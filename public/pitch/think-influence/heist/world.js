// Brainrot Heist: the game world, shared by the AR page (heist/index.html, on the floor) and the proposal page hero
// (a live diorama you can click). Pure three.js, no camera or XR code here.
//
// Layout, in base units (1 = the base's width; the AR page scales the root to real metres):
//   the base    a stone platform with 8 pedestals, a laser gate at the front and a "YOUR BASE" sign at the back
//   the carpet  a red carpet in front of it: brainrots walk along it from left to right
//   the heist   tap a brainrot to steal it: it jumps into your base and earns $/s. A rival raider runs in now and
//               then to take your best one: tap him first. A Secret brainrot walks out near the end.
//
// The characters are ORIGINAL demo characters in the blocky "brainrot" spirit, built from boxes here (no studio art,
// no image-to-3D). In a real campaign the studio's own models replace makeCharacter().
export const RARITY = {
  common: { label: 'Common', col: '#c9ced6' },
  rare: { label: 'Rare', col: '#3aa0ff' },
  epic: { label: 'Epic', col: '#b65cff' },
  legendary: { label: 'Legendary', col: '#ffc83d' },
  mythic: { label: 'Mythic', col: '#ff3b3b' },
  secret: { label: 'Secret', col: '#ffffff' },
};
export const CAST = [
  { id: 'bananito', name: 'Bananito Bandito', rarity: 'common', inc: 8, speed: 0.15 },
  { id: 'toastino', name: 'Toastino Turbino', rarity: 'common', inc: 12, speed: 0.17 },
  { id: 'cactuso', name: 'Cactuso Discoteco', rarity: 'rare', inc: 45, speed: 0.15 },
  { id: 'gelatino', name: 'Gelatino Gigante', rarity: 'epic', inc: 160, speed: 0.17 },
  { id: 'pizzarello', name: 'Pizzarello Razzo', rarity: 'legendary', inc: 650, speed: 0.22 },
  { id: 'fridgerini', name: 'Fridgerini Frostini', rarity: 'mythic', inc: 2400, speed: 0.24 },
  { id: 'oro', name: 'Il Bandito d\'Oro', rarity: 'secret', inc: 12000, speed: 0.2 },
];
export const money = (v) => (v >= 1e6 ? '$' + (v / 1e6).toFixed(v >= 1e7 ? 0 : 1) + 'M' : v >= 1e3 ? '$' + (v / 1e3).toFixed(v >= 1e4 ? 0 : 1) + 'K' : '$' + Math.round(v));

export function createHeist(THREE, opts = {}) {
  const ROUND = opts.roundSecs || 45;
  const CH = 0.15;                                   // character height, base units
  const root = new THREE.Group(); root.name = 'heist';
  const listeners = [];
  const emit = (type, p) => listeners.forEach((f) => { try { f(type, p || {}); } catch (e) { /* listener */ } });

  // ------------------------------------------------------------ materials and blocks
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const mats = new Map();
  const mat = (hex, o = {}) => {
    const k = hex + JSON.stringify(o);
    if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: o.metal ? 0.35 : 0.62, metalness: o.metal ? 0.3 : 0.05, emissive: o.glow ? hex : 0x000000, emissiveIntensity: o.glow ? (o.glow === true ? 0.9 : o.glow) : 0, flatShading: true }));
    return mats.get(k);
  };
  const box = (g, w, h, d, col, x, y, z, o) => { const m = new THREE.Mesh(BOX, mat(col, o)); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = false; g.add(m); return m; };
  const eyes = (g, y, z, gap = 0.17, s = 0.16, look = 0) => {
    for (const sx of [-1, 1]) {
      box(g, s, s, 0.04, 0xffffff, sx * gap, y, z);
      box(g, s * 0.5, s * 0.55, 0.05, 0x111111, sx * gap + look * s * 0.2, y - s * 0.1, z + 0.006);
    }
  };
  const legs = (g, col, h = 0.22, gap = 0.12, y = 0) => {
    const L = []; for (const sx of [-1, 1]) { const p = new THREE.Group(); p.position.set(sx * gap, y + h, 0); box(p, 0.1, h, 0.1, col, 0, -h / 2, 0); box(p, 0.14, 0.06, 0.18, 0x222222, 0, -h + 0.03, 0.03); g.add(p); L.push(p); }
    return L;
  };

  // ------------------------------------------------------------ the cast (original demo characters, 1 unit tall)
  function makeCharacter(id) {
    const g = new THREE.Group(); const body = new THREE.Group(); g.add(body); let L = [];
    if (id === 'bananito' || id === 'oro') {
      const gold = id === 'oro', y0 = gold ? 0xffc21a : 0xffd93b, y1 = gold ? 0xe8a400 : 0xf2c522, o = gold ? { metal: true } : undefined;
      L = legs(g, gold ? 0x7a5a00 : 0x3b2b1a, 0.2);
      box(body, 0.42, 0.3, 0.32, y1, 0.02, 0.36, 0, o);
      box(body, 0.44, 0.3, 0.34, y0, 0, 0.62, 0, o);
      box(body, 0.38, 0.22, 0.3, y1, -0.06, 0.86, 0, o);
      box(body, 0.1, 0.1, 0.1, 0x5a3b12, -0.12, 1.0, 0);
      box(body, 0.48, 0.1, 0.36, 0x111111, 0, 0.66, 0.002);          // the bandit mask
      eyes(body, 0.66, 0.18, 0.12, 0.12);
      box(body, 0.5, 0.06, 0.38, 0xd42a2a, 0, 0.46, 0);               // neckerchief
      if (gold) { const c = new THREE.Group(); c.position.set(-0.06, 1.0, 0); body.add(c); box(c, 0.34, 0.08, 0.26, 0xffd700, 0, 0, 0, { metal: true }); for (const x of [-0.12, 0, 0.12]) box(c, 0.07, 0.12, 0.07, 0xffd700, x, 0.09, 0.08, { metal: true }); box(c, 0.06, 0.06, 0.03, 0xff2d55, 0, 0.02, 0.14, { glow: 0.6 }); }
    } else if (id === 'toastino') {
      box(body, 0.66, 0.74, 0.18, 0x8a4b1c, 0, 0.56, -0.01);
      box(body, 0.56, 0.64, 0.2, 0xf0c27a, 0, 0.56, 0.0);
      box(body, 0.62, 0.12, 0.2, 0x8a4b1c, 0, 0.96, 0);
      box(body, 0.46, 0.1, 0.04, 0x101010, 0, 0.66, 0.11);            // shades
      box(body, 0.04, 0.03, 0.03, 0x101010, 0, 0.66, 0.12);
      box(body, 0.16, 0.04, 0.03, 0xb5651d, 0, 0.42, 0.11);
      for (const [x, z] of [[-0.24, 0.12], [0.24, 0.12], [-0.24, -0.12], [0.24, -0.12]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 10), mat(0x1b1b1b)); w.rotation.z = Math.PI / 2; w.position.set(x, 0.1, z); g.add(w); }
      box(g, 0.5, 0.06, 0.3, 0xd42a2a, 0, 0.2, 0);
    } else if (id === 'cactuso') {
      L = legs(g, 0x2f6b2a, 0.16);
      box(body, 0.36, 0.78, 0.34, 0x3fa34d, 0, 0.56, 0);
      box(body, 0.16, 0.12, 0.14, 0x3fa34d, -0.26, 0.6, 0); box(body, 0.12, 0.26, 0.12, 0x3fa34d, -0.34, 0.74, 0);
      box(body, 0.16, 0.12, 0.14, 0x3fa34d, 0.26, 0.48, 0); box(body, 0.12, 0.22, 0.12, 0x3fa34d, 0.34, 0.6, 0);
      for (const [x, y] of [[-0.1, 0.3], [0.12, 0.42], [-0.08, 0.84]]) box(body, 0.03, 0.03, 0.06, 0xf4f1d0, x, y, 0.19);
      eyes(body, 0.74, 0.18, 0.09, 0.11);
      const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), mat(0xd9dde6, { metal: true })); ball.position.set(0, 1.07, 0); body.add(ball);
      box(body, 0.02, 0.1, 0.02, 0xaaaaaa, 0, 0.94, 0);
    } else if (id === 'gelatino') {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 4), mat(0xc98a43)); cone.rotation.set(Math.PI, Math.PI / 4, 0); cone.position.y = 0.32; body.add(cone);
      box(body, 0.46, 0.3, 0.44, 0xffa6c9, 0, 0.66, 0);
      box(body, 0.38, 0.24, 0.36, 0x9ff0d1, 0.02, 0.9, 0);
      box(body, 0.08, 0.08, 0.08, 0xd42a2a, 0.04, 1.06, 0);
      for (const [x, y, c] of [[-0.14, 0.78, 0x6a3cff], [0.16, 0.62, 0xffe14a], [0.05, 0.94, 0xff5a5a]]) box(body, 0.05, 0.05, 0.05, c, x, y, 0.23);
      eyes(body, 0.66, 0.23, 0.11, 0.12);
      for (const sx of [-1, 1]) { const p = new THREE.Group(); p.position.set(sx * 0.07, 0.12, 0); box(p, 0.06, 0.14, 0.06, 0x7a4a1c, 0, -0.06, 0); box(p, 0.1, 0.05, 0.14, 0x222222, 0, -0.12, 0.02); g.add(p); L.push(p); }
    } else if (id === 'pizzarello') {
      const sh = new THREE.Shape(); sh.moveTo(-0.34, 0.92); sh.lineTo(0.34, 0.92); sh.lineTo(0, 0.2); sh.lineTo(-0.34, 0.92);
      const tri = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false }), mat(0xffc04a)); tri.position.z = -0.06; body.add(tri);
      box(body, 0.74, 0.12, 0.16, 0xc9772e, 0, 0.94, 0);
      for (const [x, y] of [[-0.14, 0.76], [0.13, 0.8], [0.0, 0.52], [0.08, 0.64]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 10), mat(0xc22f2f)); p.rotation.x = Math.PI / 2; p.position.set(x, y, 0.07); body.add(p); }
      eyes(body, 0.8, 0.08, 0.11, 0.1);
      for (const sx of [-1, 1]) { const p = new THREE.Group(); p.position.set(sx * 0.1, 0.24, 0); box(p, 0.05, 0.12, 0.05, 0xc9772e, 0, -0.04, 0); box(p, 0.14, 0.12, 0.2, 0x8e96a4, 0, -0.14, 0, { metal: true }); const f = box(p, 0.1, 0.08, 0.1, 0xff7a1a, 0, -0.24, -0.02, { glow: true }); f.userData.flame = true; g.add(p); L.push(p); }
    } else if (id === 'fridgerini') {
      L = legs(g, 0x9aa3ad, 0.14, 0.14);
      box(body, 0.56, 0.86, 0.42, 0xeef3f7, 0, 0.6, 0);
      box(body, 0.58, 0.02, 0.44, 0x9aa3ad, 0, 0.78, 0);
      box(body, 0.04, 0.18, 0.04, 0x9aa3ad, 0.22, 0.92, 0.22); box(body, 0.04, 0.24, 0.04, 0x9aa3ad, 0.22, 0.6, 0.22);
      box(body, 0.5, 0.04, 0.02, 0x41e1ff, 0, 0.21, 0.21, { glow: true });
      eyes(body, 0.94, 0.22, 0.12, 0.12);
      for (const sx of [-1, 1]) { const b = box(body, 0.14, 0.03, 0.03, 0x111111, sx * 0.12, 1.02, 0.23); b.rotation.z = sx * 0.35; }
      box(body, 0.2, 0.04, 0.03, 0x111111, 0, 0.84, 0.23);
      for (let i = 0; i < 4; i++) { const ic = box(body, 0.08, 0.08, 0.08, 0xbff3ff, (i - 1.5) * 0.14, 1.1, 0, { glow: 0.4 }); ic.userData.orbit = i; }
    } else {                                          // the rival raider
      L = legs(g, 0x1b1b24, 0.22);
      box(body, 0.4, 0.4, 0.28, 0x22222c, 0, 0.42, 0);
      box(body, 0.42, 0.36, 0.36, 0x2b2b38, 0, 0.8, 0);
      box(body, 0.44, 0.1, 0.38, 0xd42a2a, 0, 0.84, 0);
      eyes(body, 0.84, 0.19, 0.1, 0.1);
      box(body, 0.06, 0.06, 0.24, 0xd42a2a, -0.24, 0.86, -0.16);
      const sack = box(body, 0.3, 0.34, 0.2, 0xb08a52, 0, 0.5, -0.24); sack.userData.sack = true;
    }
    g.userData.legs = L; g.userData.body = body;
    return g;
  }

  // a name tag above a brainrot (canvas sprite, cached per character)
  const tagCache = new Map();
  function tagFor(def, small) {
    const k = def.id + (small ? 's' : '');
    if (!tagCache.has(k)) {
      const W = 512, H = small ? 96 : 200, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
      const R = RARITY[def.rarity];
      x.textAlign = 'center'; x.lineJoin = 'round';
      const line = (t, y, font, fill, stroke = '#000', lw = 10) => { x.font = font; x.lineWidth = lw; x.strokeStyle = stroke; x.strokeText(t, W / 2, y); x.fillStyle = fill; x.fillText(t, W / 2, y); };
      if (small) line(money(def.inc) + '/s', 70, '900 64px system-ui, sans-serif', '#5dff7a');
      else {
        line(def.name, 62, '900 50px system-ui, sans-serif', '#ffffff');
        line(R.label.toUpperCase(), 120, '900 44px system-ui, sans-serif', R.col, def.rarity === 'secret' ? '#000' : '#000', 10);
        line(money(def.inc) + '/s', 182, '900 54px system-ui, sans-serif', '#5dff7a');
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      tagCache.set(k, { t, aspect: W / H });
    }
    const { t, aspect } = tagCache.get(k);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true }));
    const h = small ? 0.045 : 0.085; s.scale.set(h * aspect, h, 1); s.renderOrder = 5; return s;
  }
  function textSprite(text, col, h = 0.06) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
    x.font = '900 86px system-ui, sans-serif'; x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = 14; x.strokeStyle = '#000'; x.strokeText(text, 256, 96); x.fillStyle = col; x.fillText(text, 256, 96);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true })); s.scale.set(h * 4, h, 1); s.renderOrder = 6; return s;
  }

  // ------------------------------------------------------------ the base
  const base = new THREE.Group(); root.add(base);
  box(base, 1.04, 0.05, 0.6, 0x4a4f63, 0, 0.025, -0.28);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2) box(base, 0.13, 0.004, 0.12, 0x555b72, -0.455 + i * 0.13, 0.052, -0.52 + j * 0.12);
  // back wall + sign
  box(base, 1.04, 0.16, 0.04, 0x3a3e4f, 0, 0.13, -0.56);
  {
    const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d');
    x.fillStyle = '#c11228'; x.fillRect(0, 0, 512, 96); x.font = '900 italic 64px system-ui, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#fff'; x.fillText('YOUR BASE', 256, 72);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.079), new THREE.MeshBasicMaterial({ map: t })); sign.position.set(0, 0.17, -0.537); base.add(sign);
  }
  // 8 pedestals
  const slots = [];
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) {
    const x = -0.36 + i * 0.24, z = -0.42 + r * 0.22, p = new THREE.Group(); p.position.set(x, 0.05, z); base.add(p);
    box(p, 0.15, 0.03, 0.15, 0x2c3040, 0, 0.015, 0);
    const ring = box(p, 0.13, 0.008, 0.13, 0x2a6f86, 0, 0.033, 0, { glow: 0.15 });
    slots.push({ p, ring, who: null, x, z, y: 0.09 });
  }
  // laser gate at the front edge
  const lasers = [];
  for (const sx of [-1, 1]) box(base, 0.04, 0.16, 0.04, 0x2c3040, sx * 0.5, 0.13, 0.0);
  for (let i = 0; i < 3; i++) { const l = box(base, 0.96, 0.008, 0.008, 0xff2d3d, 0, 0.08 + i * 0.045, 0.0, { glow: 1.4 }); l.material = l.material.clone(); l.material.transparent = true; lasers.push(l); }

  // the carpet
  const carpet = new THREE.Group(); root.add(carpet);
  const CZ = 0.3, CX0 = -0.74, CX1 = 0.74;
  box(carpet, 1.66, 0.012, 0.2, 0xc11228, 0, 0.006, CZ);
  box(carpet, 1.66, 0.014, 0.018, 0xffc83d, 0, 0.007, CZ - 0.1); box(carpet, 1.66, 0.014, 0.018, 0xffc83d, 0, 0.007, CZ + 0.1);
  for (const x of [CX0 - 0.1, CX1 + 0.1]) for (const z of [CZ - 0.14, CZ + 0.14]) { box(carpet, 0.03, 0.12, 0.03, 0xffc83d, x, 0.06, z, { metal: true }); box(carpet, 0.05, 0.03, 0.05, 0xffc83d, x, 0.13, z, { metal: true }); }
  for (const z of [CZ - 0.14, CZ + 0.14]) for (const x of [CX0 - 0.1, CX1 + 0.1]) { /* posts only */ }
  // shadow blobs
  const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = 'rgba(0,0,0,0.38)'; x.beginPath(); x.arc(32, 32, 28, 0, 7); x.fill(); return new THREE.CanvasTexture(c); })();
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
  const SHADOW = new THREE.PlaneGeometry(1, 1);
  const addShadow = (g, s) => { const m = new THREE.Mesh(SHADOW, shadowMat); m.rotation.x = -Math.PI / 2; m.position.y = 0.002; m.scale.setScalar(s); g.add(m); return m; };

  // ------------------------------------------------------------ fx: poofs, coins, pops
  const fx = [];
  const POOF = new THREE.BoxGeometry(1, 1, 1);
  function poof(at, col = 0xffffff, n = 10, sp = 0.5) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(POOF, new THREE.MeshBasicMaterial({ color: col, transparent: true })); m.scale.setScalar(0.018 + Math.random() * 0.012);
      m.position.copy(at); root.add(m);
      const a = Math.random() * Math.PI * 2, u = Math.random();
      fx.push({ m, v: new THREE.Vector3(Math.cos(a) * sp * (0.4 + u), 0.4 + Math.random() * 0.6, Math.sin(a) * sp * (0.4 + u)), t: 0, life: 0.6 + Math.random() * 0.3, g: 1.6 });
    }
  }
  function floatText(text, col, at, h) {
    const s = textSprite(text, col, h); s.position.copy(at); root.add(s); fx.push({ m: s, v: new THREE.Vector3(0, 0.12, 0), t: 0, life: 1.3, g: 0, text: true });
  }
  function tickFx(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]; f.t += dt; f.v.y -= f.g * dt; f.m.position.addScaledVector(f.v, dt);
      const k = 1 - f.t / f.life; f.m.material.opacity = Math.max(0, Math.min(1, k * 2));
      if (f.t >= f.life) { root.remove(f.m); f.m.material.map && !f.text ? 0 : 0; if (f.text) { f.m.material.map.dispose(); } f.m.material.dispose(); fx.splice(i, 1); }
    }
  }

  // ------------------------------------------------------------ the game
  const S = { running: false, time: 0, cash: 0, perSec: 0, stolen: [], walkers: [], spawnIn: 0.4, secretOut: false, raiders: [], rivalIn: 6, bonks: 0, lost: 0, best: null, auto: !!opts.auto };
  const defOf = (id) => CAST.find((c) => c.id === id);
  function pickDef() {
    const k = S.time / ROUND;                                                     // later = rarer
    const w = { bananito: 30, toastino: 26, cactuso: 18 + 6 * k, gelatino: 9 + 10 * k, pizzarello: 3 + 8 * k, fridgerini: 0.6 + 4 * k };
    let sum = 0; for (const v of Object.values(w)) sum += v; let r = Math.random() * sum;
    for (const [id, v] of Object.entries(w)) { r -= v; if (r <= 0) return defOf(id); }
    return defOf('bananito');
  }
  function spawn(def) {
    const g = makeCharacter(def.id); g.scale.setScalar(CH); const w = new THREE.Group(); w.add(g);
    w.position.set(CX0, 0.012, CZ); w.rotation.y = Math.PI / 2 - 0.5;                 // walks to +x, turned a little toward you
    addShadow(w, 0.12);
    const tag = tagFor(def); tag.position.y = CH * 1.25 + 0.05; w.add(tag);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.16), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 0.1; w.add(hit);
    if (def.rarity === 'secret' || def.rarity === 'mythic' || def.rarity === 'legendary') {
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.085, 28), new THREE.MeshBasicMaterial({ color: new THREE.Color(RARITY[def.rarity].col), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); halo.rotation.x = -Math.PI / 2; halo.position.y = 0.006; w.add(halo); w.userData.halo = halo;
    }
    root.add(w);
    const wk = { def, w, g, hit, t: Math.random() * 6, x: CX0, state: 'walk', jump: null };
    hit.userData.walker = wk; S.walkers.push(wk); return wk;
  }
  function freeSlot() { return slots.find((s) => !s.who); }
  function steal(wk) {
    if (wk.state !== 'walk') return false;
    let slot = freeSlot();
    if (!slot) {                                                                   // base full: swap out the poorest one
      const poorest = slots.reduce((a, b) => (a.who.def.inc <= b.who.def.inc ? a : b));
      if (poorest.who.def.inc >= wk.def.inc) { floatText('Base full', '#ffffff', wk.w.position.clone().add(new THREE.Vector3(0, 0.3, 0)), 0.05); return false; }
      removeFromSlot(poorest, true); slot = poorest;
    }
    slot.who = { def: wk.def, wk };
    wk.state = 'jump'; wk.jump = { t: 0, from: wk.w.position.clone(), slot };
    wk.w.children.forEach((c) => { if (c.isSprite || c === wk.w.userData.halo) c.visible = false; });
    S.stolen.push(wk.def); S.perSec += wk.def.inc; if (!S.best || wk.def.inc > S.best.inc) S.best = wk.def;
    poof(wk.w.position.clone().add(new THREE.Vector3(0, 0.08, 0)), new THREE.Color(RARITY[wk.def.rarity].col).getHex(), 12);
    emit('steal', { def: wk.def, count: S.stolen.length, perSec: S.perSec });
    return true;
  }
  function removeFromSlot(slot, poofIt) {
    const wk = slot.who && slot.who.wk; if (!wk) return;
    if (poofIt) poof(wk.w.position.clone(), 0xffffff, 8, 0.3);
    root.remove(wk.w); S.perSec -= slot.who.def.inc; slot.who = null; slot.ring.material = mat(0x2a6f86, { glow: 0.15 });
  }
  function settle(wk) {
    const s = wk.jump.slot; wk.state = 'home'; wk.w.position.set(s.x, s.y - 0.04 + 0.05, s.z); wk.w.rotation.y = 0;
    const tg = tagFor(wk.def, true); tg.position.y = CH * 1.2 + 0.03; wk.w.add(tg);
    s.ring.material = mat(new THREE.Color(RARITY[wk.def.rarity].col).getHex(), { glow: 0.35 });
    floatText('+' + money(wk.def.inc) + '/s', '#5dff7a', new THREE.Vector3(s.x, 0.3, s.z), 0.05);
    poof(wk.w.position.clone(), 0x41e1ff, 8, 0.25);
    emit('home', { def: wk.def });
  }
  // raiders: run in from the back corners to your best brainrot, grab it and run off, unless tapped. More of them, and
  // faster, as the clock runs down (heat 0 -> 1 over the round).
  const heat = () => Math.min(1, S.time / ROUND);
  function spawnRival() {
    const taken = new Set(S.raiders.map((r) => r.target));
    const target = slots.filter((s) => s.who && !taken.has(s)).sort((a, b) => b.who.def.inc - a.who.def.inc)[0]; if (!target) return false;
    const g = makeCharacter('rival'); g.scale.setScalar(CH * 1.05); const w = new THREE.Group(); w.add(g); addShadow(w, 0.12);
    const side = Math.random() < 0.5 ? -1 : 1; w.position.set(side * (0.6 + Math.random() * 0.25), 0.05, -0.78); root.add(w);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.22), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 0.11; w.add(hit);
    const warn = textSprite('RAIDER!', '#ff3b3b', 0.05); warn.position.y = 0.26; w.add(warn);
    const r = { w, g, hit, target, t: 0, state: 'in', from: w.position.clone(), carry: null, warn, runIn: THREE.MathUtils.lerp(3.0, 1.35, heat()) };
    hit.userData.rival = r; S.raiders.push(r); emit('raider', { n: S.raiders.length }); return true;
  }
  function bonk(r) {
    if (!r || r.state === 'bonked') return false;
    r.state = 'bonked'; r.t = 0; S.bonks++; r.warn.visible = false;
    if (r.carry) { r.target.who = { def: r.carry.def, wk: r.carry }; r.carry.state = 'jump'; r.carry.jump = { t: 0, from: r.carry.w.position.clone(), slot: r.target }; r.carry.w.children.forEach((c) => { if (c.isSprite) c.visible = false; }); S.perSec += r.carry.def.inc; S.stolen.push(r.carry.def); r.carry = null; }
    poof(r.w.position.clone().add(new THREE.Vector3(0, 0.1, 0)), 0xffc83d, 14, 0.6);
    floatText('BONK!', '#ffc83d', r.w.position.clone().add(new THREE.Vector3(0, 0.3, 0)), 0.07);
    emit('bonk', {}); return true;
  }
  function dropRaider(r) { if (r.carry) root.remove(r.carry.w); root.remove(r.w); const i = S.raiders.indexOf(r); if (i >= 0) S.raiders.splice(i, 1); }
  function tickRival(dt) {
    for (const r of [...S.raiders]) {
      r.t += dt;
      const L = r.g.userData.legs, sw = Math.sin(r.t * 22) * 0.7; if (L[0]) { L[0].rotation.x = sw; L[1].rotation.x = -sw; }
      if (r.state === 'in') {
        const to = new THREE.Vector3(r.target.x, 0.05, r.target.z - 0.08), k = Math.min(1, r.t / r.runIn);
        r.w.position.lerpVectors(r.from, to, k); r.w.position.y = 0.05 + Math.abs(Math.sin(r.t * 11)) * 0.015;
        r.w.lookAt(to.x, r.w.position.y, to.z + 0.0001); r.warn.material.opacity = 0.6 + 0.4 * Math.sin(r.t * 14);
        if (k >= 1) {
          const who = r.target.who;
          if (who && who.wk.state === 'home') {
            const wk = who.wk; r.carry = wk; S.perSec -= who.def.inc; r.target.who = null; r.target.ring.material = mat(0x2a6f86, { glow: 0.15 });
            wk.w.children.forEach((c) => { if (c.isSprite) c.visible = false; }); S.lost++;
            emit('lost', { def: wk.def });
            const i = S.stolen.indexOf(wk.def); if (i >= 0) S.stolen.splice(i, 1);
          }
          r.state = 'out'; r.t = 0; r.from.copy(r.w.position); r.warn.visible = false;
        }
      } else if (r.state === 'out') {
        const to = new THREE.Vector3(r.from.x < 0 ? -1.1 : 1.1, 0.05, -0.9), k = Math.min(1, r.t / (r.runIn * 0.5));
        r.w.position.lerpVectors(r.from, to, k); r.w.lookAt(to.x, r.w.position.y, to.z);
        if (r.carry) { r.carry.w.position.copy(r.w.position).add(new THREE.Vector3(0, 0.2, 0)); r.carry.w.rotation.z = 0.4; }
        if (k >= 1) dropRaider(r);
      } else if (r.state === 'bonked') {
        r.w.rotation.x -= dt * 14; r.w.position.y += dt * (1.2 - r.t * 4); r.w.position.z -= dt * 0.6;
        if (r.t > 0.7) { poof(r.w.position.clone(), 0x22222c, 10, 0.4); dropRaider(r); }
      }
    }
  }
  function tickWalkers(dt) {
    for (let i = S.walkers.length - 1; i >= 0; i--) {
      const wk = S.walkers[i]; wk.t += dt;
      const g = wk.g, L = g.userData.legs, b = g.userData.body;
      if (wk.state === 'walk') {
        wk.x += wk.def.speed * (1 + 0.6 * (S.running ? heat() : 0)) * dt; wk.w.position.x = wk.x;
        const ph = wk.t * 9; b.position.y = Math.abs(Math.sin(ph)) * 0.06; b.rotation.z = Math.sin(ph) * 0.08;
        if (L[0]) { L[0].rotation.x = Math.sin(ph) * 0.6; L[1].rotation.x = -Math.sin(ph) * 0.6; }
        if (wk.w.userData.halo) wk.w.userData.halo.rotation.z += dt * 2;
        g.traverse((o) => { if (o.userData.flame) o.scale.y = 0.08 * (0.7 + Math.random() * 0.6); if (o.userData.orbit !== undefined) { const a = wk.t * 3 + o.userData.orbit * 1.57; o.position.set(Math.cos(a) * 0.36, 1.1 + Math.sin(a * 2) * 0.05, Math.sin(a) * 0.36); } });
        if (wk.x > CX1) { wk.state = 'gone'; poof(wk.w.position.clone().add(new THREE.Vector3(0, 0.06, 0)), 0xffffff, 8, 0.3); root.remove(wk.w); S.walkers.splice(i, 1); emit('escaped', { def: wk.def }); }
      } else if (wk.state === 'jump') {
        const j = wk.jump; j.t += dt / 0.75; const k = Math.min(1, j.t), s = j.slot;
        wk.w.position.set(THREE.MathUtils.lerp(j.from.x, s.x, k), THREE.MathUtils.lerp(j.from.y, s.y, k) + Math.sin(k * Math.PI) * 0.32, THREE.MathUtils.lerp(j.from.z, s.z, k));
        g.rotation.y = k * Math.PI * 2; if (L[0]) { L[0].rotation.x = 0.8; L[1].rotation.x = -0.8; }
        if (k >= 1) { g.rotation.y = 0; S.walkers.splice(i, 1); settle(wk); }
      }
    }
    // the ones at home idle
    for (const s of slots) if (s.who && s.who.wk.state === 'home') {
      const g = s.who.wk.g, b = g.userData.body, t = (s.who.wk.t += dt);
      b.position.y = Math.abs(Math.sin(t * 3)) * 0.03; b.rotation.y = Math.sin(t * 1.3) * 0.3;
      g.traverse((o) => { if (o.userData.flame) o.scale.y = 0.08 * (0.7 + Math.random() * 0.6); if (o.userData.orbit !== undefined) { const a = t * 3 + o.userData.orbit * 1.57; o.position.set(Math.cos(a) * 0.36, 1.1, Math.sin(a) * 0.36); } });
    }
  }
  let lt = 0;
  function update(dt) {
    lt += dt;
    lasers.forEach((l, i) => { l.material.opacity = 0.55 + 0.45 * Math.sin(lt * 6 + i); });
    tickFx(dt); tickWalkers(dt); tickRival(dt);
    if (!S.running) return;
    S.time += dt; S.cash += S.perSec * dt;
    S.spawnIn -= dt;
    if (!S.secretOut && S.time > ROUND - 13) { S.secretOut = true; spawn(defOf('oro')); emit('secret', {}); S.spawnIn = 1.6; }
    else if (S.spawnIn <= 0) { spawn(pickDef()); S.spawnIn = THREE.MathUtils.lerp(1.1, 0.7, heat()) + Math.random() * 0.4; }
    if (!opts.noRival) {
      S.rivalIn -= dt; const h = heat(), cap = 1 + Math.floor(h * 3.2);                 // up to 4 at once at the end
      if (S.rivalIn <= 0 && S.time < ROUND - 1.5) {
        const live = S.raiders.filter((r) => r.state === 'in').length, wave = h > 0.55 && Math.random() < 0.5 ? 2 : 1;
        for (let i = 0; i < wave && live + i < cap; i++) spawnRival();
        S.rivalIn = THREE.MathUtils.lerp(6.5, 1.8, h) + Math.random() * 1.2;
      }
    }
    if (S.auto) { const w = S.walkers.find((x) => x.state === 'walk' && x.x > -0.2 && Math.random() < dt * 1.2); if (w) steal(w); const r = S.raiders.find((x) => x.state === 'in' && x.t > x.runIn * 0.5); if (r) bonk(r); }
    if (S.time >= ROUND) end();
  }
  function start() {
    reset(); S.running = true; emit('start', { round: ROUND });
  }
  function end() {
    S.running = false;
    emit('end', { cash: S.cash, perSec: S.perSec, stolen: slots.filter((s) => s.who).map((s) => s.who.def), best: S.best, bonks: S.bonks, lost: S.lost });
  }
  function reset() {
    for (const wk of S.walkers) root.remove(wk.w); S.walkers.length = 0;
    for (const s of slots) if (s.who) removeFromSlot(s, false);
    for (const r of [...S.raiders]) dropRaider(r);
    Object.assign(S, { running: false, time: 0, cash: 0, perSec: 0, stolen: [], spawnIn: 0.4, secretOut: false, rivalIn: 6, bonks: 0, lost: 0, best: null });
  }
  // a brainrot straight into a free pedestal, jumping in from a point (base units): the pack's own brainrot
  function gift(id, from) {
    const slot = freeSlot(); if (!slot) return;
    const def = defOf(id), g = makeCharacter(id); g.scale.setScalar(CH); const w = new THREE.Group(); w.add(g); addShadow(w, 0.12); root.add(w);
    w.position.copy(from || new THREE.Vector3(0, 0.5, 0.3));
    const wk = { def, w, g, hit: null, t: 0, x: 0, state: 'jump', jump: { t: 0, from: w.position.clone(), slot } };
    slot.who = { def, wk }; S.walkers.push(wk); S.stolen.push(def); S.perSec += def.inc; if (!S.best) S.best = def;
  }
  // a demo loop that keeps walking brainrots along the carpet without a round (proposal page idle)
  function idle(on) { S.running = false; S.idle = on; }
  const ray = new THREE.Raycaster();
  function tap(raycaster) {
    const r = raycaster || ray;
    const hits = []; for (const wk of S.walkers) if (wk.state === 'walk') hits.push(wk.hit); for (const rv of S.raiders) if (rv.state !== 'bonked') hits.push(rv.hit);
    const h = r.intersectObjects(hits, false)[0];
    if (h) { if (h.object.userData.rival) return bonk(h.object.userData.rival); return steal(h.object.userData.walker); }
    // forgiving: the nearest walker within a small screen-ish cone of the ray
    let best = null, bd = 0.09; const p = new THREE.Vector3();
    for (const o of hits) { o.getWorldPosition(p); const d = r.ray.distanceToPoint(p) / Math.max(0.2, root.getWorldScale(new THREE.Vector3()).x); if (d < bd) { bd = d; best = o; } }
    if (best) { if (best.userData.rival) return bonk(best.userData.rival); return steal(best.userData.walker); }
    return false;
  }
  // idle spawner for the diorama: walkers keep coming, steal() still works, no clock
  function updateIdle(dt) { if (!S.running && S.idle) { S.spawnIn -= dt; if (S.spawnIn <= 0) { spawn(pickDef()); S.spawnIn = 1.6 + Math.random(); } S.cash += S.perSec * dt; if (S.auto) { const w = S.walkers.find((x) => x.state === 'walk' && x.x > 0 && Math.random() < dt * 0.5); if (w) steal(w); } if (slots.every((s) => s.who) && Math.random() < dt * 0.2) removeFromSlot(slots[Math.floor(Math.random() * 8)], true); } }

  return {
    root, base, carpet, slots, state: S, ROUND, CH, makeCharacter, tagFor, poof, floatText,
    start, end, reset, idle, tap, steal, bonk, gift, heat,
    update(dt) { update(dt); updateIdle(dt); },
    on(fn) { listeners.push(fn); },
    // compile every material once (no stall when the first brainrot appears)
    warm(renderer, camera) { const tmp = []; for (const c of CAST) { const g = makeCharacter(c.id); g.position.set(0, -50, 0); root.add(g); tmp.push(g); } const rv = makeCharacter('rival'); rv.position.y = -50; root.add(rv); tmp.push(rv); try { renderer.compile(root, camera); } catch (e) { /* fine */ } tmp.forEach((g) => root.remove(g)); },
  };
}

// lights for either scene
export function addLights(THREE, scene) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x445066, 1.6); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(0.6, 1.4, 0.9); scene.add(sun);
  return { hemi, sun };
}
