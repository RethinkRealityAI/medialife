"""The six tattoos after the hibiscus: photo crop + hand-placed outlines (parts.py) -> art/<id>/.
python3 cut.py CROPS_DIR OUT_DIR id [id...]   CROPS_DIR holds <id>.png, cropped to the arm (never committed).
Each outline is only a hint: a watershed on the ink moves its edge onto the real line."""
import sys, os, json, cv2, numpy as np
from scipy import ndimage as ndi
from skimage.segmentation import watershed
from PIL import Image
from parts import SPEC

THIN = {'line', 'line2', 'line3', 'rune', 'dot'}
HAIRY = {'pine', 'king', 'shield', 'ribs'}
disc = lambda d: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (d, d))

def even_light(a):
    """Brightness divided by the skin's own brightness around it, so shadow on the arm is not read as ink."""
    g = a.max(2); h, w = g.shape; s = cv2.resize(g, (w // 8, h // 8), interpolation=cv2.INTER_AREA).astype(np.float32)
    p = cv2.GaussianBlur(ndi.percentile_filter(s, 85, size=25), (0, 0), 5); skin = cv2.resize(p, (w, h), interpolation=cv2.INTER_CUBIC)
    return np.clip(cv2.GaussianBlur(g, (0, 0), 1) / np.maximum(skin, 20), 0, 1.1)

def shape(s, W, H):
    m = np.zeros((H, W), np.uint8)
    if s[0] == 'p': cv2.fillPoly(m, [np.int32(s[1])], 1)
    if s[0] == 'e': cv2.ellipse(m, (s[1], s[2]), (s[3], s[4]), s[5], 0, 360, 1, -1)
    if s[0] == 'l': cv2.polylines(m, [np.int32(s[2])], False, 1, s[1])
    return m > 0

def cut(a, spec, hairy):
    H, W = a.shape[:2]; parts = spec['parts']
    if hairy:   # bright hairs over dark ink
        gm = a.max(2); op = cv2.morphologyEx(gm, cv2.MORPH_OPEN, disc(9))
        a = cv2.inpaint(a, cv2.dilate(((gm.astype(int) - op > 14) & (op < 150)).astype(np.uint8), np.ones((3, 3), np.uint8)), 3, cv2.INPAINT_TELEA)
    r = even_light(a); hint = np.zeros((H, W), np.uint8); mark = np.zeros((H, W), np.int32)
    for i, p in enumerate(parts, 1): hint[shape(p[3], W, H)] = i
    for i in range(1, len(parts) + 1):
        d = cv2.distanceTransform((hint == i).astype(np.uint8), cv2.DIST_L2, 5); mark[(d >= min(9, d.max() * .55)) & (d > 0)] = i
    mark[cv2.dilate((hint > 0).astype(np.uint8), disc(17)) == 0] = 100
    ws = watershed(1 - np.clip(cv2.GaussianBlur(r.astype(np.float32), (0, 0), 1.2), 0, 1), mark, compactness=.0006); ws[ws == 100] = 0
    exact = [i for i, p in enumerate(parts, 1) if p[1] in THIN or p[3][0] == 'e']
    ws[np.isin(ws, exact)] = 0
    for i in exact: ws[hint == i] = i
    hole = (ws == 0) & (cv2.erode((hint > 0).astype(np.uint8), disc(5)) > 0)
    ii = ndi.distance_transform_edt(ws == 0, return_distances=False, return_indices=True); ws[hole] = ws[ii[0], ii[1]][hole]
    best = cv2.GaussianBlur((ws == 0).astype(np.float32), (0, 0), 1.7); lab = np.zeros((H, W), np.uint8)
    for i in range(1, len(parts) + 1):
        b = cv2.GaussianBlur((ws == i).astype(np.float32), (0, 0), 1.7); u = b > best; best[u] = b[u]; lab[u] = i
    return r.astype(np.float32), lab

if __name__ == '__main__':
    src, out = sys.argv[1:3]
    for n in sys.argv[3:]:
        spec = SPEC[n]; a = cv2.imread(f'{src}/{n}.png'); H, W = a.shape[:2]; r, lab = cut(a, spec, n in HAIRY)
        lo = float(np.clip(np.percentile(r[lab > 0], 3), .15, .5)); sh = np.clip((r - lo) / (.95 - lo), 0, 1)
        near = cv2.GaussianBlur(cv2.dilate((lab > 0).astype(np.uint8), np.ones((9, 9), np.uint8)).astype(np.float32), (0, 0), 2); sh = 1 - (1 - sh) * near
        parts = []
        for i, p in enumerate(spec['parts'], 1):
            ys, xs = np.where(lab == i); m = float(np.median(sh[ys, xs]))
            parts.append(dict(id=i, name=p[0], kind=p[1], group=p[2], box=[int(v) for v in (xs.min(), ys.min(), xs.max(), ys.max())], c=[int(xs.mean()), int(ys.mean())], **({'dark': 1} if m < .5 else {})))
        o = f'{out}/{n}'; os.makedirs(o, exist_ok=True)
        Image.fromarray(lab).save(o + '/parts.png'); Image.fromarray((sh * 255).astype(np.uint8)).save(o + '/ink.webp', quality=86)
        json.dump(dict(w=W, h=H, mm=spec['mm'], **({'wrap': spec['wrap']} if 'wrap' in spec else {}), edges=spec['edges'], parts=parts), open(o + '/tattoo.json', 'w'))
        print(n, W, H, round(lo, 2), 'dark:', [p['name'] for p in parts if 'dark' in p])
