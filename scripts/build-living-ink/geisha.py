"""The geisha sleeve, redrawn by hand over the joined photos: every part is a clean curve, and so is the ink. Four soft, sunlit photos gave good
positions but muddy lines, so cut.py is not used here.   python3 geisha.py OUT_DIR [CROPS_DIR]   writes OUT_DIR/geisha/{parts.png, ink.webp, tattoo.json}
blender/geisha.py imports the same curves. CROPS_DIR/geisha.png (never committed) adds a little of the real shading."""
import sys, os, json, cv2, numpy as np
from PIL import Image

W, H, MM, WRAP = 1000, 1400, 176, 1.55
EDGES = [[0, 312], [200, 306], [400, 300], [600, 312], [800, 326], [1000, 318], [1200, 300], [1400, 292]]

def curve(pts, closed=True, n=14):
    """smooth curve through the points; a point given twice is a sharp corner"""
    q = []; P = [np.array(p, float) for p in pts]; m = len(P)
    for i in range(m if closed else m - 1):
        a, b = P[i], P[(i + 1) % m]
        if np.allclose(a, b): continue
        p = P[(i - 1) % m] if closed or i else 2 * a - b; c = P[(i + 2) % m] if closed or i + 2 < m else 2 * b - a
        k = max(np.linalg.norm(b - a), 1e-6); t0 = (b - p) / (1 + np.linalg.norm(a - p) / k) if not np.allclose(p, a) else (b - a) * .6; t1 = (c - a) / (1 + np.linalg.norm(c - b) / k) if not np.allclose(c, b) else (b - a) * .6
        t = np.linspace(0, 1, n, endpoint=False)[:, None]; q.append((2*t**3 - 3*t**2 + 1) * a + (t**3 - 2*t**2 + t) * t0 + (3*t**2 - 2*t**3) * b + (t**3 - t**2) * t1)
    if not closed: q.append(P[-1][None])
    return np.concatenate(q)
def P(*p): return ('p', p)
def E(x, y, a, b, r=0): return ('e', (x, y, a, b, r))
def L(w, *p): return ('l', w, p)
def flower(x, y, r, turn=0., notch=.16, n=5):
    """a cherry blossom: five petals, each with a nick in its tip"""
    a = np.linspace(0, 2 * np.pi, n * 40, endpoint=False); k = ((a * n / 2 / np.pi) % 1) - .5; q = np.abs(np.cos(k * np.pi)) ** .55; q = .42 + .58 * q - notch * np.exp(-(k / .07) ** 2); return np.stack([x + r * q * np.cos(a + turn), y + r * q * np.sin(a + turn)], 1)
def F(*a): return ('f', a)

FLOWERS = [('F1', 856, 1050, 50, .2, 'petal'), ('F2', 800, 1146, 44, .9, 'petal2'), ('F3', 908, 1160, 46, .5, 'petal'), ('F4', 846, 1226, 40, 0., 'petal2'), ('F5', 868, 1290, 48, .7, 'petal'), ('F6', 762, 1302, 36, .3, 'petal'), ('F7', 958, 1040, 44, .1, 'petal2'),
           ('F8', 822, 1374, 34, .5, 'petal2'), ('F9', 948, 1356, 44, 1., 'petal'), ('F10', 966, 1250, 38, .4, 'petal2')]
CLUMPS = [('B1', 214, 126, 30, 20), ('B2', 262, 74, 36, 22), ('B3', 424, 112, 36, 30), ('B4', 292, 152, 32, 24), ('B5', 356, 34, 38, 22), ('B6', 182, 34, 34, 22)]
TASSEL = [((692, 744), (678, 778), (662, 812)), ((728, 742), (722, 796), (714, 846)), ((754, 744), (750, 800), (742, 856)), ((780, 742), (779, 800), (774, 856)), ((804, 740), (806, 796), (804, 850)), ((830, 730), (838, 786), (842, 842))]
PINS = {'PIN1': ((392, 502), (560, 456), (700, 430), (846, 420)), 'PIN2': ((306, 566), (450, 549), (640, 545), (872, 551)), 'PIN3': ((282, 626), (420, 645), (560, 674), (716, 700))}
BRANCH = [(30, ((782, 1352), (836, 1350), (884, 1328), (930, 1296), (1000, 1284))), (17, ((886, 1326), (900, 1262), (888, 1206), (858, 1172), (842, 1120), (850, 1060))), (13, ((888, 1206), (930, 1196), (1000, 1204))), (12, ((858, 1172), (826, 1176), (800, 1160))), (12, ((900, 1262), (872, 1250), (846, 1230))), (11, ((896, 1100), (940, 1104), (1000, 1092))), (11, ((845, 1140), (872, 1108), (896, 1100)))]

PARTS = [
 ('GRD', 'ground', 'X', P((2, 2), (2, 2), (998, 2), (998, 2), (998, 1398), (998, 1398), (2, 1398), (2, 1398))),
 ('MIST', 'mist', 'X', P((820, 380), (900, 396), (998, 410), (998, 410), (998, 1012), (998, 1012), (900, 1020), (880, 900), (930, 780), (880, 600), (830, 480))),
 ('PATH', 'stone', 'T', P((440, 2), (440, 2), (620, 2), (620, 2), (616, 70), (640, 176), (560, 178), (440, 158), (446, 80))),
 ('TREE', 'leaf', 'T', P((90, 2), (90, 2), (484, 2), (484, 2), (474, 60), (424, 84), (352, 108), (342, 162), (300, 212), (252, 208), (200, 196), (120, 178), (62, 134), (70, 60))),
 *[(n, 'petal', 'T', E(x, y, a, b, -28)) for n, x, y, a, b in CLUMPS],
 ('MOSS', 'moss', 'T', P((206, 316), (206, 316), (256, 262), (262, 214), (330, 178), (430, 154), (520, 154), (610, 166), (694, 196), (750, 290), (790, 372), (790, 372), (640, 300), (500, 262), (330, 290))),
 ('GATE', 'gate', 'A', P((578, 2), (578, 2), (856, 2), (930, 66), (978, 160), (998, 280), (998, 430), (998, 430), (918, 416), (918, 416), (860, 300), (700, 80), (610, 80))),
 ('SKY', 'sky', 'A', P((616, 88), (624, 50), (656, 30), (704, 25), (770, 38), (840, 80), (892, 144), (920, 230), (928, 330), (922, 408), (922, 408), (870, 398), (812, 374), (770, 326), (744, 262), (708, 210), (648, 172), (626, 132))),
 ('GARD', 'petal2', 'A', P((708, 210), (760, 192), (806, 200), (846, 172), (892, 188), (920, 230), (928, 330), (922, 408), (922, 408), (870, 398), (812, 374), (770, 326), (744, 262))),
 ('MAPLE', 'maple', 'M', P((2, 214), (2, 214), (60, 214), (92, 190), (150, 184), (212, 206), (276, 270), (276, 270), (206, 268), (138, 262), (138, 262), (160, 290), (216, 310), (216, 310), (178, 346), (96, 392), (96, 392), (84, 330), (84, 330), (64, 396), (10, 404), (2, 404), (2, 404))),
 ('HTOP', 'hair', 'H', P((180, 362), (228, 306), (300, 262), (400, 234), (500, 223), (600, 236), (690, 270), (760, 330), (812, 388), (850, 440), (700, 460), (500, 450), (300, 400))),
 ('HM', 'hair2', 'H', P((2, 466), (2, 466), (100, 466), (200, 430), (340, 416), (470, 414), (600, 436), (836, 412), (858, 470), (892, 562), (700, 590), (500, 590), (300, 580), (2, 570), (2, 570))),
 ('HB', 'hair', 'H', P((262, 556), (500, 566), (700, 570), (884, 550), (918, 612), (946, 690), (960, 765), (948, 830), (912, 872), (800, 900), (690, 896), (600, 800), (480, 710), (370, 650))),
 ('HF', 'hair2', 'H', P((2, 556), (2, 556), (262, 552), (300, 604), (420, 664), (560, 730), (644, 800), (700, 884), (612, 940), (500, 880), (300, 760), (120, 860), (100, 1000), (40, 1004), (2, 1000), (2, 1000))),
 ('HN', 'hair', 'H', P((556, 856), (620, 872), (700, 884), (800, 886), (914, 866), (927, 930), (918, 976), (890, 1002), (800, 1010), (700, 1012), (640, 990), (590, 930))),
 ('HS', 'hair', 'H', P((2, 984), (2, 984), (60, 976), (120, 990), (180, 1100), (262, 1222), (262, 1222), (195, 1184), (150, 1202), (108, 1228), (58, 1216), (2, 1206), (2, 1206))),
 ('NAPE', 'hair2', 'H', P((650, 1012), (690, 1000), (806, 1004), (806, 1004), (806, 1064), (788, 1104), (772, 1150), (780, 1210), (792, 1268), (790, 1310), (806, 1350), (850, 1398), (850, 1398), (780, 1398), (752, 1360), (718, 1292), (696, 1222), (676, 1140), (660, 1070))),
 ('NECK', 'skin', 'F', P((620, 1004), (654, 1014), (662, 1070), (679, 1148), (699, 1228), (722, 1298), (756, 1366), (782, 1398), (782, 1398), (500, 1398), (500, 1398), (440, 1330), (400, 1240), (500, 1160), (590, 1080))),
 ('FACE', 'skin', 'F', P((58, 862), (70, 812), (96, 774), (150, 734), (220, 696), (290, 682), (360, 692), (430, 725), (500, 785), (558, 860), (600, 934), (628, 972), (628, 1040), (612, 1100), (570, 1168), (500, 1218), (420, 1244), (340, 1258), (295, 1250), (262, 1216), (232, 1180), (182, 1130), (145, 1080), (115, 1038), (100, 1000), (96, 970), (72, 928))),
 ('EAR', 'skin', 'F', P((602, 936), (650, 962), (690, 990), (678, 1014), (650, 1018), (622, 1006), (608, 974))),
 ('CHEEK', 'blush', 'F', E(520, 968, 58, 66, 20)),
 ('SHD1', 'blush', 'E', P((262, 884), (298, 838), (358, 813), (430, 808), (500, 836), (500, 836), (440, 862), (340, 874), (284, 894))),
 ('SHD2', 'blush', 'E', P((62, 902), (100, 902), (146, 906), (182, 944), (182, 944), (120, 940), (64, 926))),
 ('EYE1', 'liner', 'E', P((262, 928), (266, 894), (294, 867), (340, 854), (400, 850), (486, 836), (486, 836), (446, 878), (392, 898), (330, 906), (298, 908), (278, 928))),
 ('WHT1', 'white', 'E', P((294, 898), (308, 880), (336, 870), (364, 876), (384, 890), (384, 890), (340, 900))),
 ('IR1', 'iris', 'E', E(334, 885, 13, 13)),
 ('EYE2', 'liner', 'E', P((60, 924), (100, 926), (150, 933), (182, 944), (180, 964), (140, 968), (106, 980), (94, 962), (62, 938))),
 ('WHT2', 'white', 'E', P((100, 954), (122, 942), (150, 948), (166, 959), (166, 959), (128, 967))),
 ('IR2', 'iris', 'E', E(130, 954, 11, 11)),
 ('BRO1', 'liner', 'E', P((200, 856), (236, 832), (290, 801), (344, 787), (424, 791), (424, 791), (348, 805), (294, 827), (248, 853), (210, 868))),
 ('BRO2', 'liner', 'E', P((60, 881), (60, 881), (100, 878), (142, 882), (145, 900), (100, 894), (60, 893), (60, 893))),
 ('LIPU', 'lip', 'E', P((200, 1116), (226, 1099), (250, 1087), (268, 1092), (290, 1090), (356, 1103), (356, 1103), (324, 1120), (280, 1121), (232, 1132), (204, 1136))),
 ('LIPL', 'lip2', 'E', P((204, 1135), (232, 1131), (280, 1120), (324, 1119), (356, 1103), (356, 1103), (326, 1140), (290, 1160), (246, 1167), (220, 1156))),
 ('LINE', 'lining', 'K', P((2, 1200), (2, 1200), (58, 1214), (108, 1228), (150, 1202), (195, 1184), (236, 1204), (264, 1224), (296, 1254), (340, 1262), (404, 1248), (440, 1330), (440, 1340), (330, 1306), (240, 1276), (120, 1260), (2, 1248), (2, 1248))),
 ('COLL', 'collar', 'K', P((2, 1244), (2, 1244), (120, 1256), (240, 1271), (330, 1299), (430, 1328), (530, 1398), (530, 1398), (424, 1398), (424, 1398), (360, 1350), (280, 1322), (150, 1300), (2, 1284), (2, 1284))),
 ('ROBE', 'robe', 'K', P((2, 1280), (2, 1280), (150, 1299), (280, 1321), (360, 1349), (426, 1398), (426, 1398), (2, 1398), (2, 1398))),
 ('CRE1', 'crest', 'K', F(232, 1356, 38, .3)), ('CRE2', 'crest', 'K', F(84, 1346, 40, .9)),
 ('COMB', 'comb', 'P', P((2, 408), (2, 408), (100, 384), (200, 350), (340, 331), (440, 344), (490, 372), (490, 372), (470, 406), (430, 428), (390, 411), (240, 425), (120, 456), (50, 474), (2, 476), (2, 476))),
 ('RB1', 'ribbon', 'P', P((20, 487), (20, 487), (120, 476), (210, 474), (290, 486), (350, 500), (382, 522), (362, 537), (320, 540), (286, 524), (220, 511), (120, 500))),
 ('RB2', 'ribbon', 'P', P((468, 409), (520, 399), (574, 421), (574, 421), (536, 432), (480, 425))), ('RB3', 'ribbon', 'P', P((602, 453), (626, 445), (658, 466), (718, 522), (718, 522), (688, 523), (648, 496))),
 ('PIN1', 'gold', 'P', L(13, *PINS['PIN1'])), ('TIP1', 'gold', 'P', P((826, 424), (850, 402), (880, 399), (886, 416), (862, 442), (838, 440))),
 ('PIN2', 'gold', 'P', L(13, *PINS['PIN2'])), ('BD1', 'gold', 'P', E(728, 551, 44, 16)), ('BD2', 'gold', 'P', E(838, 555, 38, 15, -6)),
 ('PIN3', 'gold', 'P', L(13, *PINS['PIN3'])), ('ORN', 'gem', 'P', F(642, 674, 52, .3)), ('KAN', 'gem', 'P', F(770, 700, 66, -.2)),
 *[(f'TS{i + 1}', 'gold', 'P', L(12, *t)) for i, t in enumerate(TASSEL)],
 ('BRA', 'bark', 'B', ('m', BRANCH)),
 *[(n, k, 'B', F(x, y, r, a)) for n, x, y, r, a, k in FLOWERS],
]
# hair runs between two guide curves; the same curves shape the locks in Blender
FLOW = {'HTOP': (((186, 366), (300, 268), (500, 226), (690, 272), (850, 440)), ((300, 420), (400, 390), (520, 380), (680, 410), (850, 446)), 13),
 'HM': (((2, 474), (200, 440), (470, 424), (700, 440), (880, 500)), ((2, 572), (240, 556), (500, 590), (700, 588), (890, 556)), 11),
 'HB': (((264, 560), (600, 572), (884, 554), (946, 690), (912, 870)), ((390, 660), (560, 770), (690, 892), (800, 896), (908, 872)), 14),
 'HF': (((2, 992), (-2, 660), (60, 562), (262, 556), (420, 664), (644, 800), (700, 884)), ((100, 992), (62, 900), (76, 810), (160, 726), (290, 680), (430, 724), (612, 940)), 14),
 'HN': (((560, 858), (700, 886), (800, 888), (916, 870)), ((600, 940), (690, 1008), (800, 1008), (922, 968)), 9),
 'HS': (((110, 990), (118, 1040), (180, 1128), (262, 1222)), ((2, 990), (4, 1100), (40, 1206), (108, 1226)), 8),
 'NAPE': (((656, 1014), (676, 1140), (718, 1292), (782, 1398)), ((806, 1004), (776, 1150), (790, 1300), (850, 1398)), 8)}

def points(s):
    if s[0] == 'p': return curve(s[1])
    if s[0] == 'f': return flower(*s[1])
    x, y, a, b, r = s[1]; t = np.linspace(0, 2 * np.pi, 80, endpoint=False); c, d = np.cos(np.radians(r)), np.sin(np.radians(r)); return np.stack([x + a * np.cos(t) * c - b * np.sin(t) * d, y + a * np.cos(t) * d + b * np.sin(t) * c], 1)
def fill(s, k=4):
    """a shape as a soft mask, drawn k times bigger"""
    m = np.zeros((H * k, W * k), np.uint8); f = lambda q: np.int32(np.round(q * k))
    if s[0] in 'lm':
        for w, p in ([s[1:]] if s[0] == 'l' else s[1]):
            q = curve(p, False); r = np.linspace(1, .55 if s[0] == 'm' else 1, len(q))
            for a, b, z in zip(q[:-1], q[1:], r): cv2.line(m, tuple(int(v) for v in f(a)), tuple(int(v) for v in f(b)), 255, max(1, int(w * k * z)), cv2.LINE_AA)
    else: cv2.fillPoly(m, [f(points(s))], 255, cv2.LINE_AA)
    return cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
def strands(name, n=None):
    """the hair lines of one lock, from guide to guide"""
    a, b, k = FLOW[name]; A, B = [curve(g, False, 40) for g in (a, b)]; u = np.linspace(0, 1, 90)
    A, B = [np.stack([np.interp(u * (len(g) - 1), np.arange(len(g)), g[:, c]) for c in (0, 1)], 1) for g in (A, B)]; n = n or k; return [A * (1 - t) + B * t for t in (np.arange(n) + .5) / n]

def labels():
    lab = np.zeros((H, W), np.uint8)
    for i, p in enumerate(PARTS, 1): lab[fill(p[3]) > .5] = i
    return lab

def ink(lab, photo=None):
    """0 black .. 1 clean skin: dark hair with light strands, one confident line round every part, and drawn details"""
    ID = {p[0]: i for i, p in enumerate(PARTS, 1)}; k = 2; I = np.ones((H * k, W * k), np.float32); up = lambda m: cv2.resize(m.astype(np.float32), (W * k, H * k), interpolation=cv2.INTER_LINEAR)
    def line(pts, w, v=0., taper=True, mask=None):
        q = np.array(pts, float) * k; m = np.zeros_like(I, np.uint8); n = len(q)
        for i in range(n - 1): z = np.sin(np.pi * (i + .5) / n) ** .5 if taper else 1; cv2.line(m, tuple(np.int32(q[i] * 16)), tuple(np.int32(q[i + 1] * 16)), 255, max(1, int(round(w * k * z))), cv2.LINE_AA, 4)
        m = m.astype(np.float32) / 255
        if mask is not None: m *= mask
        I[:] = I * (1 - m) + v * m
    part = lambda *n: up(cv2.GaussianBlur(np.isin(lab, [ID[x] for x in n]).astype(np.float32), (0, 0), .8))
    if photo is not None:       # the soft shading of the real tattoo, evened out
        g = cv2.GaussianBlur(photo.max(2).astype(np.float32), (0, 0), 7); s = np.clip(g / np.maximum(cv2.GaussianBlur(g, (0, 0), 90), 20), .7, 1.1); I *= up(np.clip(.62 + .4 * s, 0, 1))
    tone = {'ground': .30, 'liner': .05, 'bark': .30, 'leaf': .52, 'lip': .62, 'lip2': .72, 'collar': .34, 'robe': .66, 'moss': .7, 'gate': .74, 'blush': .9, 'iris': .3, 'maple': .86, 'mist': .8, 'lining': .78}
    for p in PARTS:
        if p[1] in tone: m = part(p[0]); I[:] = I * (1 - m) + np.minimum(I, 1) * tone[p[1]] * m
    for n in FLOW:
        m = part(n); I[:] = I * (1 - m) + .16 * m
        for j, q in enumerate(strands(n)): line(q, 2.2 + 1.8 * (j % 3 == 1), .46 + .12 * (j % 2), True, m)
    # drawn details
    for a, b in (((60, 236), (262, 266)), ((62, 238), (206, 308)), ((58, 240), (100, 378)), ((54, 238), (30, 392)), ((60, 232), (170, 200))): line(curve((a, ((a[0] + b[0]) / 2 + 6, (a[1] + b[1]) / 2 + 5), b), False), 4, .3, True, part('MAPLE'))
    q = part('COMB')
    for x in range(20, 480, 30): line([(x, 330), (x - 6, 480)], 2.4, .45, False, q)
    m = part('GATE'); c = np.array([770., 330.])
    for t in np.linspace(-2.7, .1, 15): line([c + np.array([np.cos(t) * 130, np.sin(t) * 240]), c + np.array([np.cos(t) * 330, np.sin(t) * 420])], 3, .3, False, m)
    for s in (((640, 130), (660, 100), (700, 96), (740, 120), (790, 110)), ((660, 100), (672, 66), (668, 46)), ((740, 120), (760, 90), (800, 84))): line(curve(s, False), 8, .3, True, part('SKY'))
    for x, y in ((520, 60), (480, 110), (570, 116), (530, 150), (590, 40)): line(curve(((x - 28, y), (x, y - 12), (x + 30, y + 2)), False), 3, .4, True, part('PATH'))
    line(curve(((168, 1030), (190, 1046), (212, 1050), (238, 1036), (258, 1034)), False), 5, .16); line(curve(((214, 1036), (236, 1024), (258, 1034)), False), 8, .2); line(curve(((262, 1000), (274, 1020), (262, 1040)), False), 3.4, .4); line(curve(((258, 940), (246, 968), (250, 996)), False), 2.6, .62)
    line(curve(((206, 1134), (232, 1130), (268, 1122), (320, 1119), (352, 1105)), False), 4, .06); line(curve(((250, 1178), (276, 1180), (300, 1172)), False), 3, .6); line(curve(((640, 976), (660, 988), (650, 1002)), False), 3, .45)
    line(curve(((628, 1040), (608, 1110), (560, 1180), (490, 1228), (410, 1250)), False), 5, .3); line(curve(((560, 1240), (640, 1330), (700, 1390)), False), 3, .66); line(curve(((292, 862), (340, 846), (420, 840)), False), 3, .25)
    line(curve(((2, 1262), (130, 1276), (270, 1294), (360, 1322), (440, 1376), (470, 1398)), False), 5, .9, False, part('COLL'))
    for n, x, y, r, a, _ in FLOWERS + [('CRE1', 232, 1356, 38, .3, 0), ('CRE2', 84, 1346, 40, .9, 0), ('ORN', 642, 674, 52, .3, 0), ('KAN', 770, 700, 66, -.2, 0)]:
        m = part(n)
        for i in range(5):
            t = a + (i + .5) / 5 * 2 * np.pi
            for d in (-.22, 0, .22): line([(x + r * .16 * np.cos(t + d), y + r * .16 * np.sin(t + d)), (x + r * (.5 - abs(d) * .6) * np.cos(t + d), y + r * (.5 - abs(d) * .6) * np.sin(t + d))], 2.2, .35, False, m)
            u = a + i / 5 * 2 * np.pi; line([(x + r * .1 * np.cos(u), y + r * .1 * np.sin(u)), (x + r * .44 * np.cos(u), y + r * .44 * np.sin(u))], 2.4, .2, False, m)
    # one line round every part
    L2 = cv2.resize(lab, (W * k, H * k), interpolation=cv2.INTER_NEAREST); e = np.zeros_like(L2); e[:, 1:] |= (L2[:, 1:] != L2[:, :-1]).astype(np.uint8); e[1:] |= (L2[1:] != L2[:-1]).astype(np.uint8)
    soft = np.isin(L2, [ID['CHEEK'], ID['SHD1'], ID['SHD2']]).astype(np.uint8); e[(cv2.dilate(soft, np.ones((5, 5))) > 0) & (cv2.dilate(np.isin(L2, [ID['EYE1'], ID['EYE2']]).astype(np.uint8), np.ones((5, 5))) == 0)] = 0
    e = cv2.GaussianBlur(cv2.dilate(e, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))).astype(np.float32), (0, 0), 1.6); e[-6:] = 0; e[:6] = 0; e[:, :6] = 0; e[:, -6:] = 0; I[:] = I * (1 - e) + .04 * e
    return cv2.resize(np.clip(I, 0, 1), (W, H), interpolation=cv2.INTER_AREA)

if __name__ == '__main__':
    o = sys.argv[1] + '/geisha'; os.makedirs(o, exist_ok=True); lab = labels(); ph = cv2.imread(sys.argv[2] + '/geisha.png') if len(sys.argv) > 2 else None; I = ink(lab, ph); parts = []
    for i, p in enumerate(PARTS, 1):
        ys, xs = np.where(lab == i); assert len(ys) > 40, p[0]; dark = p[1] in ('ground', 'liner', 'bark', 'hair', 'hair2'); parts.append(dict(id=i, name=p[0], kind=p[1], group=p[2], box=[int(v) for v in (xs.min(), ys.min(), xs.max(), ys.max())], c=[int(xs.mean()), int(ys.mean())], **({'dark': 1} if dark else {})))
    Image.fromarray(lab).save(o + '/parts.png'); Image.fromarray((I * 255).astype(np.uint8)).save(o + '/ink.webp', quality=88); json.dump(dict(w=W, h=H, mm=MM, wrap=WRAP, edges=EDGES, parts=parts), open(o + '/tattoo.json', 'w')); print(len(parts), 'parts')
