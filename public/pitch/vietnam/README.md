# Vietnam, Activated (`/pitch/vietnam/`)

Unlisted capability demo (noindex, robots Disallow `/pitch/`): souvenir keychains as image targets that pop into 3D and
hand off to the room, in one 8th Wall engine-binary session. The keychain art belongs to its maker (EZI Collection);
don't link this page publicly or use it commercially without their permission.

- `main.js`: engine, tracking, the shared life of every keychain (find, reveal, ready, grow, placing, drop, play), UI,
  photo and video, test log. Keychains are modules listed in `CHARMS`.
- `rider.js`: the scooter. Joystick (seen from the camera), Boost (wheelie), horn, two ramps, ten bowls of pho on a clock.
- `street.js`, `vmap.js`: 3D train street and Vietnam map for the other two keychains (modelled, not switched on yet).
- `kit.js`: flat-coloured parts merged into one mesh; the waving flag.
- `target/`: keychain picture for testing from another screen.
- Assets are built by `scripts/build-vietnam/` from one photo of the keychains.

Assumed size of the scooter charm: 70 mm tall (`h`, `frameH`, `unit` in `rider.js`).
URL knobs: `?desktop` (skip the phone check), `?test` (`window.__vn`), `?diag`, `?nolog`, `?cam=720|1080|1440|engine`, `?dpr=`.

Tested: camera simulator (find, pop-out, place, drive, ramps, full bowl run, move, sizes, photo, video).
Not tested: a real phone with the real keychain.
