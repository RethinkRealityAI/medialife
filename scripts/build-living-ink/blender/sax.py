"""The saxophone tattoo in 3D: python3 scripts/build-living-ink/blender/sax.py [parts]
One set of outlines (art pixels, y down) makes both the flat parts (art/sax/parts.png, clean edges) and the models, so they line up exactly.
The sax itself is swept along its centre line; panels are domed slabs that hug the round arm; the rest are props the scene places."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ink3d import *
from mathutils.geometry import delaunay_2d_cdt
from skimage.measure import find_contours
from PIL import Image
reset(); A = Art('sax'); W, H = A.w, A.h; EDGES = np.float32(A.def_['edges'])

# ---------------------------------------------------------------- curves
def cr(P, n=8, closed=False):
    """Catmull-Rom through rows of numbers"""
    P = np.asarray(P, float); m = len(P); out = []
    for i in range(m if closed else m - 1):
        a, b, c, d = (P[(i + j) % m] if closed else P[min(max(i + j, 0), m - 1)] for j in (-1, 0, 1, 2))
        for k in range(n): t = k / n; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed: out.append(P[-1])
    return np.array(out)
def blob(P, n=8):
    """closed outline; a point with a third value is a sharp corner"""
    k = [i for i, p in enumerate(P) if len(p) > 2]; Q = [p[:2] for p in P]
    if not k: return cr(Q, n, True)
    Q = Q[k[0]:] + Q[:k[0]]; k = [i - k[0] for i in k] + [len(P)]; Q.append(Q[0]); return np.concatenate([cr(Q[a:b + 1], n)[:-1] for a, b in zip(k, k[1:])])
def ell(cx, cy, rx, ry, n=48, rot=0): t = np.arange(n) / n * 2 * np.pi; x, y = np.cos(t) * rx, np.sin(t) * ry; c, s = math.cos(rot), math.sin(rot); return np.stack([cx + x * c - y * s, cy + x * s + y * c], 1)
def even(P, step, closed=True):
    P = np.asarray(P, float); Q = np.vstack([P, P[:1]]) if closed else P; d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]; n = max(3 if closed else 1, int(round(d[-1] / step)))
    t = np.linspace(0, d[-1], n + 1)[:-1 if closed else None]; return np.stack([np.interp(t, d, Q[:, i]) for i in range(P.shape[1])], 1)

# ---------------------------------------------------------------- the arm (same maths as surf() and frame() in tattoo.js), for pieces that follow its curve
def tube_at(y): l = np.interp(y, EDGES[:, 0], EDGES[:, 1]); r = np.interp(y, EDGES[:, 0], EDGES[:, 2]); return (l + r) / 2, (r - l) / 2 + 8
def surf(x, y, D=.62, Z0=.8):
    c, a = tube_at(y); u = np.clip((x - c) / a, -.985, .985); up = np.sqrt(1 - u * u); n = np.stack([u, u * 0, up / D], -1); return np.stack([x * 1., -y * 1., a * D * (up - Z0)], -1), n / np.linalg.norm(n, axis=-1, keepdims=True)
def skin(x, y, y0): return surf(np.float64(x), np.float64(y))[0][..., 2] - surf(tube_at(y0)[0], np.float64(y0))[0][2]
HOLD = {}
def hug(o, piece, at, lean=.6):
    """bend a piece modelled on flat paper round the arm. at: the row it is held on (the scene holds it on the arm's middle line there)"""
    bpy.context.view_layer.update(); o.data.transform(o.matrix_world); o.matrix_world = Matrix(); n = len(o.data.vertices); v = np.empty(n * 3); o.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    p, nn = surf(v[:, 0], -v[:, 1]); d = nn * lean + np.array([0, 0, 1 - lean]); d /= np.linalg.norm(d, axis=1)[:, None]; q = p + d * v[:, 2:]; q[:, 2] -= surf(tube_at(at)[0], np.float64(at))[0][2]
    o.data.vertices.foreach_set('co', q.ravel()); o.data.update(); return o

# ---------------------------------------------------------------- the saxophone's centre line: x, y (down), z, radius. Three stretches: neck, body + bow, bell.
NECK = cr([(116, 122, -92, 35), (160, 98, -52, 39), (215, 86, -18, 44), (285, 85, 12, 48), (350, 92, 27, 50), (415, 116, 33, 51), (460, 162, 34, 49), (481, 225, 34, 46.5), (486, 322, 34, 45)], 7)
BODY = cr([(478, 322, 34, 50), (474, 420, 34, 51), (463, 520, 34, 52), (452, 640, 34, 54), (447, 760, 34, 56), (444, 860, 35, 59), (438, 950, 37, 63), (431, 1050, 36, 68), (426, 1150, 38, 71), (424, 1250, 41, 74), (424, 1345, 40, 77)], 6)
BOW = cr([(424, 1345, 40, 77), (427, 1398, 38, 78), (445, 1446, 36, 78), (484, 1468, 36, 78), (526, 1448, 37, 76), (550, 1402, 38, 73), (556, 1350, 40, 70)], 7)
BELL = cr([(556, 1350, 40, 70), (562, 1270, 40, 66), (568, 1200, 41, 63.5), (575, 1140, 44, 64), (587, 1085, 51, 70), (600, 1046, 59, 79), (611, 1020, 66, 92)], 6)
RIMC, RIMD, RIMR = np.array([611., 1020, 66]), np.array([.44, -.72, .54]), 92; RIMD /= np.linalg.norm(RIMD)
def side(C):
    """the outline a swept tube draws on the paper"""
    d = np.gradient(C[:, :2], axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; n = np.stack([-d[:, 1], d[:, 0]], 1) * C[:, 3:]; return np.vstack([C[:, :2] + n, (C[:, :2] - n)[::-1]])

# ---------------------------------------------------------------- the flat parts
C = 1   # marks a corner
P = {
  'O1': [blob([(107, 170, C), (200, 158), (310, 156), (372, 174), (416, 214), (437, 284, C), (392, 246), (330, 206), (240, 196), (160, 203), (103, 222, C)])],
  'M1': [blob([(103, 228, C), (160, 209), (240, 202), (328, 212), (388, 252), (430, 292, C), (426, 352), (398, 372, C), (330, 362), (260, 362), (190, 378), (140, 406), (104, 442, C)])],
  'R3': [blob([(105, 450, C), (143, 413), (192, 385), (262, 369), (330, 369), (394, 380, C), (396, 420), (404, 464, C), (330, 462), (262, 468), (200, 488), (155, 520), (122, 558, C)])],
  'CH': [blob([(124, 565, C), (158, 527), (203, 495), (264, 475), (330, 469), (394, 472, C), (378, 526, C), (330, 524), (264, 530), (210, 548), (170, 578), (146, 612, C)])],
  'R4': [blob([(148, 619, C), (174, 584), (214, 554), (266, 536), (330, 530), (378, 533, C), (388, 582, C), (345, 606), (300, 634), (262, 668), (240, 700, C), (200, 692), (164, 672, C)])],
  'R5': [blob([(376, 892), (388, 912), (380, 946, C), (352, 962), (342, 1000), (341, 1100), (345, 1212, C), (318, 1140), (298, 1060), (297, 990), (318, 925), (350, 896)])],
  'PT': [blob([(280, 896, C), (292, 856), (328, 828), (360, 836), (360, 866), (330, 890)])],
  'S1': [blob([(506, 74, C), (560, 118), (622, 186), (690, 274), (748, 334), (802, 384, C), (803, 440, C), (760, 424), (700, 368), (642, 296), (592, 236), (546, 198, C), (534, 140)])],
  'BG1': [blob([(541, 206, C), (588, 243), (636, 302), (696, 376), (754, 431), (806, 448, C), (812, 548, C), (770, 532), (720, 511), (668, 468), (620, 435), (578, 424), (536, 428, C), (536, 320)])],
  'S2': [blob([(545, 436, C), (580, 431), (618, 442), (664, 476), (716, 519), (768, 540), (809, 556, C), (806, 690, C), (768, 664), (712, 640), (640, 636), (608, 648, C), (594, 580), (570, 508)])],
  'FLA': [blob([(506, 702, C), (552, 699), (580, 716), (588, 756), (610, 806), (636, 856), (612, 892), (586, 922), (545, 928), (505, 918, C)])],
  'SK': [blob([(594, 706), (610, 668), (652, 647), (712, 650), (762, 682), (794, 738), (800, 792), (784, 842), (756, 884), (732, 926), (704, 959), (680, 960), (660, 936), (662, 902), (642, 856), (614, 808), (592, 752)])],
  'SKH': [blob([(671, 792), (675, 750), (693, 729), (714, 742), (722, 778), (711, 820), (692, 852), (676, 834)])],
  'BER': [blob([(712, 1302), (764, 1330), (806, 1382), (820, 1440), (826, 1494), (806, 1534), (762, 1554), (712, 1544), (664, 1526), (628, 1496), (612, 1450), (616, 1404), (652, 1342)])],
  'NECK': [side(NECK)], 'TUBE': [side(BODY[BODY[:, 1] < 952])], 'LOW': [side(BODY[BODY[:, 1] > 945])], 'BOW': [side(BOW)], 'BELL': [side(BELL)],
  'B1': [ell(414, 410, 19, 52)], 'B2': [ell(404, 532, 18, 46)], 'B3': [ell(377, 715, 16, 33)],
  'KEYS': [blob([(344, 958, C), (478, 958, C), (490, 1000), (490, 1060), (478, 1078), (430, 1078), (404, 1100), (400, 1142, C), (352, 1142, C), (346, 1050)])],
}
_m = np.array([RIMD[1], -RIMD[0]]) / np.hypot(*RIMD[:2]); RIMROT = math.atan2(_m[1], _m[0]); P['RIM'] = [ell(RIMC[0], RIMC[1], RIMR + 5, (RIMR + 5) * RIMD[2] + 3, 64, RIMROT)]
GEARS = {'GR1': (488, 428, 45, 15), 'GR2': (454, 656, 39, 13), 'GR3': (441, 735, 27, 9), 'GR4': (492, 742, 24, 8), 'GR5': (433, 826, 36, 12), 'GR6': (430, 910, 33, 11), 'GR7': (450, 1120, 39, 13)}   # x, y, pitch radius, teeth
for n, (x, y, r, t) in GEARS.items(): P[n] = [ell(x, y, r + 5, r + 5)]
GEARZ = {'GR1': 91, 'GR2': 94, 'GR3': 95, 'GR4': 95, 'GR5': 96, 'GR6': 100, 'GR7': 115}
CUPS = {'B1': (419, 410, 55, (-.93, 0, .36), 50), 'B2': (406, 532, 56, (-.93, 0, .36), 45), 'B3': (379, 715, 67, (-.9, 0, .43), 32), 'L1': (419, 1200, 122, (-.08, 0, 1), 36), 'L2': (420, 1302, 128, (-.08, 0, 1), 33), 'BK': (620, 1197, 96, (.72, .05, .69), 31)}
# the hose: a bellows that narrows toward the sax
HOSE = cr([(262, 678, 6, 34), (276, 724, 8, 36), (298, 772, 8, 34), (330, 822, 8, 27), (372, 872, 8, 19)], 12); P['BLU'] = [side(HOSE)]
def ear(stem, n, size, lean):
    """an ear of wheat: a stem line and pairs of grains. Returns the stem and the grains (x, y, angle, length)"""
    S = cr(stem, 10); g = []; E = even(S, 1, False)
    for i in range(n):
        k = i / (n - 1); j = int((.04 + .74 * k) * (len(E) - 1)); p = E[j]; d = E[min(j + 6, len(E) - 1)] - E[max(j - 6, 0)]; a = math.atan2(d[1], d[0]); l = size * (.72 + .5 * math.sin(math.pi * (.2 + .7 * k)))
        for s in (1, -1): b = a + math.pi - s * lean; g.append((p[0] + math.cos(b) * l * .5, p[1] + math.sin(b) * l * .5, b, l))
    b = math.atan2(*(E[0] - E[6])[::-1]); g.append((E[0][0] + math.cos(b) * size * .35, E[0][1] + math.sin(b) * size * .35, b, size)); return S, g
EARS = {'W1': ear([(228, 742), (246, 790), (270, 832), (292, 862)], 6, 32, .55), 'W2': ear([(314, 652), (316, 700), (326, 748), (344, 790), (364, 832)], 7, 30, .5)}
def grain(x, y, b, l, w=.4): t = np.arange(20) / 20 * 2 * np.pi; u = np.cos(t) * l / 2; v = np.sin(t) * l * w / 2 * (1 - .35 * np.cos(t)); return np.stack([x + u * math.cos(b) - v * math.sin(b), y + u * math.sin(b) + v * math.cos(b)], 1)
def raster(polys, holes=(), s=1):
    m = np.zeros((H * s, W * s), np.uint8)
    for p in polys: cv2.fillPoly(m, [np.round((np.asarray(p) + .5) * s * 16 - 8).astype(np.int32)], 1, shift=4)
    for p in holes: cv2.fillPoly(m, [np.round((np.asarray(p) + .5) * s * 16 - 8).astype(np.int32)], 0, shift=4)
    return m
ORDER = ['BG1', 'S1', 'S2', 'O1', 'M1', 'R3', 'CH', 'R4', 'BLU', 'PT', 'R5', 'FLA', 'W1', 'W2', 'BER', 'NECK', 'TUBE', 'LOW', 'BOW', 'BELL', 'RIM', 'SK', 'SKH', 'KEYS', 'B1', 'B2', 'B3', 'GR1', 'GR2', 'GR4', 'GR3', 'GR5', 'GR6', 'GR7']
def flat_parts():
    lab = np.zeros((H, W), np.uint8)
    for n in ORDER:
        m = raster(P[n]) if n in P else np.zeros((H, W), np.uint8)
        if n in EARS: S, g = EARS[n]; [cv2.fillPoly(m, [np.round(grain(*q, w=.56)).astype(np.int32)], 1) for q in g]; cv2.polylines(m, [np.round(S).astype(np.int32)], False, 1, 6)
        lab[m > 0] = A.part[n]['id']
    for p in A.def_['parts']:
        ys, xs = np.where(lab == p['id']); p['box'] = [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]; c = np.array([xs.mean(), ys.mean()]); i = np.argmin((xs - c[0]) ** 2 + (ys - c[1]) ** 2); p['c'] = [int(xs[i]), int(ys[i])]
    Image.fromarray(lab).save(A.dir + '/parts.png'); json.dump(A.def_, open(A.dir + '/tattoo.json', 'w')); A.lab = lab
flat_parts()
def clean_ink():
    """ink that belongs to no part would stay behind as dirt when the pieces come out: keep only what is inside the parts"""
    ink = cv2.imread(A.dir + '/ink.webp', 0).astype(np.float32); m = np.clip((dist(A.lab > 0, 1) + 3) / 3, 0, 1); out = 255 - (255 - ink) * m
    if np.abs(out - ink).max() > 12: Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(A.dir + '/ink.webp', quality=88)
clean_ink()
if 'parts' in sys.argv: sys.exit()

# ---------------------------------------------------------------- modelling helpers
def panel(name, polys, thick=16, edge=9, dome=8, step=19, holes=(), top=None, z=0, skirt=6, avoid=()):
    """a domed plate with a rolled edge from outlines (art pixels). Rings of points follow the edge, so it is clean all the way round."""
    s = 2; m = raster(polys, holes, s); d = (cv2.distanceTransform(m, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - m, cv2.DIST_L2, 5)) / s; d = cv2.GaussianBlur(np.pad(d, 8, mode='edge'), (0, 0), 1.2); far = d.max(); V, E, D = [], [], []
    for lv in (0, edge * .3, edge):
        if lv > far * .8: continue
        for c in find_contours(d, lv + .01):
            q = even(c[:-1] if np.allclose(c[0], c[-1]) else c, min(step * (.8 if lv < edge else 1.1) * s, len(c) / 15)) if len(c) > 12 else []
            if len(q) < 4: continue
            b = len(V); V += [((x - 8) / s, (y - 8) / s) for y, x in q]; D += [lv] * len(q); E += [(b + i, b + (i + 1) % len(q)) for i in range(len(q))]
    ys, xs = np.where(m > 0); g = step * 2   # no corner under a stud or a streak (avoid): the baked shade would make a dark spot there
    for j, y in enumerate(np.arange(ys.min() / s, ys.max() / s, g * .87)):
        for x in np.arange(xs.min() / s + (j % 2) * g / 2, xs.max() / s, g):
            q = d[int(y * s) + 8, int(x * s) + 8]
            if q > edge + g * .45 and all((x - a[0]) ** 2 + (y - a[1]) ** 2 > 169 for a in avoid): V.append((x, y)); D.append(q)
    vs, _, fs, ov, _, _ = delaunay_2d_cdt([Vector(v) for v in V], E, [], 0, 1e-4); D = [D[o[0]] if o else 0 for o in ov]; vs = [(v.x, v.y) for v in vs]
    fs = [f for f in fs if d[int(sum(vs[i][1] for i in f) / 3 * s) + 8, int(sum(vs[i][0] for i in f) / 3 * s) + 8] > -.05]
    h = lambda q: thick * math.sqrt(max(0, 1 - (1 - min(q / edge, 1)) ** 2)) + dome * (1 - (1 - min(q / far, 1)) ** 2); Z = [h(q) + (top(x, y, q) if top else 0) for (x, y), q in zip(vs, D)]
    n = len(vs); rim = [i for i in range(n) if D[i] == 0]; low = {i: n + j for j, i in enumerate(rim)}; cnt = {}
    for f in fs:
        for a, b in zip(f, f[1:] + f[:1] if isinstance(f, list) else (*f[1:], f[0])): cnt[(a, b)] = 1
    sk = [(b, a, low[a], low[b]) for a, b in cnt if (b, a) not in cnt and a in low and b in low]
    o = mesh(name, [(x, -y, zz) for (x, y), zz in zip(vs, Z)] + [(vs[i][0], -vs[i][1], -skirt) for i in rim], fs + sk); o.location.z = z; return o
def loft(name, rings, cap=(True, True)):
    n = len(rings[0]); V = [p for r in rings for p in r]; F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rings) - 1) for j in range(n)]
    for e, k in ((cap[0], 0), (cap[1], len(rings) - 1)):
        if e: V.append(np.mean(rings[k], 0)); F += [(k * n + (j + 1) % n, k * n + j, len(V) - 1) for j in range(n)]
    return mesh(name, V, F)
class Pipe:
    """a swept tube: frames along a centre line (x, y down, z, r). at(i, angle, lift): a point on its surface, angle 0 = towards you, + = to the right of travel"""
    def __init__(s, L, step=22, end=None):
        L = even(L, step, False) if step else np.array(L, float); s.p = L[:, :3] * [1, -1, 1]; s.r = L[:, 3]; t = np.gradient(s.p, axis=0); s.t = t / np.linalg.norm(t, axis=1)[:, None]
        if end is not None: s.t[-1] = end
        ref = np.array([1., 0, 0] if np.abs(s.t[:, 2]).min() > .95 else [0, 0, 1.]); f = ref - s.t * (s.t @ ref)[:, None]; s.f = f / np.linalg.norm(f, axis=1)[:, None]; s.s = np.cross(s.t, s.f); s.n = len(L)
    def at(s, i, a, lift=0):
        i = min(max(i, 0), s.n - 1); j = min(int(i), s.n - 2); k = i - j; g = lambda q: q[j] * (1 - k) + q[j + 1] * k; return g(s.p) + (g(s.f) * math.cos(a) + g(s.s) * math.sin(a)) * (g(s.r) + lift)
    def row(s, y):
        """index of the ring at art row y"""
        q = -s.p[:, 1]; i = np.arange(s.n); return float(np.interp(y, q, i) if q[-1] > q[0] else np.interp(-y, -q, i))
    def ring(s, i, r, n=20, dz=0): j = min(int(i), s.n - 2); k = i - j; g = lambda q: q[j] * (1 - k) + q[j + 1] * k; return [g(s.p) + g(s.t) * dz + (g(s.f) * math.cos(a) + g(s.s) * math.sin(a)) * r for a in np.arange(n) / n * 2 * np.pi]
    def rad(s, i): return float(np.interp(i, np.arange(s.n), s.r))
    def mesh(s, name, n=20, cap=(True, True)): return loft(name, [s.ring(i, s.r[i], n) for i in range(s.n)], cap)
    def band(s, i, w, h, n=18):
        """a rounded ferrule round the tube"""
        r = s.rad(i); return loft('band', [s.ring(i, r - 3 if k in (0, 3) else r + h * q, n, w * d) for k, (d, q) in enumerate([(-.5, 0), (-.34, .85), (.34, .85), (.5, 0)])], (False, False))
def dome(name, r, h, n=16, prof=((1, 0), (1, .35), (.93, .72), (.8, .92), (.45, 1), (0, 1.04))):
    """a turned disc from a profile (radius, height), axis +z"""
    rings = [[(math.cos(a) * r * q, math.sin(a) * r * q, h * z) for a in np.arange(n) / n * 2 * np.pi] for q, z in prof if q > 0]; o = loft(name, rings, (True, False)); me = o.data
    top = [p for p in prof if p[0] == 0]; bm = bmesh.new(); bm.from_mesh(me); b = (len(rings) - 1) * n; c = bm.verts.new((0, 0, h * (top[0][1] if top else prof[-1][1]))); bm.verts.ensure_lookup_table(); [bm.faces.new((bm.verts[b + j], bm.verts[b + (j + 1) % n], c)) for j in range(n)]; bm.to_mesh(me); bm.free(); return o
def aim(o, p, d, spin=0): o.matrix_world = Matrix.Translation(Vector(p)) @ Vector(d).to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Rotation(spin, 4, 'Z'); return o
def wire(pts, r, sides=6, res=None):
    """a rod through points (model space), round section"""
    Q = even(cr(pts, 6) if len(pts) > 2 else pts, res or 19, False); L = np.c_[Q[:, 0], -Q[:, 1], Q[:, 2], np.full(len(Q), r)]; return Pipe(L, None).mesh('wire', sides)
def ball_(p, r, n=8, squash=1): bpy.ops.mesh.primitive_uv_sphere_add(segments=n, ring_count=max(4, n // 2 + 1), radius=r, location=tuple(p)); o = bpy.context.object; o.scale.z = squash; o['round'] = 1; return o

# ---------------------------------------------------------------- the saxophone (one solid, held at 470, 800)
_use = use
def use(o, piece, material, tris=None, angle=50): return _use(o, piece, material, tris, 180 if 'round' in o else angle)
ON = 'SAX'
neck, bow, bell = Pipe(NECK, 24), Pipe(BOW, 15), Pipe(BELL, 20, RIMD * [1, -1, 1])
use(neck.mesh('neck', 20), ON, 'NECK.chrome', angle=60)
up = Pipe(BODY[BODY[:, 1] < 962], 34); lo = Pipe(BODY[BODY[:, 1] > 940], 34)
use(up.mesh('up', 20), ON, 'TUBE.chrome', angle=60); use(lo.mesh('lo', 22), ON, 'LOW.chrome', angle=60); use(bow.mesh('bow', 24), ON, 'BOW.chrome', angle=60)
use(bell.mesh('bell', 28, (True, False)), ON, 'BELL.chrome', angle=60)
# the bell's mouth: rolled rim, then the inside, dark at the bottom
def mouth(prof, n=28): return loft('mouth', [bell.ring(bell.n - 1.001, r, n, dz) for r, dz in prof], (False, False))
use(mouth([(89, -5), (95, -5), (99, -1), (99, 4), (95, 8), (90, 7), (86, 2), (80, -7)]), ON, 'RIM.chrome', angle=75)
use(mouth([(80, -7), (71, -22), (64, -42)]), ON, 'BELL.metal', angle=75)
use(loft('throat', [bell.ring(bell.n - 1.001, r, 24, dz) for r, dz in ((64.5, -41), (56, -62), (30, -68))], (False, True)), ON, '$inner.plain', angle=75)
# ferrules
K = 'KEYS.chrome'
for p, i, w, h in ((neck, neck.n - 1.6, 26, 9), (up, up.row(352), 12, 5), (up, up.row(482), 14, 6), (up, up.row(601), 12, 5), (lo, .5, 18, 6), (lo, lo.n - 1.2, 20, 7), (bell, .45, 20, 7), (bell, bell.row(1146), 10, 4), (neck, 1.2, 14, 6), (neck, neck.n * .5, 10, 4.5)): use(p.band(i, w, h, 20), ON, K, angle=75)
# mouthpiece: cork, ligature, beak, following the arm round its side
MP = [(120, 119, -88, 27), (98, 134, -112, 27), (92, 138, -119, 31), (74, 152, -140, 30), (52, 172, -166, 26), (34, 190, -188, 18), (20, 206, -206, 9)]
use(Pipe(MP, None).mesh('beak', 18), ON, '$ebony.shiny', angle=60); mp = Pipe(MP, None)
for i in (2.35, 3.0): use(mp.band(i, 9, 3, 18), ON, K, angle=75)
# neck: octave key, its long arm and the tightening screw
i0 = neck.n - 5.2; q = neck.at(i0, -.3, 5); use(aim(dome('oct', 20, 11), q, neck.at(i0, -.3, 9) - neck.at(i0, -.3, 0)), ON, K)
use(wire([neck.at(i0, -.3, 17), neck.at(i0 - 2, -.6, 14), neck.at(i0 - 5, -.85, 12), neck.at(i0 - 9, -.9, 12), neck.at(i0 - 13, -.8, 12), neck.at(i0 - 15.5, -.7, 6)], 5), ON, K)
for d in (3.5, 8, 13): use(wire([neck.at(i0 - d, -.85, -4), neck.at(i0 - d, -.85, 13)], 5.5), ON, K)
a = neck.at(neck.n - 1.6, -1.15, 0); b = neck.at(neck.n - 1.6, -1.15, 26); use(wire([a, b], 5), ON, K); use(ball_(b, 10, 10), ON, K)
# rods along the body with posts, left and right of the gears
def rod(p, y0, y1, a, lift=11, r=4.2, posts=3):
    a = -a; i0, i1 = p.row(y0), p.row(y1); use(wire([p.at(i0 + (i1 - i0) * t, a, lift) for t in np.linspace(0, 1, 5)], r, 7, 80), ON, K, angle=60)
    for t in np.linspace(.03, .97, posts): i = i0 + (i1 - i0) * t; use(wire([p.at(i, a, -5), p.at(i, a, lift)], 4, 5), ON, K, angle=60); use(ball_(p.at(i, a, lift), 7.8, 6), ON, K)
rod(up, 336, 590, 1.02, posts=3); rod(up, 612, 936, 1.05, posts=4); rod(up, 612, 936, 1.42, 10, 3.6, 3); rod(up, 598, 690, -1.0, posts=2); rod(up, 758, 936, -1.05, posts=3)
rod(lo, 972, 1330, .82, posts=5); rod(lo, 972, 1262, 1.12, 10, 3.6, 4); rod(lo, 1150, 1330, -.95, posts=3)
for n, (x, y, r, t) in GEARS.items(): z = GEARZ[n]; use(wire([(x, -y, z - 40), (x, -y, z + 6)], 6, 8, 60), ON, K, angle=60)
for x, y, z, d, r in CUPS.values(): p = np.array([x, -y, z]); use(wire([p - np.array(d) * 34, p], 7, 8, 60), ON, K, angle=60)
# little-finger table: three rounded touches on their hinge, a cylinder and its bracket (the block on the left in the drawing)
def touch(x, y, w, h, z, r=0):
    a = min(w, h) * .42; q = np.array([(sx * (w / 2 - a) + math.cos(t) * a, sy * (h / 2 - a) + math.sin(t) * a) for sx, sy, t0 in ((1, 1, 0), (-1, 1, .5), (-1, -1, 1), (1, -1, 1.5)) for t in np.linspace(t0, t0 + .5, 5) * math.pi])
    o = slab('touch', [tuple(v) for v in q], 9, 3, 2); o.matrix_world = Matrix.Translation((x, -y, z)) @ Matrix.Rotation(-.42, 4, 'Y') @ Matrix.Rotation(r, 4, 'Z'); use(o, ON, K, angle=60)
touch(374, 984, 46, 28, 88); touch(371, 1017, 46, 28, 88); touch(371, 1050, 42, 28, 87)
use(wire([(402, -962, 100), (400, -1072, 101)], 7, 10), ON, K); [use(ball_((401, y, 101), 9.5, 10), ON, K) for y in (-962, -1074)]
use(wire([(400, -1074, 101), (380, -1096, 92), (374, -1128, 86), (380, -1150, 84)], 5), ON, K)
for y in (984, 1030): use(wire([(424, -y, 106), (468, -y - 14, 100), (486, -y - 34, 84)], 4.4), ON, K); use(ball_((424, -y, 106), 8, 8), ON, K)
use(wire([(424, -966, 104), (426, -1064, 108)], 4.4), ON, K)
# palm keys on the right, wire with pearls that hug the arm (drawn right of the tube)
def skz(x, y, h): return float(skin(x, y, 800)) + h
use(wire([(500, -575, 40), (540, -578, skz(540, 578, 40)), (578, -596, skz(578, 596, 34)), (593, -628, skz(593, 628, 30)), (588, -668, skz(588, 668, 26))], 4.6), ON, K)
for x, y, r in ((586, 676, 14), (541, 678, 13), (514, 664, 12)):
    use(aim(dome('palm', r, 11, 14), (x, -y, skz(x, y, 20)), (.12, 0, 1)), ON, K)
    if x < 580: use(wire([(500, -y + 26, 44), (x - 4, -y + 14, skz(x, y, 34)), (x, -y, skz(x, y, 28))], 4), ON, K)
# brace between body and bell, and the wire guard over the low keys
use(wire([(488, -1250, 74), (505, -1262, 78), (522, -1250, 78)], 5.5), ON, K); o = loft('ring', [[(505 + math.cos(a) * (19 + 5 * math.cos(b)), -1262 + math.sin(a) * (19 + 5 * math.cos(b)), 86 + 5 * math.sin(b)) for b in np.arange(6) / 6 * 2 * np.pi] for a in np.arange(17) / 16 * 2 * np.pi], (False, False)); use(o, ON, K, angle=75)
g = [(372, -1258, 96), (408, -1262, 146), (462, -1296, 150), (504, -1344, 134), (552, -1364, 128), (604, -1350, 92)]; use(wire(g, 5), ON, K); use(wire([(372, -1258, 92), (380, -1330, 124), (398, -1380, 128), (424, -1392, 124)], 5), ON, K)
for p in (g[0], g[5], (424, -1392, 124)): use(ball_(p, 9, 8), ON, K)
# the little plate over the inside of the bend, with its two screws
o = slab('plate', [(x, -y) for x, y in ell(488, 1412, 50, 20, 22)], 8, 3, 1, 110); use(o, ON, K, angle=60)
for x in (456, 520): use(aim(dome('stud', 6.5, 5, 8), (x, -1412, 118), (0, 0, 1)), ON, K)
# engraving on the bell and the bow: scrolls and leaves let in as dark lines. A pen that draws on a tube: u = along it, v = across, in art pixels
def pen(p, i0, a0, step=20): return lambda u, v: p.at(i0 + u / step, a0 + v / p.rad(i0), .5)
def cut(P, uv, r=2.1, res=8): use(wire([P(u, v) for u, v in uv], r, 3, res), ON, '$line.matte')
def curl(P, u, v, s, k, th=0): cut(P, [(u + math.cos(th + k * t * 5.2) * s * (1 - t * .85), v + math.sin(th + k * t * 5.2) * s * (1 - t * .85)) for t in np.linspace(0, 1, 13)], 2.1, s * .45)
def leaf(P, u, v, l, th, w=.28): c, d = math.cos(th), math.sin(th); cut(P, [(u + l * (x * c - y * d), v + l * (x * d + y * c)) for x, y in ((0, 0), (.35, w), (.7, w * .8), (1, 0), (.7, -w * .8), (.35, -w), (0, 0))], 1.9, 7)
P_ = pen(bell, bell.row(1215), .06)
cut(P_, [(-104, -8), (-78, 14), (-46, 8), (-20, -12), (10, -8), (38, 12), (62, 4)], 2.5, 11)
for u, v, z, k, th in ((-60, -12, 16, 1, 0), (-28, 18, 17, -1, 3.1), (8, -30, 16, 1, 0), (40, 34, 15, -1, 3.1)): curl(P_, u, v, z, k, th)
for u, v, l, th in ((-92, -10, 24, 2.4), (-70, 24, 24, .9), (-30, -22, 24, -1.1), (6, 14, 24, 1.0), (52, -8, 24, -.9), (62, 6, 26, .2)): leaf(P_, u, v, l, th)
Q_ = pen(bow, (bow.n - 1) / 2, .06, 15)
for m_ in (1, -1):
    curl(Q_, 34 * m_, -4, 15, m_, 0 if m_ > 0 else 3.1); leaf(Q_, 14 * m_, 10, 24, 1.2 if m_ > 0 else 1.94); leaf(Q_, 56 * m_, -6, 26, .5 if m_ > 0 else 2.64); leaf(Q_, 12 * m_, -14, 20, -1.2 if m_ > 0 else -1.94)
# screws: small round studs down the neck brace and the bow
for i, a in ((2.2, -.2), (4.4, -.2)): use(aim(dome('stud', 7, 6, 10), neck.at(i, a, -1), neck.at(i, a, 5) - neck.at(i, a, 0)), ON, K)

# ---------------------------------------------------------------- keys that move: the cup (axis +z), its pearl, the gears
def cup(r): return dome('cup', r, 13, 22, ((.92, -.5), (1, .1), (.97, .8), (.86, 1), (.78, .72), (.55, .66), (.48, .95), (0, 1.06)))
for n, r in (('B1', 50), ('B2', 45), ('B3', 32)): use(cup(r), n, n + '.chrome', angle=48)
for n, r in (('L1', 36), ('L2', 33), ('BK', 31)): use(cup(r), n, 'KEYS.chrome', angle=48)
use(dome('pearl', 1, 1, 10, ((1, -.3), (1, .15), (.8, .65), (0, 1))), 'PEARL', '$pearl.shiny', angle=180)
def gear(n, r, teeth, mat, z=12, spokes=5, hub=.3, at=(0, 0, 0)):
    q = []; N = teeth
    for i in range(N):
        for a, rr in ((-.3, r - 6), (-.17, r + 5), (.17, r + 5), (.3, r - 6)): t = (i + a) / N * 2 * math.pi; q.append((math.cos(t) * rr, math.sin(t) * rr))
    holes = []
    if spokes:
        r0, r1 = r * hub + 4, r - 14; w = .30
        for i in range(spokes): t0 = (i + .5) / spokes * 2 * math.pi; s = math.pi / spokes; holes.append([(math.cos(t0 + a) * rr, math.sin(t0 + a) * rr) for a, rr in [(a * (s - 4.6 / r1), r1) for a in np.linspace(-1, 1, 4)] + [(a * (s - 5 / r0), r0) for a in np.linspace(1, -1, 2)]])
    o = slab(n, q, z, 1.8, 0, 0, holes); o.location += Vector(at); use(o, n, mat, angle=40); h = dome('hub', r * hub + 2, z * .72, 10, ((1, 0), (.95, .6), (.7, 1), (0, 1.02))); h.location = Vector(at) + Vector((0, 0, z * .62)); use(h, n, mat, angle=40)
for n, (x, y, r, t) in GEARS.items(): gear(n, r, t, n + '.chrome', 13, 0 if r < 30 else 5 if r > 36 else 4, .34, (x, -y, 0))
gear('IDL', 18, 6, '$steel.chrome', 11, 0, .42)

# ---------------------------------------------------------------- the panels behind, bent round the arm
def ride(o, piece, mat, at, lean=.6, **kw): return use(hug(o, piece, at, lean), piece, mat, **kw)
def slot(x, y, w, h, r): return np.array([(x + (sx * (w - 3) + 3 * math.cos(t)) * math.cos(r) - (sy * (h - 3) + 3 * math.sin(t)) * math.sin(r), y + (sx * (w - 3) + 3 * math.cos(t)) * math.sin(r) + (sy * (h - 3) + 3 * math.sin(t)) * math.cos(r)) for sx, sy, t0 in ((1, 1, 0), (-1, 1, .5), (-1, -1, 1), (1, -1, 1.5)) for t in np.linspace(t0, t0 + .5, 4) * math.pi])
def studs(piece, at, pts, z, r=6): [ride(aim(dome('stud', r, 5.5, 8, ((1, -.4), (.9, .5), (.5, .92), (0, 1))), (x, -y, z), (0, 0, 1)), piece, '$stud.chrome', at) for x, y in pts]
def streak(piece, at, pts, w, z, mat):
    """a tapered blade lying on a panel, like the drawn highlights"""
    L = even(cr(pts, 8), 20, False); n = len(L); t = np.linspace(0, 1, n); ww = w * np.clip(np.minimum(t * 5, (1 - t) * 2.2), .06, 1); C_ = np.c_[L, np.zeros(n), ww]; ride(panel('st', [side(C_)], 5, 4, 1.5, 12, z=z), piece, mat, at, angle=60)
ride(panel('O1', P['O1'], 15, 10, 6), 'O1', 'O1.shiny', 200, angle=60)
walk = lambda *Q: [p for q in Q for p in even(cr(q, 8), 9, False)]
m1, m2 = ([(206, 246), (212, 290), (222, 330)], [(250, 243), (246, 290), (234, 330)], [(120, 268), (118, 306), (122, 350)]), ([(372, 292), (370, 326), (376, 356)], [(400, 298), (398, 326), (402, 352)])
ride(panel('M1', P['M1'], 16, 14, 16, 20, avoid=walk(*m1, *m2)), 'M1', 'M1.shiny', 300, angle=60)
for q in m1: streak('M1', 300, q, 9, 29, '$shine.plain')
for q in m2: streak('M1', 300, q, 7, 21, '$red2.plain')
_b = cr([(120, 500), (150, 460), (196, 424), (262, 406), (330, 404), (384, 412)], 10); _e = even(_b, 1, False); SL = [int(t * (len(_e) - 1)) for t in (.2, .36, .52, .68, .84)]
sl = [slot(_e[i][0], _e[i][1] - 6, 13, 9, math.atan2(*(_e[i + 5] - _e[i - 5])[::-1])) for i in SL]
_c = even(cr([(134, 536), (166, 498), (206, 468), (264, 448), (330, 443), (388, 446)], 10), 34, False)[1:-1]; ride(panel('R3', P['R3'], 14, 8, 8, 15, holes=sl, avoid=_c), 'R3', 'R3.plain', 460, angle=60); studs('R3', 460, _c, 18, 5.5)
ride(panel('CH', P['CH'], 6, 5, 0, 18), 'CH', 'CH.plain', 540, angle=60)
r4 = [(188, 612), (226, 582), (276, 562), (330, 555)]; ride(panel('R4', P['R4'], 14, 10, 12, 18, avoid=r4), 'R4', 'R4.plain', 610, angle=60); studs('R4', 610, r4, 20, 6)
ride(panel('PT', P['PT'], 14, 12, 10, 14), 'PT', 'PT.shiny', 860, angle=60)
ride(panel('R5', P['R5'], 12, 10, 8, 17), 'R5', 'R5.shiny', 1040, angle=60)
s1 = [(572, 196), (640, 278), (700, 354), (764, 412)]; ride(panel('S1', P['S1'], 13, 10, 8, 19, avoid=walk(s1)), 'S1', 'S1.shiny', 260, angle=60); streak('S1', 260, s1, 6, 14, '$shine.plain')
b1 = [(570, 262), (640, 356), (720, 440), (794, 486)], [(560, 318), (620, 394), (690, 452), (770, 506)]; ride(panel('BG1', P['BG1'], 14, 12, 10, 21, avoid=walk(*b1)), 'BG1', 'BG1.shiny', 390, angle=60)
for q in b1: streak('BG1', 390, q, 6, 23, '$red2.plain')
sq = [slot(x, y, 17, 10, .75) for x, y in ((622, 504), (678, 562), (736, 616))]
s2 = [(594, 462), (650, 494), (704, 540), (770, 572), (620, 612), (680, 626)]; ride(panel('S2', P['S2'], 14, 9, 8, 18, holes=sq, avoid=s2), 'S2', 'S2.plain', 560, angle=60); studs('S2', 560, s2, 19, 6)
ride(panel('FLA', P['FLA'], 12, 10, 10, 19), 'FLA', 'FLA.shiny', 820, angle=60)
# the hose: ribs all the way, held by two rings
L = even(HOSE, 6.2, False); n = len(L); w = np.sin(np.arange(n) / n * 2 * np.pi * 9); L[:, 3] *= 1 + .1 * w; ride(Pipe(L, None).mesh('hose', 11), 'BLU', 'BLU.shiny', 770, angle=70)
hp = Pipe(HOSE, 12)
for i in (.8, hp.n - 1.8): ride(hp.band(i, 14, 7, 16), 'BLU', '$stud.chrome', 770, angle=75)
# wheat: plump grains with a crease, on a stem
for n, at in (('W1', 800), ('W2', 740)):
    S, G = EARS[n]; ride(wire([(x, -y, 8) for x, y in S], 3.2, 6, 18), n, '$stem.plain', at)
    for i, (x, y, b, l) in enumerate(G):
        o = ball_((0, 0, 0), 1, 8); o.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Y'))
        for v in o.data.vertices: q = v.co; q.y *= 1 - .4 * q.x; q.z *= 1 - .3 * q.x; q.z -= .22 * max(0, 1 - abs(q.y) * 4) * (q.z > 0)
        o.matrix_world = Matrix.Translation((x, -y, 11 + (i % 2) * 3)) @ Matrix.Rotation(-b, 4, 'Z') @ Matrix.Rotation(-.16, 4, 'Y') @ Matrix.Diagonal((l * .56, l * .27, l * .22, 1)); ride(o, n, n + '.shiny', at)

# ---------------------------------------------------------------- the little skull: sculpted as a height map over its drawing
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
def bump(x, y, rx, ry, h, rot=0): c, s = math.cos(rot), math.sin(rot); u = ((xx - x) * c + (yy - y) * s) / rx; v = (-(xx - x) * s + (yy - y) * c) / ry; return h * np.exp(-(u * u + v * v) * 1.2)
def pit(poly, depth, soft): return -depth * np.clip(dist(raster([poly]), 1.5) / soft, 0, 1) ** .7
EYE2 = blob([(757, 786), (760, 744), (774, 732), (786, 756), (786, 800), (772, 826), (761, 812)]); NOSE = blob([(694, 926, C), (690, 900), (700, 878), (712, 900), (709, 924, C), (702, 914)])
sk = raster([P['SK'][0]]); cut = (yy < 905 + (xx - 660) * -.1).astype(np.uint8); upper = sk * cut
T = bump(700, 700, 90, 62, 26) + bump(736, 800, 16, 90, 24, .16) + bump(692, 722, 44, 12, 15, -.05) + bump(778, 726, 24, 11, 12, .4) + bump(650, 826, 20, 34, 12, -.5) + pit(P['SKH'][0], 74, 15) + pit(EYE2, 60, 11) + pit(NOSE, 40, 7)
o = puff('skull', upper, 40, 40, top=T, step=4.5, back=.2); smooth(o, 3, .4); ride(o, 'SK', 'SK.plain', 800, .45, tris=2500, angle=60)
for q, r, z in (((696, 790), (29, 62), 27), ((772, 780), (15, 44), 28), ((701, 903), (11, 24), 30)): o = ball_((q[0], -q[1], z), 1, 12); o.scale = (*r, 4); ride(o, 'SK', 'SKH.plain', 800, .45)
for x, y, r in ((699, 796, 8.5), (775, 786, 7)): ride(ball_((x, -y, 34), r, 8), 'SK', '$eye.glow', 800, .45, angle=180)
def tooth(x, y, w, l, z, up): o = ball_((0, 0, 0), 1, 8); [setattr(v.co, 'x', v.co.x * (1 - .35 * max(0, -up * v.co.y))) for v in o.data.vertices]; o.scale = (w / 2, l / 2, w * .5); o.location = (x, -y, z); return o
for x, y, w, l in ((671, 902, 12, 22), (683, 907, 13, 24), (697, 909, 15, 26), (712, 906, 14, 24), (726, 899, 13, 22), (738, 890, 11, 18)): ride(tooth(x, y, w, l, 34, 1), 'SK', '$tooth.shiny', 800, .45)
# the jaw: its lower part, with its own teeth, behind the upper ones
jaw = raster([blob([(652, 884), (672, 912), (700, 922), (730, 908), (756, 872), (768, 880), (748, 918), (726, 948), (704, 961), (680, 961), (662, 940), (650, 908)])])
o = puff('jaw', jaw, 16, 22, step=4, back=.4); smooth(o, 2, .4); ride(o, 'JAW', 'SK.plain', 800, .45, tris=620, angle=60)
for x, y, w, l in ((676, 926, 11, 18), (688, 930, 12, 20), (701, 931, 13, 20), (714, 927, 12, 19), (727, 919, 11, 17)): ride(tooth(x, y, w, l, 19, -1), 'JAW', '$tooth.shiny', 800, .45)

# ---------------------------------------------------------------- the raspberry: a core, one drupelet (the scene packs them), a crown of leaves
bm_ = raster(P['BER']); T = 46 * np.clip(dist(bm_, 6) / 95, 0, 1) ** .6; ride(puff('core', bm_, 40, 34, top=T, step=9, back=.2), 'BER', 'BER.matte', 1430, .5, tris=420, angle=70)
o = ball_((0, 0, 0), 1, 8); [setattr(v.co, 'z', v.co.z - .16 * max(0, 1 - (v.co.x ** 2 + v.co.y ** 2) * 6) * (v.co.z > 0)) for v in o.data.vertices]; use(o, 'DRUP', 'BER.shiny', angle=180)
for i in range(6):
    a = i / 6 * 2 * math.pi + .3; q = [(0, 0, 6)]; L = []
    pts = np.array([(0, 0, 4), (.35, 0, 15), (.7, 0, 14), (1, 0, 2)]) * [58, 1, 1]; c, s = math.cos(a), math.sin(a); wd = (5, 13, 10, 1); V_ = []
    for (x, _, z), w in zip(pts, wd): V_ += [(x * c - w * s, x * s + w * c, z - 3), (x * c, x * s, z + 2), (x * c + w * s, x * s - w * c, z - 3)]
    o = mesh('sepal', V_, [f for j in range(3) for f in ((j * 3, j * 3 + 3, j * 3 + 4, j * 3 + 1), (j * 3 + 1, j * 3 + 4, j * 3 + 5, j * 3 + 2))]); mod(o, 'SOLIDIFY', thickness=4, offset=-1); use(o, 'CROWN', '$leaf.shiny', angle=80)
use(wire([(0, 0, 6), (6, 8, 24), (16, 20, 38)], 5.5, 8), 'CROWN', '$leaf.shiny')

# ---------------------------------------------------------------- the chain: one link (length 22 along x), two shapes in one: plates and rollers
def link(z, w): return slab('link', [(-19, 0), (-16, 7), (-9, 7.5), (0, 4.6), (9, 7.5), (16, 7), (19, 0), (16, -7), (9, -7.5), (0, -4.6), (-9, -7.5), (-16, -7)], w, 1.2, 1, z)
use(link(8, 5), 'LINK', '$steel.chrome', angle=40)
for x in (-11, 11): o = dome('pin', 4.8, 4, 6, ((1, 0), (.8, .8), (0, 1))); o.location = (x, 0, 12.5); use(o, 'LINK', '$steel.chrome', angle=40)

# ---------------------------------------------------------------- the music: notes (origin at the head) and a treble clef
def head(x, y): o = ball_((0, 0, 0), 1, 10); o.matrix_world = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(.42, 4, 'Z') @ Matrix.Diagonal((25, 17.5, 12, 1)); return o
def stem(x, y, l): return slab('stem', [(x - 4, y), (x + 4, y), (x + 4, y + l), (x - 4, y + l)], 9, 2.2, 1, -4.5)
N1 = '$note.shiny'
def flag(x, y): a = cr([(x - 4, y), (x + 4, y - 30), (x + 30, y - 52), (x + 38, y - 84), (x + 30, y - 106)], 4); b = cr([(x + 26, y - 104), (x + 28, y - 80), (x + 16, y - 62), (x - 4, y - 48)], 4); return slab('flag', [tuple(p) for p in np.vstack([a, b])], 9, 2, 1, -4.5)
for o in (head(0, 0), stem(20, 6, 112), flag(20, 120)): use(o, 'N1', N1, angle=60)
for o in (head(-34, 0), head(38, 12), stem(-14, 6, 100), stem(58, 18, 100), slab('beam', [(-18, 94), (62, 106), (62, 126), (-18, 114)], 10, 2.4, 1, -5)): use(o, 'N2', N1, angle=60)
G = [(.34, .74), (-.14, .72), (-.4, 1.12), (-.12, 1.62), (.5, 1.6), (.92, 1.05), (.7, .36), (.02, .02), (-.72, .3), (-1.02, 1.1), (-.66, 2.0), (.02, 2.72), (.46, 3.4), (.52, 4.2), (.26, 4.62), (-.08, 4.1), (-.12, 3.3), (.06, 2.0), (.3, .5), (.42, -.6), (.2, -1.24), (-.3, -1.2)]
R = [.5, .7, .85, 1, 1.15, 1.25, 1.2, 1.1, 1.2, 1.3, 1.2, 1.1, 1.1, .8, .6, .8, 1, 1, .95, .9, .8, .8]
Q = cr([(x * 36, -(y - 1) * 36, 6 * math.cos(i * .9), r * 6.2) for i, ((x, y), r) in enumerate(zip(G, R))], 4)
use(Pipe(Q, None).mesh('clef', 6), 'CLEF', '$clef.shiny', angle=70); use(ball_((-.28 * 36, -2.0 * 36, 0), 13, 12), 'CLEF', '$clef.shiny')
export('sax', rays=20)
