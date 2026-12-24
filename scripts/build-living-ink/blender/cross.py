"""The Celtic cross. Everything is traced once, below, in art pixels (x right, y DOWN), and used twice:
  python3 cross.py art     redraws art/cross/parts.png + ink.webp + boxes in tattoo.json with clean edges
  python3 cross.py         models the pieces in Blender and writes art/cross/model.glb"""
import sys, os, math, json, numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
HOME = os.path.abspath(HERE + '/../../../public/labs/living-ink/art/cross')

# ---------------------------------------------------------------- the drawing
TOP_L = [(433, 420), (433, 400), (434, 360), (434, 330), (430, 300), (424, 270), (417, 240), (406, 205), (393, 176), (376, 148)]
TOP_R = [(617, 420), (616, 400), (613, 360), (611, 320), (612, 280), (615, 240), (620, 210), (628, 185), (640, 160)]
TOP_M = [(508, 420), (508, 172)]
CAP = [(376, 148), (410, 138), (440, 131), (480, 126), (520, 127), (560, 132), (600, 141), (625, 149), (640, 160)]
LOW_L = [(408, 640), (408, 750), (407, 850), (405, 920), (401, 1000), (393, 1050), (381, 1100), (364, 1145), (342, 1178)]
LOW_R = [(600, 640), (597, 740), (589, 800), (582, 850), (578, 920), (577, 1000), (580, 1050), (585, 1100), (593, 1140), (606, 1178)]
LOW_M = [(500, 640), (497, 800), (493, 900), (490, 1000), (488, 1060), (485, 1141)]
FOOT = [(342, 1178), (400, 1193), (460, 1201), (520, 1200), (570, 1192), (606, 1178)]
LEFT_U = [(390, 452), (372, 453), (340, 457), (300, 463), (250, 467), (200, 467), (160, 464), (115, 455)]
LEFT_D = [(390, 612), (355, 614), (300, 618), (250, 626), (200, 641), (160, 659), (117, 686)]
LEFT_M = [(390, 532), (355, 534), (300, 541), (250, 549), (200, 556), (150, 562), (114, 566)]
RIGHT_U = [(630, 451), (658, 456), (700, 465), (750, 474), (790, 480), (829, 483)]
RIGHT_D = [(630, 601), (658, 603), (700, 610), (750, 618), (780, 628), (800, 641), (815, 662), (828, 692)]
RIGHT_M = [(630, 536), (655, 538), (700, 543), (750, 549), (790, 552), (830, 556)]
BLOCK = [(374, 408), (433, 401), (617, 403), (661, 416), (659, 456), (650, 602), (651, 669), (600, 673), (408, 660), (357, 656), (355, 614), (368, 453)]
BOSS = (505, 527); BR_O = (150, 131); BR_I = (117, 105)
SIGN_A = [(478, 1277), (538, 1376), (452, 1499), (371, 1395)]
CELL_L = [(424, 1366), (445, 1396), (422, 1428), (400, 1400)]; CELL_R = [(495, 1360), (518, 1384), (493, 1416), (472, 1384)]
CELL_T = [(470, 1310), (492, 1340), (467, 1374), (447, 1340)]; CELL_B = [(453, 1409), (473, 1440), (452, 1470), (431, 1440)]
ING = [(376, 1597), (442, 1650), (488, 1680), (437, 1772), (373, 1692), (442, 1640), (512, 1578)]; ING_IN = [(442, 1665), (470, 1692), (435, 1737), (400, 1702)]

# cracks: polylines, and half their width in the middle. dots: x, y, r
CRACKS = [([(613, 218), (585, 235), (560, 262), (530, 290), (508, 304), (470, 313), (436, 323)], 4.5), ([(611, 260), (590, 268), (565, 290), (540, 308), (508, 326), (480, 346), (447, 384)], 4),
  ([(597, 688), (565, 712), (545, 736), (510, 762), (480, 779), (440, 795), (409, 808)], 5.5), ([(405, 921), (425, 930), (460, 938), (494, 950)], 4), ([(578, 888), (550, 896), (530, 901), (494, 916)], 4.5),
  ([(576, 951), (552, 971), (520, 1010), (489, 1044)], 4.5), ([(398, 1036), (412, 1052), (440, 1048), (468, 1040), (487, 1031)], 5), ([(582, 1064), (560, 1080), (540, 1101), (505, 1110), (486, 1126)], 4),
  ([(826, 500), (806, 508), (796, 525), (782, 546), (756, 550)], 4), ([(746, 556), (715, 574), (701, 594), (699, 609)], 4), ([(318, 462), (300, 495), (285, 520), (268, 547)], 4), ([(262, 548), (253, 575), (251, 600), (248, 626)], 4), ([(168, 465), (178, 500), (160, 530), (166, 560)], 3.5)]
GEM_LINES = [[(400, 545), (440, 538), (475, 520), (510, 500), (560, 496), (618, 490)], [(526, 500), (526, 520), (542, 530), (570, 538), (595, 555), (618, 578)]]
DOTS = [(443, 186, 8), (470, 173, 6), (433, 208, 5), (466, 240, 5), (456, 283, 8), (570, 180, 7), (596, 182, 5), (428, 697, 6), (479, 720, 9), (445, 770, 9), (555, 789, 9), (445, 857, 7), (446, 897, 8), (413, 1088, 6), (446, 1096, 10), (412, 1128, 8), (552, 1122, 6), (754, 519, 8), (778, 512, 5), (814, 516, 6), (778, 608, 7), (200, 522, 7), (222, 612, 7), (140, 520, 6)]
GEM_DOTS = [(453, 490, 8), (483, 562, 9), (490, 465, 5)]
# the ring: outer edge as points on the photo, fitted to one clean ellipse
RING_PTS = [(400, 230), (360, 243), (300, 280), (270, 302), (240, 340), (212, 380), (195, 430), (183, 465), (660, 260), (700, 293), (725, 325), (750, 370), (770, 410), (785, 450), (790, 480), (200, 700), (215, 738), (245, 775), (290, 813), (320, 833), (360, 850), (404, 858), (794, 640), (780, 690), (750, 745), (720, 780), (700, 799), (655, 817)]
P = np.float64(RING_PTS); X, Y = P[:, 0] - 490, P[:, 1] - 540
a, b, c, d = np.linalg.lstsq(np.stack([X * X, X, Y * Y, Y], 1), np.ones(len(X)), rcond=None)[0]; x0, y0 = -b / 2 / a, -d / 2 / c; q = 1 + a * x0 * x0 + c * y0 * y0
RING = (490 + x0, 540 + y0, math.sqrt(q / a), math.sqrt(q / c)); IN = .705      # centre, radii, inner edge as a factor
NR = 24                                                                           # runes round it
# runes as strokes in a 2 x 3 box (y up)
RUNES = [[(0, 0, 0, 3), (0, 3, 1.5, 2.1), (0, 1.9, 1.5, 1)], [(0, 0, 0, 3), (0, 3, 1.5, 1.9), (1.5, 1.9, 1.5, 0)], [(0, 0, 0, 3), (0, 2.4, 1.2, 1.55), (1.2, 1.55, 0, .7)], [(0, 0, 0, 3), (0, 3, 1.3, 2.25), (1.3, 2.25, 0, 1.5), (0, 1.5, 1.4, 0)], [(0, 0, 1.6, 3), (1.6, 0, 0, 3)], [(0, 0, 0, 3), (1.5, 0, 1.5, 3), (0, 2, 1.5, 1)], [(.8, 0, .8, 3), (0, 2.1, .8, 3), (.8, 3, 1.6, 2.1)], [(0, 0, 0, 3), (0, 3, 1.3, 2.25), (1.3, 2.25, 0, 1.5), (0, 1.5, 1.3, .75), (1.3, .75, 0, 0)]]

def smooth_line(pts, step=6):
    """a soft curve through the points (Catmull-Rom), evenly stepped"""
    p = [np.float64(q) for q in pts]; p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]; out = []
    for i in range(1, len(p) - 2):
        n = max(2, int(np.hypot(*(p[i + 1] - p[i])) / step))
        for k in range(n): t = k / n; out.append(.5 * (2 * p[i] + (p[i + 1] - p[i - 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t * t + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * t ** 3))
    return np.array(out + [p[-2]])
def ellipse(c, r, n=120, a0=0, a1=2 * math.pi): t = np.linspace(a0, a1, n, endpoint=a1 - a0 < 6.28); return np.stack([c[0] + r[0] * np.cos(t), c[1] + r[1] * np.sin(t)], 1)
def rune_at(i, u, v):
    """rune space (u along the ring, v outwards, px) -> art"""
    f = -math.pi / 2 + i / NR * 2 * math.pi + u / 290; rr = (1 + IN) / 2 + v / 320; return RING[0] + RING[2] * rr * math.cos(f), RING[1] + RING[3] * rr * math.sin(f)
RUNE_H = 50
def rune_strokes(i): s = RUNE_H / 3; w = max(max(l[0], l[2]) for l in RUNES[i * 5 % 8]); return [((l[0] - w / 2) * s, (l[1] - 1.5) * s, (l[2] - w / 2) * s, (l[3] - 1.5) * s) for l in RUNES[i * 5 % 8]]

def art():
    from PIL import Image
    W, H, K = 900, 1848, 4; d = json.load(open(HOME + '/tattoo.json')); ids = {p['name']: p['id'] for p in d['parts']}
    lab = np.zeros((H, W), np.uint8); S = 8                                          # cv2 sub-pixel shift: 3 bits
    def poly(name, pts, grow=0):
        m = np.zeros((H * 2, W * 2), np.uint8); cv2.fillPoly(m, [np.int32(np.float64(pts) * 2 * S)], 255, cv2.LINE_8, 3)
        if grow: m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (grow * 4 + 1,) * 2))
        lab[m[::2, ::2] > 127] = ids[name]
    cl = lambda p: list(smooth_line(p)); rev = lambda p: cl(p)[::-1]; EDGE = 5
    ring = list(ellipse(RING, RING[2:], 240)); cx, cy = RING[:2]
    for n, sx, sy in (('R1', -1, -1), ('R2', 1, -1), ('R3', -1, 1), ('R4', 1, 1)):
        o = [p for p in ellipse(RING, (RING[2] + EDGE, RING[3] + EDGE), 720) if (p[0] - cx) * sx >= -1 and (p[1] - cy) * sy >= -1]; o.sort(key=lambda p: math.atan2((p[1] - cy) * sy, (p[0] - cx) * sx))
        q = [p for p in ellipse(RING, (RING[2] * IN - EDGE, RING[3] * IN - EDGE), 720) if (p[0] - cx) * sx >= -1 and (p[1] - cy) * sy >= -1]; q.sort(key=lambda p: -math.atan2((p[1] - cy) * sy, (p[0] - cx) * sx)); poly(n, o + q)
    end = lambda a, b: [a[-1], b[-1]]
    capB = smooth_line([(376, 148), (440, 151), (508, 172), (575, 158), (640, 160)]); footT = smooth_line([(342, 1178), (385, 1163), (430, 1149), (485, 1141), (530, 1148), (570, 1161), (606, 1178)])
    SHAFT = lambda: (poly('BL', cl(LOW_L)[2:-3] + [tuple(p) for p in footT if 360 < p[0] < 485] + rev(LOW_M)), poly('BD', cl(LOW_M) + [tuple(p) for p in footT if 485 < p[0] < 592] + rev(LOW_R)[2:]))
    poly('BL', cl(LOW_L) + [tuple(p) for p in footT if p[0] < 485] + rev(LOW_M), EDGE); poly('BD', cl(LOW_M) + [tuple(p) for p in footT if p[0] > 485] + rev(LOW_R), EDGE)
    poly('LU', [(374, 408), (433, 401), (433, 532)] + cl(LEFT_M) + rev(LEFT_U), EDGE); poly('LD', cl(LEFT_M) + rev(LEFT_D[1:]) + [(357, 656), (408, 660), (450, 660), (450, 532)], EDGE)
    poly('RU', [(617, 403), (661, 416)] + cl(RIGHT_U[1:]) + rev(RIGHT_M) + [(590, 536)], EDGE); poly('RD', cl(RIGHT_M) + rev(RIGHT_D[1:]) + [(651, 669), (600, 673), (560, 673), (560, 536)], EDGE)
    poly('TL', cl(TOP_L) + [tuple(p) for p in capB if p[0] < 508] + rev(TOP_M), EDGE); poly('TR', cl(TOP_M) + [tuple(p) for p in capB if p[0] > 508] + rev(TOP_R), EDGE)
    # split again exactly on the ridges (the growing above made both halves overlap there)
    poly('BL', cl(LOW_L)[:-1] + [tuple(p) for p in footT if p[0] < 485] + rev(LOW_M)); poly('LU', cl(LEFT_M) + rev(LEFT_U)); poly('RU', cl(RIGHT_U[1:]) + rev(RIGHT_M)); poly('TL', cl(TOP_L) + [tuple(p) for p in capB if p[0] < 508] + rev(TOP_M))
    poly('CAP', cl(CAP) + list(capB)[::-1], EDGE); poly('TL', cl(TOP_L)[4:-1] + [tuple(p) for p in capB if 392 < p[0] < 508] + rev(TOP_M)); poly('TR', cl(TOP_M) + [tuple(p) for p in capB if 508 < p[0] < 628] + rev(TOP_R)[1:])
    poly('FOOT', list(footT) + rev(FOOT), EDGE); SHAFT()
    poly('BR', ellipse(BOSS, BR_O), EDGE); poly('BO', ellipse((507, 529), BR_I))
    poly('RH', SIGN_A, 4); poly('W1', CELL_L); poly('W2', CELL_R)
    m = np.zeros((H, W), np.uint8)
    for a, b in ((ING[0], ING[1]), (ING[1], ING[2]), (ING[2], ING[3]), (ING[3], ING[4]), (ING[4], ING[5]), (ING[5], ING[6])): cv2.line(m, a, b, 255, 36)
    lab[m > 0] = ids['ING']; hole = m.copy(); cv2.floodFill(hole, None, (0, 0), 255); lab[cv2.dilate((hole == 0).astype(np.uint8), np.ones((3, 3))) > 0] = ids['INI']
    # ---- the ink
    ink = np.full((H * K, W * K), 255, np.uint8); Q = lambda p: [np.int32(np.round(np.float64(p) * K * 16))]
    def line(p, w, v=26, closed=False): cv2.polylines(ink, Q(p), closed, v, max(1, int(w * K)), cv2.LINE_AA, 4)
    big = cv2.resize(lab, None, fx=K, fy=K, interpolation=cv2.INTER_NEAREST)
    for n, v in (('TR', 205), ('LD', 205), ('RD', 205), ('BD', 205), ('CAP', 238), ('FOOT', 70)): ink[big == ids[n]] = v
    # ring: double edge + runes
    for f in (1, .945, .76, IN): line(ellipse(RING, (RING[2] * f, RING[3] * f), 300), 6 if f in (1, IN) else 3.5, closed=True)
    for i in range(NR):
        for u0, v0, u1, v1 in rune_strokes(i): line([rune_at(i, u0 + (u1 - u0) * t, v0 + (v1 - v0) * t) for t in np.linspace(0, 1, 6)], 8)
    ring_only = np.isin(big, [ids[n] for n in ('R1', 'R2', 'R3', 'R4')]); ink[~ring_only] = 255
    for n, v in (('TR', 205), ('LD', 205), ('RD', 205), ('BD', 205), ('CAP', 238), ('FOOT', 70)): ink[big == ids[n]] = v
    ink[big == 0] = 255
    for p in (TOP_L, TOP_R, CAP, LOW_L[1:], LOW_R[1:], FOOT): line(smooth_line(p), 8)
    for p in ([(408, 660), (408, 750)], [(600, 673), (597, 740)]): line(p, 8)
    for p in (LEFT_U[1:], LEFT_D[1:], RIGHT_U[1:], RIGHT_D[1:]): line(smooth_line(p), 7.5)
    line([LEFT_U[-1], (114, 566), LEFT_D[-1]], 7.5); line([RIGHT_U[-1], (830, 560), RIGHT_D[-1]], 7.5); line(capB, 5.5); line(footT, 6)
    for p in (TOP_M, LOW_M, LEFT_M, RIGHT_M): line(smooth_line(p), 6)
    line([(433, 401), (374, 408), (368, 453)], 7.5); line([(617, 403), (661, 416), (659, 456)], 7.5); line([(355, 614), (357, 656), (408, 660)], 7.5); line([(650, 602), (651, 669), (600, 673)], 7.5)
    for p, w in CRACKS:
        q = smooth_line(p, 4); n = len(q)
        for i in range(n - 1): line(q[i:i + 2], 2 + w * 1.1 * math.sin(math.pi * (i + 1) / (n + 1)) ** .6, 34)
    for x, y, r in DOTS: cv2.ellipse(ink, (int(x * K), int(y * K)), (int(r * K), int(r * K * .86)), -20, 0, 360, 34, -1, cv2.LINE_AA)
    cv2.fillPoly(ink, Q(ellipse(BOSS, BR_O)), 255, cv2.LINE_AA, 4); line(ellipse(BOSS, BR_O), 7.5, closed=True); line(ellipse((507, 529), BR_I), 7.5, closed=True)
    for q in GEM_LINES: line(smooth_line(q), 5, 60)
    for x, y, r in GEM_DOTS: cv2.circle(ink, (x * K, y * K), r * K, 60, -1, cv2.LINE_AA)
    # the two signs: solid black with clean cells
    cv2.fillPoly(ink, Q(SIGN_A), 16, cv2.LINE_AA, 4); line(SIGN_A, 5, 16, True)
    for q in (CELL_L, CELL_R): cv2.fillPoly(ink, Q(q), 255, cv2.LINE_AA, 4)
    for q in (CELL_T, CELL_B): line(q, 5, 170, True); cv2.circle(ink, tuple(int(v * K) for v in np.mean(q, 0)), 9 * K, 0, -1, cv2.LINE_AA)
    for a, b in zip(ING[:-1], ING[1:]): line([a, b], 32, 16)
    ink = cv2.resize(ink, (W, H), interpolation=cv2.INTER_AREA)
    for p in d['parts']:
        ys, xs = np.where(lab == p['id']); p['box'] = [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]; p['c'] = [int(xs.mean()), int(ys.mean())]
        if p['name'] == 'BR': p['c'] = [505, 408]
    Image.fromarray(lab).save(HOME + '/parts.png', optimize=True); Image.fromarray(ink).save(HOME + '/ink.webp', quality=88); json.dump(d, open(HOME + '/tattoo.json', 'w'))
    print('ring', [round(v, 1) for v in RING], 'fit', np.round(np.hypot((P[:, 0] - RING[0]) / RING[2], (P[:, 1] - RING[1]) / RING[3]) * 310 - 310).astype(int))

if len(sys.argv) > 1 and sys.argv[1] == 'art': art(); sys.exit()

# ---------------------------------------------------------------- the models
from ink3d import *
reset(); rnd = np.random.RandomState(5); DEF = json.load(open(HOME + '/tattoo.json')); LAB = cv2.imread(HOME + '/parts.png', 0); IDS = {p['name']: p['id'] for p in DEF['parts']}
PX, PY, BEND = 464, 530, .55                         # the pivot; how much of the arm's curve the front of the stone follows (its walls always reach the skin)
def skin_z(x, y):
    E = DEF['edges']; e = np.float64(E); L, R = np.interp(y, e[:, 0], e[:, 1]), np.interp(y, e[:, 0], e[:, 2]); c, a = (L + R) / 2, (R - L) / 2 + 8; u = np.clip((x - c) / a, -.985, .985); return a * .62 * (np.sqrt(1 - u * u) - .8)
class Skin:
    """depth of the skin under art pixel x, y, measured from a pivot"""
    def __init__(s, x, y): s.o = skin_z(x, y)
    def at(s, x, y): return float(skin_z(x, y) - s.o)
    def front(s, x, y, h): return BEND * s.at(x, y) + h
    def low(s, x, y): return s.at(x, y) - 6
K0 = Skin(PX, PY)
def on(pts, key, axis):
    """point of a smooth edge line where its x (axis 0) or y (axis 1) is key"""
    q = smooth_line(pts, 4); o = np.argsort(q[:, axis]); v = np.interp(key, q[o, axis], q[o, 1 - axis]); return (key, v) if axis == 0 else (v, key)
def grid(name, rows, close_u=False, caps=True):
    """rows of equal length (x, art y, z) -> a closed loft"""
    n = len(rows[0]); V = [(x, -y, z) for r in rows for x, y, z in r]; F = []; m = len(rows)
    for i in range(m if close_u else m - 1):
        for j in range(n): a, b = i * n + j, i * n + (j + 1) % n; c, d = (i + 1) % m * n + j, (i + 1) % m * n + (j + 1) % n; F.append((a, b, d, c))
    if caps and not close_u: F += [tuple(range(n)), tuple(range((m - 1) * n, m * n))]
    return mesh(name, V, F)
GR = 4                                               # the stone is this much wider than the middle of its drawn outline: it covers the line
EH, RH, BEV = 42, 66, 7                              # height of the arms' edges, of their ridge, width of the bevel
def arm(name, L, M, R, axis, ends, tip, drop=30, n=16, sk=K0, eh=EH, rh=RH, border=True):
    """one arm of the cross: raised border along both edges, a sunk panel that rises to a crisp ridge, a sloping end face. ends: where L, M, R stop on the axis; tip: outline of the end face"""
    rows = []; s0 = [L[0][axis], M[0][axis], R[0][axis]]
    prof = [(0, None), (0, eh - BEV), (BEV * .3, eh - BEV * .3), (BEV, eh)] + ([(20, eh), (25, eh - 8)] if border else [])
    def row(l, m, r, dz=0, arc=None):
        out = []
        for side, e in ((0, l), (1, r)):
            w = math.hypot(m[0] - e[0], m[1] - e[1]); col = []
            for d, h in prof:
                f = min(d / w, .9); x, y = e[0] + (m[0] - e[0]) * f, e[1] + (m[1] - e[1]) * f
                if arc: x, y = arc(x, y)
                x, y = (x, y) if arc else (x - (m[0] - e[0]) / w * GR * max(0, 1 - d / 25), y - (m[1] - e[1]) / w * GR * max(0, 1 - d / 25)); col.append((x, y, sk.low(x, y) if h is None else sk.front(x, y, h + dz * min(1, .35 + 1.3 * f))))
            if side == 0: out += col; x, y = m if not arc else arc(*m); out.append((x, y, sk.front(x, y, rh + dz)))
            else: out += col[::-1]
        return out
    for i in range(n + 1): t = i / n; l, m, r = [on(q, s + (e - s) * t, axis) for q, s, e in zip((L, M, R), s0, ends)]; rows.append(row(l, m, r))
    q = smooth_line(tip, 4); o = np.argsort(q[:, 1 - axis]); out = GR * np.sign(ends[1] - s0[1]); arc = (lambda x, y: (x + (x - 495) * .03, float(np.interp(x, q[o, 0], q[o, 1])) + out)) if axis == 1 else (lambda x, y: (float(np.interp(y, q[o, 1], q[o, 0])) + out, y + (y - 575) * .035))
    e = row(l, m, r, -drop, arc); rows.append(e); rows.append([(x, y, sk.low(x, y)) for x, y, z in e]); return grid(name, rows)
end_l = [(LEFT_U[-1][0], 455), (113, 566), (117, 686)]; end_r = [(829, 483), (831, 560), (828, 692)]
arms = [arm('top', TOP_L, TOP_M, TOP_R, 1, (149, 172, 161), CAP, 30, 18), arm('low', LOW_L, LOW_M, LOW_R, 1, (1177, 1141, 1177), FOOT, 34, 30),
        arm('left', LEFT_U, LEFT_M, LEFT_D, 0, (124, 123, 126), end_l, 16, 16), arm('right', RIGHT_U, RIGHT_M, RIGHT_D, 0, (820, 822, 819), end_r, 16, 14)]
def prism(name, pts, h, bev, sk=K0, dome=0):
    """a bevelled stone slab with straight edges; its foot reaches the skin"""
    P_ = np.float64(pts); c = P_.mean(0); area = sum(P_[i][0] * P_[(i + 1) % len(P_)][1] - P_[(i + 1) % len(P_)][0] * P_[i][1] for i in range(len(P_))); s = 1 if area > 0 else -1
    def inset(d):
        out = []; n = len(P_)
        for i in range(n): a, b, e = P_[i - 1], P_[i], P_[(i + 1) % n]; u, v = (b - a) / np.hypot(*(b - a)), (e - b) / np.hypot(*(e - b)); nu, nv = np.array([-u[1], u[0]]) * s, np.array([-v[1], v[0]]) * s; m = nu + nv; m /= max(.35, m @ nu) ; out.append(b + m * d)
        return out
    rows = []
    for d, z in ((-GR, None), (-GR, h - bev), (bev * .3 - GR, h - bev * .3), (bev - GR, h)): rows.append([(x, y, sk.low(x, y) if z is None else sk.front(x, y, z)) for x, y in inset(d)])
    return grid(name, rows)
block = prism('block', BLOCK, 47, 6)
stone = arms + [block]

# --- chips, cracks and drill holes are cut out of the stone
def tree_of(objs): V, F = [], []; [(F.extend([tuple(len(V) + i for i in p.vertices) for p in o.data.polygons]), V.extend([v.co.copy() for v in o.data.vertices])) for o in objs]; return BVHTree.FromPolygons(V, F)
top = tree_of(stone)
def face_z(x, y, t=None): h = (t or top).ray_cast(Vector((x, -y, 900)), Vector((0, 0, -1))); return h[0].z if h[0] else BEND * K0.at(x, y) + EH
# the light on each long facet, evened out along the arm, so that what the cuts leave of it still reads as one clean face
NORM = []
for o in stone:
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); fn = np.array([p.normal[:] for p in o.data.polygons])
    if o is not block:
        c = 13; m = (len(fn) - 2) // c; G = fn[:m * c].reshape(m, c, 3).copy(); H_ = G.copy()
        for i in range(m - 2): H_[i] = G[max(0, i - 4):min(m - 2, i + 5)].mean(0)
        fn[:m * c] = (H_ / np.linalg.norm(H_, axis=2)[:, :, None]).reshape(-1, 3)
    NORM += [tuple(v) for v in fn]
assert len(arms[0].data.vertices) % 13 == 0
def even(o):
    me = o.data; N_ = []
    for p in me.polygons:
        n = p.normal; h = top.ray_cast(Vector((p.center.x, p.center.y, 900)), Vector((0, 0, -1)))
        if n.z > .3 and h[0] and abs(h[0].z - p.center.z) < 1.2 and Vector(NORM[h[2]]).dot(n) > .93: n = Vector(NORM[h[2]])
        N_ += [tuple(n)] * p.loop_total
    for p in me.polygons: p.use_smooth = True
    me.normals_split_custom_set(N_)
cutters, glow = [], []
for pts, w in CRACKS:
    q = smooth_line(pts, 13); n = len(q); q[1:-1] += rnd.normal(0, 1.1, (n - 2, 2)); T = np.gradient(q, axis=0); T /= np.hypot(T[:, 0], T[:, 1])[:, None]; N = np.stack([-T[:, 1], T[:, 0]], 1); rows, strip = [], []
    for i in range(n):
        ww = w * 1.25 * max(.3, math.sin(math.pi * (i + .6) / (n + .2)) ** .6); p = q[i] + (T[i] * (-7 if i == 0 else 7 if i == n - 1 else 0)); z = face_z(*q[i]); dep = 8 + ww * 1.3; up = 9; k = ww * (dep + up) / dep
        rows.append([(*(p + N[i] * k), z + up), (*(p - N[i] * k), z + up), (*p, z - dep)]); g = ww * .72; strip += [(*(q[i] + N[i] * g), z - dep * .3), (*(q[i] - N[i] * g), z - dep * .3)]
    cutters.append(grid('cut', rows)); glow.append(mesh('g', [(x, -y, z) for x, y, z in strip], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n - 1)]))
for x, y, r in DOTS: z = face_z(x, y); a = rnd.rand() * 3; cutters.append(grid('pit', [[(x + math.cos(a + t) * r * k, y + math.sin(a + t) * r * k * .86, z + dz) for t in np.arange(7) / 7 * 2 * math.pi] for k, dz in ((1.25, 6), (1, 0), (.45, -8))]))
CHIPS = [(397, 182, 15), (613, 255, 12), (437, 352, 11), (633, 176, 10), (406, 868, 13), (579, 985, 15), (374, 1122, 14), (591, 1132, 11), (212, 467, 13), (150, 662, 12), (735, 471, 11), (806, 648, 12), (320, 616, 9), (656, 410, 10), (360, 650, 9), (599, 700, 11)]
for x, y, r in CHIPS:
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; z = face_z(x, y); o.scale = (r * 1.5, r * 1.1, r * 1.1); o.rotation_euler = tuple(rnd.uniform(.3, 1.2, 3)); o.location = (x, -y, z + 2); bpy.context.view_layer.update(); o.data.transform(o.matrix_world); o.matrix_world = Matrix(); cutters.append(o)
for o in cutters: bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in cutters]; bpy.context.view_layer.objects.active = cutters[0]; bpy.ops.object.join(); cut = cutters[0]
for o in stone:
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); n0 = len(o.data.polygons)
    mod(o, 'BOOLEAN', object=cut, operation='DIFFERENCE', solver='EXACT', use_self=True); print('cut', o.name, n0, len(o.data.polygons)); use(o, 'C', '@', None, 0); even(o)
bpy.data.objects.remove(cut); _occ = occlusion
def occlusion(o, tree, rays=24, reach=90, floor=None):
    _occ(o, tree, 1 if o.data.materials[0].name == '@' else rays, reach)
    if o.data.materials[0].name != '@': return
    a = o.data.color_attributes['Color']
    for i, v in enumerate(o.data.vertices): d = face_z(v.co.x, -v.co.y) - v.co.z; q = 1 - .62 * min(1, max(0, d - 2.5) / 11); a.data[i].color = (q, q, q, 1)
import ink3d; ink3d.occlusion = occlusion
for g in glow: use(g, 'K', '$gem.glow', None, 60)

# --- a three-strand plait carved down the shaft, rounded back on itself at both ends
def plait(y0, y1, amp, r, turns, mat):
    for k in range(3):
        pts = []; n = int(turns * 14)
        for i in range(n + 1): t = i / n; th = t * turns * 2 * math.pi + k * 2 * math.pi / 3; y = y0 + (y1 - y0) * t; e = min(1, min(t, 1 - t) * turns * 3.2) ** .6; x = on(LOW_M, y, 1)[0] + amp * e * math.sin(th); pts.append((x, -y, face_z(x, y) + r * .5 + r * .75 * math.sin(2 * th)))
        use(tube('plait', pts, r, 8), 'C', mat, 950, 60)
plait(700, 1104, 30, 8.5, 2.5, 'BR.chrome')

# --- the boss: a gold rim with a twisted rope in its groove, and a cut gem
def oval(rows, c, r, n, mat, piece='C', a=60):
    """rows of (radius factor or px in from the edge, height) turned round an ellipse"""
    R_ = [[(c[0] + (r[0] - d) * math.cos(t), c[1] + (r[1] - d) * math.sin(t), h) for d, h in rows] for t in np.arange(n) / n * 2 * math.pi]
    o = grid('oval', [[(x, y, K0.low(x, y) if h is None else K0.front(x, y, h)) for x, y, h in q] for q in R_], close_u=True); return use(o, piece, mat, None, a)
oval([(0, 20), (0, 58), (3, 64), (7, 65), (10, 58), (25, 58), (27, 66), (30, 67), (34, 60), (34, 20)], BOSS, BR_O, 56, 'BR.chrome', a=35)
for k in range(2):
    pts = []
    for i in range(132): t = i / 132 * 2 * math.pi; w = 22 * t + k * math.pi; d = 17.5 + 5 * math.sin(w); x, y = BOSS[0] + (BR_O[0] - d) * math.cos(t), BOSS[1] + (BR_O[1] - d) * math.sin(t); pts.append((x, -y, K0.front(x, y, 63 + 4 * math.cos(w))))
    use(tube('rope', pts, 5.2, 4, cyclic=True), 'C', 'BR.chrome', 1250, 70)
def gem(c, r, z0, z1, n, piece, mat, table=.42, sk=K0):
    """a brilliant: girdle, a zigzag of crown facets, a flat table"""
    def ring(f, z, off): return [(c[0] + r[0] * f * math.cos((i + off) / n * 2 * math.pi), c[1] + r[1] * f * math.sin((i + off) / n * 2 * math.pi), z) for i in range(n)]
    H = z1 - z0; rs = [ring(1, z0 - 14, 0), ring(1, z0, 0), ring(.86, z0 + H * .46, .5), ring(.66, z0 + H * .82, 0), ring(table, z1, .5)]; V = [(x, -y, sk.front(c[0], c[1], z)) for q in rs for x, y, z in q]; F = []
    for i in range(n):
        j = (i + 1) % n; h = (i - 1) % n; F += [(i, j, n + j), (i, n + j, n + i), (n + i, n + j, 2 * n + i), (n + j, 2 * n + j, 2 * n + i), (2 * n + i, 2 * n + j, 3 * n + j), (2 * n + i, 3 * n + j, 3 * n + i), (3 * n + i, 3 * n + j, 4 * n + i), (3 * n + j, 4 * n + j, 4 * n + i)]
    F.append(tuple(4 * n + i for i in range(n))); return use(mesh('gem', V, F), piece, mat, None, 0)
gem((507, 529), (BR_I[0] + 1, BR_I[1] + 1), 58, 104, 12, 'C', 'BO.gem')

# --- the ring: a stone channel with raised rims, all the way round; gold collars where it runs through the arms
RT = 30
def ringpt(f, rho): return RING[0] + RING[2] * rho * math.cos(f), RING[1] + RING[3] * rho * math.sin(f)
rows = []
for i in range(108):
    f = i / 108 * 2 * math.pi; row = []
    for rho, h in ((1.012, None), (1.012, RT - 5), (.996, RT), (.955, RT), (.94, RT - 9), (.765, RT - 9), (.75, RT), (.708, RT), (IN - .012, RT - 5), (IN - .012, None)): x, y = ringpt(f, rho); row.append((x, y, K0.low(x, y) if h is None else K0.front(x, y, h)))
    rows.append(row)
use(grid('ring', rows, close_u=True), 'R', '@.plain', None, 35)
RIDS = [IDS[n] for n in ('R1', 'R2', 'R3', 'R4')]
def at_id(x, y): return LAB[int(np.clip(round(y), 0, 1847)), int(np.clip(round(x), 0, 899))]
F_ = np.linspace(0, 2 * math.pi, 2880, endpoint=False); inside = {}
RHO = [IN - .045, IN - .035, .76, .85, .94, 1.035, 1.045]
for rho in RHO: inside[rho] = np.array([at_id(*ringpt(f, min(max(rho, IN + .02), .98))) in RIDS for f in F_])
mid = inside[.85]; cross_at = [i for i in range(2880) if mid[i] != mid[i - 1]]; print('collars', len(cross_at))
for i0 in cross_at:
    sgn = 1 if mid[i0] else -1; sec = []; pr = []
    for rho in RHO: v = inside[rho]; best = min((abs(k), k) for k in range(-260, 260) if v[(i0 + k) % 2880] != v[(i0 + k - 1) % 2880])[1]; pr.append(best)
    fit = np.polyfit(RHO, pr, 1); pr = [np.polyval(fit, r) for r in RHO]
    for off, dz in ((-10, 0), (8, 0), (12, -4), (12, None)):
        row = []
        for j, rho in enumerate(RHO):
            f = (i0 + pr[j]) / 2880 * 2 * math.pi + sgn * off / (320 * rho); x, y = ringpt(f, rho); e = j in (0, 6); row.append((x, y, K0.low(x, y) if dz is None else K0.front(x, y, RT + 8 + dz - (5 if e else 0))))
        sec.append([(row[0][0], row[0][1], K0.low(*row[0][:2]))] + row + [(row[-1][0], row[-1][1], K0.low(*row[-1][:2]))])
    use(grid('collar', sec), 'C', 'BR.chrome', None, 40)

# --- the runes that ride on the ring: flat bars in ring space (x = px along the ring, y = px outwards, z = height), one shape per rune; the scene bends them on
for i in range(8):
    for u0, v0, u1, v1 in rune_strokes(next(j for j in range(NR) if j * 5 % 8 == i)):
        p, e = np.array([u0, v0]), np.array([u1, v1]); t = (e - p) / np.hypot(*(e - p)); m = np.array([-t[1], t[0]]); p, e = p - t * 2, e + t * 2; V, F = [], []
        for w, q, z in ((5.4, 0, -4), (5.2, 0, 5), (3.1, 2.1, 8.5)):
            for a, d in ((0, w), (0, -w), (1, -w), (1, w)): V.append((*((p + t * q if a == 0 else e - t * q) + m * d), z))
        F = [(b + j, b + (j + 1) % 4, b + 4 + (j + 1) % 4, b + 4 + j) for b in (0, 4) for j in range(4)] + [(8, 9, 10, 11)]
        use(mesh('rune', V, F), f'RUNE{i}', '$rune.plain', None, 0)

# --- the two signs as carved rune stones
def bar(name, sk, p, e, w, h, ridge, piece, mat, cut_=.9):
    """a chiselled stroke: bevelled, with a ridge along it and hipped ends"""
    p, e = np.float64(p), np.float64(e); t = (e - p) / np.hypot(*(e - p)); m = np.array([-t[1], t[0]]); rows = []
    for a, k, dz in ((p - t * w, .62, -9), (p - t * w * .62, 1, 0), (p + t * w * .35, 1, 1), (e - t * w * .35, 1, 1), (e + t * w * .62, 1, 0), (e + t * w, .62, -9)):
        g = [a + m * w * k * s for s in (1, 1, .72, 0, -.72, -1, -1)]; z = [None, h - 8, h + min(dz, 0), ridge if dz == 1 else h + min(dz, 0), h + min(dz, 0), h - 8, None]
        rows.append([(x, y, sk.low(x, y) if q is None else sk.front(x, y, q)) for (x, y), q in zip(g, z)])
    return use(grid(name, rows), piece, mat, None, 25)
SA = Skin(437, 1388); s = prism('signA', SIGN_A, 40, 9, SA); hole = []
for q in (CELL_L, CELL_R): c = np.mean(q, 0); hole.append(grid('h', [[(*(c + (np.array(p) - c) * k), SA.front(*c, z)) for p in q] for k, z in ((1.12, 60), (1.0, 24))]))
for q in (CELL_T, CELL_B):
    c = np.mean(q, 0); hole.append(grid('h', [[(*(c + (np.array(p) - c) * k), SA.front(*c, z)) for p in q] for k, z in ((1.2, 60), (1.0, 34))])); p2 = [tuple(c + (np.array(p) - c) * .66) for p in q]; o = prism('stud', p2, 45, 5, SA); use(o, 'A', 'RH.plain', None, 25)
for o in [s] + hole: bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
for h in hole: mod(s, 'BOOLEAN', object=h, operation='DIFFERENCE', solver='EXACT'); bpy.data.objects.remove(h)
use(s, 'A', 'RH.plain', None, 25)
def pyramid(q, z0, z1, sk, piece, mat, f=.45):
    c = np.mean(q, 0); n = len(q); V = [(x, -y, sk.front(*c, z0)) for x, y in q] + [(*(np.array([1, -1]) * (c + (np.array(p) - c) * f)), sk.front(*c, z1)) for p in q]; use(mesh('pyr', V, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n, 2 * n))]), piece, mat, None, 0)
pyramid(CELL_L, 26, 47, SA, 'A', 'W1.shiny'); pyramid(CELL_R, 26, 47, SA, 'A', 'W2.shiny')
SG = Skin(428, 1690); loz = np.float64([(442, 1645), (488, 1680), (437, 1772), (373, 1692)]); cc = loz.mean(0); rows = []
def off(poly, d):
    out = []; n = len(poly)
    for i in range(n): a, b, e = poly[i - 1], poly[i], poly[(i + 1) % n]; u, v = (b - a) / np.hypot(*(b - a)), (e - b) / np.hypot(*(e - b)); nu, nv = np.array([-u[1], u[0]]), np.array([-v[1], v[0]]); m = (nu + nv); out.append(b + m * d / max(.5, m @ nu))
    return out
cols = [(off(loz, d), z) for d, z in ((-16, None), (-16, 28), (-11, 36), (0, 46), (11, 36), (16, 28), (16, None))]
if np.hypot(*(cols[0][0][2] - cc)) < np.hypot(*(cols[-1][0][2] - cc)): cols = [(off(loz, -d), z) for d, z in ((-16, None), (-16, 28), (-11, 36), (0, 46), (11, 36), (16, 28), (16, None))]
use(grid('loz', [[(*p[i], SG.low(*p[i]) if z is None else SG.front(*p[i], z)) for p, z in cols] for i in range(4)], close_u=True), 'G', 'ING.plain', None, 20)
bar('b1', SG, (380, 1600), (436, 1641), 16, 36, 46, 'G', 'ING.plain'); bar('b2', SG, (509, 1581), (430, 1651), 16, 43, 53, 'G', 'ING.plain')
pyramid([tuple(cc + (p - cc) * .62) for p in loz], 14, 44, SG, 'G', 'INI.shiny', .5)

# ---------------------------------------------------------------- what comes to live on it (modelled round their own origin)
# ivy leaf: stalk at the origin, tip along +x, 1.0 = LEAF px long, folded a little along its veins, tips curling down
LEAF = 74; OUT = [(0, 1), (8, .85), (18, .66), (28, .57), (38, .63), (47, .77), (53, .86), (60, .75), (72, .57), (85, .47), (99, .51), (113, .6), (126, .5), (147, .4), (166, .33), (180, .16)]
TH = [-a for a, r in OUT[1:-1]][::-1] + [a for a, r in OUT]; RA = [r for a, r in OUT[1:-1]][::-1] + [r for a, r in OUT]; VEIN = [0, 53, -53, 113, -113]
def leaf_z(x, y):
    r = math.hypot(x, y); a = math.degrees(math.atan2(y, x)); d = min(abs(a - v) for v in VEIN); return r * .24 * min(1, d / 26) - .34 * r * r + .1 * r
def lp(a, r, up=0): x, y = r * math.cos(math.radians(a)), r * math.sin(math.radians(a)); return ((x + .26) * LEAF, y * LEAF, (leaf_z(x, y) + up) * LEAF)
V, F = [lp(0, 0)], []; n = len(TH)
for k in (.5, 1): V += [lp(a, r * k) for a, r in zip(TH, RA)]
for i in range(n): j = (i + 1) % n; F += [(0, 1 + i, 1 + j), (1 + i, 1 + n + i, 1 + n + j, 1 + j)]
use(mesh('leaf', V, F), 'LEAF', '$leaf.plain', None, 0); V, F = [], []
for v in VEIN:
    L_ = .9 * RA[TH.index(v)]; b = len(V); w = 3.4 if v == 0 else 2.6
    for t in (0, .5, 1): a, c = v + w * (1.15 - t) / max(t, .22), v - w * (1.15 - t) / max(t, .22); r = max(.02, L_ * t); V += [lp(a, r, .004), lp(v, r, .035 * (1.1 - t)), lp(c, r, .004)]
    for q in (0, 3): F += [(b + q, b + q + 3, b + q + 4, b + q + 1), (b + q + 1, b + q + 4, b + q + 5, b + q + 2)]
b = len(V); V += [(-2, 1.6, 0), (-2, -1.6, 0), (-2, 0, 2.6), (.27 * LEAF, 2, 1), (.27 * LEAF, -2, 1), (.27 * LEAF, 0, 4)]; F += [(b, b + 3, b + 5, b + 2), (b + 2, b + 5, b + 4, b + 1)]
use(mesh('veins', V, F), 'LEAF', '$vein.plain', None, 0)
# flower: five cupped petals and a round heart, opening along +z
V, F = [], []
for i in range(5):
    a0 = i / 5 * 2 * math.pi; b = len(V)
    for r, w, z in ((4, 0, 3), (14, 8, 7), (26, 12, 9), (35, 7, 7), (40, 0, 4)):
        for s in ((0,) if w == 0 else (-1, 0, 1)): u = np.array([math.cos(a0), math.sin(a0)]); m = np.array([-u[1], u[0]]); p = u * r + m * w * s; V.append((p[0], p[1], z + (3.5 if s else 0)))
    F += [(b, b + 1, b + 2), (b, b + 2, b + 3), (b + 1, b + 4, b + 5, b + 2), (b + 2, b + 5, b + 6, b + 3), (b + 4, b + 7, b + 8, b + 5), (b + 5, b + 8, b + 9, b + 6), (b + 7, b + 10, b + 8), (b + 8, b + 10, b + 9)]
use(mesh('petals', V, F), 'BLOOM', '$bloom.plain', None, 0)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=9, location=(0, 0, 8)); o = bpy.context.object; o.scale.z = .75; use(o, 'BLOOM', '$heart.plain', None, 0)

# the raven: faces +x, up +y, z = its side; its feet stand on the origin
def feather(p, d, up, L_, w, mat, piece, cup=.12):
    """one feather from p along d; up = the side its shaft shows"""
    p, d, up = Vector(p), Vector(d).normalized(), Vector(up); s = d.cross(up).normalized(); up = s.cross(d).normalized(); V, F = [], []
    for t, k in ((0, .45), (.3, .95), (.7, 1), (.92, .6)):
        c = p + d * L_ * t - up * cup * L_ * t * t; V += [c + s * w * k, c + up * w * .32, c - s * w * k, c - up * w * .1]
    V.append(p + d * L_ - up * cup * L_)
    for q in range(3):
        for j in range(4): F.append((q * 4 + j, q * 4 + 4 + j, q * 4 + 4 + (j + 1) % 4, q * 4 + (j + 1) % 4))
    F += [(12 + j, 16, 12 + (j + 1) % 4) for j in range(4)] + [(0, 1, 2, 3)]; return use(mesh('f', V, F), piece, mat, None, 40)
def body(X, Y, Z):
    d = ball(X, Y, Z, (0, 60, 0), (44, 29, 25)); d = smin(d, ball(X, Y, Z, (22, 76, 0), (25, 27, 22)), 14); d = smin(d, ball(X, Y, Z, (-38, 44, 0), (32, 14, 15)), 14); d = smin(d, ball(X, Y, Z, (35, 99, 0), (17, 24, 16)), 13)
    for sz in (1, -1): d = smin(d, ball(X, Y, Z, (2, 36, 12 * sz), (12, 17, 8)), 8)
    return d
use(field('rbody', body, (-75, 15, -40), (70, 130, 40), 4), 'RAVEN', '$raven.plain', 1300, 60)
def head(X, Y, Z): return smin(smin(ball(X, Y, Z, (0, 1, 0), (24, 18.5, 17)), ball(X, Y, Z, (16, -1, 0), (16, 12, 11)), 9), ball(X, Y, Z, (-7, -14, 0), (16, 16, 15)), 9)
use(field('rhead', head, (-34, -34, -22), (38, 26, 22), 3.4), 'RHEAD', '$raven.plain', 620, 60)
rows = []
for t in np.linspace(0, 1, 9):
    x = 22 + 47 * t; h, w, y = 11.5 * (1 - t ** 2.2) ** .8 + .4, 8 * (1 - t ** 1.7) ** .9 + .3, -1 - 11 * t ** 3; rows.append([(x, -(y + a * h), b_ * w) for a, b_ in ((1, 0), (.6, .75), (-.02, 1), (-.1, .82), (-.8, .6), (-.8, -.6), (-.1, -.82), (-.02, -1), (.6, -.75))])
use(grid('beak', rows), 'RHEAD', '$beak.plain', None, 32)
for sz in (1, -1):
    for r, c, m in ((4.4, (12.5, 5.5, 13.4), '$heart.plain'), (3.5, (13.4, 5.7, 15.6), '#12141f.shiny')): bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=r, location=(c[0], c[1], c[2] * sz)); use(bpy.context.object, 'RHEAD', m, None, 60)
for i in range(-3, 4): feather((-48, 42 - abs(i) * .8, i * 3), (-1, -.42 - .02 * abs(i), i * .1), (0, 1, 0), 72 - abs(i) * 5, 8.5, '$raven2.plain' if i % 2 else '$raven.plain', 'RAVEN', .06)
for i in range(5): feather((48 - i * 3, 98 - i * 5, (i - 2) * 5), (.35, -1, (i - 2) * .12), (1, .3, 0), 24, 6, '$raven2.plain', 'RAVEN', .1)       # throat hackles
for sz in (1, -1):
    use(tube('leg', [(6, 30, 11 * sz), (0, 14, 11 * sz), (5, 2, 11 * sz)], 2.7, 6), 'RAVEN', '$beak.plain', None, 60)
    for a in (-.5, 0, .5, 3.14): use(tube('toe', [(5, 3, 11 * sz), (5 + 9 * math.cos(a), 3.4, 11 * sz + 9 * math.sin(a)), (5 + 17 * math.cos(a), .4, 11 * sz + 17 * math.sin(a))], 2, 4), 'RAVEN', '$beak.plain', None, 60)
# folded wing: lies on the body's +z side (the other one is mirrored). Shoulder at the origin.
for i in range(6): feather((-16 - i * 2.4, 2 - i * 4.4, 3.4 - i * .5), (-1, -.5 - i * .035, -.1), (0, .25, 1), 78 - i * 7, 7, '$raven.plain' if i % 2 else '$raven2.plain', 'WINGIN', .02)      # flight feathers
for i in range(6): feather((-6 - i * 3, 9 - i * 5.4, 6.4 - abs(i - 2) * .7), (-1, -.52, -.08), (0, .25, 1), 40, 7.6, '$raven2.plain' if i % 2 else '$raven.plain', 'WINGIN', .04)
use(field('sh', lambda X, Y, Z: ball(X, Y, Z, (-2, 0, -1), (26, 20, 8)), (-30, -24, -12), (26, 24, 13), 3.4), 'WINGIN', '$raven.plain', 260, 60)
# spread wing: runs out along +z from the shoulder, feathers trail back (-x)
for i in range(16):
    t = i / 15; a = -1.35 * t ** 1.5; feather((-2 - 6 * t + (10 if t > .5 else 6) * math.sin(t * 3.1), 0, 8 + 92 * t), (-math.cos(a), 0, -math.sin(a)), (0, 1, 0), 58 + 44 * math.sin(t * 2.6) + 10 * t, 8.6, '$raven.plain' if i % 2 else '$raven2.plain', 'WINGOUT', .05)
for i in range(10): t = i / 9; a = -1.0 * t ** 1.6; feather((4 - 6 * t + 9 * math.sin(t * 3.1), 3, 8 + 88 * t), (-math.cos(a), .03, -math.sin(a)), (0, 1, 0), 36, 9.5, '$raven.plain', 'WINGOUT', .06)
use(tube('arm', [(4, 1, 0), (13, 2, 34), (12, 2, 66), (0, 1, 102)], 6.5, 8, radii=[1.3, 1.05, .9, .3]), 'WINGOUT', '$raven.plain', 260, 60)
export('cross')
