# Living Ink

Point a phone at a real tattoo, color it with a finger, then tap **Bring to life**. Seven tattoos in one page; the camera
works out which one it sees, or the person picks one (the grid button). Each has its own three looks and its own animation:

| id | tattoo | what happens |
|---|---|---|
| hibiscus | floral sleeve | mandala spins, flowers and leaves lift, a hummingbird and butterflies visit |
| king | crowned skull | the crown floats up set with real gems, fire lights the eyes, the jaw laughs, a ring of gems circles the arm |
| pine | pineapple skull | leaves fan out, the scales pop up in 3D, the jaw chatters, sunglasses drop on, a hummingbird visits |
| tri | triangle | the lines light up and close round the arm, the chevrons rise into floating storeys, a pyramid turns above them |
| sax | saxophone | the sax swings off the arm, its keys turn like gears, notes spiral out of the bell and the skull nods along |
| cross | Celtic cross | it rises off the arm, its ring closes behind it and turns while the runes light one by one, the boss becomes a gem |
| shield | shield with four guardians | the shield steps forward, the wings beat, the dragon breathes fire, the bull snorts, the northern lights come out |

Colors the person already chose are kept, per tattoo.

- `/labs/living-ink/` camera page (`?t=<id>` starts with one tattoo picked). Computers (and "Color it without the camera") get a
  3D arm instead.
- `/labs/living-ink/target/` seven test pictures with a QR code to `../?picture`, for testing without the arm.

## Files
- `main.js`: page logic, picker, the 3D arm stage and the AR stage. `tattoo.js`: what every tattoo shares (parts, fills, brush, undo,
  lifting pieces, sparks). `scenes/<id>.js`: looks, hints and animation of one tattoo. `tattoos.js`: the list.
- `art/<id>/`: `parts.png` (which part each pixel belongs to), `ink.webp` (linework and shading), `tattoo.json` (part names, arm
  outline). `thumbs/`: picker pictures. `targets/`: 46 image targets `<id>-<view>` and `index.json` (which piece of the art each one
  shows, and from what angle).
- To add a tattoo: `scripts/build-living-ink/` (outlines in `parts.py`, then `cut.py`, then `targets.py`), a scene, a line in
  `tattoos.js`. The hibiscus was cut by the older crop.py, seg.py, bake.py. No source photo is in the repo, and none may be: they show
  other people and a card with a name.

## Finding the tattoo quickly
- Every tattoo has a front view, a soft far-away view (blurred on purpose: the one that still works in the dark), both sides at 35
  degrees and two close-ups. Triangle and shield also have targets cut from real photos in dim and colored light; renders alone did
  not find those.
- The engine slows down, and misses hard views, when it holds many targets at once. So it searches in turns (`TURNS`): the best views of
  every tattoo, then two tattoos at a time. A tattoo that was found or picked gets the camera to itself, which is the fastest.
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
- Simulator (headless browser, fake camera): all seven test pictures, front and side views, darkened and noisy pictures, and
  the real dim photos. Two were not found within 30 slow simulator seconds: the closest, darkest triangle photo and one side view of
  the shield. Layout checked at 320x568, 390x844, landscape phone and desktop.
- **Not tested:** the six new tattoos, the Light button and the sharper camera on a real phone or a real arm.
