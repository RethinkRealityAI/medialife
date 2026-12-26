"""The crowned skull of Living Ink in 3D: a sculpted skull with a loose jaw, a goldsmith's crown that is round all the way, side pieces, flying props.
python3 king.py            models everything and writes art/king/model.glb
python3 king.py parts R    first redraws the parts with clean edges over the drawing (R = the levelled photo of cut.py, 'r' in king_seg.npz)

The crown is a ring seen a little from below. In "ring space" a point has an angle a (0 = towards you), a height h and a radius r (1 = the band);
`ring()` puts it over the drawing. scenes/king.js knows the same numbers, so it can turn the crown on its own axis."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ink3d; from ink3d import *; from ink3d import _at

CX, W, B, SL, D, ZC = 453, 316, 127, .06, 165, -80          # ring: middle x, half width, how much its front rises, its slant, depth, z of its middle
BEAD0, BEAD1, VEL1 = -789, -751, -678                       # heights (y up) of the bands: bottom of the beads, top of the beads, top of the velvet

def curve(pts, step=3, closed=True):
    """a smooth line through points; a point with a third value is a sharp corner"""
    n = len(pts); P = [np.array(p[:2], float) for p in pts]; C = [len(p) > 2 for p in pts]; out = []
    for i in range(n if closed else n - 1):
        a, b = P[i], P[(i + 1) % n]; t = lambda j: (np.zeros(2) if C[j % n] or (not closed and j in (0, n - 1)) else (P[(j + 1) % n] - P[j % n - 1]) * .5); L = np.linalg.norm(b - a)
        ta, tb = t(i), t(i + 1) if closed or i + 1 < n else t(n - 1)
        for v in (ta, tb):
            m = np.linalg.norm(v)
            if m > L * 1.1: v *= L * 1.1 / m
        if C[i]: ta = (b - a) * .8 - tb * .2 if C[(i + 1) % n] is False else b - a
        if C[(i + 1) % n]: tb = (b - a) * .8 - ta * .2 if not C[i] else b - a
        k = max(2, int(L / step))
        for s in np.arange(k) / k: out.append((2*s**3 - 3*s**2 + 1) * a + (s**3 - 2*s**2 + s) * ta + (3*s**2 - 2*s**3) * b + (s**3 - s**2) * tb)
    if not closed: out.append(P[-1])
    return np.array(out)

def band_y(x, h):
    """art y of a line at height h on the front of the band"""
    u = np.clip((np.asarray(x, float) - CX) / W, -1, 1); return -(h + B * np.sqrt(1 - u * u) - SL * W * u)

def draw_parts(photo):
    """clean outlines, traced over the levelled photo; ids, names, kinds and groups stay"""
    d = f'{ART}/king'; J = json.load(open(d + '/tattoo.json')); H, WW = J['h'], J['w']; S = 4; lab = np.zeros((H * S, WW * S), np.uint8); ids = {p['name']: p['id'] for p in J['parts']}
    def put(n, pts):  cv2.fillPoly(lab, [np.int32(np.round(np.array(pts) * S))], ids[n])
    def shape(n, *pts): put(n, curve(pts))
    def oval(n, x, y, rx, ry, rot=0): a = np.linspace(0, 6.2832, 80); c, s = np.cos(np.radians(rot)), np.sin(np.radians(rot)); put(n, np.stack([x + rx * np.cos(a) * c - ry * np.sin(a) * s, y + rx * np.cos(a) * s + ry * np.sin(a) * c], 1))
    def drop(n, top, mid, r, low): (x, y), (mx, my) = top, mid; shape(n, (x, y, 1), (x + (mx - x) * .5 + r * .42, (y + my) / 2), (mx + r, my), (mx + r * .62 + (low[0] - mx) * .6, my + (low[1] - my) * .72), low, (mx - r * .62 + (low[0] - mx) * .6, my + (low[1] - my) * .72), (mx - r, my), (x + (mx - x) * .5 - r * .42, (y + my) / 2))
    x = np.linspace(CX - W, CX + W, 160); band = lambda h0, h1: np.concatenate([np.stack([x, band_y(x, h1)], 1), np.stack([x, band_y(x, h0)], 1)[::-1]])
    # behind the crown: two velvet tails
    shape('SL', (138, 200, 1), (180, 206, 1), (166, 240), (168, 262), (196, 300), (232, 348), (254, 395), (252, 440, 1), (222, 408), (190, 372), (160, 330), (138, 300), (96, 294, 1), (102, 262), (122, 228))
    shape('SR', (650, 22, 1), (742, 58, 1), (738, 104), (724, 130), (712, 190), (700, 262), (676, 306), (644, 340), (612, 394, 1), (596, 352), (594, 306), (616, 238), (640, 196), (655, 150), (658, 102), (632, 84, 1))
    oval('MED', 54, 800, 51, 172, -1.5); drop('D1', (47, 1022), (74, 1200), 23, (76, 1246)); drop('D2', (158, 1136), (160, 1300), 35, (139, 1387))
    shape('FL', (856, 640, 1), (853, 760), (866, 880), (868, 950), (860, 1000), (852, 1022, 1), (826, 1016), (796, 1022, 1), (788, 985), (804, 910), (826, 850), (836, 780))
    # skull and jaw
    shape('MOUTH', (205, 1030), (400, 1030), (660, 1030), (662, 1120), (610, 1215), (500, 1236), (330, 1232), (240, 1190), (208, 1110))
    shape('JAW', (160, 1036, 1), (216, 1036, 1), (222, 1080), (232, 1130), (250, 1176), (280, 1204), (330, 1214), (400, 1222), (470, 1226), (540, 1222), (596, 1204), (632, 1160), (648, 1100), (654, 1034, 1), (709, 1004, 1), (700, 1070), (686, 1130), (668, 1185), (640, 1240), (600, 1296), (556, 1334), (512, 1366), (494, 1392), (476, 1404), (463, 1392), (450, 1372), (400, 1377), (350, 1364), (302, 1334), (258, 1290), (222, 1236), (198, 1180), (180, 1115))
    arc = [(a, float(band_y(a, BEAD0 + 14))) for a in range(150, 760, 25)]
    put('BONE', np.concatenate([curve([(136, 772), *arc, (768, 744)], closed=False), curve([(768, 744), (772, 800), (770, 880), (764, 930), (742, 975), (708, 1008), (668, 1022), (640, 1046), (618, 1084), (602, 1098), (590, 1072), (562, 1066), (520, 1066), (476, 1062), (420, 1064), (366, 1068), (322, 1074), (304, 1098), (290, 1088), (268, 1056), (240, 1038), (196, 1034), (152, 1030), (133, 996), (127, 940), (134, 880), (137, 820), (136, 772)], closed=False)]))
    shape('NB', (404, 720), (438, 716), (475, 722), (472, 762), (482, 796), (452, 806), (438, 830), (424, 806), (404, 776))
    eye = curve([(198, 812), (222, 772), (268, 746), (322, 740), (366, 760), (384, 804), (374, 858), (330, 892), (274, 914), (222, 920), (200, 878)]); put('EYEL', eye)
    eye2 = curve([(484, 782), (528, 742), (580, 714), (628, 706), (680, 726), (714, 766), (714, 830), (694, 876), (640, 896), (580, 896), (532, 876), (502, 832)]); put('EYER', eye2)
    def low(n, sock, line):                                                              # the lit lower part of a socket
        a, b = np.zeros_like(lab), np.zeros_like(lab); cv2.fillPoly(a, [np.int32(sock * S)], 1); L = curve(line, closed=False); cv2.fillPoly(b, [np.int32(np.concatenate([L, [[L[-1][0], 960], [L[0][0], 960]]]) * S)], 1); lab[(a & b) > 0] = ids[n]
    low('EGL', eye, [(180, 886), (250, 868), (310, 846), (400, 828)]); low('EGR', eye2, [(480, 838), (560, 846), (640, 842), (730, 836)])
    shape('NOSE', (434, 822), (462, 842), (482, 884), (500, 932), (500, 976), (478, 1002), (448, 992), (436, 966), (424, 992), (398, 1006), (372, 988), (366, 946), (380, 896), (400, 846)); oval('NGL', 396, 964, 19, 31, 6); oval('NGR', 466, 960, 23, 32, -8)
    shape('STAR', (690, 908, 1), (676, 940), (688, 976, 1), (662, 966), (646, 986, 1), (642, 962), (622, 946, 1), (650, 940))
    for i, (x0, y0, a, b, r) in enumerate([(321, 1088, 14, 28, 4), (366, 1088, 16, 29, 2), (420, 1087, 20, 34, 0), (474, 1080, 19, 34, -2), (564, 1085, 16, 28, -4)]): oval(f'TU{i+1}', x0, y0, a, b, r)
    for i, (x0, y0, a, b, r) in enumerate([(304, 1172, 15, 27, -6), (349, 1178, 16, 27, -3), (396, 1190, 19, 32, 0), (446, 1190, 19, 32, 2), (521, 1212, 16, 31, 2), (569, 1204, 17, 30, 6)]): oval(f'TL{i+1}', x0, y0, a, b, r)
    lab_glow = np.zeros_like(lab)
    for n, q in (('MGL', [(238, 1138), (268, 1128), (320, 1136), (372, 1150), (368, 1168), (320, 1172), (270, 1168)]), ('MGR', [(472, 1140), (504, 1126), (545, 1128), (548, 1160), (520, 1182), (482, 1184)])):
        lab_glow[:] = 0; cv2.fillPoly(lab_glow, [np.int32(curve(q) * S)], 1); lab[(lab_glow > 0) & (lab == ids['MOUTH'])] = ids[n]
    # crown
    top = curve(CREST, closed=False); put('ARCH', np.concatenate([top, np.stack([x, band_y(x, VEL1 - 6)], 1)[::-1]])); put('VEL', band(BEAD1 - 4, VEL1)); put('BEAD', band(BEAD0, BEAD1))
    shape('CL', *SCROLL_L); shape('CR', *SCROLL_R); shape('FIN', *FLEUR)
    drop('TIPL', (257, 238), (260, 293), 27, (262, 336)); drop('TIPR', (567, 170), (571, 219), 26, (574, 268)); drop('GEM', (418, 392), (420, 470), 37, (420, 513)); oval('GL', 338, 502, 38, 24, -12); oval('GR', 523, 487, 45, 22, 3)
    big = lab; best = np.zeros((H, WW), np.float32); lab = np.zeros((H, WW), np.uint8)
    for i in [0, *ids.values()]: b = cv2.resize((big == i).astype(np.float32), (WW, H), interpolation=cv2.INTER_AREA); u = b > best; best[u] = b[u]; lab[u] = i
    # the ink again, inside the new outlines
    r = np.load(photo)['r'].astype(np.float32); on = cv2.GaussianBlur(cv2.dilate((lab > 0).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))).astype(np.float32), (0, 0), 2)
    a = np.clip((cv2.GaussianBlur(r, (0, 0), 1) - .47) / .44, 0, 1); a = cv2.medianBlur((a * 255).astype(np.uint8), 5)
    for _ in range(3): a = cv2.bilateralFilter(a, 9, 34, 4)
    a = a.astype(np.float32) / 255; a = np.clip((a - .06) / .84, 0, 1); a = a * a * (3 - 2 * a) * .55 + a * .45
    soft = cv2.GaussianBlur(a, (0, 0), 5); dark = np.isin(lab, [ids[n] for n in ('EYEL', 'EYER', 'NOSE', 'NB', 'SL', 'SR', 'FL', 'D1', 'D2', 'MOUTH', 'STAR')]); a = np.where(dark, soft * .75 + a * .25, a); bony = np.isin(lab, [ids['BONE'], ids['JAW']]); a = np.where(bony, np.clip((cv2.bilateralFilter(a.astype(np.float32), 9, .25, 6) - .12) / .5, 0, 1) ** .8, a); a = np.where(np.isin(lab, [ids[n] for n in ('FIN', 'CL', 'CR', 'TIPL')]), .4 + .6 * a, a); a = 1 - (1 - a) * on
    for p in J['parts']:
        m = lab == p['id']; ys, xs = np.where(m); p['box'] = [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]; p['c'] = [int(xs.mean()), int(ys.mean())]; q = float(np.median(a[m])); p.pop('dark', None); (q < .5 and p['kind'] not in ('gold', 'gem')) and p.update(dark=1); print(p['name'], round(q, 2), end='  ')
    from PIL import Image
    Image.fromarray(lab).save(d + '/parts.png', optimize=True); Image.fromarray((a * 255).astype(np.uint8)).save(d + '/ink.webp', quality=86); json.dump(J, open(d + '/tattoo.json', 'w'))

# the gold edge from the left end of the band, over the points, to the right end
CREST = [(144, 668, 1), (166, 632), (184, 594), (186, 560), (172, 526), (158, 482), (151, 450), (162, 434), (173, 450), (181, 480), (196, 503), (212, 508), (232, 494), (247, 462), (254, 415), (258, 370), (249, 334, 1), (274, 330, 1), (286, 366), (314, 374), (348, 361), (377, 336), (396, 306), (410, 296), (424, 310), (448, 342), (480, 354), (524, 352), (555, 334), (560, 300), (560, 266, 1), (586, 266, 1), (586, 320), (597, 370), (618, 414), (645, 441), (670, 442), (688, 418), (698, 378), (704, 342), (717, 324), (729, 344), (726, 396), (714, 446), (722, 496), (744, 532), (764, 556), (762, 594), (756, 664, 1)]
FLEUR = [(377, 34, 1), (404, 54), (424, 72), (450, 90), (468, 114), (500, 130), (520, 150), (519, 172), (502, 185), (480, 180), (462, 164), (444, 160), (426, 174), (416, 204, 1), (394, 204, 1), (386, 184), (366, 170), (344, 174), (330, 196), (314, 220), (296, 226), (287, 210), (294, 190), (312, 174), (320, 146), (328, 112), (346, 88), (358, 62)]
SCROLL_L = [(405, 196, 1), (406, 250), (404, 298, 1), (384, 336), (350, 362), (314, 375), (288, 368), (284, 346), (300, 328), (320, 330), (330, 312), (326, 282), (332, 250), (346, 236), (334, 224), (322, 212), (336, 194), (366, 184), (390, 188)]
SCROLL_R = [(404, 196, 1), (418, 180), (440, 168), (464, 178), (486, 204), (492, 250), (503, 288), (526, 286), (548, 304), (552, 328), (534, 352), (490, 355), (450, 344), (420, 306), (403, 298, 1), (402, 250)]

if __name__ == '__main__' and 'parts' in sys.argv: draw_parts(sys.argv[2]); sys.exit()

reset(); A = Art('king'); Hh, Ww = A.h, A.w; YY, XX = np.mgrid[0:Hh, 0:Ww].astype(np.float32)
gauss = lambda x, y, sx, sy, k: k * np.exp(-(((XX - x) / sx) ** 2 + ((YY - y) / sy) ** 2))
ramp = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
def poly(pts, corners=False): m = np.zeros((Hh, Ww), np.uint8); cv2.fillPoly(m, [np.int32(pts if corners else curve(pts))], 1); return m

# ---------------------------------------------------------------- meshes
def copy(o): n = o.copy(); n.data = o.data.copy(); bpy.context.scene.collection.objects.link(n); return n
def done(o, piece, mat, tris):
    """few triangles, but shaded with the normals of the fine mesh: the light steps stay clean"""
    tidy(o, None, 180); fine = copy(o); n = len(o.data.polygons)
    if tris < n:
        mod(o, 'DECIMATE', ratio=tris / n)
        for p in o.data.polygons: p.use_smooth = True
        mod(o, 'DATA_TRANSFER', object=fine, use_loop_data=True, data_types_loops={'CUSTOM_NORMAL'}, loop_mapping='POLYINTERP_NEAREST')
    bpy.data.objects.remove(fine); ink3d._tagged.append((o, piece, mat)); return o

def relief(name, mask, top, edge, step=4, back=12, z=0, soft=5):
    """a solid whose front is the height map `top` (px), rounded off towards its outline over `edge` px (number or map)"""
    ys, xs = np.where(mask > 0); d = dist(mask, 1.6); q = np.clip(d / np.maximum(np.minimum(edge, max(4., float(d.max()))), 1), 0, None); lo = np.array([xs.min() - 9, -ys.max() - 9, -back - step]); hi = np.array([xs.max() + 9, -ys.min() + 9, float(top[mask > 0].max()) + 2 * step])
    def f(X, Y, Z):
        k, t = _at(q, X, Y), np.maximum(_at(top, X, Y), 1.5); return 1 - np.sqrt(np.maximum(1 - k, 0) ** 2 + np.where(Z > 0, Z / t, Z / back) ** 2)
    o = field(name, f, lo, hi, step); smooth(o, soft, .5); o.location.z = z; return o

def grid(name, P, cu=False, cv=False):
    """a mesh from a (rows, columns, 3) block of points; cu / cv: rows / columns close on themselves"""
    a, b = P.shape[:2]; F = [(i * b + j, i * b + (j + 1) % b, ((i + 1) % a) * b + (j + 1) % b, ((i + 1) % a) * b + j) for i in range(a if cu else a - 1) for j in range(b if cv else b - 1)]; return mesh(name, P.reshape(-1, 3), F)

def wire(pts, r, lift=9, taper=(1, 1), sides=8, closed=False, step=9, ball_=0):
    """gold wire along a smooth line through art points, on the surface; taper: thickness at the start and the end"""
    c = curve(pts, 2, closed) if not isinstance(pts, np.ndarray) else pts; L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]); n = max(4, int(L[-1] / step)); s = np.linspace(0, L[-1], n + (0 if closed else 1), endpoint=not closed)
    p = np.stack([np.interp(s, L, c[:, 0]), -np.interp(s, L, c[:, 1])], 1); m = len(p); t = np.roll(p, -1, 0) - np.roll(p, 1, 0) if closed else np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; side = np.stack([-t[:, 1], t[:, 0]], 1); a = np.arange(sides) / sides * 6.2832
    k = np.ones(m) if closed else taper[0] + (taper[1] - taper[0]) * np.linspace(0, 1, m); P = np.zeros((m, sides, 3))
    for i in range(m): P[i, :, :2] = p[i] + side[i] * (np.cos(a) * r * k[i])[:, None]; P[i, :, 2] = lift + np.sin(a) * r * k[i]
    if not closed:
        cap = lambda i, sgn: np.concatenate([np.repeat((p[i] + sgn * t[i] * r * k[i] * .7)[None], sides, 0) + side[i] * (np.cos(a) * r * k[i] * .45)[:, None], (lift + np.sin(a) * r * k[i] * .45)[:, None]], 1); P = np.concatenate([[cap(0, -1)], P, [cap(-1, 1)]])
    o = grid('w', P, closed, True); out = [o]
    if ball_: out.append(bead(p[-1][0], -p[-1][1], ball_, lift))
    return out
def bead(x, y, r, lift=9, flat=1, seg=10):
    a = np.linspace(0, np.pi, 6)[1:-1]; b = np.arange(seg) / seg * 6.2832; P = np.array([[[x + r * np.sin(i) * np.cos(j), -y + r * np.sin(i) * np.sin(j), lift + r * flat * np.cos(i)] for j in b] for i in a]); o = grid('b', P, False, True)
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bm.to_mesh(o.data); bm.free(); return o
def gem(outline_, h, lift, table=.56, under=0):
    """a cut stone: table, two rings of facets, girdle (and a pointed underside)"""
    q = np.asarray(outline_, float); n = len(q); c = q.mean(0); mid = lambda s, off: c + ((q + np.roll(q, -1, 0)) / 2 - c if off else q - c) * s; R = [np.c_[q, np.full(n, lift)], np.c_[mid(.93, 0), np.full(n, lift + h * .32)], np.c_[mid(.8, 1), np.full(n, lift + h * .72)], np.c_[mid(table, 0), np.full(n, lift + h)]]
    V = np.concatenate(R + [[[*c, lift + h]], [[*c, lift - under]]]); F = []
    for i in range(n): j = (i + 1) % n; F += [(i, j, n + j, n + i), (n + i, n + j, 2 * n + i), (2 * n + i, n + j, 3 * n + j), (2 * n + i, 3 * n + j, 3 * n + i), (2 * n + (i - 1) % n, n + i, 2 * n + i) if False else (n + i, 2 * n + i, 3 * n + i), (3 * n + i, 3 * n + j, 4 * n), (j, i, 4 * n + 1)]
    return mesh('g', V, F)
def join(os_):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active = os_[0]
    if len(os_) > 1: bpy.ops.object.join()
    return os_[0]

# ---------------------------------------------------------------- the skull
bone = A.mask('BONE'); holes = {n: A.mask(*p) for n, p in dict(EL=['EYEL', 'EGL'], ER=['EYER', 'EGR'], NO=['NOSE', 'NGL', 'NGR'], NB=['NB'], ST=['STAR']).items()}
head = poly([(136, 800), (136, 740), (158, 640), (220, 560), (320, 510), (453, 492), (590, 510), (690, 560), (752, 640), (770, 740), (770, 800)], True)
S = cv2.morphologyEx(np.maximum.reduce([bone, head, *holes.values()]), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
T = np.full((Hh, Ww), 60., np.float32); out = {n: np.maximum(-dist(m, 3), 0) for n, m in holes.items()}
for n, up, lowr in (('EL', 27, 13), ('ER', 27, 13)):                                     # heavy brows, thinner lower rims
    cy = A.c('EYE' + n[1])[1] + 20; w = lowr + (up - lowr) * ramp(cy + 40, cy - 50, YY); T += w * np.exp(-((out[n] - 17) / 17) ** 2)
T += gauss(440, 760, 60, 40, 12) + gauss(436, 812, 24, 40, 20) + 10 * np.exp(-((out['NO'] - 11) / 11) ** 2) + gauss(185, 965, 62, 44, 20) + gauss(712, 950, 58, 44, 20) + gauss(440, 1040, 150, 34, 8)
T += gauss(163, 850, 20, 76, -26) + gauss(746, 842, 20, 66, -26) + gauss(262, 1012, 40, 26, -18) + gauss(622, 1000, 46, 26, -16) + gauss(453, 540, 400, 90, -6)
for x in (321, 366, 420, 474, 520, 564): T += gauss(x, 1034, 13, 34, 9)                  # roots of the teeth under the bone
ink = cv2.GaussianBlur(A.ink, (0, 0), 2.2); T -= 11 * (1 - ink) * (dist(bone) > 4) * ramp(720, 760, YY)   # the drawn cracks, engraved
for n, floor, wall in (('EL', 15, 17), ('ER', 15, 17), ('NO', 15, 15), ('NB', 40, 13), ('ST', 26, 9)): k = ramp(-1, wall, dist(holes[n], 1.5)); T = T * (1 - k) + floor * k
T = np.minimum(T, 999); edge = 62 - 44 * ramp(1010, 1070, YY) * ramp(250, 320, XX) * ramp(640, 580, XX) - 26 * ramp(980, 1040, YY)
sk = relief('skull', S, T, edge, 4)
def cut(o, f):                                                                            # split a mesh: faces where f(x, art y) go to a second object
    b = copy(o)
    for q, keep in ((o, False), (b, True)):
        bm = bmesh.new(); bm.from_mesh(q.data); bmesh.ops.delete(bm, geom=[p for p in bm.faces if f(p.calc_center_median().x, -p.calc_center_median().y) != keep], context='FACES'); bm.to_mesh(q.data); bm.free()
    return b
done(sk, 'S', '@', 9800); under = cut(sk, lambda x, y: y < band_y(x, BEAD0) + 9); ink3d._tagged.append((under, 'S', 'BONE.plain'))

def tooth(n, up, dz=0, s=1):
    x0, y0, x1, y1 = A.part[n]['box']; return tooth_at((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 * s, (y1 - y0) / 2 * s, up, dz)
def tooth_at(x, y, a, b, up, dz=0):
    """a worn, rounded tooth: broad at the biting edge, narrow at the root"""
    th = np.arange(12) / 12 * 6.2832; V = []
    for t, w, k in ((-1.0, .35, .5), (-.93, .78, .86), (-.75, .98, 1), (-.3, 1.08, 1.05), (.2, 1.0, 1), (.7, .8, .85), (1.25, .55, .7)):
        c, s_ = np.cos(th), np.sin(th); e = .72; V.append(np.stack([x + a * w * np.sign(c) * np.abs(c) ** e, np.full(12, -y + (t if up else -t) * b), 40 + dz + 17 * k * np.sign(s_) * np.abs(s_) ** e], 1))
    o = grid('t', np.array(V), False, True); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bm.to_mesh(o.data); bm.free(); return mod(o, 'SUBSURF', levels=1)
for i in range(1, 6): use(tooth(f'TU{i}', True, 8), 'S', f'TU{i}.gloss', 260, 60)
use(tooth_at(519, 1086, 18, 30, True, 6), 'S', '$gold.metal', 260, 60)                       # the gap is filled with gold
for i in range(1, 7): use(tooth(f'TL{i}', False, 2), 'J', f'TL{i}.gloss', 260, 60)

# ---------------------------------------------------------------- the jaw, on its own, and the dark of the mouth behind it
jaw = np.maximum.reduce([A.mask('JAW'), poly([(166, 1060), (178, 985), (212, 985), (222, 1060)], True), poly([(652, 1060), (658, 985), (696, 985), (704, 1040)], True), *[(dist(A.mask(f'TL{i}')) > -3).astype(np.uint8) * (YY > 1208) for i in range(1, 7)]]).astype(np.uint8); jaw = cv2.morphologyEx(jaw, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
T = 36 + 20 * ramp(1080, 1230, YY) + gauss(425, 1330, 52, 30, 12) + gauss(520, 1318, 46, 30, 10) + gauss(470, 1240, 170, 16, 8) - 12 * ramp(1060, 1000, YY)
for x in (304, 349, 396, 446, 521, 569): T += gauss(x, 1246, 14, 26, 7)
T -= 11 * (1 - ink) * (dist(jaw) > 4) * ramp(1040, 1080, YY); done(relief('jaw', jaw, T.astype(np.float32), 30 - 14 * ramp(1250, 1215, YY) * ramp(240, 300, XX) * ramp(640, 590, XX), 4), 'J', '@', 4300)
mo = poly([(196, 1010), (400, 1000), (670, 1010), (668, 1130), (640, 1220), (560, 1290), (430, 1310), (310, 1280), (228, 1200)]); done(relief('mouth', mo, np.full((Hh, Ww), 17., np.float32), 20, 6, 9), 'M', 'MOUTH.matte', 900)

# ---------------------------------------------------------------- the crown
AE = 1.27                                                                                   # the drawing reaches this far round the ring
rho = lambda h, c=1.: 1 - .40 * np.clip((h + 560) / 400, 0, 1.2) ** 1.15 * ramp(.35, .8, np.abs(c))                          # the points lean in, as on a real crown
def ring(a, h, lift): r = rho(h, np.cos(a)) + lift / D; X, Z = r * np.sin(a), r * np.cos(a); return np.stack([CX + W * X, h - B / D * lift + B * Z + SL * W * X, ZC + D * Z], -1)
def bend(o):
    """lays a flat piece (x, y over the drawing, z = height) round the crown, exactly over its drawing"""
    bpy.context.view_layer.update(); o.data.transform(o.matrix_world); o.matrix_world = Matrix(); me = o.data; n = len(me.vertices); co = np.zeros(n * 3, np.float32); me.vertices.foreach_get('co', co); x, y, z = co.reshape(-1, 3).astype(float).T; u = (x - CX) / W; c = np.full(n, .8)
    for _ in range(40):
        h = y - B * c - SL * W * u; r = rho(h, c) + z / D; q = u / r; K = .86; a = np.where(np.abs(q) < K, np.arcsin(np.clip(q, -K, K)), np.sign(q) * (np.arcsin(K) + (np.abs(q) - K) / np.sqrt(1 - K * K))); c = c * .5 + .5 * np.cos(a)      # near the sides it turns evenly instead of stretching away
    put = lambda q, a, r: (q.data.vertices.foreach_set('co', np.stack([CX + W * r * np.sin(a), h + B * r * np.cos(a) + SL * W * r * np.sin(a), ZC + D * r * np.cos(a)], 1).astype(np.float32).ravel()), q.data.update())
    h = y - B * r * np.cos(a) - SL * W * r * np.sin(a); put(o, a, r); return o
def gold(objs, mat, tris): return done(bend(join(objs)), 'C', mat, tris)
def lathe(prof, mat, n=84, folds=None):
    """a band all the way round: prof = [(height, lift)...]"""
    a = np.arange(n) / n * 6.28319; P = np.array([ring(a, np.full(n, float(h)), (l + (folds(a, i / (len(prof) - 1)) if folds else 0)) * np.ones(n)) for i, (h, l) in enumerate(prof)]); o = grid('l', P, False, True); return use(o, 'BAND', mat, None, 70)
rnd = lambda h, l, r, n=5, a0=-1.9, a1=1.9: [(h + r * np.sin(t), l + r * np.cos(t)) for t in np.linspace(a0, a1, n)]
# beads between two rims
lathe([(BEAD0 + 2, -14), *rnd(BEAD0 + 5, 9, 6.5, 5, -2, 1.4), (BEAD0 + 13, 7), (BEAD1 - 12, 7), *rnd(BEAD1 - 4, 9, 6.5, 5, -1.4, 2), (BEAD1 + 2, -10)], 'BEAD.chrome')
balls = []
for i in range(36):
    a = (i + .5) / 36 * 6.28319; c = ring(np.array(a), np.array((BEAD0 + BEAD1) / 2.), np.array(10.)); b = bead(0, 0, 9.5, 0, 1, 8); b.data.transform(Matrix.Translation(Vector(c))); balls.append(b)
use(join(balls), 'BAND', 'BEAD.chrome', None, 80)
# puffed velvet, gathered
puffy = lambda a, t: 5.5 * np.sin(np.pi * t) ** .7 * (np.abs(np.cos(a * 7.5)) ** .6 - .6)
lathe([(BEAD1 - 1 + (VEL1 - BEAD1 + 4) * t, -4 + 25 * np.sin(np.pi * t) ** .6) for t in np.linspace(0, 1, 9)], 'VEL.clay', 105, puffy)
lathe([(-640 + 165 * np.sqrt(max(0, 1 - q * q)) + B * (q * .93 - 1), (q * .93 - 1) * D) for q in (1, .94, .82, .62, .38, .16, .02)], 'VEL.plain', 84, lambda a, t: 16 * np.sin(np.pi * min(1, t * 1.15)) * (np.abs(np.cos(a * 6)) ** .7 - .6))
# gold rim above it: two rounded rails
lathe([(VEL1 - 4, -12), *rnd(VEL1 + 3, 13, 7, 5, -2, 1.1), (VEL1 + 13, 9), *rnd(VEL1 + 24, 11, 5.5, 5, -1.1, 2), (VEL1 + 31, -8)], 'ARCH.chrome')
# the wall, its raised edge and the arches
arch = np.maximum(A.mask('ARCH'), A.mask('GEM', 'GL', 'GR')); done_wall = relief('wall', cv2.morphologyEx(arch, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)), np.full((Hh, Ww), 7., np.float32), 7, 5, 7); gold([done_wall], 'ARCH.plain', 1500)
rail = cv2.GaussianBlur(dist(arch, 2.5), (0, 0), 1.5); cs, _ = cv2.findContours((rail > 6.5).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); c = max(cs, key=len)[:, 0].astype(float); c = np.stack([np.convolve(np.r_[c[-6:, k], c[:, k], c[:6, k]], np.ones(13) / 13, 'valid') for k in (0, 1)], 1)
W_ = wire(np.r_[c, c[:1]], 6.2, 7, closed=True, step=10, sides=7)
for pts, r, e in (([(364, 486), (364, 446), (380, 408), (418, 380), (454, 402), (472, 438), (476, 484)], 5.5, 7), ([(338, 446), (352, 404), (388, 368), (428, 360), (470, 376), (496, 412), (508, 440)], 4.6, 6), ([(284, 520), (292, 488), (320, 464), (352, 462)], 5, 7), ([(486, 456), (524, 446), (562, 462), (586, 500)], 5, 7), ([(222, 580), (230, 556), (250, 542), (272, 548)], 4.6, 6), ([(596, 496), (630, 492), (656, 514), (672, 548)], 4.6, 6), ([(286, 408), (312, 420), (330, 408)], 4, 5), ([(512, 390), (536, 398), (556, 384)], 4, 5)):
    W_ += wire(pts, r, 9, (.7, 1), ball_=e, sides=7); W_.append(bead(*pts[0], e, 9))
W_ += [bead(162, 437, 14, 6), bead(717, 327, 14, 6), bead(410, 322, 9, 10)]; gold(W_, 'ARCH.chrome', 4200)
# the tall middle flower: leaves, scrolls, stem
f1 = relief('fin', A.mask('FIN'), (13 + 9 * np.exp(-((XX - 381 + (YY - 34) * -.05) / 15) ** 2) * ramp(180, 120, YY)).astype(np.float32), 13, 4, 7); gold([f1], 'FIN.plain', 900)
V_ = [*wire([(400, 204), (388, 176), (358, 160), (330, 178), (308, 206), (292, 212)], 7, 12, (.8, 1), ball_=10), *wire([(408, 204), (420, 172), (446, 150), (476, 162), (504, 160)], 7, 12, (.8, 1), ball_=11), *wire([(352, 150), (336, 128), (346, 98), (362, 70), (377, 44), (398, 62), (420, 84), (440, 108), (436, 134)], 4.5, 13, (.6, .6)), *wire([(403, 316), (404, 260), (402, 206)], 7.5, 14, (1.2, .9))]
for n, w in (('CL', [([(398, 214), (374, 200), (348, 210), (336, 222)], 5.5, 6), ([(394, 262), (380, 242), (352, 250), (338, 284), (348, 324), (372, 326), (382, 298), (368, 280), (358, 296)], 6, 7), ([(366, 346), (330, 350), (304, 338), (296, 354), (310, 364)], 5, 6)]),
             ('CR', [([(414, 212), (432, 186), (460, 190), (478, 220), (482, 252)], 5.5, 6), ([(424, 262), (426, 300), (450, 334), (478, 324), (484, 290), (468, 264), (450, 274), (454, 300)], 6, 7), ([(474, 346), (506, 338), (512, 304), (534, 302), (540, 326), (524, 330)], 5, 6)])):
    gold([relief(n, A.mask(n), np.full((Hh, Ww), 8., np.float32), 10, 5, 7)], n + '.plain', 500); V_ += [o for pts, r, e in w for o in wire(pts, r, 11, (.75, 1), ball_=e, sides=7)]
gold(V_, 'ARCH.chrome', 2900)
# stones in their claws
def pear(x, y0, y1, ym, r, n=14):
    t = np.arange(n) / n * 6.2832; return np.stack([x + r * np.sin(t) * (np.where(np.cos(t) > 0, (1 - np.cos(t)) ** .55, 1)), -np.where(np.cos(t) > 0, ym + (y0 - ym) * np.cos(t), ym - (y1 - ym) * np.cos(t))], 1)
oval = lambda x, y, rx, ry, rot=0, n=12: (lambda t, c, s: np.stack([x + rx * np.cos(t) * c - ry * np.sin(t) * s, -(y + rx * np.cos(t) * s + ry * np.sin(t) * c)], 1))(np.arange(n) / n * 6.2832, np.cos(np.radians(rot)), np.sin(np.radians(rot)))
def setting(name, q, h, mat, claws, r=4.4, stone=.93, lift=8):
    c = q.mean(0); g = gem(c + (q - c) * stone, h, lift); use(bend(g), 'C', mat, None, 0); o = np.c_[q[:, 0], -q[:, 1]]; L = curve([tuple(p) for p in c * (1, -1) + (o - c * (1, -1)) * 1.07], 3); w = wire(np.r_[L, L[:1]], r, lift, closed=True, step=9, sides=7)
    for k in claws: p = c * (1, -1) + (o[k % len(o)] - c * (1, -1)) * 1.0; w.append(bead(*p, r * 1.35, lift + h * .3, 1.2, 8))
    return w
cl = setting('GEM', pear(420, 394, 512, 470, 35), 26, 'GEM.gem', (0, 3, 6, 8, 11)) + setting('GL', oval(338, 502, 36, 22, -12), 18, 'GL.gem', (1, 5, 7, 11)) + setting('GR', oval(523, 487, 42, 20, 3), 18, 'GR.gem', (1, 5, 7, 11)) + setting('F', pear(382, 78, 138, 118, 15, 10), 11, '$gem.gem', (), 3.4, .9, 19)
for n, (x, y0, y1, ym, r) in dict(TIPL=(259, 238, 336, 292, 25), TIPR=(570, 170, 268, 218, 24)).items(): cl += setting(n, pear(x, y0, y1, ym, r, 12), 20, n + '.gem', (3, 9), 3.6, .92, 6); cl += [bead(x + 2, y1 + 4, 11, 8, .9), bead(x + 1, y0 + 2, 6, 7)]
gold(cl, 'BEAD.chrome', 2300)

# one sixth of the crown, the same goldwork made regular: six of these stand in for the drawn front while the crown turns
def upright(o): bpy.context.view_layer.update(); o.data.transform(o.matrix_world); o.matrix_world = Matrix(); n = len(o.data.vertices); co = np.zeros(n * 3, np.float32); o.data.vertices.foreach_get('co', co); x, y, z = co.reshape(-1, 3).astype(float).T; h = y - B; q = rho(h) + z / D; a = (x - 402) / W; o.data.vertices.foreach_set('co', np.stack([W * q * np.sin(a), h, W * q * np.cos(a)], 1).astype(np.float32).ravel()); o.data.update(); return o
edge_ = [(262, 398), (300, 386), (345, 362), (377, 336), (402, 296), (427, 336), (460, 362), (500, 378), (535, 366), (553, 326), (557, 268, 1), (580, 268, 1), (584, 326), (594, 376), (609, 398)]; sm = poly(np.concatenate([curve(edge_, closed=False), [(609, 552), (262, 552)]]), True)
flat7 = np.full((Hh, Ww), 7., np.float32); done(upright(join([relief('sw', sm, flat7, 7, 6, 7), *[relief('sf', A.mask(n), flat7 + 3, 12, 6, 7) for n in ('FIN', 'CL', 'CR')]])), 'SEG', 'ARCH.plain', 620)
sw = wire(edge_, 6.2, 7, sides=6, step=13); [sw.extend(wire(p, q, 11, (.8, 1), ball_=e, sides=6, step=12)) for p, q, e in (([(400, 204), (388, 176), (358, 160), (330, 178), (308, 206), (292, 212)], 7, 10), ([(408, 204), (420, 172), (446, 150), (476, 162), (504, 160)], 7, 11), ([(403, 316), (404, 260), (402, 206)], 8, 0), ([(394, 262), (380, 242), (352, 250), (338, 284), (348, 324), (372, 326), (382, 298)], 6, 7), ([(424, 262), (426, 300), (450, 334), (478, 324), (484, 290), (468, 264)], 6, 7), ([(352, 486), (352, 440), (376, 404), (402, 388), (428, 404), (452, 440), (452, 486)], 5.5, 7), ([(484, 520), (500, 484), (534, 466), (568, 484), (584, 520)], 5, 7))]
sw += [bead(569, 276, 12, 8), bead(569, 178, 6, 7)]; done(upright(join(sw)), 'SEG', 'ARCH.chrome', 1000)
use(upright(join([gem(pear(402, 402, 512, 470, 33, 10), 24, 8), gem(pear(569, 180, 268, 222, 24, 10), 19, 6), gem(pear(382, 78, 138, 118, 15, 8), 11, 19)])), 'SEG', 'GEM.gem', None, 0); use(upright(gem(oval(534, 506, 27, 18, 0, 8), 16, 8)), 'SEG', 'GL.gem', None, 0)

# ---------------------------------------------------------------- beside the skull: velvet tails, a medallion, ruby drops, a flame
for n, ax, neck in (('SL', ((150, 240), (250, 430)), [(130, 302), (150, 268), (170, 238)]), ('SR', ((694, 60), (614, 380)), [(652, 104), (694, 114), (734, 112)])):
    (ax0, ay0), (ax1, ay1) = ax; L = np.hypot(ax1 - ax0, ay1 - ay0); across = ((XX - ax0) * (ay1 - ay0) - (YY - ay0) * (ax1 - ax0)) / L; along = ((XX - ax0) * (ax1 - ax0) + (YY - ay0) * (ay1 - ay0)) / L
    done(relief(n, A.mask(n), (17 + 7 * np.cos(across / 8.5 + np.sin(along / 60) * 1.2) + 5 * np.sin(along / 34)).astype(np.float32), 15, 4, 5), n, n + '.clay', 1000); w = join(wire(neck, 9, 24, ball_=12) + [bead(*neck[0], 12, 24)]); done(w, n, '$gold.metal', 360)
q = A.mask('MED'); e = lambda k: np.array([(54 + 51 * k * np.cos(t) + 4.5 * k * np.sin(t), 800 + 172 * k * np.sin(t)) for t in np.linspace(0, 6.2832, 90)])
done(relief('med', q, (10 + 9 * ramp(0, 40, dist(q))).astype(np.float32), 8, 4, 4), 'MED', 'MED.gloss', 420); done(join(wire(e(.93), 6, 11, closed=True, step=14) + wire(e(.76), 2.6, 15, closed=True, step=14, sides=5)), 'MED', '$gold.metal', 760)
emb = poly([(30, 832), (24, 764), (39, 796), (54, 738), (69, 796), (84, 764), (78, 832)], True); done(join([relief('emb', emb, np.full((Hh, Ww), 27., np.float32), 5, 3, 4), relief('emb2', poly([(30, 838), (78, 838), (77, 854), (31, 854)], True), np.full((Hh, Ww), 27., np.float32), 5, 3, 4), *[bead(x, y, 6, 23) for x, y in ((24, 760), (54, 734), (84, 760))]]), 'MED', '$gold2.metal', 420)
for n in ('D1', 'D2'): m = A.mask(n); done(relief(n, m, (25 + 6 * ramp(4, 30, dist(m))).astype(np.float32), 26, 3, 5), n, n + '.gloss', 480)
m = A.mask('FL'); done(relief('fl', m, (18 + 6 * ramp(4, 30, dist(m))).astype(np.float32), 20, 4, 5), 'FL', 'FL.gloss', 460); m2 = poly([(842, 830, 1), (850, 900), (848, 960), (828, 1000), (806, 978), (812, 930), (828, 880)]); done(relief('fl2', m2, np.full((Hh, Ww), 32., np.float32), 16, 4, 5), 'FL', '$gold2.shiny', 260)

# ---------------------------------------------------------------- things that fly: cut stones and coins
def loose(n, r, h): o = gem(np.stack([np.cos(np.arange(n) / n * 6.2832), np.sin(np.arange(n) / n * 6.2832)], 1) * r, h, 0, .58, h * 1.9); return o
use(loose(8, 27, 13), 'RUBY', '$gem.gem', None, 0); use(loose(6, 25, 12), 'BLUE', '$gem2.gem', None, 0)
a = np.arange(20) / 20 * 6.2832; P = np.array([np.stack([r * np.cos(a), r * np.sin(a), np.full(20, z)], 1) for r, z in ((23, 3), (25, 5), (29, 4.4), (29, -4.4), (25, -5), (23, -3))]); c = grid('coin', P, False, True); bm = bmesh.new(); bm.from_mesh(c.data); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bm.to_mesh(c.data); bm.free(); use(c, 'COIN', '$gold2.metal', None, 40)
for s in (1, -1): o = slab('e', [(-14, -10), (14, -10), (16, 10), (7, 0), (0, 14), (-7, 0), (-16, 10)], 3.4, 0, 1); o.data.transform(Matrix.Rotation(0 if s > 0 else np.pi, 4, 'Y')); o.location.z = 4 if s > 0 else -4; use(o, 'COIN', '$gold2.metal', None, 40)
export('king')
