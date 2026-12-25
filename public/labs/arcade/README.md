# Live AR Arcade (`/labs/arcade/`)

One table, everyone's phone. Someone starts a table, friends scan the QR, and everybody plays the same live game in
AR, in the same room or apart. World tracking is 8th Wall's engine binary, so it runs in the browser on iPhone and
Android; computers can join in a plain 3D view.

| File | What it does |
|---|---|
| `main.js` | the app: splash, camera, lobby, HUD, sheets, photos |
| `stage.js` | the 3D host: AR (SLAM, surface finding, placement, pinch / twist, Move) or the 3D view |
| `core.js` | the table: who is here, whose seat, which game, results. The **host** phone runs the rules |
| `net.js` | the link between phones: WebRTC data channels, a server relay until (or unless) they connect, host handover |
| `hero.js` | the table on the splash (its own small renderer, dropped at Start) |
| `kit.js` | palette, materials, tweens, labels, confetti, sound |
| `games/<id>/rules.js` | host side of a game: no DOM, no three.js scene. Runs in node for tests |
| `games/<id>/view.js` | every phone's side: 3D pieces, input, animation |
| `dev/harness.html` | one game, no network: `?game=chess&n=2` |
| server | `src/lib/arcade/server.ts`, routes `src/routes/api.arcade.*` |

## Table space
Every game lives in **table units**: the table top is y = 0, a disc of **radius 1** centred on the origin. Keep
everything inside radius 0.95 and below y = 1.6. The stage scales the table (radius about 0.35 m on a desk) and turns
it so your seat is nearest you. Seat 0 sits at **+z** looking toward -z, seat 1 at -z. Everything sent over the
network is in table units, so phones never need to share a tracking origin.

## Life-size games (`meta.arena`)
Shield Down is played around you, not on the table: with `meta.arena: true` the view goes into `stage.arena`, where one
unit is one metre, the floor is y = 0, and rays and `ctx.cam()` speak that space. The view exposes `home` = `{ a, r }`
(its player's spot: angle and distance from the middle); the stage puts that spot under the phone and the middle toward
the table that was placed. **The phones do not share a coordinate space.** Each phone's movement around its own spot
drives a robot at that seat on every other phone, so it plays the same in one room or across the world. Two people on
opposite sides of the same table will see each other's robot roughly where the other person stands, no more than that.
In the 3D view `ctx.eye(pos, look, fov)` is the camera (WASD / arrows to dodge, buttons to duck and mend).

## Game contract

### `rules.js` (runs on the host phone only; also in node)
```js
export const meta = { id, name, tagline, min: 1, max: 2, kind: 'versus' | 'turns' | 'coop' | 'brawl', bot: true,
  how: ['<b>First.</b> Then.', ...] };                // how: up to three steps, shown the first time someone plays (and in the menu)
// brawl = up to `max` people against each other; the house fills in when you are alone or someone leaves
export async function load() {}                 // optional: start a WASM engine, etc. Called once before create
export function createRules(api) {
  return {
    start(seats, saved) {},      // seats: array of player ids, or 'bot' for the house. saved = { g, snap } when another
                                 // phone takes over as host mid-game: carry on from exactly that
    setSeats(seats) {},          // someone dropped out, came back, or the house took a seat. Same length unless kind != 'versus'
    intent(pid, msg) {},         // a player's ctx.send(msg). Never trust it: check turn, seat, legality, numbers
    tick(dt) {},                 // every host frame, dt in seconds (clamped to 0.1). Bots and physics live here
    get g() {},                  // the public state, plain JSON, under ~8 KB. Sent whole whenever you call api.changed()
    snap() {},                   // optional: live motion for this moment as small JSON (ints), or null if nothing moved.
                                 // Called ~20x a second and sent on a lossy channel. Newer replaces older
    snapFull() {},               // optional: everything needed to draw the motion state from scratch (late joiner, takeover)
    dispose() {},
  };
}
```
`api.changed()` send `g` to everyone. `api.fx(name, data)` a one-off reliable event for every view (crash, capture).
`api.over({ winners: [pid], text, score, best })` ends the round (`winners: []` = draw; coop: everyone or nobody).
`api.players()` -> `[{ id, name, color, on, bot }]`, `api.name(pid)`, `api.now()` ms, `api.wins(pid)` rounds won at this table.
Everything a new host needs must be in `g` + the latest `snapFull()`.

### `view.js` (every phone, including the host)
```js
export async function load() {}                 // optional heavy prep, called behind the splash
export function createMini() -> THREE.Group     // a small static model of the game, inside radius 0.3, height <= 0.45,
                                                // standing on y = 0. Shown on the table in the lobby and on the splash
export function createView(ctx) {
  return {
    root,                        // THREE.Group in table space
    state(g, prev) {},           // new public state (prev = null the first time, or after a jump: snap into place, no animation)
    snap(s, full) {},            // live motion (full = it came from snapFull)
    fx(name, data) {},
    update(dt, t) {},            // every frame
    pointer(e) {},               // e = { type: 'hover'|'down'|'move'|'up'|'tap'|'cancel', ray, x, y, dx, dy }, ray is a
                                 // THREE.Ray in TABLE space, x/y screen px, dx/dy px since down. Return true from 'down' to
                                 // own the drag (otherwise the 3D view orbits with it). 'tap' = short press, sent after 'up'.
                                 // 'hover' arrives every frame with the ray through the screen centre (AR) or the mouse
    action(id, phase) {},        // a HUD button from ctx.hud.actions: phase 'down' | 'up' | 'tap'
    dispose() {},
  };
}
```
`ctx`: `me` (my id), `seat()` (my seat index, -1 = watching), `seats()`, `players()`, `player(pid)` (`{ name, color }`,
the house = `{ name: 'The house', color: '#8a94a0' }`), `send(msg)` reliable intent, `sendFast(msg)` lossy intent
(aim, drag targets; at most ~20/s), `ar` (true in AR, false in the 3D view), `cam()` -> `{ pos, quat, ray }` this phone in
table space (ray = centre of the screen), `aim(vec3 | null)` where this player is pointing (the app shares it: other
players see a dot in your colour), `reduced`, `confetti.burst(...)`,
`hud.hint(text)` one short line, verb first, about 5 words (`''` clears), `hud.toast(text)`,
`hud.actions([{ id, label, hold, primary, disabled }])` buttons above the shutter (max 2; hold = sends down/up),
`hud.meter(0..1 | null, label)` a thin bar, `hud.crosshair(bool)`, `hud.score(text)` short text beside the turn banner,
`hud.hurt('hit' | 'jam')` a red frame for a moment, `placed` (the table stands), `busy` (a card or sheet is open).
The app draws the turn banner from `g.turn` (a pid or 'bot', or null) and the result card from `api.over`.

## House rules that apply here
No gradients, no additive glow, no neon: flat, solid, chunky pieces with real light and shadow. Palette in `kit.js`.
Hints are short. Never colour alone for meaning (shape or text too). Reduced motion softens, never freezes.
Frame rate is tracking quality: shared geometry, instancing, few materials, no per-frame allocation, no new materials or
lights when something appears mid-game (warm them hidden in createView), no transmission / clearcoat / point lights.

## Trying it
`/labs/arcade/` starts a table, `?room=CODE` joins one. Switches: `?flat` 3D view on a phone, `?desktop` AR on a computer
(simulator only), `?relay` never connect phones directly, `?nop2p` TURN servers only, `?nolog` no events.
Local: `npx vite dev` (the `/api/arcade` routes keep their data in `.data/`).

## Tested
- Headless Chromium: several players on one table, host handover, late joiners, relay only, every game's rules in node.
- 8th Wall simulator: placing, Move, a game on the table, Shield Down (fight, Move mid-fight), photo.
- **Not yet on real phones**: tracking feel, frame rate, two phones on mobile data (TURN), sound and haptics.

Game names are our own on purpose: the well-known names for the block tower and the disc game are Hasbro trademarks.

Tuning Shield Down after a phone test: `K` in `games/shields/geo.js` (bolt speed, tile hits, heat, jam, mending, body size,
round length), `V` in `games/shields/view.js` (where the blaster sits), the robot's habits in `think()` in `rules.js`.
