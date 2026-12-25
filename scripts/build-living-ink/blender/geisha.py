"""The geisha sleeve in 3D: a porcelain face with eyes that open, combed hair, gold hairpins with loose pendants, a kimono, cherry blossoms, and a moon gate
with a small garden behind the skin.   python3 geisha.py   writes art/geisha/model.glb. All curves come from ../geisha.py, so the pieces sit on the drawing."""
from ink3d import *
import importlib.util
from scipy.spatial import Delaunay
_s = importlib.util.spec_from_file_location('sleeve', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../geisha.py')); G = importlib.util.module_from_spec(_s); _s.loader.exec_module(G)

reset(); H, W = G.H, G.W; YY, XX = np.mgrid[0:H, 0:W].astype(np.float32); SH = {p[0]: p[3] for p in G.PARTS}; rng = np.random.RandomState(7)
shape = lambda n: G.points(SH[n]); g2 = lambda x, y, cx, cy, sx, sy: np.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2) / 2)

def inside(q, x, y): c = np.float32(q).reshape(-1, 1, 2); return np.array([cv2.pointPolygonTest(c, (float(a), float(b)), True) for a, b in zip(x, y)])
def even(q, step):
    q = np.vstack([q, q[:1]]); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))]); t = np.linspace(0, s[-1], max(6, int(s[-1] / step)), endpoint=False); return np.stack([np.interp(t, s, q[:, 0]), np.interp(t, s, q[:, 1])], 1)
def sheet(name, poly, step, h, skirt=8, rim=None, hole=None):
    """a drawn shape as a surface: h(x, y, d) is its height, d the distance in from the edge. skirt: how far its side drops below the edge"""
    b = even(np.asarray(poly, float), rim or step * .8); x0, y0 = b.min(0); x1, y1 = b.max(0); gx, gy = np.meshgrid(np.arange(x0 + step / 2, x1, step), np.arange(y0 + step / 2, y1, step * .87)); gx[1::2] += step / 2; gx, gy = gx.ravel(), gy.ravel(); d = inside(b, gx, gy); k = d > step * .45
    pts = [b, np.stack([gx, gy], 1)[k]]; D = [np.zeros(len(b)), d[k]]
    if hole is not None: c = even(np.asarray(hole, float), rim or step * .8); e = inside(c, pts[1][:, 0], pts[1][:, 1]) < -step * .3; pts[1], D[1] = pts[1][e], D[1][e]; pts.append(c); D.append(np.maximum(inside(b, c[:, 0], c[:, 1]), 0))
    p, D = np.vstack(pts), np.concatenate(D); T = Delaunay(p).simplices; m = p[T].mean(1); ok = inside(b, m[:, 0], m[:, 1]) > 0
    if hole is not None: ok &= inside(c, m[:, 0], m[:, 1]) < 0
    T = T[ok]; a = p[T]; s = (a[:, 1, 0] - a[:, 0, 0]) * (a[:, 2, 1] - a[:, 0, 1]) - (a[:, 1, 1] - a[:, 0, 1]) * (a[:, 2, 0] - a[:, 0, 0]); T[s > 0] = T[s > 0][:, ::-1]      # face up once y is turned round
    z = np.broadcast_to(np.asarray(h(p[:, 0], p[:, 1], D), float), D.shape); V = [(x, -y, q) for (x, y), q in zip(p, z)]; F = [tuple(t) for t in T]; rings = [(0, len(b), 1)] + ([(len(p) - len(c), len(c), -1)] if hole is not None else [])
    for s0, n, _ in rings:
        o = len(V); V += [(V[s0 + i][0], V[s0 + i][1], V[s0 + i][2] - skirt) for i in range(n)]; F += [(s0 + i, s0 + (i + 1) % n, o + (i + 1) % n, o + i) for i in range(n)]
    return mesh(name, V, F)
def put(o, piece, mat, tris=None, angle=60):
    """use(), and make sure the top looks up (open surfaces can come out inside out)"""
    use(o, piece, mat, tris, angle); s = sum(q.normal.z * q.area for q in o.data.polygons)
    if s < 0: o.data.flip_normals()
    return o
dome = lambda d, r, h: h * np.sqrt(np.clip(1 - (1 - np.clip(d / r, 0, 1)) ** 2, 0, 1))
def orb(x, y, z, r, flat=1., seg=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=max(4, seg // 2), radius=r, location=(x, -y, z)); o = bpy.context.object; o.scale.z = flat; return o
def ring(x, y, z, R, r, rot=(0, 0, 0), seg=20, n=6):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=seg, minor_segments=n, location=(x, -y, z), rotation=rot); return bpy.context.object
def loft(rows):
    """a surface through rows of points"""
    n = len(rows[0]); V = [p for r in rows for p in r]; return mesh('loft', V, [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(len(rows) - 1) for i in range(n - 1)])

# ---- hair: every lock is combed from one guide curve to the other, with a ridge under each drawn strand
def hair(name, z, h, nu=26, bump=9, per=4, lift=lambda u, v: 0):
    a, b, k = G.FLOW[name]; A, B = [G.curve(g, False, 40) for g in (a, b)]; u = np.linspace(0, 1, nu); A, B = [np.stack([np.interp(u * (len(g) - 1), np.arange(len(g)), g[:, c]) for c in (0, 1)], 1) for g in (A, B)]; rows = []
    for v in np.linspace(0, 1, k * per + 1):
        e = max(0, 1 - abs(2 * v - 1) ** 2.4) ** .55; r = []
        for i, t in enumerate(u):
            f = (1 - abs(2 * t - 1) ** 7) ** .5; w = abs(math.sin(math.pi * v * k)) ** .7; p = A[i] * (1 - v) + B[i] * v; r.append((p[0], -p[1], (z + h * e * (.35 + .65 * f) + bump * w * e * f + lift(t, v)) if 0 < v < 1 else -3))
        rows.append(r)
    put(loft(rows), 'H' + name, name + '.gloss', None, 70)
hair('HTOP', 22, 52, 20); hair('HM', 30, 46, 18); hair('HB', 26, 66, 22, 10); hair('HF', 26, 62, 24, 9); hair('HN', 24, 56, 16, 9); hair('HS', 10, 30, 12, 6); hair('NAPE', 8, 26, 12, 6)

# ---- the face
def ridge(x, y, path):
    """a rounded ridge along points (x, y, height, width)"""
    out = np.zeros_like(x, dtype=float)
    for (ax, ay, ah, aw), (bx, by, bh, bw) in zip(path[:-1], path[1:]):
        t = np.clip(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1); d = np.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)); out = np.maximum(out, (ah + t * (bh - ah)) * np.exp(-(d / (aw + t * (bw - aw))) ** 2))
    return out
fd = cv2.distanceTransform(cv2.copyMakeBorder((G.fill(SH['FACE']) > .5).astype(np.uint8), 2, 2, 2, 2, cv2.BORDER_CONSTANT), cv2.DIST_L2, 5)[2:-2, 2:-2]; fd = cv2.GaussianBlur(fd, (0, 0), 6)
def face(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float); d = fd[np.clip(y, 0, H - 1).astype(int), np.clip(x, 0, W - 1).astype(int)]; z = 14 + dome(d, 150, 56)
    z = z + ridge(x, y, [(232, 880, 5, 24), (222, 930, 13, 23), (208, 985, 27, 22), (200, 1016, 40, 23)]) + 15 * g2(x, y, 246, 1026, 12, 12) + 9 * g2(x, y, 170, 1024, 9, 10)
    z = z + 11 * g2(x, y, 272, 1126, 62, 32) + 14 * g2(x, y, 322, 1214, 46, 28) + 12 * g2(x, y, 500, 970, 80, 80) + 7 * g2(x, y, 128, 1030, 30, 36) + 8 * g2(x, y, 270, 760, 130, 46) + 6 * g2(x, y, 320, 806, 80, 16)
    return z - 15 * g2(x, y, 340, 886, 72, 24) - 12 * g2(x, y, 126, 950, 40, 20) - 6 * g2(x, y, 222, 1068, 14, 14)
edge = lambda d, r: np.sqrt(np.clip(1 - (1 - np.clip(d / r, 0, 1)) ** 2, 0, 1))
put(sheet('face', shape('FACE'), 11, lambda x, y, d: face(x, y) * (.25 + .75 * edge(d, 24)), 18, 9), 'FACE', 'FACE.gloss', 4200, 80)
on = lambda lift, r, h: (lambda x, y, d: face(x, y) + lift + dome(d, r, h))
for n, mat, step, f in (('CHEEK', 'matte', 16, on(.5, 60, 1.5)), ('SHD1', 'matte', 11, on(1, 14, 3)), ('SHD2', 'matte', 10, on(1, 12, 2.5)), ('BRO1', 'plain', 9, on(2, 8, 6)), ('BRO2', 'plain', 9, on(2, 8, 5)), ('LIPU', 'shiny', 8, on(1, 16, 11)), ('LIPL', 'shiny', 8, on(1, 20, 16))): put(sheet(n, shape(n), step, f, 5, 6), 'LIPS' if n[:3] == 'LIP' else 'MAKE', f'{n}.{mat}')
for e, w, l in (('EYE1', 'WHT1', 'SHD1'), ('EYE2', 'WHT2', 'SHD2')):
    q = shape(w); put(sheet(w, q, 9, on(0, 14, 5), 4, 6), 'EYES', w + '.shiny'); put(sheet(e, shape(e), 9, on(9, 8, 5), 9, 5, hole=q), 'MAKE', e + '.plain'); c = q.mean(0); put(sheet('lid', c + (q - c) * [1.05, 1.16], 9, on(6.5, 12, 5), 3, 6), 'LID' + e[-1], l + '.matte')
    k = [p for p in even(c + (q - c) * [1.05, 1.16], 5) if p[1] > c[1] + 1]; k = sorted(k, key=lambda p: p[0]); put(tube('lash', [(x, -y, float(face(x, y)) + 9) for x, y in k], 2.6, 6), 'LID' + e[-1], e + '.shiny', 90)
print('eyes', [(w, [round(float(v), 1) for v in shape(w).mean(0)], round(float(face(*shape(w).mean(0))), 1)) for w in ('WHT1', 'WHT2')], 'slopes', [[round(float(face(x + a, y + b) - face(x, y)) / 20, 3) for a, b in ((20, 0), (0, 20), (-20, 0))] for x, y in ((334, 885), (130, 954))])
put(orb(0, 0, 0, 14.5, .34, 18), 'IRIS', '$iris.shiny'); put(orb(0, 0, 2.6, 7.4, .4, 12), 'IRIS', '$pupil.plain'); put(orb(4.6, -5, 5.4, 3.1, .4, 8), 'IRIS', '$white.glow')
ec = np.array([650, 988]); put(sheet('ear', shape('EAR'), 5.5, lambda x, y, d: 30 + 26 * edge(d, 11) - 13 * np.exp(-((x - 652) ** 2 / 560 + (y - 972) ** 2 / 700)) + 5 * np.exp(-((x - 660) ** 2 + (y - 990) ** 2) / 90), 26, 6), 'FACE', 'EAR.matte', 520, 80)
put(sheet('neck', shape('NECK'), 22, lambda x, y, d: 8 + dome(d, 90, 30) + 6 * np.exp(-((x - 560 - (y - 1240) * .6) / 16) ** 2) * np.clip(d / 30, 0, 1), 12), 'NECK', 'NECK.gloss', 700, 80)

# ---- kimono
fold = lambda x, y: 5 * np.sin((x * .5 + y) * .045)
put(sheet('line', shape('LINE'), 16, lambda x, y, d: 16 + dome(d, 16, 16) + fold(x, y) * .6, 18), 'KIM', 'LINE', 700); put(sheet('coll', shape('COLL'), 9, lambda x, y, d: 28 + 15 * edge(d, 16), 28, 8), 'KIM', 'COLL', 900, 80); put(sheet('robe', shape('ROBE'), 18, lambda x, y, d: 14 + dome(d, 20, 12) + fold(x, y), 16), 'KIM', 'ROBE', 600)
q = G.curve(((2, 1262), (130, 1276), (270, 1294), (360, 1322), (440, 1376), (466, 1396)), False, 5); put(tube('pipe', [(x, -y, 46) for x, y in q], 4.4, 8), 'KIM', '$gold.chrome', 420)
def blossom(piece, n, x, y, r, a, z, cup, mat, layers=2, heart='$pollen.shiny'):
    for i in range(layers):
        k = r * (1, .64)[i]; t = a + i * .63
        def hh(X, Y, d, k=k, t=t, i=i): p = np.hypot(X - x, Y - y) / k; w = np.cos(5 * (np.arctan2(Y - y, X - x) - t)); return z + i * r * .1 + cup * r * p ** 1.6 - .1 * r * p * w
        put(sheet(n, G.flower(x, y, k, t, .16), k * .36, hh, r * .07, k * .24), piece, mat)
    put(orb(x, y, z + r * .16, r * .15, .7, 8), piece, heart)
    for i in range(5): t = a + i * 1.2566 + .3; put(orb(x + r * .3 * math.cos(t), y + r * .3 * math.sin(t), z + r * .3, r * .05, 1, 6), piece, heart)
for n in ('CRE1', 'CRE2'): x, y, r, a = SH[n][1]; blossom('KIM', n, x, y, r, a, 30, .12, n + '.shiny', 1, '$gold.chrome')

# ---- comb, ribbons, pins
top = 95
cb = shape('COMB'); tops = lambda x: np.interp(x, (4, 100, 200, 340, 440, 486), (410, 386, 352, 333, 346, 372))
put(sheet('comb', cb, 14, lambda x, y, d: np.full_like(d, top - 12.), 40, 8), 'COMB', 'COMB.gloss', 420)
xs = np.linspace(8, 478, 24); put(slab('band', [(x, -tops(x) - 3) for x in xs] + [(x, -min(tops(x) + 46, cb[:, 1].max())) for x in xs[::-1]], 16, 4, 2, top - 8), 'COMB', 'COMB.gloss', 420, 35)
for x in np.arange(14, 436, 21):       # its teeth
    c = cb[np.abs(cb[:, 0] - x) < 9]; y1 = c[:, 1].max() - 4; y0 = tops(x) + 40
    if y1 - y0 > 12: put(slab('tooth', [(x - 6.5, -y0), (x + 6.5, -y0), (x + 4, -y1), (x - 4, -y1)], 12, 3, 1, top - 9), 'COMB', 'COMB.gloss', 44, 40)
q = G.curve(((4, 410), (100, 386), (200, 352), (340, 333), (440, 346), (486, 372)), False, 5); put(tube('edge', [(x, -y - 3, top + 8) for x, y in q], 7, 8), 'COMB', '$gold.chrome', 420)
for x, y in ((60, 420), (150, 391), (240, 367), (330, 356), (410, 362)): put(orb(x, y, top + 12, 7, .7, 8), 'COMB', '$gold.chrome'); [put(orb(x + 11 * math.cos(t), y + 11 * math.sin(t), top + 11, 5, .6, 6), 'COMB', '$pearl.shiny') for t in np.arange(5) * 1.2566]
for n, z in (('RB1', 92), ('RB2', 106), ('RB3', 106)): put(sheet(n, shape(n), 8, lambda x, y, d, z=z: z + dome(d, 14, 16), 44, 7), 'RIB', n + '.gloss', 560)
for x, y, z in ((90, 489), (130, 488), (170, 490), (210, 493), (250, 500), (290, 508), (325, 520), (356, 522), (505, 412), (535, 417), (634, 463), (662, 488), (690, 510)) and [(a, b, 108 if a < 400 else 122) for a, b in ((90, 489), (130, 488), (170, 490), (210, 493), (250, 500), (290, 508), (325, 520), (356, 522), (505, 412), (535, 417), (634, 463), (662, 488), (690, 510))]: put(orb(x, y, z, 4.6, .5, 6), 'RIB', '$pearl.shiny')
def pin(n, z0, z1, r=6):
    q = G.curve(G.PINS[n], False, 6); m = len(q); put(tube(n, [(x, -y, z0 + (z1 - z0) * (i / m) + 8 * math.sin(math.pi * i / m)) for i, (x, y) in enumerate(q)], r, 10, radii=list(np.linspace(.6, 1.15, m))), n, n + '.chrome', 420)
pin('PIN1', 84, 104); put(orb(858, 421, 106, 25, .9, 16), 'PIN1', '$jade.shiny'); put(ring(833, 424, 104, 12, 4.5, (0, math.pi / 2, .2), 14), 'PIN1', '$gold.chrome'); put(orb(882, 416, 108, 7, 1, 8), 'PIN1', '$gold.chrome')
pin('PIN2', 88, 102)
for x, s in ((694, 11), (711, 16), (729, 19), (747, 16), (764, 11), (812, 11), (828, 16), (846, 16), (862, 11)): put(ring(x, 551, 102, s * .7, s * .42, (0, math.pi / 2, .35), 12, 6), 'PIN2', '$gold.chrome')
put(orb(882, 551, 102, 13, 1, 12), 'PIN2', '$coral.shiny'); pin('PIN3', 88, 104)
for n, k in (('ORN', 1.), ('KAN', 1.)):
    x, y, r, a = SH[n][1]; blossom('PIN3', n, x, y, r, a, 110 if n == 'ORN' else 114, .22, n + '.shiny', 2, '$pearl.shiny'); [put(orb(x + r * 1.02 * math.cos(t), y + r * 1.02 * math.sin(t), 112, r * .1, 1, 8), 'PIN3', '$pearl.shiny') for t in a + .63 + np.arange(5) * 1.2566]
# one pendant, hanging from its top: two rings, a coral bead and a long gold leaf
put(ring(0, 5, 0, 5, 1.6, (0, 0, 0), 8, 4), 'DANG', '$gold.chrome'); put(orb(0, 17, 0, 7.4, 1, 8), 'DANG', '$coral.shiny'); put(ring(0, 28, 0, 4.4, 1.5, (0, math.pi / 2, 0), 8, 4), 'DANG', '$gold.chrome')
q = G.curve(((0, 32), (0, 32), (7, 50), (9, 92), (0, 112), (0, 112), (-9, 92), (-7, 50)), True, 4); put(slab('leaf', [(x, -y) for x, y in q], 4, 1.4, 1, -2), 'DANG', '$gold.chrome', 90, 35)

# ---- the garden above: trees, moss, a maple leaf
def cloud(poly, balls, base): return lambda x, y, d: (base + np.max([np.sqrt(np.maximum(r * r - (x - a) ** 2 - (y - b) ** 2, 0)) * .62 for a, b, r in balls], 0)) * np.clip(.15 + d / 12, 0, 1)
balls = [(130, 40, 58), (210, 40, 60), (300, 24, 58), (390, 26, 62), (460, 20, 44), (110, 116, 52), (180, 122, 56), (258, 104, 58), (330, 80, 50), (240, 172, 44), (300, 166, 44)]
put(sheet('tree', shape('TREE'), 14, cloud(None, balls, 12), 14), 'TREE', 'TREE.matte', 1700, 40)
for i, (n, x, y, a, b) in enumerate(G.CLUMPS): blossom('FLT', n, x, y, (a + b) * .62, i * .7, 44 if n != 'B3' else 26, .3, '@.plain')
put(sheet('moss', shape('MOSS'), 18, lambda x, y, d: 8 + dome(d, 30, 16) + 4 * np.sin(x * .09) * np.sin(y * .08), 10), 'TREE', 'MOSS.matte', 600); put(sheet('path', shape('PATH'), 22, lambda x, y, d: 5 + dome(d, 14, 7), 6), 'TREE', 'PATH.matte', 240)
def mz(x, y, d):
    v = np.min([np.abs((x - 60) * (b - 236) - (y - 236) * (a - 60)) / math.hypot(a - 60, b - 236) + 60 * (((x - 60) * (a - 60) + (y - 236) * (b - 236)) < 0) for a, b in ((270, 268), (212, 309), (98, 386), (28, 396), (180, 196))], 0); r = np.hypot(x - 60, y - 236) / 220; return 16 + 26 * r ** 2 + np.minimum(v, 26) * .5
put(sheet('maple', shape('MAPLE'), 13, mz, 5), 'MAPLE', 'MAPLE.gloss', 700, 40)

# ---- the moon gate: a ring of lacquered blocks, gold studs, a lantern, and a garden behind the skin
q = G.curve(((604, 118), (604, 62), (630, 30), (672, 8), (730, 6), (800, 28), (866, 76), (916, 140), (944, 226), (952, 330), (948, 420)), False, 20); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))]); nb = 13
def at(t): i = np.interp(t * s[-1], s, np.arange(len(q))); j = min(int(i), len(q) - 2); p = q[j] + (q[j + 1] - q[j]) * (i - j); d = q[min(j + 2, len(q) - 1)] - q[max(j - 1, 0)]; d = d / np.hypot(*d); return p, np.array([d[1], -d[0]])
for i in range(nb):
    a, b = (i + .05) / nb, (i + .95) / nb; I, O = [], []
    for t in np.linspace(a, b, 4): p, n = at(t); I.append(p - n * 23); O.append(p + n * (26 if i % 2 else 21))
    put(slab('block', [(max(3, min(997, x)), -max(3, y)) for x, y in I + O[::-1]], 46 if i % 2 else 38, 6, 2), 'GATE', 'GATE.gloss', 130, 40); p, n = at((a + b) / 2)
    if i % 2: put(orb(*(p + n * 2), 47, 8, .6, 8), 'GATE', '$gold.chrome')
hole = shape('SKY'); q2 = even(hole, 13); put(tube('sill', [(x, -y, 8) for x, y in q2], 7, 8, True), 'GATE', '$gold.chrome', 700)
def flat(poly, z, piece, mat, tris=None): return put(slab(piece, [(x, -y) for x, y in poly], 6, 0, 1, z), piece, mat, tris, 30)
put(sheet('back', q2, 16, lambda x, y, d: -4 - 150 * edge(d, 46), 0, 13), 'SKYB', '$sky0.plain')       # a bowl: whichever way you look in, there is sky
fj = G.curve(((560, 330), (560, 330), (650, 262), (716, 178), (740, 166), (764, 178), (840, 262), (950, 330), (950, 330)), True, 6); flat(fj, -128, 'GARDEN', '$fuji.plain'); flat(G.curve(((690, 214), (690, 214), (716, 178), (740, 166), (764, 178), (792, 214), (792, 214), (772, 206), (758, 224), (740, 206), (722, 226), (708, 208)), True, 4), -121, 'GARDEN', '$snow.plain')
flat(G.curve(((540, 440), (540, 340), (640, 306), (760, 330), (860, 300), (1000, 326), (1000, 440)), True, 6), -104, 'GARDEN', '$hill1.plain'); flat(G.curve(((560, 470), (600, 360), (720, 356), (840, 372), (960, 340), (1010, 470)), True, 6), -60, 'GARDEN', '$hill2.plain')
px, py = 846, 352      # a three-storey pagoda on the hill
for i, (w, y) in enumerate(((50, 0), (40, -40), (31, -76))):
    flat([(px - w * .62, py + y), (px - w * .62, py + y - 26), (px + w * .62, py + y - 26), (px + w * .62, py + y)], -86, 'GARDEN', '$wall.plain'); r = G.curve(((px - w * 1.3, py + y - 24), (px - w * 1.3, py + y - 24), (px - w * .8, py + y - 30), (px - w * .4, py + y - 42), (px + w * .4, py + y - 42), (px + w * .8, py + y - 30), (px + w * 1.3, py + y - 24), (px + w * 1.3, py + y - 24), (px, py + y - 21)), True, 3); flat(r, -80, 'GARDEN', '$roof.shiny')
    for x in (-.3, .3): flat([(px + (x - .1) * w, py + y - 3), (px + (x - .1) * w, py + y - 18), (px + (x + .1) * w, py + y - 18), (px + (x + .1) * w, py + y - 3)], -79, 'GARDEN', '$lamp.glow')
put(tube('spire', [(px, -(py - 116), -78), (px, -(py - 156), -78)], 2.6, 6), 'GARDEN', '$gold.chrome')
put(tube('bough', [(960, -250, -26), (896, -262, -30), (840, -300, -32), (786, -292, -30)], 7, 8, radii=[1.3, 1, .7, .4]), 'GARDEN', '$bark.shiny', 200)
for x, y, r in ((900, 246, 26), (872, 276, 24), (842, 288, 27), (812, 300, 20), (784, 290, 17), (886, 306, 21), (916, 280, 24)): o = orb(x, y, -28, r, .7, 9); put(o, 'GARDEN', '$bloom.shiny' if r > 21 else '$bloom2.shiny')
for x, y, r in ((640, 372, 26), (676, 384, 22), (706, 396, 24), (900, 392, 26)): put(orb(x, y, -40, r, .7, 9), 'GARDEN', '$bush.shiny')
# the lantern hangs from its top
put(tube('cord', [(0, 0, 0), (0, -26, 0)], 1.6, 6), 'LAMP', '$bark.shiny'); put(orb(0, 62, 0, 30, 1, 16), 'LAMP', '$lamp.glow')
for y in range(38, 92, 8): R = 30.5 * math.sqrt(max(0, 1 - ((y - 62) / 30.5) ** 2)); put(ring(0, y, 0, R, 1.5, (math.pi / 2, 0, 0), 18, 4), 'LAMP', '$lamp2.plain')
for y, r in ((31, 15), (93, 15)): bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=r, depth=8, location=(0, -y, 0), rotation=(math.pi / 2, 0, 0)); put(bpy.context.object, 'LAMP', '$gold.chrome', None, 35)
put(tube('tail', [(0, -97, 0), (0, -112, 0), (0, -128, 0)], 4, 6, radii=[.5, 1, 1.3]), 'LAMP', '$coral.shiny')

# ---- branch and blossoms at her neck
for w, p in G.BRANCH: q = G.curve(p, False, 5); m = len(q); put(tube('b', [(x, -y, 14 + 3 * math.sin(i * 1.7)) for i, (x, y) in enumerate(q)], w * .62, 8, radii=[(1 - .45 * i / m) * (1 + .12 * math.sin(i * 2.3)) for i in range(m)]), 'BRA', 'BRA.gloss', 260)
for i, (n, x, y, r, a, _) in enumerate(G.FLOWERS): blossom('FLA' if i < 5 else 'FLB', n, x, y, r, a, {'F6': 84, 'F8': 62}.get(n, 30), .3, '@.plain')
blossom('FLW', 'FLW', 0, 0, 40, 0, 0, .34, '$bloom.shiny', 1)       # a loose one, for the branch that grows round the arm
export('geisha')
