"""Triangle: the drawing redrawn as exact lines, and the pieces that rise out of it.
  python3 tri.py art     redraws art/tri/parts.png + ink.webp + boxes in tattoo.json: straight lines, mitred corners, dotwork (fitted to the real lines)
  python3 tri.py         models art/tri/model.glb
The frames and the crystal are designed as perfect equilateral triangles round one centre (C); each is then mapped by the affine map that puts it
exactly on its drawn lines. The scene undoes that map as a piece leaves the skin, so what is a little crooked on the arm is perfect in the air."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
C = np.array([546., 560.])                                                       # the centre everything turns round
L1 = [(-12, 622), (390.5, 597.5), (548, 347), (683.5, 565), (912, 511)]; L2 = [(300, 647), (398.5, 639), (549, 405), (675, 602.5), (744, 589.5)]; T = [(428.5, 656.5), (549, 459), (654.5, 626)]
TREE = [(545, 570), (569, 624), (594, 640), (587, 658), (505, 675), (499, 657), (521, 635)]; DOT = (547, 702)
G1 = [tuple((np.array(a) + b) / 2) for a, b in zip(L1[1:4], L2[1:4])]
# name: foot, tip, foot on the drawing; how far the legs run on past the feet to close the triangle; radius and bar width in the air
FRAMES = dict(L1=(L1[1:4], 1.42, 1.56, 214, 13), G1=(G1, 1.32, 1.44, 174, 11), L2=(L2[1:4], 1.12, 1.22, 134, 12))
GEM_R = 104
def corners(n):
    (l, a, r), kl, kr = [np.array(q, float) for q in FRAMES[n][0]], FRAMES[n][1], FRAMES[n][2]; return np.array([a + (l - a) * kl, a, a + (r - a) * kr])
def rest(R): a = np.radians([210, 90, -30]); return np.stack([R * np.cos(a), R * np.sin(a)], 1)     # left, tip, right; y up
def to_drawing(tri, R):
    """2x3 matrix: a point of the perfect triangle (y up, round 0) -> model space on the drawing (x, -y)"""
    A = np.hstack([rest(R), np.ones((3, 1))]); return np.linalg.solve(A, np.array(tri, float) * [1, -1]).T

def art():
    import cv2, json
    from PIL import Image
    A = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../public/labs/living-ink/art/tri')) + '/'; W, H, S = 900, 1000, 4
    def off(p, d, loop=False):
        p = np.float64(p); q = np.vstack([p[-1], p, p[0]]) if loop else p; t = np.diff(q, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; n = np.stack([-t[:, 1], t[:, 0]], 1); m = [n[i] + n[i + 1] for i in range(len(n) - 1)]
        mid = [c + v * d * 2 / (v @ v) for c, v in zip(q[1:-1], m)]; return mid if loop else [p[0] + n[0] * d, *mid, p[-1] + n[-1] * d]
    stroke = lambda p, w: off(p, w / 2) + off(p, -w / 2)[::-1]; circle = lambda c, r: [(c[0] + r * np.cos(a), c[1] + r * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 64, endpoint=False)]
    def cover(q): im = np.zeros((H * S, W * S), np.uint8); cv2.fillPoly(im, [np.round(np.float64(q) * S * 16).astype(np.int32)], 255, cv2.LINE_AA, 4); return cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA) / 255.
    out = off(T, -5, True); lab = np.zeros((H, W), np.uint8)                       # -5 = outwards
    for i, q in ((1, L1[1:4] + L2[3:0:-1]), (2, L2[1:4] + out[::-1]), (3, out), (4, stroke(L1, 14)), (5, stroke(L2, 14)), (6, TREE), (7, circle(DOT, 19.5))): lab[cover(q) > .5] = i
    d = json.load(open(A + 'tattoo.json'))
    for p in d['parts']:
        y, x = np.where(lab == p['id']); p['box'] = [int(x.min()), int(y.min()), int(x.max()) + 1, int(y.max()) + 1]; cx, cy = x.mean(), y.mean(); j = np.argmin(np.hypot(x - cx, (y - cy) * (.2 if p['name'] in FRAMES or p['name'] == 'G2' else 1)) + 999 * (y > cy + 1)); p['c'] = [int(x[j]), int(y[j])]
    json.dump(d, open(A + 'tattoo.json', 'w')); Image.fromarray(lab).save(A + 'parts.png', optimize=True)
    inner = cover(off(T, 5, True)); ink = np.maximum.reduce([cover(stroke(L1, 10)), cover(stroke(L2, 10)), cover(TREE), cover(circle(DOT, 18.5)), cover(off(T, -4, True)) - inner]); dots = np.zeros((H * 4, W * 4), np.uint8); pts = []; rng = np.random.RandomState(4)
    for _ in range(30000):                                                       # dotwork: packed at the tip, thinning out to clean skin
        x, y = rng.uniform(430, 655), rng.uniform(462, 655); h = np.clip((y - 470) / 150, 0, 1); gap = 3.3 + h * h * 17
        if inner[int(y), int(x)] < .5 or h > .93 or any((x - a) ** 2 + (y - b) ** 2 < max(gap, g) ** 2 for a, b, g in pts): continue
        pts.append((x, y, gap)); cv2.circle(dots, (int(x * 32), int(y * 32)), int((2.3 - .75 * h) * 32), 255, -1, cv2.LINE_AA, 3)
    ink = cv2.GaussianBlur(np.maximum(ink, cv2.resize(dots, (W, H), interpolation=cv2.INTER_AREA) / 255. * (inner > .5) * .95), (0, 0), .6); Image.fromarray(np.uint8(255 - ink * 232)).save(A + 'ink.webp', quality=92)

def model():
    from ink3d import reset, mesh, use, export, bpy, bmesh, Vector, Matrix
    import mathutils
    reset()
    def put(o, M, hinge=(0, 0)):
        for v in o.data.vertices: x, y = M @ (v.co.x, v.co.y, 1); v.co.x, v.co.y = x, y
        return o
    def frame(n):
        """a chiselled bar bent into a triangle: sharp mitred corners, a ridge along the top and the bottom"""
        _, _, _, R, w = FRAMES[n]; prof = [(-w / 2, -3), (-w / 2, 3), (-.9, 8), (.9, 8), (w / 2, 3), (w / 2, -3), (.9, -8), (-.9, -8)]; V, F = [], []; m = len(prof)
        for c in rest(1): V += [(*(c * (R + d * 2)), z) for d, z in prof]                      # mitre at 60 degrees: twice the offset along the corner
        for i in range(3):
            for j in range(m): a, b = i * m, (i + 1) % 3 * m; k = (j + 1) % m; F.append((a + j, b + j, b + k, a + k))
        return put(mesh(n, V, F), to_drawing(corners(n), R))
    use(frame('L1'), 'L1', 'L1.chrome', angle=0); use(frame('G1'), 'G1', 'G1.metal', angle=0); use(frame('L2'), 'L2', 'L2.chrome', angle=0)

    # the crystal: a trillion cut. Rings of triangles, every other one upside down, on a girdle; the hull gives the facets.
    D = to_drawing(T_out(), GEM_R); inr = GEM_R / 2; pts = []
    for s in (1, -1):
        for r, flip, z in ((GEM_R, 0, 3.5), (inr * .68, 1, 25), (inr * .74, 0, 39), (inr * .2, 1, 48)): pts += [(x * (-1 if flip else 1), y * (-1 if flip else 1), z * s) for x, y in rest(r)]
    def hull(P):
        bm = bmesh.new(); vs = [bm.verts.new(p) for p in P]; q = bmesh.ops.convex_hull(bm, input=vs); bmesh.ops.delete(bm, geom=list({e for e in q['geom_interior'] + q['geom_unused'] if isinstance(e, bmesh.types.BMVert)}), context='VERTS')
        bmesh.ops.dissolve_limit(bm, angle_limit=.02, verts=bm.verts, edges=bm.edges); return bm
    def obj(bm, n): me = bpy.data.meshes.new(n); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(n, me); bpy.context.scene.collection.objects.link(o); return o
    use(put(obj(hull(pts), 'gem'), D), 'T', 'T.gem', angle=0)
    # and the same crystal cracked into shards
    rng = np.random.RandomState(7); seeds = [(0, 62, 6), (-58, -30, 4), (58, -30, -4), (-22, 8, 26), (24, 2, 24), (0, -34, 22), (-20, 4, -26), (22, 8, -24), (0, -30, -26)]
    for i, a in enumerate(seeds):
        bm = hull(pts)
        for j, b in enumerate(seeds):
            if i == j: continue
            a_, b_ = Vector(a), Vector(b); q = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(a_ + b_) / 2, plane_no=b_ - a_, clear_outer=True); cut = [e for e in q['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
            if cut: bmesh.ops.holes_fill(bm, edges=cut)
        use(put(obj(bm, f'shard{i}'), D), f'S{i}', 'T.gem', angle=0)

    # the gold arrow, set into the front and the back of the crystal: two flat faces that meet in a ridge, like an arrowhead
    foot = (546, 666.5); half = [TREE[:4] + [foot], [TREE[0], foot] + TREE[4:]]; ring = TREE[:4] + [foot] + TREE[4:]; ridge = lambda y: 64 - (y - 570) * .2; V, F, at = [], [], {}
    for s in (1, -1):
        for p in ring: at[p, s] = len(V); V.append((p[0], -p[1], s * (ridge(p[1]) - .55 * abs(p[0] - 545.5))))
        F += [[at[p, s] for p in h] for h in half]
    F += [(at[a, 1], at[b, 1], at[b, -1], at[a, -1]) for a, b in zip(ring, ring[1:] + ring[:1])]
    use(mesh('arrow', V, F), 'AR', 'AR.chrome', angle=0)

    # the little planet with its ring, and a four-pointed star
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, radius=20); use(bpy.context.object, 'PLANET', 'DOT.gloss')
    N, V, F = 48, [], []; prof = [(26, 0), (27, 1.2), (36, 1.2), (37, 0), (36, -1.2), (27, -1.2)]; tilt = Matrix.Rotation(-1.15, 3, 'X') @ Matrix.Rotation(.0, 3, 'Y')
    for i in range(N): a = i / N * 2 * np.pi; V += [tilt @ Vector((r * np.cos(a), r * np.sin(a), z)) for r, z in prof]
    for i in range(N):
        for j in range(6): a, b, k = i * 6, (i + 1) % N * 6, (j + 1) % 6; F.append((a + j, b + j, b + k, a + k))
    use(mesh('ring', V, F), 'PLANET', '$star.shiny', angle=40)
    V = [(0, 0, 4.5), (0, 0, -4.5)] + [((22 if i % 2 == 0 else 5) * np.cos(i * np.pi / 4), (22 if i % 2 == 0 else 5) * np.sin(i * np.pi / 4), 0) for i in range(8)]; use(mesh('star', V, [f for i in range(8) for f in ((0, 2 + i, 2 + (i + 1) % 8), (1, 2 + (i + 1) % 8, 2 + i))]), 'STAR', '$star.shiny', angle=0)
    export('tri')
def T_out():
    """outer edge of the drawn core triangle (its line is 10 px wide)"""
    p = np.array(T, float); o = []
    for i in range(3): a = p[i] - p[i - 1]; b = p[(i + 1) % 3] - p[i]; a /= np.linalg.norm(a); b /= np.linalg.norm(b); m = np.array([-a[1], a[0]]) + [-b[1], b[0]]; o.append(p[i] - m * 5 * 2 / (m @ m))
    return np.array(o)
if __name__ == '__main__':
    if 'art' in sys.argv: art()
    else:
        model()
        for n in FRAMES: print(n, np.round(corners(n), 1).tolist(), FRAMES[n][3])
        print('T', np.round(T_out(), 1).tolist(), GEM_R)
