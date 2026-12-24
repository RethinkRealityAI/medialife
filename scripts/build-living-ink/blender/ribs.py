"""The skeleton sleeve in 3D: a rib cage whose halves open like doors at the breastbone, the cavity behind it, a clockwork heart, gears, bones and
sinew.   python3 ribs.py   writes art/ribs/model.glb"""
from ink3d import *

reset(); A = Art('ribs'); H, W = A.lab.shape; YY, XX = np.mgrid[0:H, 0:W].astype(np.float32); rng = np.random.RandomState(4)
soft = cv2.GaussianBlur(A.ink, (0, 0), 5)

def each(o, f):
    """move every vertex: f(array n x 3) -> array"""
    bpy.context.view_layer.update(); o.data.transform(o.matrix_world); o.matrix_world = Matrix(); n = len(o.data.vertices); v = np.empty(n * 3, np.float32); o.data.vertices.foreach_get('co', v); o.data.vertices.foreach_set('co', f(v.reshape(-1, 3).astype(np.float64)).astype(np.float32).ravel()); o.data.update(); return o
def ball_(x, y, z, r, flat=1.0, seg=14):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=(x, -y, z)); o = bpy.context.object; o.scale.z = flat; return o
def torus(x, y, z, R, r, rot=(0, 0, 0), seg=28, ring=8):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=seg, minor_segments=ring, location=(x, y, z), rotation=rot); return bpy.context.object

# ---- the rib cage. The breastbone runs down a slight diagonal; every rib is cut there into a left and a right half.
MIDY, MIDX = [500, 640, 780, 930, 1040, 1120, 1200, 1300], [752, 745, 736, 728, 712, 695, 668, 640]
mid = lambda y: np.interp(y, MIDY, MIDX)
LEFT = {1: 566, 2: 546, 3: 516, 4: 470, 5: 412, 6: 476, 7: 456, 8: 470}
def arch(v, lo, hi, up=44):
    t = np.clip((v[:, 0] - lo) / (hi - lo), 0, 1); v[:, 2] += up * np.sin(np.pi * t) ** .8; return v
for i in range(1, 9):
    m = A.mask(f'R{i}'); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))); seam = mid(YY); xs = np.where(m > 0)[1]; lo, hi = xs.min(), xs.max(); cy = float(np.mean(np.where((m > 0) & (abs(XX - seam) < 30))[0]))
    d = dist(m); ridge = 9 * np.clip(d / 18, 0, 1)
    for side, k in (('L', (XX < seam - 3)), ('R', (XX > seam + 3))):
        q = (m * k).astype(np.uint8); o = each(puff(f'rib{side}{i}', q, radius=19, height=27, back=.55, top=ridge, step=4.2), lambda v: arch(v, lo, hi)); use(smooth(o, 3), f'R{side}{i}', '@.gloss', 600)
    x = float(mid(cy)); top = 44 * np.sin(np.pi * (x - lo) / (hi - lo)) ** .8
    c = torus(x - 7, -cy, top + 12, 21, 6.5, (0, math.pi / 2, 0), 16, 6); c.scale = (1, 1, .95); use(c, f'RR{i}', '$brass.chrome', 220); use(ball_(x + 22, cy, top + 33, 7, .8, 10), f'RR{i}', '$brass.chrome')
    if i < 8:      # the piece of breastbone under it, carved like a small vertebra
        v = A.mask(f'V{i}'); vy, vx = np.where(v > 0); w = vx.max() - vx.min(); vd = dist(v); T = -9 * np.exp(-((XX - vx.mean()) / (w * .16)) ** 2) + 7 * np.exp(-((XX - vx.mean()) / (w * .32)) ** 4) * np.clip(vd / 10, 0, 1)
        o = each(puff(f'v{i}', v, radius=12, height=20, back=.6, top=T, step=4), lambda q, s=top: q + [0, 0, s * .82]); use(smooth(o, 2), f'RR{i}', '@.gloss', 420)

# ---- the way in: the outline of the opening, a brass lip round it, and the hollow behind
names = ['CAVE', 'PLATE', 'BOLT'] + [f'R{i}' for i in range(1, 9)] + [f'V{i}' for i in range(8)]
hole = A.mask(*names, close=8); big = cv2.GaussianBlur(np.pad(hole, 60).astype(np.float32), (0, 0), 12)[60:-60, 60:-60] > .5; D = dist(big, 4)
line = max(outline(big, .5), key=len); L = np.array(line); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.vstack([L, L[:1]]), axis=0).T))]); n = int(s[-1] / 22); t = np.linspace(0, s[-1], n, endpoint=False); LL = np.vstack([L, L[:1]]); pts = np.stack([np.interp(t, s, LL[:, 0]), np.interp(t, s, LL[:, 1])], 1)
for _ in range(3): pts = .5 * pts + .25 * (np.roll(pts, 1, 0) + np.roll(pts, -1, 0))
use(tube('lip', [(x, y, 5) for x, y in pts], 11, 8, True), 'RIM', '$brass.chrome', 1900)
for x, y in pts[::6]: use(ball_(x, -y, 15, 7, .7, 8), 'RIM', '$steel.chrome')
step = 20; gx, gy = np.arange(0, W + step, step), np.arange(0, H + step, step); idx, V, F = {}, [], []
Dp = cv2.copyMakeBorder(D, 0, 40, 0, 40, cv2.BORDER_REPLICATE)
def deep(x, y): q = np.clip(Dp[int(y), int(x)] / 175, 0, 1); return -150 * math.sqrt(max(0, 1 - (1 - q) ** 2))
for j, y in enumerate(gy):
    for i, x in enumerate(gx):
        if Dp[int(y), int(x)] > -16: idx[i, j] = len(V); V.append((x, -y, deep(x, y) + 2))
for j in range(len(gy) - 1):
    for i in range(len(gx) - 1):
        q = [idx.get(k) for k in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]
        if None not in q: F.append(q)
use(smooth(mesh('bowl', V, F), 2), 'BOWL', '$cave.plain')
sx = lambda y: 762 - (y - 480) * .07
for k in range(11):       # the backbone, seen from inside
    y = 480 + k * 78; b = ball_(sx(y), y, -128, 31, .8, 12); b.scale.y = .72; use(b, 'BACK', '$inner.shiny', 90); use(ball_(sx(y + 39), y + 39, -134, 19, 1, 8), 'BACK', '$inner.shiny', 60)
for k in range(8):        # and the far ribs, hugging the wall
    y = 505 + k * 98
    for g in (-1, 1):
        p = []
        for t in np.linspace(.08, 1, 9):
            x, yy = sx(y) + g * t * 235, y + 34 * t * t
            if 0 < x < W and yy < H and Dp[int(yy), int(x)] > 14: p.append((x, -yy, deep(x, yy) + 15))
        if len(p) > 3: use(tube('far', p, 12, 8, radii=list(np.linspace(1.15, .7, len(p)))), 'BACK', '$inner.shiny', 110)

# ---- the collar plate, bolted on
P_ = cv2.GaussianBlur(A.mask('PLATE', 'BOLT', close=12).astype(np.float32), (0, 0), 9) > .5
def even(poly, step=17, pull=2):
    q = np.array(poly + poly[:1]); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))]); t = np.linspace(0, s[-1], int(s[-1] / step), endpoint=False); q = np.stack([np.interp(t, s, q[:, 0]), np.interp(t, s, q[:, 1])], 1)
    for _ in range(pull): q = .5 * q + .25 * (np.roll(q, 1, 0) + np.roll(q, -1, 0))
    return [tuple(v) for v in q]
for shrink, thick, bev in ((0, 26, 7), (19, 40, 6)): use(slab('plate', even(outline((dist(P_) > shrink).astype(np.uint8), .5)[0]), thick, bev, 2), 'PLATE', 'PLATE.chrome', None, 35)
bx, by = A.c('BOLT')
for x, y, r in ((bx, by, 17), (604, 520, 13), (700, 508, 11), (860, 526, 11)):
    use(torus(x, -y, 42, r, 4.5, seg=14, ring=6), 'PLATE', '$brass.chrome'); use(ball_(x, y, 42, r * .8, .55, 10), 'PLATE', '$brass.chrome')

# ---- everything organic: rounded, with the fibres of the drawing pressed in
def flesh(piece, part, radius, height, tris, fibre=14, finish='@', step=6, z=0, bulge=0):
    m = A.mask(part); k = cv2.connectedComponentsWithStats(m)[2]; d = dist(m); T = fibre * (soft - .75) * np.clip(d / 12, 0, 1) + bulge * np.clip(d / max(d.max(), 1), 0, 1) ** .8
    use(smooth(puff(part, m, radius=radius, height=height, back=.2, top=T, step=step, z=z), 3), piece, finish, tris)
sm = A.mask('SPN'); sd = dist(sm); sy, sx_ = np.where(sm > 0); cxr = np.interp(YY, [270, 480], [850, 905]); u = (XX - cxr) / 130          # the neck: four vertebrae stacked, each with a spine and two wings
row = np.abs(np.sin(np.pi * (YY - 262 - 16 * u * u) / 54)); T = np.clip(sd / 14, 0, 1) * (30 * np.sqrt(row) - 14 + 34 * np.exp(-(u / .2) ** 2) * row + 16 * np.exp(-((abs(u) - .62) / .16) ** 2) * row)
use(smooth(puff('neck', sm, radius=20, height=24, back=.2, top=T, step=5), 1), 'TOP', '@.gloss', 1900); flesh('TOP', 'MUSL', 34, 28, 700, 26); flesh('TOP', 'TOPM', 34, 26, 700, 30); flesh('TOP', 'ARCH', 26, 24, 600, 16)
flesh('SIN', 'SA', 26, 44, 1600, 16, '@.gloss'); flesh('SIN', 'SB', 24, 38, 1300, 16, '@.gloss'); flesh('SIN', 'SC', 28, 30, 800, 18, '@.gloss'); flesh('SIN', 'BR', 34, 32, 700, 14, '@.gloss'); flesh('SIN', 'BS', 22, 30, 600, 14, '@.gloss')
flesh('BIG', 'BIGA', 40, 46, 1600, 16, '@.gloss', bulge=22); flesh('BIG', 'BIGB', 34, 46, 1000, 16, '@.gloss', bulge=10); flesh('BIG', 'CLAW', 34, 50, 700, 14, '@.gloss', bulge=16); flesh('BIG', 'LOWB', 34, 34, 700, 12, '@.gloss'); flesh('BIG', 'LOWC', 30, 26, 600, 14)
flesh('MUS', 'ST1', 20, 22, 350, 16); flesh('MUS', 'ST2', 14, 18, 300, 14); flesh('MUS', 'ST3', 34, 30, 900, 26); flesh('MUS', 'ST4', 16, 20, 300, 14); flesh('MUS', 'MUSM', 40, 26, 700, 26); flesh('MUS', 'TN1', 18, 24, 350, 12); flesh('MUS', 'TN2', 18, 24, 300, 12)
flesh('FAR', 'MUSR', 46, 30, 700, 26); flesh('FAR', 'MUSR2', 36, 24, 700, 22); flesh('FAR', 'TEND', 18, 20, 300, 14); flesh('FAR', 'FAN', 30, 30, 1000, 34, '@.gloss'); flesh('FAR', 'HORN', 20, 30, 500, 10, '@.gloss')

# ---- gears, flat and exact: teeth, a rim, curved spokes, a hub. Built round (0, 0), so they can spin.
def gear(piece, R, teeth, spokes, thick, mat, hub, tooth=.13, bore=.2, inner=.74):
    out = []
    for i in range(teeth):
        for f, r in ((-.30, 1 - tooth), (-.17, 1), (.17, 1), (.30, 1 - tooth)): a = (i + f) / teeth * 2 * math.pi; out.append((R * r * math.cos(a), R * r * math.sin(a)))
    holes = []
    for i in range(spokes):
        a0, a1 = [(i + f) / spokes * 2 * math.pi for f in (.14, .86)]; ri, ro = R * (bore + .15), R * inner; g = .16
        holes.append([(ro * math.cos(a), ro * math.sin(a)) for a in np.linspace(a0, a1, 6)] + [(ri * math.cos(a + g), ri * math.sin(a + g)) for a in np.linspace(a1 - .1, a0 + .1, 4)])
    use(slab(piece, out, thick, 2.6, 1, 0, holes), piece, mat, None, 35)
    use(torus(0, 0, thick, R * (inner + .055), R * .028, seg=32, ring=4), piece, mat); use(torus(0, 0, thick, R * (bore + .07), R * .05, seg=18, ring=6), piece, hub); use(ball_(0, 0, thick, R * bore * .9,   .7, 10), piece, hub)
    for i in range(spokes): a = (i + .0) / spokes * 2 * math.pi; use(ball_(R * (inner + .055) * math.cos(a), R * (inner + .055) * math.sin(a), thick + 3, R * .045, .8, 6), piece, hub)
gear('GEARA', 141, 26, 9, 15, 'GEAR.chrome', 'HUB.chrome'); gear('GEARB', 96, 18, 6, 12, 'GEAR2.chrome', '$steel.chrome'); gear('GEARC', 62, 13, 5, 11, 'GEAR3.chrome', '$brass.chrome'); gear('PIN', 34, 10, 3, 10, '$steel.chrome', '$brass.chrome', .22, .24, .66)

# ---- the heart: muscle, the great vessels in brass, a round window with a movement behind it. About 300 px tall, round the origin.
def heart(X, Y, Z):
    b = ball(X, Y, Z, (18, -28, 0), (92, 118, 78)); b = smin(b, ball(X, Y, Z, (44, -92, -4), (56, 74, 52)), 40); b = smin(b, ball(X, Y, Z, (-48, 6, 6), (66, 86, 60)), 30); b = smin(b, ball(X, Y, Z, (-62, 72, -4), (42, 40, 40)), 16); b = smin(b, ball(X, Y, Z, (62, 66, -8), (44, 38, 40)), 16)
    return b - 7 * np.exp(-((X * .86 + Y * .42 + 16) / 9.) ** 2) * (Z > 0) - 26 * np.exp(-(((X - 24) ** 2 + (Y + 26) ** 2) / 40 ** 2) ** 3) * (Z > 20)
use(smooth(field('heart', heart, (-125, -185, -95), (125, 125, 95), 6), 4), 'HEART', '$heart.shiny', 2600)
def vessel(p, r, mat='$brass.chrome', tris=420, cap=True):
    use(tube('ves', p, r, 12), 'HEART', mat, tris)
    if cap: q, w = Vector(p[-1]), Vector(p[-1]) - Vector(p[-2]); o = torus(0, 0, 0, r * 1.02, r * .26, seg=18, ring=7); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = w.to_track_quat('Z', 'Y'); o.location = q; use(o, 'HEART', '$steel.chrome')
vessel([(-8, 62, -4), (-14, 118, 6), (22, 160, 6), (66, 142, -6), (78, 96, -22)], 23, tris=700); vessel([(22, 60, 20), (18, 104, 34), (-22, 134, 32), (-66, 138, 12)], 17); vessel([(-74, 84, -8), (-82, 128, -10), (-84, 164, -14)], 15); vessel([(8, 156, 6), (4, 184, 8)], 10, tris=200); vessel([(34, 158, 4), (40, 188, 4)], 10, tris=200)
def on(x, y):      # height of the heart's front at x, y
    z = np.arange(95, -90, -1.5, np.float32); f = heart(np.full_like(z, x), np.full_like(z, y), z); k = np.argmax(f > 0); return float(z[k])
for path in ([(-34, 60), (-30, 30), (-44, -4), (-52, -40), (-34, -84)], [(-44, -4), (-74, -20), (-88, -44)], [(-14, 52), (30, 40), (72, 22), (92, -20), (84, -62)], [(72, 22), (96, 24), (104, 4)], [(84, -62), (62, -104), (58, -140)], [(-34, -84), (-6, -112), (10, -146)]):
    use(tube('art', [(x, y, on(x, y) + 1) for x, y in path], 5.2, 8, radii=list(np.linspace(1.2, .5, len(path)))), 'HEART', '$vein.glow', 120)
z = on(24, 16) - 4
use(torus(24, -26, z, 47, 7.5, seg=36, ring=8), 'HEART', '$brass.chrome'); o = ball_(24, 26, z - 24, 44, .42, 14); use(o, 'HEART', '$glow.glow')
for i in range(8): a = i / 8 * 2 * math.pi; use(ball_(24 + 47 * math.cos(a), 26 - 47 * math.sin(a), z + 7, 4.6, .8, 6), 'HEART', '$steel.chrome')
band = [(x, y, on(x, y) + 2) for x, y in ((-112, -34), (-86, -28), (-52, -12))]; use(tube('band', band, 6, 8), 'HEART', '$brass.chrome', 120)
print('window height', round(z, 1), 'opening', pts.min(0), pts.max(0))

# ---- a brass coupling for the arteries that run round the arm
use(torus(0, 0, 0, 20, 7, seg=16, ring=6), 'CUFF', '$brass.chrome')
export('ribs')
