# Vietnam, Activated (`/pitch/vietnam/`)

Unlisted capability demo (noindex, robots Disallow `/pitch/`): souvenir keychains as image targets that pop into 3D and
hand off to the room, in one 8th Wall engine-binary session. The keychain art belongs to its maker (EZI Collection);
don't link this page publicly or use it commercially without their permission.

- `main.js`: engine, tracking, the shared life of every keychain (find, reveal, ready, grow, placing, drop, play), UI,
  photo and video, test log. Keychains are modules listed in `CHARMS`.
- `rider.js`: the scooter. Joystick (seen from the camera), Boost (wheelie), horn, two ramps, ten bowls of pho on a clock.
- `train.js` + `street.js`: Train Street. The picture opens like shutters onto a 3D street (window in a depth-only wall,
  whose depth is wiped again so neighbouring keychains aren't cut) and the train rushes out; in the room it runs between
  two gates (clipping planes). Tap the train for the horn, the houses for the lanterns.
- `guide.js` + `vmap.js`: 3D map, the guide hops between six landmarks (voice, fact, stamp). Outline: Natural Earth.
  Hoang Sa / Truong Sa are labelled because the keychain itself prints them.
- `kit.js`: flat-coloured parts merged into one mesh; the waving flag.
- `target/`: keychain pictures for testing from another screen.
- Assets are built by `scripts/build-vietnam/` from one photo of the keychains.

Assumed charm heights: scooter 70 mm, train 50 mm, map 68 mm (`h`, `frameH` in each module).
URL knobs: `?desktop` (skip the phone check), `?test` (`window.__vn`), `?diag`, `?nolog`, `?cam=720|1080|1440|engine`, `?dpr=`.

Tested: camera simulator (find, pop-out, place, drive, ramps, full bowl run, move, sizes, photo, video;
train and map found, placed and used; all three found in one picture; scooter placed next to a street or map).
Not tested: a real phone with the real keychains.
