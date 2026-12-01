# Brainrot Heist (Think Influence proof of concept)

`/pitch/think-influence/heist/`: unlisted pitch demo for Think Influence, built on Steal a Brainrot x PhatMojo.

1. Scan the PhatMojo mystery pack (image target `targets/sabr-pack`, built from the pack photo with the immersive
   skill's `build_target.py`, trackability 95). Rays burst and Bananito Bandito jumps out of the box.
   "No pack? Play without it" skips to the floor.
2. Start the heist: Bananito floats off the pack, your base hovers over a floor ring (pinch to size, 45 cm to 1.6 m,
   default 65 cm), Drop your base.
3. 3-2-1, then 45 s: brainrots walk the red carpet, tap to steal into 8 pedestals ($/s by rarity), raiders run in to
   take your best one (tap to bonk), a Secret brainrot walks out with 13 s left. Base full = swap the poorest.
4. End sheet: $/s, your crew, the in-game reward (demo code). Move base is always on screen once placed.

Engine: `@8thwall/engine-binary@1.0.0` (image target + SLAM in one session, Bobo Hoops pattern). Recorder: Cola Run's
`capture-core.js` shutter, bottom centre, sending off. No platform events (pitch only). Test logs go to
`/api/ar/kc-diag` (page `brainrot-heist`) on previews or with `?diag`.

`world.js` is the game (pure three.js) and is shared with the proposal page hero (`diorama.js`: the same base playing
itself; click to steal). Characters are ORIGINAL blocky demo characters made from boxes in code, not the studio's art.

Switches: `?test` (window.__hz), `?desktop`, `?diag`, `?nolog`, `?dpr=2`.

Tested: headless Chromium camera simulator (pack found, reveal, handoff, placement via test hook, steals). Not yet
tried on a real phone.
