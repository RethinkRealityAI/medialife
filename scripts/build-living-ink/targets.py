"""Image targets for every tattoo.   python3 targets.py CROPS_DIR REPO/public/labs/living-ink [id...]
Each tattoo gets the same six pictures, all rendered from its crop wrapped on a round arm (the page uses the same arm):
  front  the drawing, close          wide   the whole arm from further away, softened: this is the one that works in poor light
  left / right  seen 35 degrees from the side          top / low  the two halves, for when the phone is very close
Tattoos with more photos get extra pictures from them, other angle and other light: CROPS_DIR/<id>@<name>.png, already warped onto the
arm as seen from `yaw`, with <id>@<name>.json {yaw, x0, boxes: {view: [x0, y0, x1, y1]}, soft: [views to leave unsharpened, for dim and blurry pictures]}
(photos beat renders in the tests).
Writes targets/<id>-<view>.json + .jpg and targets/index.json (where each picture sits on the arm, in art pixels)."""
import sys, os, json, glob, cv2, numpy as np

DEPTH, Z0 = .62, .8
YAW = 35
VIEWS = ['front', 'wide', 'left', 'right', 'top', 'low']
TW, TH = 480, 640

def rows(d, H):
    e = np.array(d['edges'], float); y = np.arange(H)
    if 'wrap' in d: return np.full(H, d['w'] / 2), np.interp(y, e[:, 0], e[:, 1])
    l, r = np.interp(y, e[:, 0], e[:, 1]), np.interp(y, e[:, 0], e[:, 2]); return (l + r) / 2, (r - l) / 2 + 8

def render(art, d, yaw, skin):
    """the arm seen straight on from `yaw` degrees to its side. Returns the picture and the art x of its left edge."""
    H, W = art.shape[:2]; c, a = rows(d, H); pad = 900; out = np.empty((H, W + 2 * pad, 3), np.uint8); out[:] = skin; t = np.radians(yaw)
    lim = min(d.get('wrap', np.pi / 2 * .97), np.pi); f = np.linspace(-lim, lim, 721); ax = np.arange(-pad, W + pad, dtype=np.float32)
    mx = np.full((H, W + 2 * pad), -1, np.float32); al = np.zeros((H, W + 2 * pad), np.float32)
    for y in range(H):
        x, z = c[y] - W / 2 + a[y] * np.sin(f), a[y] * DEPTH * (np.cos(f) - Z0); nx, nz = np.sin(f), np.cos(f) / DEPTH
        sx = x * np.cos(t) + z * np.sin(t); seen = (nz * np.cos(t) - nx * np.sin(t)) > .02
        if not seen.any(): continue
        s = sx[seen] + W / 2; u = (f[seen] / (2 * d['wrap']) + .5) * W if 'wrap' in d else c[y] + a[y] * np.sin(f[seen])
        o = np.argsort(s); mx[y] = np.interp(ax, s[o], u[o], left=-1e4, right=-1e4)
        m = (mx[y] > 3) & (mx[y] < W - 4); al[y] = m
    img = cv2.remap(art, mx, np.repeat(np.arange(H, dtype=np.float32)[:, None], mx.shape[1], 1), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    al = cv2.GaussianBlur(cv2.erode(al, np.ones((9, 9))), (0, 0), 7)[..., None]; return (img * al + out * (1 - al)).astype(np.uint8), -pad

def crop(img, x0, box, skin):
    """box in art pixels; may hang over the picture"""
    X0, Y0, X1, Y1 = box; M = np.float32([[TW / (X1 - X0), 0, -(X0 - x0) * TW / (X1 - X0)], [0, TH / (Y1 - Y0), -Y0 * TH / (Y1 - Y0)]])
    k = (X1 - X0) / TW; src = cv2.GaussianBlur(img, (0, 0), k * .45) if k > 1.2 else img
    return cv2.warpAffine(src, M, (TW, TH), flags=cv2.INTER_LINEAR, borderValue=[int(v) for v in skin])

def lum(c, soft):
    g = cv2.cvtColor(c, cv2.COLOR_BGR2GRAY).astype(np.float32); g = cv2.GaussianBlur(g, (0, 0), TW / 250) if soft else g + .9 * (g - cv2.GaussianBlur(g, (0, 0), 2)); return np.clip(g, 0, 255).astype(np.uint8)

def save(T, n, v, g):
    name = f'{n}-{v}'; cv2.imwrite(f'{T}/{name}.jpg', g, [1, 88])
    json.dump(dict(imagePath=f'/labs/living-ink/targets/{name}.jpg', metadata=None, name=name, type='PLANAR', properties=dict(left=0, top=0, width=TW, height=TH, isRotated=False, originalWidth=TW, originalHeight=TH),
        resources=dict(luminanceImage=name + '.jpg', thumbnailImage=name + '.jpg'), created=0, updated=0), open(f'{T}/{name}.json', 'w'))

if __name__ == '__main__':
    crops, page = sys.argv[1:3]; ids = sys.argv[3:] or ['hibiscus', 'king', 'pine', 'tri', 'sax', 'cross', 'shield', 'ribs', 'geisha']; T = page + '/targets'; os.makedirs(T, exist_ok=True)
    f = T + '/index.json'; index = json.load(open(f)) if os.path.exists(f) else {}
    for n in ids:
        d = json.load(open(f'{page}/art/{n}/tattoo.json')); art = cv2.imread(f'{crops}/{n}.png'); H, W = art.shape[:2]; index[n] = {}
        skin = np.median(art[H // 3:2 * H // 3, W // 4:3 * W // 4].reshape(-1, 3), 0) if n in ('tri', 'cross', 'hibiscus', 'shield') else np.percentile(art.reshape(-1, 3), 60, 0)
        core = [p for p in d['parts'] if p['kind'] not in ('drop', 'fire', 'dark') and p['name'] not in ('L1',)]
        y0, y1 = min(p['box'][1] for p in core), max(p['box'][3] for p in core)
        views = {q: render(art, d, q, skin) for q in (0, -YAW, YAW)}
        for v in VIEWS if n != 'tri' else ['front', 'wide', 'low']:
            yaw = {'left': -YAW, 'right': YAW}.get(v, 0); img, ox = views[yaw]; c, a = rows(d, H); cy = (y0 + y1) / 2; aw = float(a[int(cy)])
            t = np.radians(yaw); fs = []
            for p in core:
                for x in (p['box'][0], p['box'][2]):
                    if 'wrap' in d: g = (x / W - .5) * 2 * d['wrap']; px, pz = aw * np.sin(g), aw * DEPTH * (np.cos(g) - Z0); ok = np.cos(g) / DEPTH * np.cos(t) - np.sin(g) * np.sin(t) > .15
                    else: q = np.clip((x - c[int(cy)]) / aw, -.98, .98); px, pz = x - W / 2, aw * DEPTH * (np.sqrt(1 - q * q) - Z0); ok = True
                    if ok: fs.append(px * np.cos(t) + pz * np.sin(t) + W / 2)
            x0, x1 = min(fs), max(fs); cx = (x0 + x1) / 2; w, h = x1 - x0, y1 - y0
            if v == 'wide': w, cx, h = aw * 4.4, W / 2 if 'wrap' in d else float(c[int(cy)]), 0; hh = w * 4 / 3
            elif v in ('top', 'low'): k = .6 if h > w else .72; cy = y0 + h * k / 2 if v == 'top' else y1 - h * k / 2; hh = max(h * k * 1.04, w * .8 * 4 / 3)
            else: hh = max(h * 1.1, w * 1.1 * 4 / 3)
            if n == 'tri': hh = {'front': 620, 'top': 440, 'low': 860}.get(v, hh)      # a small drawing: three distances instead of two halves
            if n == 'tri' and v != 'wide': cy = (y0 + y1) / 2; cx = W / 2 + (547 - W / 2) * np.cos(t)
            ww = hh * .75; box = [round(cx - ww / 2), round(cy - hh / 2), round(cx + ww / 2), round(cy + hh / 2)]
            save(T, n, v, lum(crop(img, ox, box, skin), v == 'wide'))
            index[n][v] = dict(box=box, yaw=yaw)
        for q in sorted(glob.glob(f'{crops}/{n}@*.json')):
            e = json.load(open(q)); img = cv2.imread(q[:-4] + 'png')
            for v, box in e['boxes'].items(): save(T, n, v, lum(crop(img, e['x0'], box, skin), v in e.get('soft', []))); index[n][v] = dict(box=box, yaw=e['yaw'])
        # test picture: the front of the arm in colour, no background
        w = float(rows(d, H)[1].max()) * 2 * 1.12; h = max(H, w * 4 / 3) if n != 'tri' else 1000; s = 1200 / h; img, ox = views[0]; cx = W / 2 if 'wrap' in d else float(np.mean(rows(d, H)[0])); M = np.float32([[s, 0, -(cx - w / 2 - ox) * s], [0, s, (1200 - H * s) / 2]])
        cv2.imwrite(f'{page}/target/{n}.jpg', cv2.warpAffine(img, M, (round(w * s), 1200), flags=cv2.INTER_AREA, borderValue=[int(v) for v in skin]), [1, 84])
    json.dump(index, open(f, 'w'), separators=(',', ':'))
