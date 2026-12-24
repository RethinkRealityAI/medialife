"""Pineapple skull: everything that comes out of the pine drawing, plus its props. Run: python3 scripts/build-living-ink/blender/pine.py
Writes art/pine/model.glb, art/pine/rig.js (where every leaf and scale is held, so the scene can move them one by one) and redraws
art/pine/parts.png + the boxes in tattoo.json from the same outlines, so the flat colouring and the solids share clean edges.

All pieces are held at one point, (CX, HY) in the art, and wrap round the arm: z = 0 is the skin at that point."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ink3d import *
reset(); A = Art('pine'); H, W = A.h, A.w; HY = 1000; D = .62; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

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
CAP = curve([(157, 870), (168, 810), (163, 740), (190, 690), (260, 665), (345, 655), (430, 632), (500, 606), (590, 604), (680, 622), (735, 650), (780, 690), (800, 760), (800, 850), (805, 940), (806, 1000)], 8, False)
HEM = [(786, 1012), (752, 1000), (740, 968), (712, 962), (690, 988), (670, 1002), (645, 982), (616, 958), (592, 985), (566, 1000), (548, 965), (526, 942), (508, 960), (487, 968), (466, 955), (447, 947), (428, 978), (411, 1010), (390, 990), (366, 974), (343, 1004), (317, 1022), (297, 1004), (277, 993), (252, 1012), (229, 1028), (200, 1000), (172, 962), (158, 910)]
CAP = np.concatenate([CAP, np.float32(HEM)])
SKULL = curve([(216, 900), (204, 960), (197, 1040), (194, 1120), (202, 1200), (206, 1262), (228, 1304), (233, 1340), (229, 1400), (238, 1462), (264, 1492), (300, 1482), (352, 1500), (400, 1514), (455, 1520), (510, 1517), (560, 1506), (612, 1484), (654, 1494), (692, 1440), (705, 1385), (708, 1340), (765, 1292), (789, 1240), (787, 1170), (788, 1080), (772, 1000), (742, 900)])
EYEL = curve([(218, 1165), (222, 1118), (250, 1098), (320, 1090), (395, 1096), (440, 1112), (453, 1145), (442, 1200), (424, 1240), (395, 1268), (350, 1287), (300, 1278), (250, 1246), (228, 1212)])
EYER = curve([(511, 1160), (512, 1120), (540, 1096), (600, 1080), (675, 1077), (740, 1088), (768, 1110), (779, 1150), (775, 1200), (752, 1245), (710, 1280), (640, 1300), (580, 1282), (544, 1245), (522, 1200)])
EGL = curve([(222, 1180), (252, 1160), (330, 1158), (420, 1161), (437, 1180), (425, 1210), (380, 1226), (330, 1231), (280, 1226), (238, 1210)]); EGR = curve([(519, 1185), (550, 1166), (620, 1159), (700, 1160), (750, 1168), (752, 1196), (722, 1220), (670, 1236), (620, 1238), (565, 1227), (530, 1210)])
NOSE = curve([(458, 1266), (490, 1264), (506, 1290), (511, 1335), (526, 1380), (520, 1415), (495, 1438), (456, 1428), (425, 1440), (398, 1418), (389, 1380), (412, 1345), (430, 1300)])
CHL = curve([(254, 1334), (270, 1326), (291, 1345), (303, 1385), (297, 1430), (286, 1462), (268, 1466), (255, 1440), (250, 1390)]); CHR = curve([(610, 1395), (640, 1360), (678, 1346), (686, 1365), (680, 1410), (668, 1446), (644, 1476), (618, 1470), (607, 1435)])
TU = curve([(268, 1497), (300, 1480), (352, 1498), (400, 1512), (455, 1520), (510, 1515), (560, 1504), (612, 1483), (650, 1497), (638, 1540), (616, 1584), (560, 1600), (510, 1604), (455, 1607), (400, 1604), (345, 1594), (310, 1572), (276, 1542)]); TL = curve([(318, 1584), (345, 1596), (400, 1606), (455, 1609), (510, 1606), (560, 1602), (616, 1587), (622, 1606), (596, 1650), (540, 1660), (455, 1665), (375, 1655), (330, 1622)])
JAW = curve([(212, 1492), (222, 1560), (262, 1634), (340, 1703), (400, 1719), (465, 1724), (560, 1702), (640, 1652), (695, 1590), (721, 1545), (716, 1510), (707, 1501), (685, 1535), (640, 1588), (616, 1600), (560, 1604), (455, 1610), (345, 1598), (310, 1585), (285, 1560), (272, 1515), (262, 1489), (235, 1482)])

# ------------------------------------------------------------------ height maps (z of the front, model px)
dCap = dist(fill(CAP), 2); dSk = dist(fill(SKULL), 2.5); mJaw = fill(JAW) | fill(TL); RAMR = curve([(690, 1560), (716, 1520), (738, 1440), (752, 1345), (756, 1262), (738, 1240), (716, 1262), (708, 1400), (690, 1480), (655, 1560)]); RAML = curve([(212, 1500), (204, 1440), (207, 1370), (214, 1290), (228, 1250), (258, 1262), (262, 1400), (268, 1500), (266, 1560)]); mJawAll = mJaw | fill(RAMR) | fill(RAML); dJ = dist(mJawAll, 2.5)
head = fill(CAP) | fill(SKULL) | fill(TU) | mJaw; dHead = dist(head, 4); form = rise(dHead, 190, 118)
arch = lambda x: 118 - 95 * (1 - np.sqrt(np.clip(1 - ((x - 458) / 232.) ** 2, .02, 1)))          # how far the teeth stand out
Zs = AZ + np.minimum(form, rise(dSk, 100, 140)) + 14
Zs += bump(490, 1020, 230, 110, 18) + ridge([(214, 1118), (250, 1086), (320, 1072), (400, 1078), (452, 1106)], 26, 30) + ridge([(512, 1104), (560, 1076), (640, 1060), (720, 1066), (776, 1100)], 26, 30) + bump(482, 1125, 34, 40, 10)
Zs += ridge([(481, 1130), (478, 1200), (468, 1255)], 22, 26) + ridge([(222, 1262), (262, 1296), (330, 1314), (380, 1345)], 24, 32) + ridge([(778, 1262), (722, 1300), (640, 1326), (585, 1362)], 24, 34) + bump(458, 1470, 190, 62, 34)
for i in range(-4, 5): Zs += bump(460 + 185 * math.sin(math.radians(16 * i)), 1494 - 26 * (i / 4) ** 2, 13, 34, 9)            # tooth roots
def sink(poly, floor, soft, lip=9, extra=0):
    """carve a hole with steep sides down to the arm + floor"""
    global Zs; d = dist(fill(poly), 2); Zs = Zs + lip * np.exp(-((d + 9) / 10) ** 2); k = step(-3, soft, d); Zs = Zs * (1 - k) + (AZ + floor + extra) * k
for e, g in ((EYEL, EGL), (EYER, EGR)): dg = dist(fill(g), 3); sink(e, 14, 22, extra=rise(np.maximum(dg, 0), 34, 26))
sink(NOSE, 26, 17, 6, ridge([(468, 1300), (462, 1380), (457, 1432)], 9, 42)); sink(CHL, 30, 16, 3); sink(CHR, 34, 16, 3)
crack = ridge([(706, 1010), (690, 1035), (702, 1052), (682, 1076)], 3.4, 9) + ridge([(702, 1052), (722, 1062)], 3, 7) + ridge([(262, 1040), (276, 1056), (268, 1074)], 3, 7); Zs -= crack
Zs = blur(Zs, 1.6)
capform = AZ + rise(dCap, 150, 128) + 24 + bump(480, 830, 260, 150, 24)
ZsH = np.where(yy < 1060, np.where(dSk > -4, Zs, -1e3), -1e3); Zp = blur(np.where(yy > 880, np.maximum(capform, blur(np.where(dSk > 6, Zs, capform), 9) + 16), capform), 5); Zp = np.where(dCap > 0, Zp, AZ + 24)
hemcut = blur(rise(np.clip(dCap, -5, 40), 16, 16) - 16, 1) * (yy > 880)
Zj = AZ + np.minimum(rise(dist(head | mJawAll, 4), 190, 118), rise(dJ, 52, 104)) * .94 + ridge([(300, 1662), (380, 1700), (458, 1706), (545, 1692), (630, 1640)], 26, 20) + bump(458, 1700, 60, 26, 14); Zj = np.where(yy < 1580, np.minimum(Zj, AZ + 62 + 60 * step(1500, 1590, yy)), Zj)
Zj = np.where(yy < 1400, np.minimum(Zj, AZ + 62 - 44 * step(1400, 1310, yy)), Zj); gum = step(1628, 1600, yy) * np.exp(-((xx - 460) / 150) ** 4); Zj = np.minimum(Zj, 1e3 * (1 - gum) + (arch(xx) - 14) * gum); Zj = blur(Zj, 2)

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
for k in range(10):
    ph = math.radians(16 * k - 72); s = math.sin(ph); x = 460 + 187 * s; h = 47 - 9 * s * s; w = 27 * math.cos(ph) + 5.5; y = 1556 - 34 * s * s + (2 if k % 3 else -3)
    use(ellip('tu', (x, -y, float(arch(x)) - 10), (min(w, 26.5), h, 23), ph * .75, 1), 'S', '#ffc233.metal' if k == 6 else 'TU.shiny', None, 60)
for k in range(9):
    ph = math.radians(16.5 * k - 66); s = math.sin(ph); x = 466 + 158 * s; h = 33 - 6 * s * s; w = 23 * math.cos(ph) + 4.5; y = 1630 - 24 * s * s + (1.5 if k % 2 else -1.5)
    use(ellip('tl', (x, -y, float(arch(x)) - 17), (min(w, 22), h, 20), ph * .75, -1), 'J', 'TL.shiny', None, 60)
mouth = fill(curve([(262, 1500), (300, 1478), (455, 1505), (612, 1478), (655, 1498), (640, 1590), (600, 1668), (455, 1690), (330, 1665), (282, 1590)])); dM = dist(mouth, 2); Zm = np.maximum(np.minimum(arch(xx) - 44, 200), AZ + 14).astype(np.float32) - 46 * step(1585, 1635, yy)
use(relief('mouth', Zm, dM, AZ - 20, 9), 'S', '#34101f.matte', 420, 40)
o = use(relief('jaw', Zj, dJ, AZ - 26, 5), 'J', 'JAW.matte', 1500, 180); normals(o, Zj, 2)
use(ellip('tongue', (462, -1618, 62), (92, 30, 26), 0, 0, .9, (14, 8)), 'J', '#ef5a7a.gloss', None, 60)

# ------------------------------------------------------------------ the pineapple: a body, and one plump thorny scale on every drawn diamond
Zcap = Zp + hemcut
o = use(relief('cap', Zcap, dCap, np.where(yy > 1500, AZ, AZ - 26).astype(np.float32), 6), 'CAP', '@.matte', 1100, 180); normals(o, Zcap, 3)
#         x    y    half w, half h, the drawn part it belongs to (None: the nearest one)
SC = [(229, 966, 48, 62, 'S11'), (320, 962, 47, 62, 'S10'), (406, 952, 44, 62, 'S12'), (256, 884, 48, 60, 'S9'), (392, 868, 50, 58, 'S8'), (487, 906, 44, 62, 'S7'), (584, 872, 50, 62, 'S6'), (568, 944, 44, 58, 'S13'), (664, 940, 48, 64, 'S14'), (752, 948, 46, 62, 'S16'),
      (728, 846, 48, 60, 'S15'), (652, 796, 48, 60, 'S5'), (570, 752, 46, 58, 'S4'), (482, 806, 48, 58, None), (397, 768, 48, 58, 'S3'), (318, 838, 48, 60, 'S2'), (224, 800, 42, 50, 'S1'), (318, 742, 42, 48, None), (482, 706, 48, 54, 'S20'), (566, 660, 46, 50, 'S17'), (654, 678, 46, 58, 'S18'), (728, 728, 46, 62, 'S19'),
      (492, 632, 36, 34, None), (408, 690, 40, 42, None)]
gy, gx = np.gradient(blur(Zp, 9)); ARC = np.cumsum(np.sqrt(1 + np.minimum(gx, 9) ** 2), 1)                 # how far along the fruit's skin each pixel is
def along(x, y): return float(ARC[int(y), int(min(max(x, 0), W - 1))])
for x, y, w, h, _ in list(SC):                                                                              # carry the pattern on round both sides, where the drawing stops
    if y < 690 or any(abs(q[1] - y) < 48 and q[0] - x < -8 for q in SC): continue
    for n in (1, 2, 3):
        X = int(np.searchsorted(ARC[int(y)], along(x, y) - n * 90))
        if X > 160: SC.append((X, y, 46, 58, None))
for y, us in ((948, (142, 234)), (888, (97, 188, 280)), (830, (142, 234)), (772, (97, 188, 280)), (714, (142, 234))):
    for u in us:
        X = int(np.searchsorted(ARC[y], along(728, y) + u))
        if X < 802: SC.append((X, y, 48, 60, None))
part = A.part; named = [(i, s) for i, s in enumerate(SC) if s[4]]
def owner(i): return SC[i][4] or min(named, key=lambda q: math.hypot(q[1][0] - SC[i][0], q[1][1] - SC[i][1]))[1][4]
rigS, polyS = [], []; gy, gx = np.gradient(blur(Zp, 14)); US = [along(q[0], q[1]) for q in SC]
def cell(i, n=12, gap=2.6):
    """a diamond with soft corners, pushed in where its neighbours start"""
    x, y, w, h, _ = SC[i]; out = []
    for k in range(n):
        a = k / n * 2 * math.pi; c, s = math.cos(a), math.sin(a); e = 1.1; r = 1.13 / ((abs(c) / w) ** e + (abs(s) / h) ** e) ** (1 / e)
        for j, (X, Y, W2, H2, _) in enumerate(SC):
            if j == i: continue
            f = lambda q: ((abs(q * c) / w) ** e + (abs(q * s) / h) ** e) ** (1 / e) - ((abs(US[i] + q * c - US[j]) / W2) ** e + (abs(y + q * s - Y) / H2) ** e) ** (1 / e)
            if f(r) > 0:
                lo, hi = 0, r
                for _ in range(14): m = (lo + hi) / 2; lo, hi = (lo, m) if f(m) > 0 else (m, hi)
                r = min(r, lo)
        r = max(r - gap, 8); out.append((c * r, s * r))
    return np.float32(out)
for i, (x, y, w, h, _) in enumerate(SC):
    P = cell(i); x_, y_ = int(min(max(x, 0), W - 1)), int(y); N = Vector((-gx[y_, x_], gy[y_, x_], 1)).normalized(); z0 = float(blur(Zp, 6)[y_, x_]); T = Vector((1, 0, 0)); T = (T - N * T.dot(N)).normalized(); B = N.cross(T); org = Vector((x, -y, z0 - 6)); size = min(w, h) / 46; n = len(P); polyS.append(P * (T.x, 1) + (x, y))
    rings = [(1, -22), (1, 9), (.9, 21), (.5, 31), (.2, 35)]; V, F = [], []
    for k, z in rings:
        for px, py in P:
            V.append(org + (T * float(px) + B * float(-py)) * k + N * (z * size))
    V.append(org + N * (35 * size)); m = len(rings)
    for j in range(m - 1):
        for k in range(n): a, b = j * n + k, j * n + (k + 1) % n; F.append((a, a + n, b + n, b))
    for k in range(n): F.append(((m - 1) * n + k, len(V) - 1, (m - 1) * n + (k + 1) % n))
    use(solidify('scale', V, F), 'SC', '@.shiny', None, 44)
    # the thorn: a little curved claw growing out of the lower half and hooking up
    L = 30 * size; V, F = [], []; sec = 4; st = 4
    for j in range(st):
        t = j / (st - 1); r = 11 * size * (1 - t) ** .8 + .4; c = org + B * (-h * .16 + L * (.1 * t + .95 * t * t)) + N * ((27 + 34 * t - 10 * t * t) * size)
        for k in range(sec): a = k / sec * 2 * math.pi; V.append(c + T * (math.cos(a) * r * 1.25) + (B * math.sin(a) + N * 0) * r)
    for j in range(st - 1):
        for k in range(sec): a, b = j * sec + k, j * sec + (k + 1) % sec; F.append((a, b, b + sec, a + sec))
    F.append(tuple(range(sec))[::-1]); F.append(tuple((st - 1) * sec + k for k in range(sec)))
    use(solidify('thorn', V, F), 'SC', '$thorn.plain', None, 50)
    rigS.append([x, y, round(z0 - 6, 1), *[round(v, 3) for v in N], part[owner(i)]['id']])

# ------------------------------------------------------------------ the crown: every drawn leaf as a thick, folded, pointed blade, and more of them behind and in front
#       part   half w  points of its spine from root to tip: x, y, height off the skin           tier (0 = opens first)  drawn?
LV = [('P1', 47, [(398, 285, 44), (396, 200, 66), (401, 120, 84), (402, 52, 96)], 0, 1), ('P2', 38, [(400, 282, 48), (345, 228, 74), (285, 182, 86), (224, 128, 98)], 1, 1), ('P4', 40, [(420, 290, 48), (462, 240, 74), (484, 190, 86), (483, 128, 100)], 1, 1), ('P4', 33, [(425, 292, 54), (485, 278, 78), (540, 262, 84), (588, 222, 98)], 1, 1), ('P3', 32, [(405, 292, 56), (345, 278, 78), (275, 262, 80), (200, 266, 90)], 1, 1),
      ('P5', 48, [(436, 372, 60), (360, 360, 92), (270, 346, 92), (182, 362, 96)], 2, 1), ('P10', 44, [(442, 380, 60), (510, 368, 92), (595, 345, 92), (677, 308, 100)], 2, 1), ('P6', 47, [(440, 462, 70), (350, 466, 104), (225, 458, 100), (106, 483, 96)], 3, 1), ('P11', 54, [(434, 462, 70), (530, 456, 104), (655, 452, 100), (764, 474, 92)], 3, 1),
      ('P7', 47, [(446, 552, 82), (350, 560, 116), (225, 544, 108), (104, 564, 96)], 4, 1), ('P12', 56, [(420, 552, 82), (530, 560, 118), (670, 552, 112), (788, 616, 92)], 4, 1), ('P8', 44, [(392, 622, 92), (310, 642, 124), (190, 636, 112), (117, 708, 92)], 5, 1), ('P9', 40, [(372, 660, 108), (300, 692, 134), (222, 712, 126), (176, 790, 104)], 6, 1),
      # in front, curling towards you; these close the bare strip down the middle
      ('P10', 30, [(424, 330, 74), (430, 282, 110), (444, 238, 132), (462, 196, 144)], 1, 0), ('P6', 34, [(430, 440, 84), (418, 388, 124), (400, 338, 148), (376, 288, 160)], 2, 0), ('P11', 38, [(438, 545, 96), (446, 482, 138), (462, 424, 164), (490, 366, 176)], 3, 0), ('P7', 36, [(430, 622, 110), (412, 566, 152), (384, 512, 176), (346, 462, 186)], 4, 0), ('P12', 34, [(452, 628, 112), (490, 582, 152), (536, 540, 174), (590, 506, 184)], 4, 0),
      # behind, filling between the tiers
      ('P2', 30, [(400, 330, 30), (340, 322, 52), (285, 312, 60), (232, 300, 72)], 1, 0), ('P4', 32, [(430, 340, 30), (500, 322, 52), (570, 300, 60), (634, 266, 74)], 1, 0), ('P11', 36, [(430, 430, 40), (540, 420, 66), (640, 404, 72), (738, 380, 84)], 2, 0), ('P5', 34, [(430, 430, 40), (330, 424, 66), (240, 412, 72), (158, 408, 82)], 2, 0), ('P7', 34, [(430, 520, 50), (330, 520, 78), (220, 508, 80), (128, 518, 84)], 3, 0), ('P12', 38, [(430, 520, 50), (560, 514, 78), (680, 510, 80), (790, 536, 84)], 3, 0),
      # small ones hanging over the fruit
      ('P8', 26, [(402, 640, 122), (366, 664, 150), (330, 692, 154), (296, 738, 146)], 6, 0), ('P9', 26, [(440, 640, 126), (428, 672, 156), (410, 702, 162), (384, 738, 158)], 6, 0), ('P11', 26, [(486, 628, 124), (494, 656, 154), (498, 684, 160), (494, 716, 158)], 6, 0), ('P12', 28, [(540, 612, 118), (572, 632, 148), (604, 654, 154), (628, 690, 148)], 6, 0), ('P11', 26, [(620, 600, 104), (668, 612, 132), (708, 634, 134), (738, 676, 122)], 6, 0)]
rigL, polyL = [], []
for i, (p, w, pts, tier, drawn) in enumerate(LV):
    Q = np.float32([(x, y, float(armz(x, y)) + z) for x, y, z in pts]); S = curve(Q, 3, False); n = len(S); V, F = [], []; edge = [[], []]
    for j in range(n):
        t = j / (n - 1); c = Vector((float(S[j, 0]), -float(S[j, 1]), float(S[j, 2]))); a, b = S[max(j - 1, 0)], S[min(j + 1, n - 1)]; T = Vector((float(b[0] - a[0]), -float(b[1] - a[1]), float(b[2] - a[2]))).normalized(); side = Vector((T.y, -T.x, 0)).normalized(); N = side.cross(T).normalized(); N = -N if N.z < 0 else N
        hw = w * min(1, .5 + 1.9 * t) * (1 - t ** 2.3) ** .8 + .6; g = hw * .36; th = 5 + 13 * (1 - t); edge[0].append((c.x - side.x * hw, -(c.y - side.y * hw))); edge[1].append((c.x + side.x * hw, -(c.y + side.y * hw)))
        for u, v in ((-1, g), (0, 0), (1, g), (.55, g * .3 - th), (0, -th - 3), (-.55, g * .3 - th)): V.append(c + side * (u * hw) + N * v)
    for j in range(n - 1):
        for k in range(6): a, b = j * 6 + k, j * 6 + (k + 1) % 6; F.append((a, b, b + 6, a + 6))
    F.append(tuple(range(6))[::-1]); F.append(tuple((n - 1) * 6 + k for k in range(6)))
    use(solidify('leaf', V, F), 'CR', '@.plain', None, 34); mid = np.mean([tuple(v) for v in V], 0); d = Q[-1] - Q[0]
    rigL.append([*[round(float(v), 1) for v in (Q[0][0], Q[0][1], Q[0][2])], round(float(d[0]), 1), round(float(-d[1]), 1), part[p]['id'], tier, drawn, *[round(float(v), 1) for v in mid]]); polyL.append((p, np.float32(edge[0] + edge[1][::-1]), drawn, tier))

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

# ------------------------------------------------------------------ the rig, and the flat drawing's parts from the same outlines
js = lambda a: json.dumps(a, separators=(',', ':'))
SEAT = (497, 1168); gyv, gxv = np.where(fm > 0); need = Zs[np.clip(gyv - G0[1] + SEAT[1], 0, H - 1), np.clip(gxv - G0[0] + SEAT[0], 0, W - 1)] - BEND(gxv - G0[0]); k = int(need.argmax()); print('glasses must sit at', need.max(), 'touching', gxv[k] - G0[0], gyv[k] - G0[1]); seat = [*SEAT, round(float(np.percentile(need, 99.7)) + 15, 1)]      # just clear of the brow
open(A.dir + '/rig.js', 'w').write('// Written by scripts/build-living-ink/blender/pine.py. HOLD: the art pixel every piece hangs from. LEAVES: root x, y, z, direction x, up, part id, tier, drawn?, middle x, up, z. SCALES: x, y, z, normal, part id. SEAT: where the shades rest. Art pixels.\n'
    + f'export const HOLD = [{CX:.2f}, {HY}];\nexport const LEAVES = {js(rigL)};\nexport const SCALES = {js(rigS)};\nexport const SEAT = {js(seat)};\n')
lab = np.zeros((H, W), np.uint8); ids = {n: p['id'] for n, p in part.items()}
fill(CAP, lab, ids['SKIN'])
for i, P in enumerate(polyS): fill(P, lab, ids[owner(i)])
lab[fill(CAP) == 0] = 0; sk = fill(SKULL); sk[fill(CAP) > 0] = 0; lab[sk > 0] = ids['BONE']
for n, p in (('EYEL', EYEL), ('EGL', EGL), ('EYER', EYER), ('EGR', EGR), ('NOSE', NOSE), ('CHL', CHL), ('CHR', CHR), ('JAW', JAW), ('TU', TU), ('TL', TL)): fill(p, lab, ids[n])
for p, P, dr, t in polyL:
    if dr: fill(P, lab, ids[p])
cv2.imwrite(A.dir + '/parts.png', lab, [cv2.IMWRITE_PNG_COMPRESSION, 9]); T = json.load(open(A.dir + '/tattoo.json'))
for p in T['parts']:
    m = lab == p['id']; yv, xv = np.where(m); n, L, st, ce = cv2.connectedComponentsWithStats(m.astype(np.uint8)); big = 1 + int(st[1:, 4].argmax()); d = cv2.distanceTransform((L == big).astype(np.uint8), cv2.DIST_L2, 5); _, _, _, mp = cv2.minMaxLoc(d); cx, cy = int(ce[big][0]), int(ce[big][1]); p['c'] = [cx, cy] if lab[cy, cx] == p['id'] else list(mp); p['box'] = [int(xv.min()), int(yv.min()), int(xv.max()) + 1, int(yv.max()) + 1]
json.dump(T, open(A.dir + '/tattoo.json', 'w'), separators=(',', ':'))

