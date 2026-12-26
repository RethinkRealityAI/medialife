# Living Ink

Point a phone at a real tattoo, color it with a finger, then tap **Bring to life**. Nine tattoos in one page; the camera
works out which one it sees, or the person picks one (the grid button). Each has its own three looks and its own animation:

| id | tattoo | what happens |
|---|---|---|
| hibiscus | floral sleeve | mandala spins, flowers and leaves lift, a hummingbird and butterflies visit |
| king | crowned skull | the crown swells out of the arm as a full round gold crown, spins and lands; fire lights the eyes, the jaw laughs, gems and coins circle the arm |
| pine | pineapple skull | the scales pop up in a wave, the leaves grow into a full crown, sunglasses drop on in a splash of juice, fruit slices circle, a hummingbird visits |
| tri | triangle | the lines close round the arm as chrome bands, the drawing becomes nested frames turning round a crystal, light passes through and leaves as ribbons of color |
| sax | saxophone | a real brass sax comes out of the drawing, its keys turn like gears, a stave with notes winds out of the bell round the arm |
| cross | Celtic cross | the runes light one by one, the stone cross lifts out, turns once like a key and locks back, ivy climbs the arm, a raven lands on top |
| shield | shield with four guardians | the shield slams down in a ring of light, rock columns rise, the eagle, bull, dragon and giant each take their turn, the northern lights come out |
| ribs | biomechanical skeleton sleeve | gears lift out and turn, the ribs burst open like two doors on a real hollow in the arm with a beating clockwork heart, two arteries wind round the arm, an eye opens and follows the viewer |
| geisha | geisha portrait sleeve with a garden gate | hair, face and hairpins swell into a porcelain doll, she opens her eyes and looks at the viewer, a paper parasol opens behind the arm, the gate becomes a window on a small garden at sunrise, the cherry branch grows round the arm, paper cranes circle it |

Colors the person already chose are kept, per tattoo. Quality bar (Dapo, 2026-12-24): the hibiscus is the minimum.

- `/labs/living-ink/` camera page (`?t=<id>` starts with one tattoo picked). Computers (and "Color it without the camera") get a
  3D arm instead.
- `/labs/living-ink/target/` nine test pictures with a QR code to `../?picture`, for testing without the arm.

## Files
- `main.js`: page logic, picker, the 3D arm stage and the AR stage. `tattoo.js`: what every tattoo shares (parts, fills, brush, undo,
  lifting pieces, sparks). `scenes/<id>.js`: looks, hints and animation of one tattoo. `tattoos.js`: the list.
- `art/<id>/`: `parts.png` (which part each pixel belongs to), `ink.webp` (linework and shading), `tattoo.json` (part names, arm
  outline), and for all but the hibiscus `model.glb`: the pieces in 3D. `thumbs/`: picker pictures. `targets/`: 72 image targets `<id>-<view>` and `index.json` (which piece of the art each one
  shows, and from what angle).
- 3D pieces: `scripts/build-living-ink/blender/<id>.py` (run with Blender or `pip install bpy`; shared helpers in `ink3d.py`) models each piece
  straight on top of the drawing, in art pixels, and exports `P_<name>` meshes. `solid(name)` in a scene makes one swell out of the drawing, `prop(name)`
  places a loose one, `flame()` is fire. A scene that exports `model = true` leaves a clean bed in the skin under lifted pieces (`bed` sets its color).
  `hole(parts)` opens the skin itself in the shape of those
  parts, so pieces modelled below it are seen in real depth (ribs, geisha). Do not name a piece `P`. Keep a tattoo under about 60k triangles, 75 draw calls and 450 KB
  (the geisha and the pineapple are the heaviest: both about 75k triangles; geisha 93 draw calls and 520 KB, pineapple 50 and 290 KB). `scenes/wrap.js` bends modelled pieces round the arm (ribs, geisha). A drawing can have up to 127 parts.
- `scripts/build-living-ink/clean.py` rounds the part edges and cleans the linework of a tattoo cut from a photo; run it after `cut.py`.
- `scenes/pine.js` edits the shader of `solid()` by its text: if you change that shader, look for `pine: the solid shader changed` in the console.
- While the camera searches, `warm()` builds the other tattoos one by one, so finding one does not stutter.
- `scripts/build-living-ink/geisha.py` draws that tattoo's parts and linework by hand as smooth curves over the photos (they were too soft to cut from); `blender/geisha.py` models from the same curves.
- `scripts/build-living-ink/pine.py` does the same for the pineapple skull (2026-12-26): 19 leaves, 35 scales, 13 teeth a row, traced over one clean picture merged from Dapo's four
  sharper photos (`python3 pine.py OUT CROPS`, reads `CROPS/pine2x.png`, which stays out of the repo). `blender/pine.py` imports the same outlines. The first version was cut from a
  tilted photo, so its proportions were off.
- To add a tattoo: `scripts/build-living-ink/` (outlines in `parts.py`, then `cut.py`, then `targets.py`), a scene, a line in
  `tattoos.js`. The hibiscus was cut by the older crop.py, seg.py, bake.py. No source photo is in the repo, and none may be: they show
  other people and a card with a name.

## Finding the tattoo quickly
- Every tattoo has a front view, a soft far-away view (blurred on purpose: the one that still works in the dark), both sides at 35
  degrees and two close-ups. Triangle, shield, ribs, geisha and pineapple also have targets cut from real photos in dim and colored light; renders alone did
  not find those.
- The engine slows down, and misses hard views, when it holds many targets at once. So it searches in turns (`TURNS`): small groups with
  the best views of each tattoo, twice per lap, and between them the tattoos with all their pictures. Going from eight to nine tattoos with
  one big first group doubled the triangle's search time; this order won it back on most photos (simulator, seconds, before / after: triangle 71 to 122 / 55 to 60,
  saxophone 72 / 27 to 31, skeleton 66 / 35, geisha 30 / 35, king 5 / 14). Once a tattoo is found or picked only its own pictures stay loaded, which takes a few seconds.
- Dark: the Light button turns the phone's torch on where the browser allows it, and after 6 seconds the hint says what to do.
- The camera is asked for a sharper picture than the engine asks for (`?cam=engine` for the old one).

## Tracking
- Open-source 8th Wall engine (image targets) + three.js. **No arm has been measured**, so sizes are assumed; they only affect
  how strong the depth looks.
- The engine treats the tattoo as a flat picture, but an arm is round, so it reads the turn of the arm too small. `TURN` and
  `SINK` in `main.js` correct for that. The small triangle needs no such turn. `?picture` turns the correction off.

## Test hooks
`?test` (exposes `window.__ink`), `?debug`, `?flat`, `?desktop`, `?picture`, `?dpr=`, `?diag`, `?nolog`.

## Tested / not tested
- Phone: Dapo tried the first version (hibiscus) on 2026-12-24. The animation was right; finding the tattoo was sometimes slow, mostly in
  poor light.
- Simulator (headless browser, fake camera): the first eight test pictures, front and side views, darkened and noisy pictures, and
  the real dim photos. Two were not found within 30 slow simulator seconds: the closest, darkest triangle photo and one side view of
  the shield. Layout checked at 320x568, 390x844, landscape phone and desktop.
- Round 3 (rebuilt animations): each found and played on its test picture through the fake camera. In the slow simulator (about 3 frames a second) the
  triangle needs two search rounds, about 40 seconds, when it is not picked first; picked, 4 seconds.
- Round 4 (skeleton sleeve): found and lined up on all five real photos, and on the three tried darkened to 35 to 40 percent. From the gear side it takes the slow simulator about 50
  seconds when it is not picked first; picked, a few seconds. `SURE` in `main.js` makes the pictures cut from that side win over the front view.
- Round 5 (geisha sleeve): found on all four real photos, lined up on them, and found again at half the light with a slight blur, a few seconds each when picked. All other tattoos
  still found. Very dark and badly blurred together is still missed. The scaled creature on her kimono is left out on purpose (Dapo).
- Round 6 (pineapple rebuilt from four sharper photos): picked, found on all four in 1 to 3 seconds and lined up, also at a quarter of the light; not picked, about 20 seconds in the slow
  simulator, the older dim photo included. All other tattoos still found.
- **Not tested:** the eight new tattoos and how smoothly their 3D pieces run, the Light button and the sharper camera on a real phone or a real arm.
