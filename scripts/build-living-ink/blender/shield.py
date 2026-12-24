"""The shield and its four guardians, sculpted over the drawing. Also redraws art/shield/parts.png with clean, straight edges.
Everything here is written in ART pixels (x right, y DOWN, z out of the skin); pt() turns that into model space."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ink3d import *
import ink3d, random
from skimage.measure import find_contours

# ---------------------------------------------------------------- the drawing, traced once: smooth outlines and straight shield edges
def spline(q, n=8, closed=False):
    """Catmull-Rom through points of any dimension, n steps a span"""
    q = np.float32(q); N = len(q); out = []
    for i in range(N if closed else N - 1):
        a, b, c, d = [q[(i + k) % N] if closed else q[min(max(i + k, 0), N - 1)] for k in (-1, 0, 1, 2)]
        for t in np.arange(n) / n: out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed: out.append(q[-1])
    return np.float32(out)
jit = lambda a: random.uniform(-a, a)
lerp = lambda a, b, t: tuple(p + (q - p) * t for p, q in zip(a, b))
FRAME_OUT = spline([(444, 648), (450, 644.5), (560, 642), (690, 638), (820, 637), (935, 641), (944, 644), (947, 652), (955, 720), (961, 790), (965, 870), (967, 960), (965, 1015), (955, 1052), (934, 1077), (902, 1092), (850, 1106), (780, 1123), (730, 1137), (692, 1155), (650, 1141), (590, 1138), (480, 1134), (440, 1124), (420, 1096), (415, 1055), (420, 1005), (430, 950), (438, 890), (443, 820), (444, 740), (442.5, 660)], 6, True)
def shrink(poly, d, q=4):
    """a true offset of an outline (px inwards) with the same number of points; tight corners stay clean mitres"""
    r = _offset(poly, d)
    if d < 5: return r
    m = np.zeros((1352 * q, 1400 * q), np.uint8); cv2.fillPoly(m, [np.round(np.float32(poly) * q * 16).astype(np.int32)], 1, shift=4); y0, y1, x0, x1 = 560 * q, 1230 * q, 380 * q, 1010 * q; dt = cv2.distanceTransform(m[y0:y1, x0:x1], cv2.DIST_L2, 5) / q
    c = max(find_contours(dt, d), key=len)[:, ::-1] / q + (380, 560); return np.float32([c[np.argmin(((c - a) ** 2).sum(1))] if dt[int(np.clip((a[1] - 560) * q, 0, dt.shape[0] - 1)), int(np.clip((a[0] - 380) * q, 0, dt.shape[1] - 1))] < d - .6 else a for a in r])
def _offset(poly, d):
    p = np.float32(poly); a = np.roll(p, 1, 0); b = np.roll(p, -1, 0); t = b - a; t /= np.linalg.norm(t, axis=1)[:, None]; n = np.stack([-t[:, 1], t[:, 0]], 1); return p + n * d
hTop = lambda x: 851 - 14 * (x - 470) / 475                        # the cross bar's edges lean a little, as on the arm
WV, RV, WH, RH = (636, 741), (654, 720), (lambda x: hTop(x) - 19, lambda x: hTop(x) + 65), (hTop, lambda x: hTop(x) + 46.5)
S_ = lambda *p: spline(p, 6, True)
OUT = {
 'ROCK': S_((15, 1012), (60, 1003), (150, 1000), (215, 1022), (330, 1030), (420, 1050), (700, 1060), (960, 1058), (1060, 1040), (1180, 1002), (1250, 990), (1330, 1008), (1386, 1040), (1372, 1088), (1290, 1122), (1200, 1156), (1100, 1196), (1000, 1202), (925, 1204), (870, 1236), (800, 1264), (700, 1287), (600, 1292), (500, 1284), (400, 1262), (300, 1226), (200, 1184), (110, 1148), (40, 1092), (17, 1052)),
 'BNECK': S_((440, 690), (446, 800), (440, 900), (428, 1000), (416, 1068), (372, 1062), (345, 1052), (322, 1068), (302, 1098), (316, 1112), (310, 1134), (270, 1141), (232, 1138), (232, 1122), (262, 1104), (258, 1090), (292, 1062), (326, 1024), (348, 978), (378, 936), (392, 870), (374, 820), (392, 752), (398, 696)),
 'BULL': S_((130, 887), (160, 866), (184, 850), (208, 818), (250, 806), (295, 796), (322, 832), (372, 838), (428, 852), (404, 870), (376, 876), (386, 902), (374, 934), (340, 972), (320, 1002), (296, 1022), (260, 1027), (226, 1020), (211, 1002), (215, 960), (205, 930), (165, 906)),
 'BHL': S_((92, 733), (108, 752), (142, 796), (176, 834), (194, 846), (184, 860), (164, 856), (134, 820), (108, 782)),
 'BHR': S_((393, 698), (396, 732), (385, 768), (356, 802), (322, 832), (300, 824), (292, 804), (320, 780), (352, 764), (378, 738)),
 'DSPK': S_((863, 171), (839, 215), (825, 260), (821, 320), (830, 375), (843, 414), (815, 414), (795, 380), (777, 345), (782, 300), (797, 250), (818, 212), (845, 185)),
 'EWING': np.float32([(487, 361), (497, 400), (502, 330), (508, 261), (519, 300), (527, 200), (537, 121), (545, 190), (549, 268), (558, 300), (573, 223), (582, 280), (592, 225), (604, 185), (613, 180), (618, 110), (625, 60), (638, 110), (645, 200), (654, 215), (669, 168), (672, 205), (664, 270), (663, 330), (652, 380), (656, 420), (640, 482), (600, 492), (575, 522), (545, 537), (516, 530), (500, 500), (490, 450), (481, 420)]),
 'DWING': S_((753, 76), (735, 110), (727, 160), (723, 230), (738, 300), (770, 365), (805, 410), (832, 428), (818, 450), (814, 490), (794, 530), (800, 566), (850, 588), (830, 606), (770, 622), (702, 624), (686, 570), (668, 520), (652, 466), (663, 430), (660, 380), (664, 330), (680, 260), (700, 180), (718, 125), (738, 92)),
 'EBODY': S_((478, 645), (497, 606), (530, 580), (560, 560), (574, 535), (590, 500), (612, 484), (645, 482), (662, 510), (672, 560), (688, 606), (698, 645)),
 'DBODY': S_((700, 646), (760, 616), (830, 602), (868, 575), (880, 530), (888, 490), (905, 468), (950, 498), (955, 540), (964, 588), (962, 612), (900, 606), (850, 614), (815, 630), (800, 646)),
 'DARM': S_((846, 440), (851, 480), (849, 530), (838, 548), (850, 572), (838, 582), (802, 570), (795, 542), (807, 520), (828, 518), (831, 470), (828, 440)),
 'DRAG': S_((828, 424), (850, 416), (880, 425), (950, 419), (1010, 425), (1045, 437), (1087, 457), (1093, 470), (1070, 474), (1036, 474), (1062, 490), (1095, 492), (1118, 480), (1124, 463), (1111, 453), (1118, 445), (1135, 458), (1139, 478), (1122, 502), (1090, 514), (1050, 510), (1000, 508), (950, 500), (910, 490), (890, 470), (870, 450), (835, 445)),
 'CLOAK': S_((1184, 640), (1212, 634), (1236, 650), (1236, 700), (1234, 760), (1262, 788), (1273, 830), (1272, 910), (1250, 940), (1246, 975), (1225, 992), (1200, 986), (1192, 900), (1190, 760)),
 'ROBE': S_((960, 602), (985, 592), (1080, 604), (1102, 612), (1125, 640), (1150, 660), (1194, 668), (1194, 772), (1090, 772), (975, 768), (962, 700), (955, 650)),
 'SKIRT': S_((970, 756), (1080, 766), (1194, 764), (1198, 890), (1192, 960), (1150, 984), (1100, 972), (1060, 952), (1010, 954), (966, 958), (967, 850)),
 'BELT': np.float32([(974, 736), (1040, 738), (1110, 738), (1194, 742), (1194, 766), (1110, 770), (1040, 768), (975, 762)]),
 'LEG1': S_((1003, 942), (1042, 942), (1050, 990), (1044, 1040), (1058, 1072), (1046, 1092), (1008, 1098), (990, 1091), (1010, 1062), (1011, 1000)),
 'LEG2': S_((1064, 962), (1132, 966), (1136, 1008), (1112, 1034), (1118, 1050), (1144, 1076), (1134, 1090), (1102, 1080), (1078, 1062), (1054, 1050), (1062, 1036), (1085, 1030), (1082, 1000)),
 'FACE': S_((1016, 516), (1050, 528), (1068, 560), (1070, 602), (1040, 610), (992, 606), (974, 580), (974, 550), (988, 526)),
 'BEARD': S_((984, 590), (1010, 604), (1042, 598), (1070, 598), (1082, 630), (1084, 672), (1074, 714), (1058, 706), (1038, 690), (1014, 665), (995, 640), (984, 612)),
 'SPEAR': np.float32([(1216, 468), (1230, 520), (1238, 562), (1217, 556), (1213, 610), (1202, 720), (1193, 850), (1172, 1088), (1160, 1088), (1181, 850), (1190, 720), (1201, 610), (1203, 556), (1182, 563), (1191, 525)]),
 'CLAW': S_((258, 672), (262, 648), (280, 635), (302, 624), (325, 634), (352, 640), (364, 664), (412, 672), (412, 694), (366, 698), (345, 722), (318, 735), (298, 722), (320, 715), (335, 700), (342, 674), (325, 655), (305, 665), (295, 690), (285, 682), (285, 665), (270, 682)),
 'EAG': S_((255, 453), (300, 463), (346, 458), (322, 448), (326, 430), (345, 412), (385, 403), (412, 408), (440, 420), (462, 446), (480, 470), (474, 500), (480, 535), (494, 570), (497, 602), (480, 645), (390, 652), (370, 620), (357, 590), (362, 562), (380, 540), (404, 505), (385, 490), (366, 496), (366, 482), (380, 474), (300, 474), (270, 466)),
 'HAND': S_((806, 632), (815, 616), (850, 606), (900, 602), (945, 606), (966, 620), (970, 660), (955, 676), (930, 672), (905, 656), (860, 652), (820, 648)),
 'HAND2': S_((1190, 604), (1206, 597), (1224, 612), (1230, 636), (1216, 648), (1196, 644)),
}
ORDER = ['ROCK', 'DSPK', 'EWING', 'DWING', 'EBODY', 'DBODY', 'DARM', 'DRAG', 'BNECK', 'BULL', 'BHL', 'BHR', 'CLAW', 'EAG', 'CLOAK', 'ROBE', 'SKIRT', 'BELT', 'LEG1', 'LEG2', 'FACE', 'BEARD', 'SPEAR', 'HAND2', 'SHIELD', 'HAND']
def redraw():
    d = json.load(open(f'{ART}/shield/tattoo.json')); ids = {p['name']: p['id'] for p in d['parts']}; L = np.zeros((d['h'], d['w']), np.uint8)
    fill = lambda q, i: cv2.fillPoly(L, [np.round(np.float32(q) * 16).astype(np.int32)], int(i), shift=4)
    for n in ORDER:
        if n != 'SHIELD': fill(OUT[n], ids[n.rstrip('2') if n == 'HAND2' else n]); continue
        fill(FRAME_OUT, ids['FRAME']); inner = shrink(FRAME_OUT, 22); m = np.zeros_like(L); cv2.fillPoly(m, [np.round(inner * 16).astype(np.int32)], 1, shift=4); y, x = np.mgrid[0:d['h'], 0:d['w']]
        up, lf = y < hTop(x) + 20, x < 688; q = np.where(up, np.where(lf, ids['F1'], ids['F2']), np.where(lf, ids['F3'], ids['F4']))
        q = np.where(((x > WV[0]) & (x < WV[1])) | ((y > WH[0](x)) & (y < WH[1](x))), ids['WHITE'], q); q = np.where(((x > RV[0]) & (x < RV[1])) | ((y > RH[0](x)) & (y < RH[1](x))), ids['RED'], q); L[m > 0] = q[m > 0]
    for p in d['parts']:
        ys, xs = np.where(L == p['id']); p['box'] = [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]; dd = cv2.distanceTransform((L == p['id']).astype(np.uint8), cv2.DIST_L2, 5)
        if p['name'] not in ('ROCK', 'WHITE', 'RED', 'FRAME'): j, i = np.unravel_index(dd.argmax(), dd.shape); p['c'] = [int(i), int(j)]
    cv2.imwrite(f'{ART}/shield/parts.png', L, [cv2.IMWRITE_PNG_COMPRESSION, 9]); json.dump(d, open(f'{ART}/shield/tattoo.json', 'w'))
redraw(); reset(); random.seed(4)

# ---------------------------------------------------------------- tools
pt = lambda x, y, z=0: (x, -y, z)
def loft(path, w, h, m=10, n=12, shape='round', back=.35, cap=True, name='loft'):
    """A solid along a path of (x, y, z): half-widths w and heights h are spread along it. round = a limb, ridge = a feather or blade with a crease, hex = basalt."""
    P = spline(path, max(1, -(-n // (len(path) - 1)))); N = len(P); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; s /= s[-1]
    W = np.interp(s, np.linspace(0, 1, len(w)), w); Hh = np.interp(s, np.linspace(0, 1, len(h)), h)
    T = np.gradient(P, axis=0)[:, :2]; T /= np.linalg.norm(T, axis=1)[:, None] + 1e-6; rows = list(zip(P, T, W, Hh))
    if cap:
        for end, sg in ((0, -1), (-1, 1)):
            p, t, a, b = rows[end]
            if a < 2: continue
            more = [(p + np.r_[t * sg * min(a, b * 1.3) * k, 0], t, a * f, b * f) for k, f in ((.38, .86), (.62, .5), (.7, .06))]; rows = more[::-1] + rows if end == 0 else rows + more
    if shape == 'ridge': A = [0, .22, .5, .78, 1, 1.35, 1.65]
    elif shape == 'vane': A = [0, .42, .5, .58, 1, 1.5]
    elif shape == 'hex': A = [0, 1 / 3, 2 / 3, 1, 4 / 3, 5 / 3]
    else: A = np.arange(m) * 2 / m
    V, F = [], []
    for p, t, a, b in rows:
        for q in A:
            c, k = math.cos(q * math.pi), math.sin(q * math.pi); up = 1 - abs(c) if shape == 'ridge' and k > 0 else {.42: .62, .58: .62, .5: 1}.get(q, 0) if shape == 'vane' and k > 1e-3 else k; up = up if k > 0 else k * back
            V.append((p[0] - t[1] * c * a, -(p[1] + t[0] * c * a), p[2] + up * b))
    M = len(A)
    for i in range(len(rows) - 1):
        for j in range(M): F.append((i * M + j, i * M + (j + 1) % M, (i + 1) * M + (j + 1) % M, (i + 1) * M + j))
    F += [tuple(range(M)), tuple(range((len(rows) - 1) * M, len(rows) * M))]; return mesh(name, V, F)
def use(o, piece, material, tris=None, angle=50, keep=.45):
    """as in ink3d, but limbs and feathers are thinned out a little"""
    n = sum(len(f.vertices) - 2 for f in o.data.polygons); ink3d.use(o, piece, material, tris or (int(n * (.62 if o.name.startswith('web') else keep)) if o.name.startswith(('loft', 'web', 'Sphere')) and n > 70 else None), angle)
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.dissolve_degenerate(bm, dist=.01, edges=bm.edges); bmesh.ops.triangulate(bm, faces=bm.faces); bm.normal_update()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(o.data); bm.free()
    for _ in range(6):                                                                                # paper-thin flaps left by the thinning have no direction: drop them
        bad = [v.index for v in o.data.vertices if v.normal.length < .5]
        if not bad: break
        bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in bad], context='VERTS'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(o.data); bm.free(); o.data.update()
    return o
feather = lambda a, b, w, h=7, bow=0, n=9, tip=(.5, .85, 1, .97, .8, .5, 0): loft([a, lerp(lerp(a, b, .5), (lerp(a, b, .5)[0] + bow * (b[1] - a[1]), lerp(a, b, .5)[1] - bow * (b[0] - a[0]), lerp(a, b, .5)[2] + 3), 1), b], [w * k for k in tip], [h, h, h, h * .9, h * .7, h * .5, 1], n=n, shape='ridge', cap=False)
def orb(c, r, seg=14, rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=1, location=pt(*c)); o = bpy.context.object; o.scale = r if np.ndim(r) else (r,) * 3; return o
class Sculpt:
    """smooth unions of balls and limbs; everything in art pixels"""
    def __init__(s, k=14): s.k = k; s.ops = []
    def ball(s, c, r, k=None): s.ops.append(('b', c, r, k)); return s
    def limb(s, a, b, ra, rb, k=None, flat=1): s.ops.append(('l', a, b, ra, rb, k, flat)); return s
    def dent(s, c, r, k=6): s.ops.append(('d', c, r, k)); return s
    def build(s, box, zmax, step=4, zmin=-2):
        def f(X, Y, Z):
            Y = -Y; v = None
            for o in s.ops:
                if o[0] in 'bd': q = ball(X, Y, Z, o[1], o[2])
                else:
                    _, a, b, ra, rb, _, fl = o; a, b = np.float32(a), np.float32(b); d = b - a; t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1] + (Z - a[2]) * d[2]) / (d @ d), 0, 1); q = ra + (rb - ra) * t - np.sqrt((X - a[0] - d[0] * t) ** 2 + (Y - a[1] - d[1] * t) ** 2 + ((Z - a[2] - d[2] * t) / fl) ** 2)
                k = o[3] if o[0] in 'bd' else o[5]; k = k or s.k
                v = q if v is None else -smin(-v, q, k) if o[0] == 'd' else smin(v, q, k)
            return np.minimum(v, Z - zmin)
        return field('sculpt', f, (box[0], -box[3], zmin - step), (box[2], -box[1], zmax), step)
def cuts(o, step=34):
    """slice long flat faces so that they can bend round the arm"""
    bm = bmesh.new(); bm.from_mesh(o.data); xs = [v.co.x for v in bm.verts]
    for x in np.arange(math.ceil(min(xs) / step) * step, max(xs), step): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(x, 0, 0), plane_no=(1, 0, 0))
    bm.to_mesh(o.data); bm.free(); return o
def rings(loops, close=True, name='rings'):
    """skin a stack of same-length loops of (x, y, z); the last one is closed with a fan"""
    n = len(loops[0]); V = [pt(*p) for l in loops for p in l]; F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(loops) - 1) for j in range(n)]
    if close: c = np.mean(loops[-1], 0); V.append(pt(*c)); F += [((len(loops) - 1) * n + j, (len(loops) - 1) * n + (j + 1) % n, len(V) - 1) for j in range(n)]
    return mesh(name, V, F)

# ---------------------------------------------------------------- the shield: a heavy bevelled rim with rivets, four domed enamel fields, a raised cross
o2 = lambda d, z: [(x, y, z) for x, y in shrink(FRAME_OUT, d)[np.unique(np.r_[np.arange(0, len(FRAME_OUT), 4), 0:14, 32:56:2, 150:156])]]
use(rings([o2(1, 0), o2(.5, 22), o2(3, 32), o2(6, 35), o2(9, 35), o2(10.5, 31), o2(13, 31), o2(14.5, 34), o2(17, 34), o2(21, 24), o2(22.5, 6)], close=False), 'S', 'FRAME.chrome', angle=28)
peri = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[FRAME_OUT, FRAME_OUT[:1]], axis=0), axis=1))]; mid = shrink(FRAME_OUT, 11.7)
for i in range(26):
    j = int(np.searchsorted(peri, peri[-1] * (i + .5) / 26)) % len(mid); use(orb((*mid[j], 32), (7, 7, 7), 8, 4), 'S', 'FRAME.chrome')
INNER = shrink(FRAME_OUT, 21)
def panel(xa, xb, ya, yb, corner):
    """one enamel field: the piece of the shield's inside between two arms of the cross, as nested loops that rise to a dome"""
    m = np.zeros((1352, 1400), np.uint8); cv2.fillPoly(m, [np.round(INNER * 16).astype(np.int32)], 1, shift=4); y, x = np.mgrid[0:1352, 0:1400]; m &= ((x > xa) & (x < xb) & (y > ya(x)) & (y < yb(x))).astype(np.uint8)
    c = max(cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[:, 0].astype(np.float32); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[c, c[:1]], axis=0), axis=1))]; N = 40
    # keep the corners: walk the simplified polygon, spacing points evenly along each straight side
    ap = cv2.approxPolyDP(c, 2.2, True)[:, 0]; L = np.linalg.norm(np.roll(ap, -1, 0) - ap, axis=1); pts = []
    for a, b, l in zip(ap, np.roll(ap, -1, 0), L):
        k = max(1, round(l / 24)); pts += [a + (b - a) * t / k for t in range(k)]
    p = np.float32(pts); mid = np.float32([(p[:, 0].min() + p[:, 0].max()) / 2, (p[:, 1].min() + p[:, 1].max()) / 2]); half = np.float32([np.ptp(p[:, 0]) / 2, np.ptp(p[:, 1]) / 2])
    def loop(d, z): return [(*(mid + (q - mid) * (1 - d / half)), z) for q in p]
    use(rings([loop(1.5, 0), loop(1.5, 9), loop(4, 13), loop(8, 14), loop(10, 11), loop(13, 11), loop(16, 15), loop(24, 21), loop(36, 27), loop(50, 31), loop(64, 33)]), 'S', '@.shiny', angle=38)
panel(0, WV[0], lambda x: x * 0, WH[0], 0); panel(WV[1], 1400, lambda x: x * 0, WH[0], 1); panel(0, WV[0], WH[1], lambda x: x * 0 + 2000, 2); panel(WV[1], 1400, WH[1], lambda x: x * 0 + 2000, 3)
def cross(V, Hz, inset, z0, z1, bev, mat, top_=False):
    """a plus with crisp bevels, its arms running under the rim"""
    a, b = V[0] + inset, V[1] - inset; t, u = (lambda x: Hz[0](x) + inset), (lambda x: Hz[1](x) - inset); top, bot, l, r = 652, 1136, lambda y: 450, lambda y: 952
    def loop(d, z):
        aa, bb = a + d, b - d; L, R = 452, 954; return [(aa, 654, z), (bb, 654, z), (bb, t(bb) + d, z), (R, t(R) + d, z), (R, u(R) - d, z), (bb, u(bb) - d, z), (bb, 1130, z), ((aa + bb) / 2, 1143, z), (aa, 1130, z), (aa, u(aa) - d, z), (L if True else 0, u(L) - d, z), (L, t(L) + d, z), (aa, t(aa) + d, z)]
    lo = [loop(0, z0), loop(0, z1 - bev), loop(bev * 1.1, z1)] + ([loop(13, z1 + 1), loop(20.5, z1 + 7)] if top_ else []); n = len(lo[0]); V3 = [pt(*p) for l_ in lo for p in l_]; F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(lo) - 1) for j in range(n)] + [tuple(range((len(lo) - 1) * n, len(lo) * n))]
    use(cuts(mesh('cross', V3, F)), 'S', mat, angle=20)
cross(WV, WH, 0, 0, 25, 6, 'WHITE.shiny'); cross(RV, RH, 0, 0, 32, 7, 'RED.shiny', True)
# ---------------------------------------------------------------- the ledge: basalt columns in terraces
TOP = np.float32([(20, 1052), (60, 1092), (115, 1130), (200, 1162), (300, 1186), (400, 1222), (500, 1238), (600, 1246), (700, 1242), (800, 1213), (880, 1172), (940, 1152), (1000, 1150), (1100, 1142), (1200, 1106), (1300, 1080), (1386, 1036)]); BOT = np.float32([(20, 1066), (60, 1112), (110, 1154), (200, 1188), (300, 1229), (400, 1265), (500, 1285), (600, 1294), (700, 1288), (800, 1265), (870, 1236), (930, 1205), (1060, 1200), (1110, 1190), (1200, 1154), (1300, 1118), (1350, 1095), (1386, 1058)])
CREST = np.float32([(15, 1010), (60, 1004), (150, 1003), (215, 1030), (330, 1056), (420, 1130), (700, 1160), (960, 1105), (1060, 1090), (1180, 1015), (1250, 994), (1330, 1010), (1386, 1040)])
at = lambda c, x: float(np.interp(x, c[:, 0], c[:, 1])); band = lambda x: 'R' + str(int(np.searchsorted([215, 470, 900, 1150], x)))
def column(x, y0, y1, r, z, mat='ROCK.plain'):
    """a six-sided basalt pillar in one to three drums, chamfered, with a moss-green cap that hangs over its edge"""
    n = 1 if y1 - y0 < 92 or random.random() < .5 else 2; cut = [y0] + [y0 + (y1 - y0) * (i + jit(.2)) / n for i in range(1, n)] + [y1]; tw = jit(.16)
    for i in range(n):
        a, b = cut[i], cut[i + 1] - 1; rr = r * (1 + jit(.05)); dx = jit(2); V, F = [], []; prof = [(a, rr * .84), (a + 4, rr), (b - 4, rr), (b, rr * .84)]
        for y, q in prof:
            for k in range(6): an = (k + .5 + tw) * math.pi / 3; V.append(pt(x + dx + math.cos(an) * q, y + (6 * math.sin(an) if y == a and i == 0 else 0), z + math.sin(an) * q))
        for j in range(3):
            for k in range(6): F.append((j * 6 + k, j * 6 + (k + 1) % 6, j * 6 + 6 + (k + 1) % 6, j * 6 + 6 + k))
        F += [tuple(range(6)), tuple(range(18, 24))]; use(mesh('col', V, F), band(x), mat, angle=180)
    return tw
def moss(x, y, r, z, tw):
    V, F = [], []
    for dy, q in ((-3, .6), (-2, .96), (3, 1.06)):
        for k in range(9): an = (k + .5 + tw * 2) * math.pi / 4.5; f = (1 if k % 2 else .93) * q * r; V.append(pt(x + math.cos(an) * f, y + dy + 6 * math.sin(an) + (random.uniform(0, 7) if dy == 3 else 0), z + math.sin(an) * f))
    for j in range(2):
        for k in range(9): F.append((j * 9 + k, j * 9 + (k + 1) % 9, j * 9 + 9 + (k + 1) % 9, j * 9 + 9 + k))
    F.append(tuple(range(9))); use(mesh('moss', V, F), band(x), '$moss.plain', angle=40)
def base(i, x0, x1):
    m = np.zeros((1352, 1400), np.uint8); cv2.fillPoly(m, [np.round(OUT['ROCK'] * 16).astype(np.int32)], 1, shift=4); m[:, :max(0, x0 - 4)] = 0; m[:, x1 + 4:] = 0; m = cv2.dilate(m, np.ones((7, 7), np.uint8)); use(cuts(slab('base', outline(m, 5)[0], 9, 0, 0), 40), 'R' + str(i), 'ROCK.plain', None, 180)
for i, (a, b) in enumerate(((0, 215), (215, 470), (470, 900), (900, 1150), (1150, 1400))): base(i, a, b)
for row, (step, up, lo, z, r) in enumerate(((48, 150, 96, -8, 24), (47, 100, 44, 4, 25), (45, 54, 4, 20, 25), (43, 10, None, 36, 24))):
    x = 38 + row * 15
    while x < 1372:
        t, b, c = at(TOP, x), at(BOT, x), at(CREST, x); q = jit(17) + 14 * math.sin(x * .031 + row * 1.7); y0 = max(t - up + q, c + 6); y1 = b + jit(14) - 4 if lo is None else t - lo + 26
        if y1 - y0 > 20:
            tw = column(x, y0, y1, r + jit(2), z + jit(4) + 5 * math.sin(x * .06 + row * 2))
            if random.random() < (.5, .5, .4, .2)[row]: moss(x, y0 + 1, r, z + 5 * math.sin(x * .06 + row * 2), tw)
        x += step + jit(4)

# ---------------------------------------------------------------- the eagle
quill = lambda a, b, w, h=8, bow=0, n=8: loft([a, (lerp(a, b, .5)[0] + bow * (b[1] - a[1]), lerp(a, b, .5)[1] - bow * (b[0] - a[0]), lerp(a, b, .5)[2] + 3), b], [w * k for k in (.5, .78, .95, 1.02, 1, .86, .6, .05)], [h, h, h, h * .9, h * .8, h * .6, h * .4, .5], n=n, shape='vane', cap=False, back=.1, name='quill')
A = [((506, 498, 6), (487, 361, 4), 11), ((512, 512, 7), (508, 261, 5), 14), ((524, 524, 8), (537, 121, 6), 17), ((543, 526, 9), (573, 223, 7), 16), ((558, 516, 9), (604, 185, 7), 16), ((573, 502, 10), (625, 60, 8), 18), ((588, 492, 10), (648, 214, 8), 15), ((598, 482, 11), (669, 168, 9), 14), ((610, 474, 12), (663, 316, 10), 14)]
B = [((512, 522, 17), (503, 398, 14), 13), ((528, 532, 18), (526, 340, 15), 15), ((546, 532, 19), (556, 352, 16), 15), ((562, 524, 20), (588, 322, 17), 15), ((578, 510, 21), (616, 290, 18), 15), ((592, 498, 21), (642, 306, 18), 14)]
C = [((520, 534, 27), (512, 452, 22), 13), ((538, 540, 29), (538, 432, 24), 14), ((556, 536, 30), (566, 428, 25), 14), ((574, 524, 31), (594, 412, 26), 14), ((590, 508, 31), (622, 398, 26), 13)]
for piece, short, sets in (('EW0', 1, (A,)), ('EW1', .97, (A, B, C))):
    for k, st in enumerate(sets):
        for i, (a, b, w) in enumerate(st): 
            a, b = [(x, y, z + 6 * (i % 2) + 5) for x, y, z in (a, b)]
            if piece == 'EW0': a, b = [(x, y, z * .15 - 1) for x, y, z in (a, b)]
            use(quill(a, lerp(a, b, short), w * 1.1, 4 if piece == 'EW0' else 7 + i % 2 * 2, bow=(.02 if i % 2 else -.015), n=8 if k == 0 else 6), piece, 'EWING')
            if piece == 'EW1' and k == 0: use(loft([(*lerp(a, b, q * short)[:2], lerp(a, b, q)[2] + 1.5) for q in (.62, .82, 1.012)], [w * .12, w * 1.12, w * 1.14, w * 1.0, w * .72, .5], [7 + i % 2 * 2, 11 + i % 2 * 2, 11, 9, 6, 1], n=8, shape='vane', cap=False, back=.35, name='quill'), piece, '$tip', 60)                 # dark tips
use(loft([(556, 566, 28), (584, 512, 40), (620, 440, 38), (661, 338, 24)], [18, 15, 11, 4], [16, 16, 12, 5], m=10, n=12), 'EW1', 'EWING')
use(loft([(500, 612, 14), (560, 600, 20), (620, 580, 20), (676, 620, 12)], [24, 46, 58, 26], [24, 34, 34, 20], m=12, n=12), 'E', 'EBODY')
for r, zz in ((112, 26), (84, 36), (56, 44), (30, 50)):                                            # scale feathers fanning over the shoulder
    k = max(3, int(r / 13))
    for i in range(k):
        an = math.radians(-64 + 104 * (i + .5 * (int(r / 28) % 2)) / (k - .5)); ca, sa = math.cos(an), math.sin(an); c = (566 + ca * r, 572 + sa * r * .72)
        use(feather((c[0] - ca * 20, c[1] - sa * 16, zz), (c[0] + ca * 17, c[1] + sa * 14, zz - 7), 12, 7, n=5, tip=(.6, 1, 1.05, .95, .6, 0)), 'E', 'EBODY')
use(loft([(470, 640, 22), (510, 612, 36), (566, 572, 42)], [16, 15, 14], [15, 14, 13], m=10, n=8), 'E', 'EBODY')
use(loft([(436, 648, 12), (424, 590, 20), (430, 530, 24), (434, 476, 24)], [50, 54, 38, 30], [30, 36, 32, 28], m=14, n=12), 'E', 'EAG')
for j, (y, wd, zz) in enumerate(((610, 56, 46), (572, 56, 52), (536, 44, 54), (502, 34, 54))):          # hackles, bottom row first
    for i in range(6):
        u = -1 + 2 * (i + .5 * (j % 2)) / 5.5; x = 428 + u * wd * .8 + (y < 520) * 4; z = zz - 26 * u * u
        use(feather((x, y - 14, z), (x + u * 14 - 4, y + 44, z - 8), 12, 8, bow=.05 * u, n=6), 'E', 'EAG')
H = Sculpt(12); H.ball((424, 452, 34), (38, 34, 28)).ball((402, 440, 38), (26, 22, 22)).limb((388, 424, 50), (432, 432, 54), 7, 8, 8).ball((432, 480, 32), (28, 26, 24)); use(H.build((370, 400, 480, 520), 78), 'EH', 'EAG', 1000, 60)
use(loft([(408, 432, 38), (374, 424, 40), (346, 424, 36), (328, 436, 30), (321, 454, 24)], [27, 23, 17, 9, 1], [26, 25, 20, 12, 2], m=12, n=12), 'EH', '$beak.gloss')
use(loft([(404, 446, 46), (376, 446, 46), (352, 444, 40)], [4, 5, 2], [10, 9, 5], m=8, n=5), 'EH', '$beak.gloss')
use(orb((397, 437, 55), 7.5, 12, 8), 'EH', '$eye.shiny'); use(orb((394.5, 437, 59.5), (4, 5, 4.4), 10, 6), 'EH', '#12171b.shiny'); use(loft([(384, 423, 58), (400, 427, 65), (420, 434, 62)], [3, 5, 2], [5, 6, 3], m=8, n=6), 'EH', 'EAG')
for a, b, w in (((428, 424, 44), (470, 418, 34), 9), ((436, 436, 48), (488, 446, 34), 11), ((440, 452, 50), (492, 478, 32), 12), ((440, 470, 48), (486, 508, 30), 12), ((410, 416, 44), (448, 402, 36), 8)): use(feather(a, b, w, 9, bow=-.08, n=6), 'EH', 'EAG')
use(loft([(420, 484, 28), (394, 482, 32), (366, 492, 27)], [15, 12, 2], [13, 12, 3], m=10, n=7), 'EJ', '$beak.gloss')
use(loft([(412, 474, 34), (360, 465, 38), (308, 470, 34), (254, 455, 26)], [7, 7.5, 5, 1], [6, 6, 5, 1], m=8, n=14), 'EJ', '$tongue.gloss')
use(loft([(416, 684, 14), (386, 680, 15), (364, 672, 15)], [15, 13, 13], [14, 14, 14], m=10, n=6), 'EC', 'CLAW')                                             # the free talon
for q, tip in (([(366, 672, 14), (338, 646, 19), (304, 634, 17), (280, 643, 13)], [(284, 640, 14), (266, 652, 12), (259, 676, 7)]), ([(362, 676, 16), (330, 660, 24), (309, 664, 20)], [(312, 661, 21), (296, 672, 17), (292, 692, 9)]), ([(366, 684, 11), (350, 710, 17), (324, 724, 15)], [(328, 724, 16), (310, 728, 12), (296, 720, 7)])): use(loft(q, [11, 12, 10, 9][:len(q)], [11, 12, 10, 9][:len(q)], m=8, n=9), 'EC', 'CLAW'); use(loft(tip, [8, 7, .6], [8, 7, .6], m=8, n=6, cap=False), 'EC', '$hoof.gloss')

# ---------------------------------------------------------------- the dragon
HUB = (810, 500, 26); FING = [[HUB, (797, 424, 34), (764, 356, 34), (736, 292, 32), (723, 220, 28), (729, 140, 20), (753, 76, 12)], [HUB, (756, 432, 38), (706, 372, 32), (665, 328, 16)], [HUB, (754, 466, 38), (704, 450, 32), (652, 466, 14)], [HUB, (760, 508, 36), (718, 528, 30), (681, 564, 13)], [HUB, (778, 552, 32), (744, 592, 26), (703, 622, 12)]]
def wing(fingers, piece, mat, bone, last):
    R = [spline(f, 24 // (len(f) - 1) if len(f) < 7 else 4) for f in fingers]; R = [np.float32([np.interp(np.linspace(0, 1, 25), np.linspace(0, 1, len(r)), r[:, k]) for k in range(3)]).T for r in R] + [np.linspace(HUB, last, 25)]
    for a, b in zip(R[:-1], R[1:]):
        nt, nv = (12, 8) if bone else (8, 5); V, F = [], []
        for i in range(nt + 1):
            for j in range(nv + 1):
                v = j / nv; t = i / nt * (1 - .2 * math.sin(math.pi * v) ** .8) * 24; k = min(int(t), 23); p, q = a[k] + (a[k + 1] - a[k]) * (t - k), b[k] + (b[k + 1] - b[k]) * (t - k); c = p + (q - p) * v; wd = np.linalg.norm(q - p)
                c[2] = c[2] * .8 - 8 + min(wd, 90) * .16 * math.sin(math.pi * v) + 3.2 * abs(math.sin(math.pi * v * 3)) * (i / nt); V.append(pt(*c))
        n = len(V); V += [(x, y, z - 5) for x, y, z in V]; W = nv + 1; g = lambda i, j: i * W + j
        for i in range(nt):
            for j in range(nv): F += [(g(i, j), g(i, j + 1), g(i + 1, j + 1), g(i + 1, j)), (n + g(i, j), n + g(i + 1, j), n + g(i + 1, j + 1), n + g(i, j + 1))]
        F += [(g(nt, j), g(nt, j + 1), n + g(nt, j + 1), n + g(nt, j)) for j in range(nv)]; use(mesh('web', V, F), piece, mat, angle=60)
    if bone:
        for i, f in enumerate(fingers): use(loft(f, [11, 9, 7, 6, 5, 4, 1] if i == 0 else [9, 7, 5.5, 1], [12, 11, 9, 8, 7, 5, 1] if i == 0 else [11, 9, 7, 1], m=8, n=18 if i == 0 else 10), piece, bone)
wing(FING, 'DW', 'DWING', 'DARM', (806, 604, 14)); use(orb((*HUB[:2], 30), (15, 16, 14), 12, 8), 'DW', 'DARM')
wing([[(x, y, z * .3) for x, y, z in f] for f in FING], 'DW0', 'DWING', None, (806, 604, 3))
use(loft([(836, 416, 12), (806, 352, 16), (806, 268, 15), (829, 212, 11), (863, 171, 6)], [20, 27, 17, 10, 1], [14, 16, 12, 8, 2], n=14, shape='ridge', cap=False), 'DF', 'DSPK')
use(loft([(846, 424, 22), (825, 340, 28), (825, 262, 25), (842, 210, 17), (864, 170, 8)], [7, 6, 5, 4, 1], [8, 7, 6, 5, 1], m=8, n=14), 'DF', 'DSPK')
use(loft([(698, 640, 10), (760, 624, 24), (830, 606, 34), (880, 590, 34), (900, 540, 36), (896, 500, 36), (912, 464, 32)], [6, 20, 32, 38, 34, 28, 26], [8, 20, 30, 34, 32, 28, 24], m=14, n=24), 'D', 'DBODY')
for i in range(8):                                                                                   # belly plates down the throat
    y = 496 + i * 16; x = 926 + 14 * math.sin(i / 7 * math.pi) + i * .8; use(loft([(x - 22, y - 3, 58), (x, y + 5, 60), (x + 20, y + 1, 42)], [7, 9.5, 6], [6, 8, 6], m=8, n=6), 'D', '$belly')
for x, y, dx, dy, s in ((884, 484, -24, -20, 1), (876, 512, -28, -14, 1), (872, 540, -27, -10, .95), (860, 566, -22, -18, .85)): use(loft([(x, y, 44), (x + dx, y + dy, 40)], [9 * s, 1], [9 * s, 1], m=6, n=3), 'D', '$horn.gloss')
use(loft([(866, 588, 40), (822, 580, 50), (800, 552, 50), (808, 516, 42)], [19, 17, 13, 12], [18, 17, 14, 13], m=10, n=12), 'D', 'DARM'); use(loft([(842, 506, 30), (843, 470, 32), (846, 436, 28)], [8, 9, 11], [9, 9, 10], m=8, n=6), 'D', 'DARM')
use(loft([(900, 446, 28), (868, 436, 30), (838, 432, 24)], [17, 13, 11], [16, 13, 11], m=10, n=6), 'D', 'DBODY')
G = Sculpt(12); G.ball((938, 456, 36), (40, 32, 28)).limb((950, 450, 40), (1040, 456, 34), 25, 17).limb((1040, 456, 34), (1078, 462, 30), 16, 11).ball((1074, 454, 40), (13, 9, 9), 8).limb((966, 428, 58), (1034, 440, 48), 7, 6, 8).limb((950, 478, 42), (988, 470, 46), 13, 9).limb((1000, 446, 56), (1070, 454, 44), 5, 4, 8).dent((1018, 449, 62), (10, 7, 9)).dent((1080, 453, 48), (6, 4, 8), 4)
use(G.build((890, 405, 1110, 510), 84), 'DH', 'DRAG', 1650, 60)
use(orb((1016, 447, 55), (8.5, 6.5, 6), 10, 6), 'DH', '$eye.glow'); use(orb((1018, 447, 60), (2.2, 6, 3), 8, 5), 'DH', '#12171b.shiny')
for q, w in (([(944, 432, 52), (908, 414, 66), (872, 392, 66)], 10), ([(966, 428, 44), (940, 398, 52), (910, 372, 48)], 8), ([(930, 484, 48), (902, 500, 58), (880, 504, 56)], 7), ([(948, 490, 44), (926, 512, 52), (908, 520, 50)], 6)): use(loft(q, [w, w * .75, 1], [w, w * .75, 1], m=8, n=8), 'DH', '$horn.gloss')
for i in range(6): use(loft([(1006 + i * 13.5, 470 + i * .4, 42 - i * 1.4), (1004 + i * 13.5, 484 - (i % 2) * 4 + i * .2, 43 - i * 1.4)], [4, .6], [4, .6], m=6, n=2), 'DH', '#fff4dc.gloss')
use(loft([(934, 482, 26), (980, 492, 30), (1034, 500, 28), (1086, 504, 24)], [19, 16, 12, 5], [18, 16, 12, 6], m=10, n=10), 'DJ', 'DRAG'); use(loft([(1096, 506, 26), (1090, 520, 22)], [5, 1], [5, 1], m=6, n=2), 'DJ', '#fff4dc.gloss')
for i in range(4): use(loft([(1024 + i * 15, 494 + i * 1.5, 34 - i * 1.5), (1027 + i * 15, 483 + i * 1.5, 36 - i * 1.5)], [3.6, .6], [3.6, .6], m=6, n=2), 'DJ', '#fff4dc.gloss')
use(loft([(1000, 488, 34), (1056, 492, 40), (1104, 500, 38), (1132, 480, 34), (1128, 456, 30), (1108, 450, 27)], [7, 7.5, 7, 6, 4, 1], [6, 6, 6, 5, 4, 1], m=8, n=20), 'DJ', '$tongue.gloss')

# ---------------------------------------------------------------- the bull
Q = Sculpt(26); Q.limb((420, 730, 4), (404, 850, 18), 22, 42).limb((404, 850, 18), (392, 980, 22), 42, 44).ball((374, 1010, 24), (44, 52, 40)).limb((436, 800, 20), (420, 900, 34), 14, 18, 12).limb((384, 860, 40), (360, 960, 42), 12, 14, 10); use(Q.build((330, 690, 462, 1080), 90, 5), 'B', 'BNECK', 1100, 60)
use(loft([(356, 980, 18), (330, 1036, 26), (296, 1076, 26), (276, 1104, 24)], [34, 25, 15, 13], [30, 24, 16, 14], m=12, n=10), 'B', 'BNECK'); use(orb((296, 1076, 34), (18, 17, 14), 10, 7), 'B', 'BNECK')
use(loft([(286, 1104, 24), (268, 1132, 26)], [16, 22], [16, 20], m=8, n=3), 'B', '$hoof.gloss'); use(loft([(268, 1108, 26), (244, 1130, 24)], [12, 17], [12, 16], m=8, n=3), 'B', '$hoof.gloss')
K = Sculpt(16); K.ball((258, 872, 26), (66, 50, 40)).limb((258, 880, 44), (262, 976, 44), 36, 28).ball((264, 1000, 38), (48, 27, 34)).ball((324, 914, 20), (54, 54, 30)).limb((336, 940, 14), (294, 1000, 24), 28, 22).ball((220, 916, 18), (30, 50, 26)).limb((284, 892, 66), (336, 896, 46), 9, 8, 8).limb((210, 892, 50), (240, 898, 66), 7, 8, 8).ball((284, 1002, 58), (17, 14, 14), 8).ball((234, 1006, 54), (16, 13, 13), 8).dent((314, 912, 58), (17, 11, 14), 5).dent((220, 912, 52), (12, 9, 12), 5).dent((286, 1003, 74), (9, 7, 10), 4).dent((231, 1008, 68), (8, 6, 10), 4).limb((246, 1022, 54), (278, 1022, 54), 5, 5, 5)
use(K.build((180, 806, 392, 1040), 96), 'BH', 'BULL', 1650, 60)
use(orb((313, 911, 47), (12, 9, 9), 12, 8), 'BH', '$eye.shiny'); use(orb((221, 911, 41), (9, 8, 9), 12, 8), 'BH', '$eye.shiny')
for c, r in (((311, 912, 55), (6, 6.5, 4)), ((221, 912, 49), (5, 6, 4)), ((286, 1004, 60), (8, 6, 7)), ((231, 1008, 55), (7, 5.5, 7))): use(orb(c, r, 10, 6), 'BH', '#1a1214.shiny')
use(loft([(336, 862, 30), (382, 854, 38), (429, 852, 26)], [9, 20, 1], [10, 13, 2], m=10, n=9), 'BH', 'BULL'); use(loft([(352, 862, 40), (384, 857, 47), (416, 854, 36)], [3, 10, 1], [4, 6, 1], m=8, n=6), 'BH', '#1a1214.shiny')
use(loft([(196, 872, 26), (160, 882, 34), (129, 888, 24)], [9, 18, 1], [10, 13, 2], m=10, n=9), 'BH', 'BULL'); use(loft([(182, 878, 36), (160, 884, 43), (140, 888, 34)], [3, 9, 1], [4, 6, 1], m=8, n=6), 'BH', '#1a1214.shiny')
use(loft([(196, 852, 34), (152, 826, 46), (114, 778, 46), (92, 732, 32)], [16, 14, 10, 1], [16, 14, 10, 1], m=12, n=15), 'BH', '@.gloss'); use(loft([(296, 826, 40), (344, 802, 56), (382, 758, 54), (393, 698, 36)], [19, 16, 11, 1], [18, 16, 11, 1], m=12, n=15), 'BH', '@.gloss')
for i in range(9): u = i / 8; use(feather((206 + u * 94, 826 - 20 * math.sin(u * 2.6 + .3), 52 + 12 * math.sin(u * 3.1)), (222 + u * 66 + (i % 2) * 8, 868 + (i % 3) * 8 - 6 * u, 66 + 4 * math.sin(u * 3.1)), 11, 11, bow=.12 * (1 if i % 2 else -1), n=6), 'BH', 'BNECK')
use(tube('ring', [pt(258 + 15 * math.cos(a), 1024 + 15 * math.sin(a), 62 + 5 * math.sin(a)) for a in np.arange(12) * math.pi / 6], 3.6, 8, True), 'BH', '$gold.chrome', 260)

# ---------------------------------------------------------------- the giant
use(loft([(1086, 620, 18), (1084, 680, 28), (1084, 742, 22)], [66, 102, 100], [30, 38, 34], m=16, n=8), 'M', 'ROBE')
for q, w in (([(964, 660, 30), (992, 712, 46), (1062, 744, 58), (1146, 728, 48), (1196, 700, 32)], 15), ([(966, 634, 36), (996, 694, 54), (1066, 728, 66), (1144, 710, 56), (1196, 682, 38)], 17), ([(972, 612, 40), (1002, 674, 60), (1070, 710, 74), (1140, 690, 64), (1192, 664, 42)], 18), ([(1100, 612, 44), (1140, 644, 56), (1152, 672, 62), (1122, 694, 72)], 15), ([(1084, 612, 50), (1112, 640, 64), (1116, 672, 72), (1090, 694, 78)], 14)): use(loft(q, [w * .7, w, w, w, w * .6], [8, 10, 11, 10, 7], n=14, shape='ridge', cap=False, back=.5), 'M', 'ROBE')
use(loft([(1084, 764, 14), (1082, 860, 20), (1082, 948, 16)], [106, 110, 112], [28, 34, 36], m=14, n=8), 'M', 'SKIRT')
for i in range(8): u = i / 7; x0, x1 = 984 + u * 198, 976 + u * 212; use(loft([(x0, 762, 38 + 16 * math.sin(u * 3.14)), ((x0 + x1) / 2 + 3, 860, 44 + 14 * math.sin(u * 3.14)), (x1, 956 + 14 * math.sin(u * 2.4) + (i % 2) * 7, 44 + 12 * math.sin(u * 3.14))], [9, 13.5, 17], [8, 11, 15], m=10, n=7), 'M', 'SKIRT')
use(loft([(972, 748, 40), (1030, 752, 66), (1084, 754, 74), (1140, 754, 66), (1196, 754, 40)], [13] * 5, [9] * 5, m=8, n=14), 'M', 'BELT')
use(tube('buckle', [pt(1076 + 21 * math.cos(a), 750 + 19 * math.sin(a), 86) for a in np.arange(14) * math.pi / 7], 5, 8, True), 'M', '$gold.chrome', 300); use(orb((1076, 750, 82), (13, 12, 9), 12, 7), 'M', '$gold.chrome')
use(loft([(1022, 936, 24), (1028, 992, 30), (1027, 1046, 26), (1024, 1076, 24)], [21, 21, 13, 14], [20, 21, 13, 14], m=10, n=10), 'M', '@'); use(loft([(1034, 1066, 24), (1020, 1080, 26), (994, 1092, 22)], [14, 17, 11], [15, 14, 8], m=10, n=5), 'M', '@')
use(loft([(1098, 950, 24), (1112, 992, 32), (1098, 1030, 28), (1088, 1048, 26)], [24, 21, 14, 14], [22, 21, 14, 14], m=10, n=10), 'M', '@'); use(loft([(1078, 1046, 26), (1104, 1062, 28), (1138, 1080, 22)], [13, 16, 10], [14, 14, 8], m=10, n=5), 'M', '@')
for y0, y1, xa, xb, z in ((1000, 1006, 1008, 1048, 50), (1024, 1028, 1012, 1044, 44)): use(loft([(xa, y0, z - 12), ((xa + xb) / 2, y1, z), (xb, y0, z - 12)], [4] * 3, [4] * 3, m=6, n=4), 'M', '$gold.chrome')
F_ = Sculpt(9); F_.ball((1018, 566, 34), (45, 50, 38)).limb((1040, 566, 68), (1047, 594, 76), 6, 9, 7).ball((1047, 596, 76), (11, 8, 8), 6).limb((1010, 563, 66), (1036, 567, 71), 6, 6, 7).limb((1046, 567, 70), (1064, 568, 56), 6, 5, 7).ball((1020, 594, 58), (17, 12, 14)).ball((1062, 594, 52), (10, 11, 13)).dent((1026, 577, 74), (10, 6, 9), 5).dent((1057, 577, 66), (7, 6, 9), 5).ball((980, 580, 34), (9, 14, 10), 5)
use(F_.build((960, 508, 1080, 625), 92, 3.6), 'MH', 'FACE', 1050, 60)
for c, r in (((1027, 577, 63), 5), ((1056, 577, 57), 4.6)): use(orb(c, r, 10, 6), 'MH', '#fdf8ea.shiny'); use(orb((c[0] + 1.5, c[1], c[2] + 3.4), 2.8, 8, 5), 'MH', '#12171b.shiny')
hair = lambda a, b, w, h=9, bow=0, n=8: use(feather(a, b, w, h, bow, n, tip=(.6, .95, 1, .9, .7, .4, 0)), 'MH', 'BEARD')
for a, b, w in (((1032, 566, 74), (1002, 560, 60), 6), ((1048, 566, 73), (1070, 563, 54), 5)): hair(a, b, w, 7, 0, 5)                                             # brows
for i in range(5): u = i / 4; hair((1052 - 34 * u, 534 + 6 * u, 56 + 12 * math.sin(u * 2.4)), (1006 - 38 * u, 512 + 66 * u * u, 26 + 8 * u), 14, 9, .1)
for i in range(6): u = i / 5; hair((1016 - 22 * u, 530 + 50 * u, 66 - 10 * u), (976 - 6 * u + 4 * (i % 2), 560 + 60 * u, 38), 13, 9, .12) # hair swept back
for i in range(9): u = i / 8; hair((982 + u * 92, 598 + 10 * math.sin(u * 3.14), 44 + 22 * math.sin(u * 3)), (1004 + u * 78, 672 + 44 * u - 6 * (i % 2), 44 + 16 * math.sin(u * 3)), 13, 10, .06 * (1 - 2 * u))
for i in range(6): u = i / 5; hair((1000 + u * 66, 604 + 6 * math.sin(u * 3.14), 62 + 12 * math.sin(u * 3)), (1020 + u * 50, 650 + 32 * u + 8 * (i % 2), 62 + 10 * math.sin(u * 3)), 12, 10, .08 * (1 - 2 * u))
hair((1044, 603, 80), (1000, 636, 66), 9, 10, .16); hair((1048, 603, 80), (1078, 636, 62), 8, 10, -.16)
for i in range(5): u = i / 4; use(loft([(1208 + u * 14, 636 + u * 10, 8), (1216 + u * 20, 760, 13), (1212 + u * 46, 870, 16 + 4 * (i % 2)), (1206 + u * 40, 976 - 26 * u + 9 * (i % 2), 12)], [9, 13, 16, 12], [9, 12, 15, 11], m=8, n=12), 'MC', 'CLOAK')
LINE = lambda y: 1216 - (y - 470) * 50 / 618; SZ = lambda y, up=0: 14 + (y - 466) * .062 + up                                                          # the staff is one straight line, so that it can slide along itself
use(loft([(LINE(566), 566, SZ(566)), (LINE(820), 820, SZ(820)), (LINE(1092), 1092, SZ(1092))], [6.5] * 3, [6.5] * 3, m=8, n=6, back=1), 'MS', 'SPEAR.metal')
use(loft([(LINE(566), 566, SZ(566)), (LINE(548), 548, SZ(548)), (LINE(510), 510, SZ(510)), (LINE(466), 466, SZ(466))], [8, 25, 15, 0], [9, 13, 10, 1], n=9, shape='ridge', cap=False, back=.8), 'MS', 'SPEAR.metal')
for y in (572, 584, 1086): use(loft([(LINE(y), y - 4, SZ(y)), (LINE(y), y + 4, SZ(y))], [9, 9], [9, 9], m=8, n=2, back=1), 'MS', '$gold.chrome')
use(orb((1207, 622, SZ(622)), (17, 23, 15), 12, 8), 'MS', 'HAND')
for i in range(4): use(loft([(1222, 607 + i * 10.5, SZ(622, 3)), (1206, 605 + i * 10.5, SZ(622, 18)), (1191, 608 + i * 10.5, SZ(622, 7))], [5.5, 6, 4.5], [5, 5.5, 4.5], m=8, n=5), 'MS', 'HAND')
use(loft([(1150, 690, 32), (1186, 676, 30), (1210, 646, 22)], [25, 25, 19], [22, 23, 18], m=12, n=8), 'MS', 'CLOAK'); use(loft([(1192, 640, 30), (1210, 647, 42), (1229, 654, 26)], [6] * 3, [6] * 3, m=8, n=5), 'MS', '$gold.chrome')
use(loft([(958, 640, 44), (906, 624, 58), (858, 628, 60), (828, 630, 58)], [24, 21, 16, 13], [22, 21, 16, 13], m=12, n=10), 'MA', 'HAND')                                  # the arm that rests on the rim
for i in range(4): use(loft([(832 - i * 1, 614 + i * 9, 62), (812, 616 + i * 9.5, 66), (806, 622 + i * 9.5, 54)], [6, 6, 4.5], [6, 6, 4.5], m=8, n=5), 'MA', 'HAND')
use(loft([(1012, 652, 30), (980, 646, 44), (946, 638, 54), (926, 633, 54)], [26, 29, 29, 27], [22, 26, 28, 27], m=12, n=9), 'MA', 'ROBE'); use(loft([(926, 606, 58), (919, 633, 84), (928, 660, 58)], [6] * 3, [6] * 3, m=8, n=5), 'MA', '$gold.chrome')
export('shield')
