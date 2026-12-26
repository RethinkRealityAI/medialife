"""Pineapple skull: everything that comes out of the pine drawing, plus its props. Run: python3 scripts/build-living-ink/blender/pine.py
The outlines, leaves, scales and teeth are the ones traced in ../pine.py (run that first), so the flat drawing and the solids share their edges.
Writes art/pine/model.glb and art/pine/rig.js (where every leaf and scale is held, so the scene can move them one by one).

All pieces are held at one point, (CX, HY) in the art, and wrap round the arm: z = 0 is the skin at that point."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ink3d import *
import importlib.util as _iu; _sp = _iu.spec_from_file_location('pine_art', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../pine.py')); T2 = _iu.module_from_spec(_sp); _sp.loader.exec_module(T2)
reset(); A = Art('pine'); H, W = A.h, A.w; HY = 743; D = .62; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

# ------------------------------------------------------------------ the arm under the drawing (same sums as tube() and surf() in tattoo.js)
E = np.float32(A.def_['edges']); ys = np.arange(H); eL, eR = np.interp(ys, E[:, 0], E[:, 1]), np.interp(ys, E[:, 0], E[:, 2]); ARMC, ARMA = (eL + eR) / 2, (eR - eL) / 2 + 8; CX = float(ARMC[HY])
def armz(x, y):
    y = np.clip(y, 0, H - 1); c, a = np.interp(y, ys, ARMC), np.interp(y, ys, ARMA); u = np.clip((x - c) / a, -.985, .985); return D * (a * (np.sqrt(1 - u * u) - .8) - ARMA[HY] * .2)
AZ = armz(xx, yy).astype(np.float32)

def curve(pts, n=10, closed=True):
    """smooth line through points"""
    P = np.float32(pts); m = len(P); out = []
    for i in range(m if closed else m - 1):
        p = [P[(i + j) % m] if closed else P[min(max(i + j, 0), m - 1)] for j in (-1, 0, 1, 2)]
        for t in np.arange(n) / n: out.append(.5 * (2 * p[1] + (p[2] - p[0]) * t + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * t * t + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * t ** 3))
    if not closed: out.append(P[-1])
    return np.float32(out)
def fill(poly, img=None, v=1):
    m = np.zeros((H, W), np.uint8) if img is None else img; cv2.fillPoly(m, [np.round(np.float32(poly) * 16).astype(np.int32)], v, shift=4); return m
def bump(x, y, sx, sy, h): return h * np.exp(-((xx - x) / sx) ** 2 - ((yy - y) / sy) ** 2)
def ridge(pts, s, h):
    m = np.ones((H, W), np.uint8); cv2.polylines(m, [np.int32(curve(pts, closed=False))], False, 0); return h * np.exp(-(cv2.distanceTransform(m, cv2.DIST_L2, 5) / s) ** 2)
def step(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def blur(a, s): return cv2.GaussianBlur(a.astype(np.float32), (0, 0), s)
def rise(d, r, h): return np.where(d > 0, h * np.sqrt(np.clip(1 - (1 - np.clip(d / r, 0, 1)) ** 2, 0, 1)), d * 3)

def relief(name, Z, d, base, step_=5, soft=0):
    """a solid between base and the height map Z (both z in model px), inside d > 0"""
    m = d > 0; yv, xv = np.where(m)
    def f(X, Y, Q): return np.minimum(np.minimum(_at2(Z, X, Y) - Q, Q - _at2(base, X, Y)), _at2(d, X, Y) * 2)
    o = field(name, f, (xv.min() - 9, -yv.max() - 9, float(base[m].min()) - 6), (xv.max() + 9, -yv.min() + 9, float(Z[m].max()) + 9), step_)
    bm = bmesh.new(); bm.from_mesh(o.data); left = set(bm.verts); best = set()                              # keep the one big piece, drop crumbs
    while left:
        q = [left.pop()]; isle = set(q)
        while q:
            for e in q.pop().link_edges:
                for v in e.verts:
                    if v in left: left.discard(v); isle.add(v); q.append(v)
        if len(isle) > len(best): best = isle
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in best], context='VERTS'); bm.to_mesh(o.data); bm.free(); return smooth(o, 3, .5)
def _at2(img, X, Y): return cv2.remap(img.astype(np.float32), X.reshape(X.shape[0], -1).astype(np.float32), -Y.reshape(Y.shape[0], -1).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).reshape(X.shape)
def normals(o, Z, s=3):
    """light follows the smooth height map, not the triangles"""
    Zb = blur(Z, s); gy, gx = np.gradient(Zb); me = o.data; v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); n0 = np.empty_like(v).ravel(); me.vertices.foreach_get('normal', n0); n0 = n0.reshape(-1, 3)
    X, Y = v[:, :1], v[:, 1:2]; n = np.concatenate([-_at2(gx, X, Y), _at2(gy, X, Y), np.ones_like(X)], 1); n /= np.linalg.norm(n, axis=1)[:, None]; k = np.clip((n0[:, 2:] - .15) / .3, 0, 1) * (np.sum(n * n0, 1, keepdims=True) > .55)
    n = n * k + n0 * (1 - k); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-6)[:, None]; me.normals_split_custom_set_from_vertices(n.tolist())
solidify = mesh

# ------------------------------------------------------------------ the outlines, traced over the drawing
CAP, SKULL, EYEL, EYER, NOSE, TU, TL, JAW, RAML, RAMR, CVL, CVR = [T2.curve(getattr(T2, n)).astype(np.float32) for n in 'CAP SKULL EYEL EYER NOSE TU TL JAW RAML RAMR CVL CVR'.split()]
EGL, EGR = [[T2.curve(q).astype(np.float32) for q in g] for g in ((T2.EGL, T2.EGL2), (T2.EGR, T2.EGR2))]

# ------------------------------------------------------------------ height maps (z of the front, model px)
dCap = dist(fill(CAP), 2); dSk = dist(fill(SKULL), 2.5); mJaw = fill(JAW) | fill(TL); mJawAll = mJaw | fill(RAMR) | fill(RAML); dJ = dist(mJawAll, 2.5)
head = fill(CAP) | fill(SKULL) | fill(TU) | mJaw; dHead = dist(head, 4); form = rise(dHead, 190, 118)
arch = lambda x: 120 - 95 * (1 - np.sqrt(np.clip(1 - ((x - 436) / 218.) ** 2, .02, 1)))          # how far the teeth stand out
meet = lambda x: np.interp(x, [246, 262, 316, 366, 433, 503, 560, 606, 622], [1290, 1298, 1328, 1354, 1372, 1353, 1326, 1300, 1290]); under = lambda x: np.interp(x, [q[0] for q in T2.LOWER], [q[1] + q[3] * .45 for q in T2.LOWER])   # where the rows of teeth meet, and where the lower gums start
Zs = AZ + np.minimum(form, rise(dSk, 100, 140)) + 14
Zs += bump(460, 775, 230, 90, 18) + ridge([(204, 880), (240, 842), (310, 818), (390, 811), (442, 836)], 24, 30) + ridge([(478, 840), (520, 806), (590, 794), (670, 795), (738, 838)], 24, 30) + bump(462, 850, 34, 34, 10)
Zs += ridge([(462, 870), (458, 930), (450, 985)], 22, 26) + ridge([(204, 1026), (250, 1050), (310, 1056), (362, 1082)], 22, 32) + ridge([(764, 1006), (716, 1046), (640, 1052), (580, 1080)], 22, 34) + bump(440, 1215, 190, 52, 34)
for x, y, w, h in T2.UPPER: Zs += bump(x, y - h - 8, w * .8, 26, 9)            # tooth roots
def sink(poly, floor, soft, lip=9, extra=0):
    """carve a hole with steep sides down to the arm + floor"""
    global Zs; d = dist(fill(poly), 2); Zs = Zs + lip * np.exp(-((d + 9) / 10) ** 2); k = step(-3, soft, d); Zs = Zs * (1 - k) + (AZ + floor + extra) * k
for e, g in ((EYEL, EGL), (EYER, EGR)): dg = dist(fill(g[0]) | fill(g[1]), 3); sink(e, 14, 22, extra=rise(np.maximum(dg, 0), 34, 26))
sink(NOSE, 26, 17, 6, ridge([(448, 1015), (446, 1090), (441, 1165)], 9, 42)); sink(CVL, 24, 13, 4); sink(CVR, 26, 13, 4)
crack = ridge([(650, 742), (636, 768), (648, 784), (630, 806)], 3.4, 9) + ridge([(648, 784), (668, 794)], 3, 7) + ridge([(262, 800), (276, 815), (268, 832)], 3, 7); Zs -= crack
Zs = blur(Zs, 1.6)
capform = AZ + rise(dCap, 150, 128) + 24 + bump(470, 600, 260, 130, 24)
Zp = blur(np.where(yy > 650, np.maximum(capform, blur(np.where(dSk > 6, Zs, capform), 9) + 16), capform), 5); Zp = np.where(dCap > 0, Zp, AZ + 24)
hemcut = blur(rise(np.clip(dCap, -5, 40), 16, 16) - 16, 1) * (yy > 665)
Zj = AZ + np.minimum(rise(dist(head | mJawAll, 4), 190, 118), rise(dJ, 52, 104)) * .94 + ridge([(296, 1452), (370, 1492), (440, 1499), (520, 1486), (600, 1430)], 26, 20) + bump(440, 1494, 60, 24, 14); Zj = np.where(yy < 1340, np.minimum(Zj, AZ + 62 + 60 * step(1255, 1345, yy)), Zj)
Zj = np.where(yy < 1190, np.minimum(Zj, AZ + 62 - 44 * step(1190, 1090, yy)), Zj); gum = step(14, -14, yy - under(xx)) * step(236, 262, xx) * step(636, 612, xx); Zj = np.minimum(Zj, 1e3 * (1 - gum) + (arch(xx) - 14) * gum); Zj = blur(Zj, 2)

# ------------------------------------------------------------------ skull, teeth, jaw
o = use(relief('skull', Zs, dSk, AZ - 26, 4.5), 'S', '@.matte', 4800, 180); normals(o, Zs, 2)
def ellip(name, c, r, rot=0, tilt=0, p=.62, n=(10, 7)):
    """a rounded block (superellipsoid)"""
    s = lambda a: math.copysign(abs(a) ** p, a); V, F = [], []; nu, nv = n
    for j in range(1, nv):
        b = -math.pi / 2 + math.pi * j / nv
        for i in range(nu): a = i / nu * 2 * math.pi; V.append((s(math.cos(b)) * s(math.cos(a)), s(math.sin(b)), s(math.cos(b)) * s(math.sin(a))))
    V += [(0, -1, 0), (0, 1, 0)]; q = len(V)
    for j in range(nv - 2):
        for i in range(nu): a, b_ = j * nu + i, j * nu + (i + 1) % nu; F.append((a, b_, b_ + nu, a + nu))
    for i in range(nu): F.append((q - 2, (i + 1) % nu, i)); F.append((q - 1, (nv - 2) * nu + i, (nv - 2) * nu + (i + 1) % nu))
    V = [(x * r[0] * (1 + .12 * y * tilt), y * r[1], z * r[2]) for x, y, z in V]; o = mesh(name, V, F); o.rotation_euler = (0, rot, 0); o.location = c; return o
for g, name, piece, back, sz, tilt in ((T2.UPPER, 'tu', 'S', 10, 23, 1), (T2.LOWER, 'tl', 'J', 17, 20, -1)):
    for k, (x, y, w, h) in enumerate(g):
        ph = math.asin(max(-.9, min(.9, (x - 434) / 200)))
        use(ellip(name, (x, -y, float(arch(x)) - back), (w / max(math.cos(ph), .6) * .98, h, sz), ph * .8, tilt), piece, '#ffc233.metal' if (name, k) == ('tu', 9) else name.upper() + '.shiny', None, 60)
mouth = fill(curve([(256, 1262), (285, 1214), (360, 1256), (435, 1274), (520, 1254), (598, 1214), (612, 1300), (590, 1358), (510, 1396), (430, 1422), (350, 1400), (280, 1350)])); dM = dist(mouth, 2); Zm = np.maximum(np.minimum(arch(xx) - 44, 200), AZ + 14).astype(np.float32) - 46 * step(10, 55, yy - meet(xx))
use(relief('mouth', Zm, dM, AZ - 20, 8), 'S', '#34101f.matte', 420, 40)
o = use(relief('jaw', Zj, dJ, AZ - 26, 5), 'J', 'JAW.matte', 1500, 180); normals(o, Zj, 2)
use(ellip('tongue', (434, -1392, 62), (84, 24, 26), 0, 0, .9, (14, 8)), 'J', '#ef5a7a.gloss', None, 60)

# ------------------------------------------------------------------ the pineapple: a body, and one plump thorny scale on every drawn diamond
Zcap = Zp + hemcut
o = use(relief('cap', Zcap, dCap, np.where(yy > 1500, AZ, AZ - 26).astype(np.float32), 6), 'CAP', '@.matte', 1100, 180); normals(o, Zcap, 3)
gy, gx = np.gradient(blur(Zp, 9)); ARC = np.cumsum(np.sqrt(1 + np.minimum(gx, 9) ** 2), 1)                 # how far along the fruit's skin each pixel is
def along(x, y): return float(ARC[int(y), int(min(max(x, 0), W - 1))])
SC = [(x, y, min(max((along(x + w, y) - along(x - w, y)) / 2, w), 54), h) for x, y, w, h in T2.SCALES]     # widths measured on the round fruit, not on the flat drawing
OWN = [f'S{i + 1}' for i in range(len(SC))]; US = [along(q[0], q[1]) for q in SC]
for j, y in enumerate((470, 520, 570, 620, 670, 722, 772)):                                                  # carry the pattern on down both side walls, which the drawing does not show
    row_ = [(u - q[2], u + q[2], i) for i, (u, q) in enumerate(zip(US, SC)) if abs(q[1] - y) < 40 and i < len(OWN)]
    for sgn, (u, i) in ((-1, min((a, i) for a, b, i in row_)), (1, max((b, i) for a, b, i in row_))):
        for n in range(3):
            q = u + sgn * (12 + 60 * n + 10 * (j % 2)); X = int(np.searchsorted(ARC[y], q))
            if 3 < X < W - 3 and dCap[y, X] > .6: SC.append((X, y, 42, 40)); OWN.append(OWN[i])
part = A.part; rigS = []; gy, gx = np.gradient(blur(Zp, 14)); US = [along(q[0], q[1]) for q in SC]
def cell(i, n=18, gap=1.4):
    """a diamond with soft corners, pushed in where its neighbours start"""
    x, y, w, h = SC[i]; out = []
    for k in range(n):
        a = k / n * 2 * math.pi; c, s = math.cos(a), math.sin(a); e = 1.2; r = 1.34 / ((abs(c) / w) ** e + (abs(s) / h) ** e) ** (1 / e)
        for j, (X, Y, W2, H2) in enumerate(SC):
            if j == i: continue
            f = lambda q: ((abs(q * c) / w) ** e + (abs(q * s) / h) ** e) ** (1 / e) - ((abs(US[i] + q * c - US[j]) / W2) ** e + (abs(y + q * s - Y) / H2) ** e) ** (1 / e)
            if f(r) > 0:
                lo, hi = 0, r
                for _ in range(14): m = (lo + hi) / 2; lo, hi = (lo, m) if f(m) > 0 else (m, hi)
                r = min(r, lo)
        r = max(r - gap, 8); out.append((c * r, s * r))
    return np.float32(out)
for i, (x, y, w, h) in enumerate(SC):
    P = cell(i); x_, y_ = int(min(max(x, 0), W - 1)), int(y); N = Vector((-gx[y_, x_], gy[y_, x_] * .35, 1)).normalized(); z0 = float(blur(Zp, 6)[y_, x_]); T = Vector((1, 0, 0)); T = (T - N * T.dot(N)).normalized(); B = N.cross(T); org = Vector((x, -y, z0 - 6)); size = min(w, h) / 46; n = len(P)
    rings = [(1, -22), (1, 5), (.95, 15), (.8, 25), (.5, 32), (.2, 35)]; V, F = [], []
    for k, z in rings:
        for px, py in P:
            V.append(org + (T * float(px) + B * float(-py)) * k + N * (z * size))
    V.append(org + N * (35 * size)); m = len(rings)
    for j in range(m - 1):
        for k in range(n): a, b = j * n + k, j * n + (k + 1) % n; F.append((a, a + n, b + n, b))
    for k in range(n): F.append(((m - 1) * n + k, len(V) - 1, (m - 1) * n + (k + 1) % n))
    use(solidify('scale', V, F), 'SC', '@.shiny', None, 62)
    # the thorn: a little curved claw growing out of the lower half and hooking up
    L = 30 * size; V, F = [], []; sec = 4; st = 4
    for j in range(st):
        t = j / (st - 1); r = 11 * size * (1 - t) ** .8 + .4; c = org + B * (-h * .1 + L * (.1 * t + .95 * t * t)) + N * ((27 + 34 * t - 10 * t * t) * size)
        for k in range(sec): a = k / sec * 2 * math.pi; V.append(c + T * (math.cos(a) * r * 1.25) + (B * math.sin(a) + N * 0) * r)
    for j in range(st - 1):
        for k in range(sec): a, b = j * sec + k, j * sec + (k + 1) % sec; F.append((a, b, b + sec, a + sec))
    F.append(tuple(range(sec))[::-1]); F.append(tuple((st - 1) * sec + k for k in range(sec)))
    use(solidify('thorn', V, F), 'SC', '$thorn.plain', None, 50)
    rigS.append([x, y, round(z0 - 6, 1), *[round(v, 3) for v in N], part[OWN[i]]['id']])

# ------------------------------------------------------------------ the crown: every drawn leaf as a thick, folded, pointed blade, and more of them behind and in front
RISE = [(46, 74, 88, 98), (48, 78, 88, 100), (62, 96, 98, 100), (72, 106, 104, 98), (58, 106, 110, 98), (52, 112, 118, 106), (50, 120, 132, 118)]                      # height off the skin along the spine, by tier
def blade(poly, S, j):
    """how far the drawn outline is to the left and right of the spine there"""
    a, b = S[max(j - 1, 0)], S[min(j + 1, len(S) - 1)]; t = (b - a)[:2]; t = t / max(np.linalg.norm(t), 1e-6); nrm = np.float32([t[1], -t[0]]); out = []; P = poly; Q = np.roll(P, -1, 0); d = Q - P; o = P - S[j, :2]
    den = nrm[0] * d[:, 1] - nrm[1] * d[:, 0]; den = np.where(np.abs(den) < 1e-9, 1e-9, den); u = (o[:, 0] * d[:, 1] - o[:, 1] * d[:, 0]) / den; v = (o[:, 0] * nrm[1] - o[:, 1] * nrm[0]) / den; hit = u[(v >= 0) & (v <= 1)]
    return [float(min(hit[hit > 0], default=1)), float(min(-hit[hit < 0], default=1))]
LV = [(n, T2.curve(o).astype(np.float32), None, [(x, y, z) for (x, y), z in zip(sp, RISE[t])], t, 1) for n, k, t, o, sp in T2.LEAVES]
#       behind, filling between the tiers, for when you look from the side: colour of leaf, half width, spine with height
LV += [(n, None, w, q, t, 0) for n, w, q, t in (
      ('L4', 24, [(450, 236, 24), (400, 218, 44), (355, 204, 52), (306, 200, 60)], 1), ('L5', 26, [(470, 262, 24), (530, 244, 44), (580, 230, 52), (630, 222, 60)], 1), ('L6', 26, [(460, 306, 28), (390, 290, 50), (320, 276, 58), (246, 268, 66)], 2), ('L7', 28, [(480, 320, 28), (560, 300, 50), (630, 286, 60), (700, 294, 66)], 2),
      ('L8', 28, [(460, 360, 34), (370, 346, 58), (280, 336, 66), (200, 346, 72)], 3), ('L9', 28, [(560, 380, 40), (640, 356, 66), (700, 360, 72), (742, 400, 70)], 3), ('L13', 26, [(420, 410, 60), (330, 402, 84), (250, 400, 88), (180, 430, 80)], 4), ('L2', 20, [(476, 190, 20), (466, 140, 40), (446, 100, 56), (424, 70, 66)], 0), ('L3', 20, [(490, 190, 20), (506, 140, 40), (526, 104, 56), (540, 76, 66)], 0))]
rigL = []; Zfruit = blur(Zp, 4) - AZ
for i, (p, poly, w, pts, tier, drawn) in enumerate(LV):
    Q = np.float32([(x, y, float(armz(x, y)) + (max(z, float(Zfruit[int(y), int(x)]) + (30 + 5 * tier if drawn else 8)) if dCap[int(y), int(x)] > 4 else z)) for x, y, z in pts]); S = curve(Q, 5, False); n = len(S); V, F = [], []
    if poly is not None: wide = np.float32([blade(poly, S, j) for j in range(n)]); wide = np.minimum(wide, 64); wide = cv2.GaussianBlur(wide, (1, 0) if False else (1, 5), 0); wide[-1] = .6
    for j in range(n):
        t = j / (n - 1); c = Vector((float(S[j, 0]), -float(S[j, 1]), float(S[j, 2]))); a, b = S[max(j - 1, 0)], S[min(j + 1, n - 1)]; T = Vector((float(b[0] - a[0]), -float(b[1] - a[1]), float(b[2] - a[2]))).normalized(); side = Vector((T.y, -T.x, 0)).normalized(); N = side.cross(T).normalized(); N = -N if N.z < 0 else N
        if poly is None: hr = hl = w * min(1, .5 + 1.9 * t) * (1 - t ** 2.3) ** .8 + .6
        else: hl, hr = [float(v) * min(1, .35 + 3 * t) for v in wide[j]]                                      # narrow at the root, which tucks in under the leaf above
        th = 5 + 11 * (1 - t); gl, gr = hl * .3, hr * .3
        for u, v in ((-hr, gr), (-hr * .5, gr * .22), (0, 0), (hl * .5, gl * .22), (hl, gl), (hl * .55, gl * .3 - th), (0, -th - 3), (-hr * .55, gr * .3 - th)): V.append(c + side * -u + N * v)
    m = 8
    for j in range(n - 1):
        for k in range(m): a, b = j * m + k, j * m + (k + 1) % m; F.append((a, b, b + m, a + m))
    F.append(tuple(range(m))[::-1]); F.append(tuple((n - 1) * m + k for k in range(m)))
    use(solidify('leaf', V, F), 'CR', '@.plain', None, 40); mid = np.mean([tuple(v) for v in V], 0); d = Q[-1] - Q[0]
    rigL.append([*[round(float(v), 1) for v in (Q[0][0], Q[0][1], Q[0][2])], round(float(d[0]), 1), round(float(-d[1]), 1), part[p]['id'], tier, drawn, *[round(float(v), 1) for v in mid]])

# ------------------------------------------------------------------ the shades (origin = the bridge of the nose)
def lens(cx, w, h, flip): P = np.float32([(-.5, -.40), (-.36, -.5), (0, -.52), (.36, -.5), (.5, -.42), (.5, -.12), (.4, .26), (.18, .49), (-.1, .5), (-.36, .3), (-.49, -.02)]); P[:, 0] *= flip; return curve(P * (w, h) + (cx, 0))
G0 = (470, 300); img = lambda p: np.float32(p) + G0
def gm(polys): m = np.zeros((600, 940), np.uint8); [cv2.fillPoly(m, [np.round(img(p) * 16).astype(np.int32)], 1, shift=4) for p in polys]; return m
Lo, Ro = lens(-152, 292, 212, -1), lens(152, 292, 212, 1); Li, Ri = lens(-152, 236, 156, -1), lens(152, 236, 156, 1)
bridge = curve([(-60, -84), (0, -74), (60, -84), (60, -44), (22, -46), (0, -50), (-22, -46), (-60, -44)]); horn = lambda s: curve([(s * 250, -104), (s * 296, -112), (s * 318, -98), (s * 306, -72), (s * 280, -58), (s * 250, -60)])
fm = gm([Lo, Ro, bridge, horn(1), horn(-1)]) & (1 - gm([Li, Ri])); BEND = lambda x: -.00105 * x * x
def warp(o):
    for v in o.data.vertices: v.co.x -= G0[0]; v.co.y += G0[1]; v.co.z += BEND(v.co.x)
    return o
use(warp(smooth(puff('frame', fm, 15, 17, .8, step=4.2), 3)), 'GLASSES', '$frame.shiny', 1700, 70)
use(warp(puff('lens', cv2.dilate(gm([Li, Ri]), np.ones((9, 9))), 90, 16, .2, step=6)), 'LENS', '#1a1030.plain', 500, 180)
for s in (-1, 1):
    for z in (0,): use(ellip('rivet', (s * 288, 90, float(BEND(288)) + 17), (9, 9, 6), 0, 0, 1, (10, 6)), 'GLASSES', '$rivet.metal', None, 80)
    S = curve([(300 * s, 88, float(BEND(300)) + 4), (316 * s, 90, float(BEND(300)) - 40), (318 * s, 84, -190), (314 * s, 58, -262), (308 * s, 26, -300)], 4, False); V, F = [], []
    for j, q in enumerate(S):
        t = j / (len(S) - 1); r1, r2 = 7, 17 - 6 * t
        for a in range(8): V.append((q[0] + r1 * math.cos(a / 8 * 2 * math.pi), q[1] + r2 * math.sin(a / 8 * 2 * math.pi), q[2]))
    for j in range(len(S) - 1):
        for k in range(8): a, b = j * 8 + k, j * 8 + (k + 1) % 8; F.append((a, b, b + 8, a + 8))
    F.append(tuple(range(8))[::-1]); F.append(tuple((len(S) - 1) * 8 + k for k in range(8))); use(solidify('temple', V, F), 'GLASSES', '$frame.shiny', None, 60)

# ------------------------------------------------------------------ pineapple slices: soft flesh in twelve pieces, a core hole, a thorny rind
def slice_(name, piece, a0=None):
    def cut(X, Y): return 1e3 if a0 is None else np.minimum(X * math.sin(a0) + Y * math.cos(a0), -X * math.sin(-a0) * -1 * -1 + Y * math.cos(a0))
    def flesh(X, Y, Z):
        r, a = np.hypot(X, Y), np.arctan2(Y, X); g = np.abs(np.sin(a * 6)); t = 15 - 5.5 * np.exp(-(g / .22) ** 2) * step(34, 60, r) + 1.6 * np.sin(r * .16 + 3 * np.sin(a * 6)); q = np.minimum(100 - r, r - 33 - 3 * g); e = 9; f = e - np.sqrt(np.maximum(e - q, 0) ** 2 + np.maximum(np.abs(Z) - t + e, 0) ** 2); f = np.where((q > e) & (np.abs(Z) < t - e), np.minimum(q, t - np.abs(Z)), f); return np.minimum(f, cut(X, Y))
    def rind(X, Y, Z):
        r, a = np.hypot(X, Y), np.arctan2(Y, X); b = np.abs(np.sin(a * 9)); R = 114 + 9 * b * np.clip(1 - (Z / 22) ** 2, 0, 1); q = np.minimum(R - r, r - 97); e = 6; t = 18; f = e - np.sqrt(np.maximum(e - q, 0) ** 2 + np.maximum(np.abs(Z) - t + e, 0) ** 2); return np.minimum(np.where((q > e) & (np.abs(Z) < t - e), np.minimum(q, t - np.abs(Z)), f), cut(X, Y))
    b = 128; use(field(name + 'f', flesh, (-b, -b, -26), (b, b, 26), 4.4), piece, '$flesh.shiny', 540 if a0 is None else 420, 55); use(field(name + 'r', rind, (-b, -b, -26), (b, b, 26), 4.4), piece, '$rind.plain', 400 if a0 is None else 300, 55)
slice_('ring', 'RING')

# ------------------------------------------------------------------ the cocktail umbrella (origin = the tip of its stick, which stands up along y)
N, M = 40, 5; V, F = [], []; R, top = 118, 268
for side_ in (0, 1):
    for j in range(M + 1):
        t = j / M
        for i in range(N): a = i / N * 2 * math.pi; seg = abs(math.sin(a * 4)); r = R * t * (1 - .075 * seg * t * t); z = top - 62 * t ** 1.55 + 7 * seg * t * (1 - .3 * t) - side_ * 5; V.append((math.cos(a) * r, z, math.sin(a) * r))
Fa, Fb = [], []
for s in (0, 1):
    for j in range(M):
        for i in range(N): b0 = s * (M + 1) * N; a, b = b0 + j * N + i, b0 + j * N + (i + 1) % N; (Fa if (i // 5) % 2 else Fb).append((a, b, b + N, a + N))
for i in range(N): a, b = M * N + i, M * N + (i + 1) % N; o = (M + 1) * N; (Fa if (i // 5) % 2 else Fb).append((a, b, b + o, a + o))
for f, m in ((Fa, '$um1.plain'), (Fb, '$um2.plain')): u = solidify('canopy', V, f); bm = bmesh.new(); bm.from_mesh(u.data); [bm.verts.remove(v) for v in list(bm.verts) if not v.link_faces]; bm.to_mesh(u.data); bm.free(); use(u, 'UMB', m, None, 30)
use(tube('stick', [(0, 0, 0), (0, 90, 0), (0, 180, 0), (0, 266, 0)], 5.5, 8), 'UMB', '#e8b878.plain', None, 60); use(ellip('knob', (0, 276, 0), (9, 11, 9), 0, 0, 1, (10, 6)), 'UMB', '$rivet.metal', None, 80)

# ------------------------------------------------------------------ the splash: a crown of juice right round the arm (origin = the arm's middle, y = along the arm)
rng = np.random.RandomState(4); FN = 15; fa = [(i + rng.uniform(-.22, .22)) / FN * 2 * math.pi for i in range(FN)]; fh = [rng.uniform(.62, 1) for _ in range(FN)]; RA = float(ARMA[HY]) + 26
def splash(X, Y, Z):
    ax, az_ = X / RA, Z / (RA * .74); r = np.hypot(ax, az_); a = np.arctan2(az_, ax); h = Y / 190.
    wall = 46 + 34 * np.cos(a * FN + 1) * 0 ; rr = 1.0 + .10 * h + .26 * h * h; f = (11 - np.abs(r - rr) * RA * .86); f = np.minimum(f, np.minimum(Y + 14, 58 - Y) * .8)
    for A_, H_ in zip(fa, fh):
        for t in np.linspace(.12, 1, 8):
            y = 200 * H_ * t; hh = y / 190.; q = RA * (1 + .10 * hh + .26 * hh * hh); f = smin(f, ball(X, Y, Z, (math.cos(A_) * q, y, math.sin(A_) * q * .74), 25 - 15 * t + (15 if t > .95 else 0)), 13)
    return f
use(smooth(field('splash', splash, (-640, -16, -480), (640, 226, 480), 10.5), 2), 'SPL', '$juice.shiny', 3800, 180)
use(ellip('drop', (0, 0, 0), (10, 10, 10), 0, 0, 1, (8, 5)), 'DROP', '$juice.shiny', None, 180)
for o, *_ in __import__('ink3d')._tagged:                                                                    # no stray points
    if any(v.normal.length < .5 for v in o.data.vertices): bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces or v.normal.length < .5], context='VERTS'); bm.to_mesh(o.data); bm.free(); print('cleaned', o.name)
export('pine')

# ------------------------------------------------------------------ the rig
js = lambda a: json.dumps(a, separators=(',', ':'))
SEAT = (468, 914); gyv, gxv = np.where(fm > 0); need = Zs[np.clip(gyv - G0[1] + SEAT[1], 0, H - 1), np.clip(gxv - G0[0] + SEAT[0], 0, W - 1)] - BEND(gxv - G0[0]); k = int(need.argmax()); print('glasses must sit at', need.max(), 'touching', gxv[k] - G0[0], gyv[k] - G0[1]); seat = [*SEAT, round(float(np.percentile(need, 99.7)) + 15, 1)]      # just clear of the brow
open(A.dir + '/rig.js', 'w').write('// Written by scripts/build-living-ink/blender/pine.py. HOLD: the art pixel every piece hangs from. LEAVES: root x, y, z, direction x, up, part id, tier, drawn?, middle x, up, z. SCALES: x, y, z, normal, part id. SEAT: where the shades rest. Art pixels.\n'
    + f'export const HOLD = [{CX:.2f}, {HY}];\nexport const LEAVES = {js(rigL)};\nexport const SCALES = {js(rigS)};\nexport const SEAT = {js(seat)};\n')
