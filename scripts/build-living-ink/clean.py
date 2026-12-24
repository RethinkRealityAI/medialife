"""Tidy the art of a tattoo in place: rounds the ragged edges of its parts and takes hairs, pores and photo noise out of the ink.
python3 clean.py REPO/public/labs/living-ink/art id [id...]      (run once, after cut.py)"""
import sys, json, cv2, numpy as np
from PIL import Image

for n in sys.argv[2:]:
    o = f'{sys.argv[1]}/{n}'; d = json.load(open(o + '/tattoo.json')); L = cv2.imread(o + '/parts.png', 0); H, W = L.shape
    ids = [p['id'] for p in d['parts']]; best = np.zeros((H, W), np.float32); lab = np.zeros((H, W), np.uint8)
    thick = {i: cv2.distanceTransform(np.pad((L == i).astype(np.uint8), 1), cv2.DIST_L2, 5).max() for i in ids}
    # no-part first: it needs a blurred vote of its own, or the outer edges would grow
    for i in [0] + ids:
        s = 6. if i == 0 else float(np.clip(thick[i] * .28, 1.2, 6)); b = cv2.GaussianBlur((L == i).astype(np.float32), (0, 0), s)
        if i and thick[i] < 14: b = np.where(L == i, np.maximum(b, .51), b)          # thin lines and small teeth keep their size
        u = b > best; best[u] = b[u]; lab[u] = i
    for i in ids:                                                                     # drop crumbs that came loose
        k, c, st, _ = cv2.connectedComponentsWithStats((lab == i).astype(np.uint8))
        for j in range(1, k):
            if st[j, 4] < max(60, .04 * st[1:, 4].max()): lab[c == j] = 0
    if d['parts'][0]['name'] == 'GRD':                                                # a full sleeve: crumbs with no part join the dark part next to them
        d['parts'][0]['dark'] = 1; dark = [p['id'] for p in d['parts'] if p['kind'] in ('ground', 'cave')]; hull = cv2.morphologyEx(np.pad((lab > 0).astype(np.uint8), 90), cv2.MORPH_CLOSE, np.ones((61, 61)))[90:-90, 90:-90]
        _, near = cv2.distanceTransformWithLabels((~np.isin(lab, dark)).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.where(np.isin(lab, dark)); own = np.zeros(near.max() + 1, np.uint8); own[near[ys, xs]] = lab[ys, xs]; gap = (lab == 0) & (hull > 0); lab[gap] = own[near][gap]
    ink = cv2.imread(o + '/ink.webp', 0); a = cv2.medianBlur(ink, 5)
    for _ in range(3): a = cv2.bilateralFilter(a, 9, 34, 5)
    a = a.astype(np.float32) / 255; a = np.clip((a - .06) / .84, 0, 1); a = a * a * (3 - 2 * a) * .55 + a * .45
    for p in d['parts']:
        ys, xs = np.where(lab == p['id']); p['box'] = [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]; p['c'] = [int(xs.mean()), int(ys.mean())]
    Image.fromarray(lab).save(o + '/parts.png'); Image.fromarray((a * 255).astype(np.uint8)).save(o + '/ink.webp', quality=88); json.dump(d, open(o + '/tattoo.json', 'w')); print(n, 'ok')
