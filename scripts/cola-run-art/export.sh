#!/usr/bin/env bash
# Turns the renders from render.py into the web images Cola Run uses.
#   scripts/cola-run-art/export.sh <folder with splash|intro|timeout|win|lounge.png>
# Needs Python with Pillow. Run from the repo root.
set -euo pipefail
python3 - "$1" <<'PY'
import sys
from pathlib import Path
from PIL import Image

src = Path(sys.argv[1])
out = Path("public/evade/cola-run/assets")
out.mkdir(parents=True, exist_ok=True)


def save(im, name, q=84):
    im.save(out / name, "WEBP", quality=q, method=6)
    print(name, im.size, (out / name).stat().st_size // 1024, "KB")


def load(name):
    return Image.open(src / f"{name}.png").convert("RGB")


def square(im, cx, cy, side, px=320):
    """A square crop centred on (cx, cy), all as shares of the picture's size."""
    w, h = im.size
    s = side * h
    x, y = cx * w - s / 2, cy * h - s / 2
    return im.crop((int(x), int(y), int(x + s), int(y + s))).resize((px, px), Image.LANCZOS)


save(load("splash"), "splash.webp", 86)
save(load("splash").resize((540, 1080), Image.LANCZOS), "splash-sm.webp")
save(load("intro"), "splash-wide.webp", 86)
for n in ("intro", "timeout", "win"):
    save(load(n).resize((960, 540), Image.LANCZOS), f"{n}.webp")
save(square(load("intro"), 0.655, 0.60, 0.62), "mode-run.webp")
save(square(load("lounge"), 0.45, 0.56, 0.66), "mode-lounge.webp")
# The real hideout (screenshot already on the site) and EVADE's own drawing of the can.
save(square(Image.open("public/evade/hideout/room.webp").convert("RGB"), 0.52, 0.62, 0.6), "mode-room.webp")
can = Image.open("public/evade/creators/assets/img/eclipse-can.webp").convert("RGBA")
can.thumbnail((160, 160), Image.LANCZOS)
save(can, "can.webp", 88)
PY
