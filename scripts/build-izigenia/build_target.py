#!/usr/bin/env python3
"""Build an image target for the open-source 8th Wall engine from a picture of the print.

Same output as @8thwall/image-target-cli and the medialife build scripts / Admin > Spray Bobo compiler:
  <name>_luminance.jpg  480x640 greyscale (what the engine extracts features from, on the phone, at run time)
  <name>_thumbnail.jpg  263x350 colour (for guides / instructions)
  <name>.jpg            full colour 3:4 copy (for people, test pictures, stencils)
  <name>.json           the target definition passed to XR8.XrController.configure({ imageTargetData })
and prints a trackability score (same maths as src/components/spray/convert.ts: corners, spread, contrast).

Usage:
  python3 build_target.py SOURCE.png NAME OUT_DIR URL_PREFIX [--fit pad|crop] [--bg #eceef0] [--no-sharpen] [--print-height-mm 300]

  URL_PREFIX is the public folder the files are served from, e.g. /evade/xray-box/targets/
  --print-height-mm: real height of the PRINTED area that SOURCE shows; the script reports the height of the
  whole 3:4 frame (padding included), which is the heightMm the page needs.

Rules learned the hard way:
  * Use a PHOTO of the real merch (flat, even light, sharp) when the print sits on fabric, acrylic or a shiny
    surface: art files often fail on the real thing (cat charm art target was never recognised; the photo
    target of the can charm tracked first time). Keep the clean art for stencils/registration.
  * Frame is always 3:4 portrait (landscape art gets padded). Padding colour = what surrounds the print.
  * Flat colour areas and soft gradients give no corners: score < 30 will not track. Add the surrounding
    print detail or crop tighter.
  * Never run generative image tools on client art to "improve" a target (EVADE rule).
"""
import argparse, json, os, time
from PIL import Image, ImageFilter
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('name'); ap.add_argument('out'); ap.add_argument('url')
ap.add_argument('--fit', choices=['pad', 'crop'], default='pad')
ap.add_argument('--bg', default=None, help='padding colour, default = mean edge colour of the source')
ap.add_argument('--no-sharpen', action='store_true')
ap.add_argument('--print-height-mm', type=float, default=None)
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
url = a.url if a.url.endswith('/') else a.url + '/'

im = Image.open(a.src).convert('RGBA')
sw, sh = im.size
if a.bg is None:
    e = np.asarray(im.convert('RGB').resize((64, 64)))
    edge = np.concatenate([e[0], e[-1], e[:, 0], e[:, -1]])
    bg = tuple(int(v) for v in edge.mean(0))
else:
    h = a.bg.lstrip('#'); bg = tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
# 3:4 frame
if (sw / sh > 0.75) == (a.fit == 'pad'):
    fw, fh = sw, sw / 0.75
else:
    fh, fw = sh, sh * 0.75
H = max(4, min(1600, round(fh / 4) * 4)); W = H // 4 * 3
k = W / fw
canvas = Image.new('RGBA', (W, H), bg + (255,))
scaled = im.resize((max(1, round(sw * k)), max(1, round(sh * k))), Image.LANCZOS)
canvas.alpha_composite(scaled, (round((W - scaled.width) / 2), round((H - scaled.height) / 2)))
colour = canvas.convert('RGB')
lum = colour.resize((480, 640), Image.LANCZOS).convert('L')
if not a.no_sharpen:
    lum = lum.filter(ImageFilter.UnsharpMask(radius=2, percent=90, threshold=2))
lum.save(f'{a.out}/{a.name}_luminance.jpg', quality=95)
colour.resize((263, 350), Image.LANCZOS).save(f'{a.out}/{a.name}_thumbnail.jpg', quality=85)
colour.save(f'{a.out}/{a.name}.jpg', quality=92)
now = int(time.time() * 1000)
json.dump(dict(imagePath=url + f'{a.name}_luminance.jpg', metadata=None, name=a.name, type='PLANAR',
               properties=dict(left=0, top=0, width=W, height=H, isRotated=False, originalWidth=W, originalHeight=H),
               resources=dict(luminanceImage=f'{a.name}_luminance.jpg', thumbnailImage=f'{a.name}_thumbnail.jpg'),
               created=now, updated=now), open(f'{a.out}/{a.name}.json', 'w'), indent=2)

# ---- trackability (port of convert.ts trackability())
g = np.asarray(lum, dtype=np.float32)
s = g.reshape(320, 2, 240, 2).mean((1, 3))
def box(x, r):
    from numpy.lib.stride_tricks import sliding_window_view as sw_
    p = np.pad(x, r, mode='edge'); return sw_(p, (2 * r + 1, 2 * r + 1)).mean((-1, -2))
sm = box(s, 1)
contrast = float(sm.std())
gy, gx = np.gradient(sm)
A, B, C = box(gx * gx, 2), box(gy * gy, 2), box(gx * gy, 2)
tr, det = A + B, A * B - C * C
R = tr / 2 - np.sqrt(np.maximum(0, tr * tr / 4 - det))
pts = []
Hh, Ww = R.shape
for y in range(4, Hh - 4):
    for x in range(4, Ww - 4):
        v = R[y, x]
        if v >= 6 and v >= R[y - 4:y + 5, x - 4:x + 5].max():
            pts.append((x * 2, y * 2))
cells = np.zeros((8, 6), int)
for x, y in pts: cells[min(7, y * 8 // 640), min(5, x * 6 // 480)] += 1
spread = float((cells >= 3).mean())
score = round(100 * (0.45 * min(1, len(pts) / 200) ** .5 + 0.4 * min(1, spread / .55) ** .5 + 0.15 * min(1, contrast / 45)))
label = 'Great' if score >= 80 else 'Good' if score >= 62 else 'Weak' if score >= 30 else 'Poor'
print(f'{a.name}: {W}x{H} frame, {len(pts)} corners, spread {spread:.2f}, contrast {contrast:.0f} -> trackability {score} ({label})')
if a.print_height_mm:
    frame_mm = a.print_height_mm * fh / sh   # the 3:4 frame's height in source px, over the source's height
    print(f'heightMm for the page (whole 3:4 frame): {frame_mm:.1f}')
