// Pieces modelled in Blender lie flat over the drawing. This bends them round the arm, so that a tall model leans outwards with the skin under it.
import * as THREE from 'three';
import { V } from '../tattoo.js';

/** k: the kit a scene gets. all: every piece made is added to it. Returns piece(name, [x, y], opts): like k.solid, plus hug (0..1, how much it bends), ink (how strong the drawn lines
 *  stay on the open model) and order (when it is drawn). */
export function wrapper(k, all) {
  const { U } = k;
  function piece(name, [hx, hy], opts = {}) {
    const P = k.solid(name, [hx, hy], opts), inv = P.frame.matrix.clone().invert(), rot = new THREE.Matrix3().setFromMatrix4(inv), p = V(0, 0, 0), n = V(0, 0, 0), t = V(0, 0, 0), up = V(0, 1, 0), hug = opts.hug ?? 1;
    for (const m of P.body.children) {
      const g = m.geometry, pos = g.attributes.position, art = g.attributes.aArt, nor = g.attributes.normal = g.attributes.normal.clone();
      for (let i = 0; i < pos.count; i++) {
        const s = k.surf(art.getX(i), art.getY(i)); p.copy(s.p).addScaledVector(s.n, pos.getZ(i)).applyMatrix4(inv); n.fromBufferAttribute(pos, i).lerp(p, hug); pos.setXYZ(i, n.x, n.y, n.z);
        t.set(s.n.z, 0, -s.n.x); p.set(0, 0, 0).addScaledVector(t, nor.getX(i)).addScaledVector(up, nor.getY(i)).addScaledVector(s.n, nor.getZ(i)).applyMatrix3(rot); n.fromBufferAttribute(nor, i).lerp(p, hug).normalize(); nor.setXYZ(i, n.x, n.y, n.z);
      }
      const f = m.material.uniforms.uFin.value; P.ink = [...(P.ink || []), [f, f.w]]; m.renderOrder = opts.order ?? 0;
    }
    for (const m of P.body.children) if (m.material.uniforms.uPart.value === 0) own(m);
    P.soft = opts.ink ?? 0.3; all.push(P); return P;
  }
  /** one mesh, many parts of the drawing: every loose lump takes the colour of the part it was modelled from, edges included */
  function own(m) {
    const g = m.geometry, art = g.attributes.aArt, ix = g.index.array, n = art.count, up = new Int32Array(n).map((_, i) => i), find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, at = new Map(), pos = g.attributes.position;
    for (let i = 0; i < n; i++) { const key = Math.round(pos.getX(i) / U * 4) + ',' + Math.round(pos.getY(i) / U * 4) + ',' + Math.round(pos.getZ(i) / U * 4), o = at.get(key); if (o === undefined) at.set(key, i); else up[find(i)] = find(o); }
    for (let i = 0; i < ix.length; i += 3) { up[find(ix[i])] = find(ix[i + 1]); up[find(ix[i + 1])] = find(ix[i + 2]); }
    const votes = new Map(), id = new Float32Array(n); for (let i = 0; i < n; i++) { const q = k.partAt(art.getX(i), art.getY(i)); if (!q || q.kind === 'ground' || q.kind === 'cave') continue; const r = find(i), v = votes.get(r) || votes.set(r, {}).get(r); v[q.id] = (v[q.id] || 0) + 1; }
    for (const [r, v] of votes) votes.set(r, +Object.entries(v).sort((a, b) => b[1] - a[1])[0][0]); for (let i = 0; i < n; i++) id[i] = votes.get(find(i)) || 0;
    g.setAttribute('aPart', new THREE.BufferAttribute(id, 1)); const M = m.material; M.vertexShader = 'attribute float aPart; varying float vPart;' + M.vertexShader.replace('vArt = aArt;', 'vArt = aArt; vPart = aPart;'); M.fragmentShader = 'varying float vPart;' + M.fragmentShader.replace('if (id < .5) { id = idAt(vArt);', 'if (id < .5) { id = floor(vPart + .5);');
  }
  return piece;
}
