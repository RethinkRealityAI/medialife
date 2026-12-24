# Living Ink

Point a phone at a real forearm tattoo, color it with a finger, then tap **Bring to life**: the mandala lifts and
spins, color spreads through the drawing, petals, leaves and ferns lift off the skin, a hummingbird and butterflies
arrive. Three looks (Tropical, Sunset, Midnight). Colors the person already chose are kept.

- `/labs/living-ink/` camera page. Computers (and "Color it without the camera") get a 3D arm instead.
- `/labs/living-ink/target/` test picture with a QR code to `../?picture`, for testing without the arm.

## Files
- `main.js`: page logic, the 3D arm stage and the AR stage. `tattoo.js`: the tattoo itself (parts, fills, brush,
  undo, animation), shared by both stages.
- `art/parts.png` (which part each pixel belongs to), `art/ink.webp` (linework and shading), `art/tattoo.json`
  (part names, arm outline). `targets/`: three image targets, the whole tattoo plus its top and lower halves.
- Rebuild the art with `scripts/build-living-ink/` (crop.py, seg.py, bake.py). The source photo is not in the repo.

## Tracking
- Open-source 8th Wall engine (image targets) + three.js, 1 art pixel = 0.125 mm. The drawing is therefore assumed to
  be 100 mm wide. **The real arm has not been measured.**
- The engine treats the tattoo as a flat picture, but an arm is round, so it reads the turn of the arm too small.
  `TURN` and `SINK` in `main.js` correct for that. In the simulator the median slip is 1 to 4 px on a 390 px wide
  screen up to about 23 degrees of turn, and 4 to 8 px at 32 degrees. `?picture` turns the correction off.

## Test hooks
`?test` (exposes `window.__ink`), `?debug`, `?flat`, `?desktop`, `?picture`, `?dpr=`, `?diag`, `?nolog`.

## Tested / not tested
- Tested in a headless browser with a simulated camera showing a rendered round arm, and the flat test picture:
  finding, tracking, tap to fill, animation, photo. Brush, undo and looks were tested on the 3D arm. Layout checked at
  320x568, 390x844, landscape phone and desktop.
- **Not tested:** any real phone, the real arm, hold-to-film clips, sound.
