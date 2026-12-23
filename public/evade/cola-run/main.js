// Cola Run (EVADE) on 8th Wall world tracking: the full game, replacing the Zappar Mattercraft build.
//
// What runs here is the same code the Mattercraft project used, unchanged:
//   OrbHuntGame.ts (the game), CollectorHubMode.ts + HubCore.ts (Bobo's Hideout, BOBO OS, Bobo's Arcade),
//   CaptureCore.ts (record button), bundled by scripts/build-cola-capture.mjs into
//   /evade/cola-run-lab/assets/{orb-hunt-game,capture-core}.js. Edit the .ts files and rebuild, never the .js.
// mattercraft/lab-shim/zcomponent.ts stands in for Mattercraft's runtime; this file stands in for the
// Mattercraft scene: 8th Wall's camera, the placement anchor, Bobo's model and animations, the joystick.
//
// World units: 8th Wall "responsive" scale. The camera starts CAM_H units above the floor (y = 0); with the
// phone at chest height 1 unit is about 1 metre on a floor (less on a table). The game is in its own units
// (Bobo is 1.1 tall), so everything the game owns sits under `anchor`, scaled by `size` (pinch before Place).
//
// URL options: ?mode=play|record|lounge|hideout (deep links, e.g. back from Bobo's Arcade), ?hub=CODE (merch
// QR), ?home=always|afterActivation|off (BOBO OS as home; default always while testing), ?scale=0.25,
// ?stick=left, ?test (test code under the unlock form), ?diag (status readout; on by default on previews),
// ?hideout=classic (the two-storey hideout built round Bobo on the board instead of the walk-in portal one).
const PORTAL_HIDEOUT = new URLSearchParams(location.search).get("hideout") !== "classic";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { addArcadeCabinet } from "./arcade-cabinet.js?v=3";
import { setupHideoutPortal } from "./hideout-portal.js?v=7";
import { worldHealth } from "/evade/xr/world-health.js?v=2";
import { ColaCapture } from "/evade/cola-run-lab/assets/capture-core.js?v=5";
import {
  OrbHuntGame,
  CollectorHubMode,
  LabContext,
} from "/evade/cola-run-lab/assets/orb-hunt-game.js?v=10";

window.THREE = THREE; // XR8.Threejs.pipelineModule() looks for a global THREE

const $ = (id) => document.getElementById(id);
const qs = new URLSearchParams(location.search);
const DIAG = qs.has("diag") || /^(localhost$|127\.|deploy-preview-)/.test(location.hostname);
const SOURCE = "cola-run"; // platform events / clip uploads
const IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

// No page zoom: iOS ignores user-scalable=no, so pinches and double taps would zoom the whole page (and the camera
// with it). Two-finger gestures still reach the game (pinch to size the board) through pointer events.
document.addEventListener("gesturestart", (e) => e.preventDefault(), { passive: false });
document.addEventListener("gesturechange", (e) => e.preventDefault(), { passive: false });
document.addEventListener(
  "touchmove",
  (e) => {
    if (e.touches.length > 1 || (e.scale !== undefined && e.scale !== 1)) e.preventDefault();
  },
  { passive: false },
);
let lastTouchEnd = 0;
document.addEventListener(
  "touchend",
  (e) => {
    const now = performance.now();
    if (now - lastTouchEnd < 300 && e.target === document.getElementById("cam")) e.preventDefault(); // double-tap zoom
    lastTouchEnd = now;
  },
  { passive: false },
);

const CAM_H = 1.3;
const SPAWN_MIN = 2.5,
  SPAWN_MAX = 10,
  ARENA = 11; // game units: the board is ~22 units across
const SIZE_MIN = 0.1,
  SIZE_MAX = 0.6;
let size = Math.min(SIZE_MAX, Math.max(SIZE_MIN, Number(qs.get("scale")) || 0.25)); // board ~5.5 m
const BOBO_URL = "/roblox/activated-retail/models/catrun.glb?v=2";
// Static Blender Eclipse can: cola.glb is rigged, and cloned rigged pickups all draw at the original's skeleton.
const COLA_URL = "/evade/keychain/ar/eclipse-can.glb";

/* ── tiny observable, duck-typed like Mattercraft's (what the game reads off a Placement Anchor) ── */
function obs(v) {
  const fns = new Set();
  return {
    get value() {
      return v;
    },
    set value(x) {
      if (x === v) return;
      v = x;
      fns.forEach((f) => f(x));
    },
    addListener: (f) => fns.add(f),
    removeListener: (f) => fns.delete(f),
  };
}

/* ── errors + test readout ── */
const diag = { status: "loading", tracking: "-", fps: 0, errors: [] };
// Phone test log (previews and local dev, or ?diag; never with ?nolog): one record per page session, sent every
// 10 s and when the page is hidden, readable on the preview at /api/ar/kc-diag?limit=40. It answers "what was
// the phone doing" without anyone having to describe it: frame stalls, tracking, the hideout door, GPU resets.
const LOG = DIAG && !qs.has("nolog");
const tlog = { steps: [], stalls: [], fpsLog: [], walk: [], ctxLost: 0, t0: performance.now() };
function step(name, extra) {
  if (tlog.steps.length > 80) tlog.steps.splice(0, 20);
  tlog.steps.push({ t: +((performance.now() - tlog.t0) / 1000).toFixed(1), s: name, ...extra });
  saveCrumbs();
}
let flushAt = 0;
function flushLog(force = false) {
  const now = performance.now();
  if (!LOG || diag.status === "loading" || (!force && now - flushAt < 10000)) return;
  flushAt = now;
  const info = renderer?.info;
  const body = JSON.stringify({
    page: "cola-run",
    sid: SID,
    note: qs.get("note") || "",
    hideout: PORTAL_HIDEOUT ? "portal" : "classic",
    secs: Math.round((now - tlog.t0) / 1000),
    camera: diag.status,
    tracking: diag.tracking,
    fps: +diag.fps.toFixed(1),
    placed: !!game?.isPlaced,
    hub: hub?.state || "-",
    door: hideoutPortal ? { active: hideoutPortal.active, inside: hideoutPortal.inside } : null,
    gpu: info ? { programs: info.programs?.length, textures: info.memory?.textures, geometries: info.memory?.geometries, calls: info.render?.calls } : null,
    ctxLost: tlog.ctxLost,
    stalls: tlog.stalls.slice(-20),
    fpsLog: tlog.fpsLog.slice(-90),
    walk: tlog.walk.slice(-120),
    health: wh.snapshot(),
    steps: tlog.steps.slice(-60),
    errors: diag.errors.slice(-10),
    screen: [innerWidth, innerHeight, devicePixelRatio],
    ua: navigator.userAgent,
  });
  try {
    if (!(navigator.sendBeacon && navigator.sendBeacon("/api/ar/kc-diag", new Blob([body], { type: "application/json" }))))
      fetch("/api/ar/kc-diag", { method: "POST", body, keepalive: true }).catch(() => {});
  } catch {
    /* offline */
  }
}
addEventListener("pagehide", () => {
  flushLog(true);
  try {
    localStorage.setItem("cr-crumbs", ""); // a clean exit: nothing to report next time
  } catch {
    /* private mode */
  }
});
// Crash breadcrumbs: if the tab dies (iPhone Safari kills it when WebGL memory runs out) nothing gets sent, so the
// last few steps are kept in localStorage and sent by the next visit, marked as a crash.
function saveCrumbs() {
  if (!LOG) return;
  try {
    localStorage.setItem("cr-crumbs", JSON.stringify({ sid: SID, at: Date.now(), hub: hub?.state || "-", door: hideoutPortal ? { active: hideoutPortal.active, aiming: hideoutPortal.aiming, inside: hideoutPortal.inside } : null, fps: Math.round(diag.fps), camera: diag.status, gpu: renderer?.info ? { programs: renderer.info.programs?.length, textures: renderer.info.memory?.textures } : null, steps: tlog.steps.slice(-25), stalls: tlog.stalls.slice(-5) }));
  } catch {
    /* full or private */
  }
}
try {
  const prev = LOG && localStorage.getItem("cr-crumbs");
  if (prev) {
    const c = JSON.parse(prev);
    const body = JSON.stringify({ page: "cola-run-crash", sid: "x" + String(c.sid || "unknown").slice(0, 30), crashed: true, ageS: Math.round((Date.now() - c.at) / 1000), last: c, ua: navigator.userAgent });
    fetch("/api/ar/kc-diag", { method: "POST", body, keepalive: true }).catch(() => {});
    localStorage.setItem("cr-crumbs", "");
  }
} catch {
  /* nothing to send */
}
document.addEventListener("visibilitychange", () => document.hidden && flushLog(true));
addEventListener("error", (e) => diag.errors.push(`js: ${String(e.message).slice(0, 160)}`));
addEventListener("unhandledrejection", (e) => diag.errors.push(`promise: ${String(e.reason?.message || e.reason).slice(0, 160)}`));
function showError(title, body) {
  $("err-title").textContent = title;
  $("err-body").textContent = body;
  $("error").hidden = false;
  diag.errors.push(`${title}: ${body}`);
}
$("err-retry").onclick = () => location.reload();
function drawDiag() {
  if (!DIAG) return;
  const el = $("diag");
  el.hidden = false;
  const door = hideoutPortal?.active ? (hideoutPortal.inside ? "inside" : "open") : "shut";
  el.textContent =
    `camera: ${diag.status}  tracking: ${diag.tracking}  fps: ${diag.fps.toFixed(0)}\n` +
    `board: ${(ARENA * 2 * size).toFixed(1)} m  placed: ${game?.isPlaced ? "yes" : "no"}  hub: ${hub?.state || "-"}` +
    (PORTAL_HIDEOUT ? `  door: ${door}  shaders: ${renderer?.info?.programs?.length ?? "-"}` : "") +
    (tlog.ctxLost ? `  GPU resets: ${tlog.ctxLost}` : "") +
    (diag.errors.length ? `\nerr: ${diag.errors.slice(-1)[0].slice(0, 120)}` : "");
}

/* ── load the engine + Bobo before Start (Start opens the camera in the same tap) ── */
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const xrReady = new Promise((res) =>
  window.XR8 ? res() : addEventListener("xrloaded", res, { once: true }),
);
const boboReady = loader.loadAsync(BOBO_URL);
const startBtn = $("start");
let loaded = 0;
for (const part of [xrReady, boboReady, document.fonts?.ready])
  Promise.resolve(part).then(
    () => ($("load").firstElementChild.style.width = `${8 + (++loaded / 3) * 92}%`),
    () => {},
  );
Promise.all([xrReady, boboReady])
  .then(() => {
    startBtn.disabled = false;
    startBtn.textContent = "Start";
    $("load").classList.add("done");
  })
  .catch((e) => showError("Couldn't load the game", String(e?.message || e)));
setTimeout(() => {
  if (!window.XR8) showError("The AR engine didn't load", "Check your connection and try again.");
}, 25000);

/* ── audio: one context for the game and the recorder (resumed on the first tap) ── */
const ac = new (window.AudioContext || window.webkitAudioContext)();
const gameBus = ac.createGain();
gameBus.connect(ac.destination);
const unlockAudio = () => ac.state === "suspended" && ac.resume().catch(() => {});
addEventListener("pointerdown", unlockAudio, { capture: true });

/* ── joystick (stands in for EVADE's JoystickController) ── */
const stick = $("stick");
if (qs.get("stick") === "left") stick.classList.add("left");
const knob = stick.querySelector("span");
const stickV = new THREE.Vector2();
let stickId = null;
stick.addEventListener("pointerdown", (e) => {
  stickId = e.pointerId;
  stick.setPointerCapture(e.pointerId);
  moveStick(e);
});
stick.addEventListener("pointermove", (e) => e.pointerId === stickId && moveStick(e));
const endStick = (e) => {
  if (e.pointerId !== stickId) return;
  stickId = null;
  stickV.set(0, 0);
  knob.style.transform = "";
};
stick.addEventListener("pointerup", endStick);
stick.addEventListener("pointercancel", endStick);
function moveStick(e) {
  const r = stick.getBoundingClientRect();
  stickV.set(
    (e.clientX - (r.left + r.width / 2)) / (r.width / 2),
    (e.clientY - (r.top + r.height / 2)) / (r.height / 2),
  );
  if (stickV.length() > 1) stickV.normalize();
  knob.style.transform = `translate(${stickV.x * 34}px,${stickV.y * 34}px)`;
}
// The hideout's Joystick Side (Auto) finds it here, as it finds Mattercraft's.
(window.__mattercraftJoysticks ||= []).push({ joystickContainer: stick });
const keys = new Set();
addEventListener("keydown", (e) => keys.add(e.key.toLowerCase()));
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

/* ── canvas: the engine draws at the canvas's own size (300x150 unless set) ── */
const canvas = $("cam");
// World-tracking health (shared /evade/xr/world-health.js), in sharp mode: asks for the best camera the phone should
// hold (up to 1920x1440), draws at 2x, climbs to 1080 px across, and drops toward 1x when the frame
// rate falls under 40 fps (SLAM needs every camera frame: slow frames and stalls make the room slide with the
// phone), says when tracking has settled (Place the door waits for it), logs fps / tracking / stalls / camera.
// Created before XR8.run: it wraps getUserMedia to record the camera the engine really got.
const wh = worldHealth({ page: "cola-run", canvas, hd: true, baseDpr: 2 });
const sizeCanvas = () => wh.sizeCanvas();
sizeCanvas();
// The hideout room (~5 MB) comes down while the splash is up, so its load later is a cache hit, not a download.
if (PORTAL_HIDEOUT) fetch("/hub/evade/room.glb", { priority: "low" }).catch(() => {});
addEventListener("resize", sizeCanvas);
// The phone's GPU reset (driver watchdog or memory): the 8th Wall engine's camera and tracking don't come back
// after that, whatever three.js restores, so a black, smearing screen is all that's left. Say so and restart.
canvas.addEventListener(
  "webglcontextlost",
  () => {
    tlog.ctxLost++;
    step("gpu_reset", { hub: hub?.state || "-", door: !!hideoutPortal?.active });
    flushLog(true);
    showError("The graphics restarted", "Your phone restarted its graphics, so the camera stopped. Tap Try again to carry on.");
  },
  false,
);
addEventListener("orientationchange", () => setTimeout(sizeCanvas, 300));

/* ── pinch to size the board while placing (not while the hub owns two-finger gestures) ── */
const touches = new Map();
let pinch0 = null;
const inRoom = () =>
  !!hub && (hub.state === "building" || hub.state === "live" || hub.state === "leaving");
canvas.addEventListener("pointerdown", (e) => {
  touches.set(e.pointerId, e);
  if (touches.size === 2 && game && !game.isPlaced && !inRoom()) {
    const [a, b] = [...touches.values()];
    pinch0 = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), size };
  }
});
canvas.addEventListener("pointermove", (e) => {
  if (!touches.has(e.pointerId)) return;
  touches.set(e.pointerId, e);
  if (pinch0 && touches.size === 2) {
    const [a, b] = [...touches.values()];
    const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    size = Math.min(SIZE_MAX, Math.max(SIZE_MIN, pinch0.size * (d / Math.max(20, pinch0.d))));
  }
});
const endTouch = (e) => {
  touches.delete(e.pointerId);
  if (touches.size < 2) pinch0 = null;
};
canvas.addEventListener("pointerup", endTouch);
canvas.addEventListener("pointercancel", endTouch);

/* ── scene objects (filled in onStart, inside 8th Wall's three.js scene) ── */
let replacing = false; // placement was reset and the board isn't placed again yet
let scene, camera, renderer, game, ctx, mode, hub, capture, mixer, runAct, idleAct, cabinet, hideoutPortal;
const emoteActs = {};
let emote = null;
const anchor = new THREE.Group(); // everything the game and the hideout own
const player = new THREE.Group();
const reticle = new THREE.Group();
const placeAnchor = {
  // What the game reads off a World Tracker anchor: placementMode (true = follows the floor, false = held)
  // and placementValid (false = no floor under the reticle, so Place waits).
  element: new THREE.Group(),
  children: [],
  placementMode: obs(true),
  placementValid: obs(false),
};

function fit(obj, height) {
  const box = new THREE.Box3().setFromObject(obj);
  obj.scale.setScalar(height / Math.max(1e-3, box.max.y - box.min.y));
  const b2 = new THREE.Box3().setFromObject(obj);
  obj.position.y -= b2.min.y;
}
function setEmote(name) {
  emote = name && emoteActs[name] ? name : null;
  if (emote) emoteActs[emote].reset();
}

// The look and the words of the game's own screens (the TypeScript holds the layout). Pictures are rendered from
// the real Bobo and Eclipse can models by scripts/cola-run-art/, no generated images.
const ART = "/evade/cola-run/assets/";
function dressGame(g) {
  g.introImage.value = ART + "intro.webp";
  g.timeoutImage.value = ART + "timeout.webp";
  // Mode colours: gold for the round, can blue for the lounge, lamp orange for Bobo's room.
  g.uiAccent.value = [0.957, 0.784, 0.384];
  g.loungeAccent.value = [0.56, 0.78, 0.918];
  g.hideoutAccent.value = [0.91, 0.6, 0.31];
  // Painted rings on the floor under each can, and the swirl that opens when you win.
  g.beaconColor.value = [0.984, 0.965, 0.918];
  g.beaconIntensity.value = 0.95;
  g.portalColorInner.value = [0.56, 0.78, 0.918];
  g.portalColorMid.value = [0.247, 0.455, 0.788];
  g.portalColorEdge.value = [0.984, 0.965, 0.918];
  for (const k of ["rewardColorA", "rewardColorB", "rewardIconColor"]) g[k].value = "#f4c862";
  g.rewardElectric.value = false;
  g.rewardModalAnimate.value = false;

  g.introBody.value = "Bobo's cans are all over your floor. Grab enough before time runs out!";
  g.introButtonLabel.value = "Let's go";
  const rows = [
    ["Grab the cans", "Run into one to pick it up. Look for the ring on the floor."],
    ["Fill the bar", "Your cans so far, and your goal."],
    ["Beat the clock", "It turns red when time is nearly up."],
    ["Need a break?", "Tap the pause button, top right."],
  ];
  rows.forEach(([title, text], i) => {
    g[`legend${i + 1}Title`].value = title;
    g[`legend${i + 1}Text`].value = text;
  });
  g.legend1IconImage.value = ART + "can.webp";
  g.legend4IconImage.value = ART + "pause.svg";
  g.placeHintText.value = "Point at the floor, then tap Place";
  g.placeHintTip.value = "Pinch to make the board bigger or smaller";
  g.timeoutTitle.value = "Time's up!";
  g.timeoutBody.value = "Bobo needs a nap. Give it another go?";
  g.timeoutRetryLabel.value = "Try again";
}

async function buildScene(xr) {
  ({ scene, camera, renderer } = xr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x66584a, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(2, 5, 3);
  scene.add(sun);

  camera.position.set(0, CAM_H, 0);
  camera.quaternion.identity();
  XR8.XrController.updateCameraProjectionMatrix({
    origin: camera.position,
    facing: camera.quaternion,
  });

  // Reticle: flat white ring + dot on the floor while placing.
  const ringM = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  for (const m of [
    new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), ringM),
    new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), ringM),
  ]) {
    m.rotation.x = -Math.PI / 2;
    reticle.add(m);
  }
  reticle.visible = false;
  scene.add(reticle);

  anchor.visible = false;
  scene.add(anchor);
  // Arena edge: where Bobo can run (the joystick stops him there). Chalk white, like a court line.
  const edge = new THREE.Mesh(
    new THREE.RingGeometry(ARENA - 0.15, ARENA, 96),
    new THREE.MeshBasicMaterial({
      color: 0xfbf6ea,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    }),
  );
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.01;
  anchor.add(edge);
  anchor.add(player);
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 32),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005;
  player.add(shadow);

  const bobo = await boboReady;
  fit(bobo.scene, 1.1);
  player.add(bobo.scene);
  mixer = new THREE.AnimationMixer(bobo.scene);
  const clip = (n) => bobo.animations.find((a) => a.name === n);
  runAct = clip("Run") && mixer.clipAction(clip("Run"));
  idleAct = clip("Idle") && mixer.clipAction(clip("Idle"));
  idleAct?.play();
  if (runAct) {
    runAct.play();
    runAct.weight = 0;
  }
  for (const n of ["Sleep", "Alert", "Purr"]) {
    const c = clip(n);
    if (!c) continue;
    const a = mixer.clipAction(c);
    a.weight = 0;
    a.play();
    emoteActs[n] = a;
  }

  /* the recorder: bottom-centre shutter, clips go to the Where is Bobo? review queue */
  capture = new ColaCapture({
    canvas,
    host: $("zcomponent-overlay"),
    endpoint: qs.get("endpoint") || location.origin,
    globeUrl: "/evade/where-is-bobo/",
    source: SOURCE,
    audioContext: ac,
    connectAudio: (dest) => {
      gameBus.connect(dest);
      return () => gameBus.disconnect(dest);
    },
    beforeRecord: () => wh.boost(),
    isXR: () => false,
    on: (name, p) => {
      if (name === "error") diag.errors.push(`rec ${p.stage}: ${p.message}`);
    },
  });
  capture.settings.corner = "bottomCenter";
  capture.settings.quality = "hd";
  capture.apply();

  /* the game, in the stand-in Mattercraft context, with the EVADE scene's settings */
  ctx = new LabContext({
    overlay: $("zcomponent-overlay"),
    camera,
    canvas,
    audioContext: ac,
    audioLayer: gameBus,
    loader,
    renderer,
    scene,
  });
  ctx.addNode("player", player);
  ctx.addComponent("anchor", placeAnchor);
  const EMOTE_FOR = { "lounge-sleep": "Sleep", "lounge-excited": "Alert", "lounge-purr": "Purr" };
  for (const [id, name] of Object.entries(EMOTE_FOR))
    ctx.addClip(id, { play: () => setEmote(name), stop: () => emote === name && setEmote(null) });

  game = new OrbHuntGame(ctx, {
    maxOrbs: 32,
    orbDetail: 32,
    pickupModel: COLA_URL,
    rewardModalImage: ART + "win.webp",
  });
  anchor.add(game.element);
  ctx.addComponent("game", game);
  game.playerNode.value = "player";
  game.pickupKind.value = "model";
  game.spawnMinRadius.value = SPAWN_MIN;
  game.spawnMaxRadius.value = SPAWN_MAX;
  game.placementEnabled.value = true;
  game.placementAnchor.value = "anchor";
  game.logoImage.value = "/brand/medialife-wordmark.webp";
  dressGame(game);
  game.licencesUrl.value = "/evade/licences/";
  // Bottom row (Dapo, 2026-11-17): Reset placement bottom left (always on), joystick centred, record + Bobo's
  // actions bottom right. The quick mute would share the bottom-left corner: Music / Sound stay in the menu.
  game.resetCorner.value = "bottomLeft";
  game.soundToggleEnabled.value = false;
  game.lounge1Timeline.value = "lounge-sleep";
  game.lounge2Timeline.value = "lounge-excited";
  game.lounge3Timeline.value = "lounge-purr";

  // What ColaRunRecorder does with the game's events: score + badge on the video.
  let hud = {};
  const pushHud = () => capture.setHud({ ...hud });
  const target = () => Number(game.targetCount.value) || undefined;
  game.onGameStart.addListener(() => {
    hud = { score: 0, target: target() };
    pushHud();
  });
  game.onLoungeEnter.addListener(() => {
    hud = { badge: "Lounging with Bobo" };
    pushHud();
  });
  game.onLoungeExit.addListener(() => {
    hud = {};
    pushHud();
    setEmote(null);
  });
  game.onOrbCollected.addListener((e) => {
    hud = { ...hud, score: Number(e?.score) || 0, target: Number(e?.target) || target() };
    pushHud();
  });
  game.onTargetReached.addListener(() => {
    hud = { ...hud, badge: "Run complete!" };
    pushHud();
    platformEvent("play", { result: "win" });
  });
  game.onTimeUp.addListener(() => {
    hud = { ...hud, badge: "Time's up" };
    pushHud();
    platformEvent("play", { result: "time" });
  });
  game.onHideoutEnter.addListener(() => {
    hud = { badge: "In Bobo's Hideout" };
    pushHud();
  });
  game.onPlace.addListener(() => {
    replacing = false;
    stick.hidden = !!hideoutPortal?.active;
    platformEvent("scan", { placed: true });
  });
  game.onResetPlacement.addListener(() => {
    player.position.set(0, 0, 0);
    replacing = true;
    stick.hidden = true; // back to placing: Place takes the bottom centre (the joystick returns on Place)
  });

  // The recorder as CollectorHubMode sees it in Mattercraft (it moves it, hides it in the room).
  const lobs = (v, fn) => ({
    _v: v,
    get value() {
      return this._v;
    },
    set value(x) {
      this._v = x;
      fn(x);
    },
    addListener() {},
    removeListener() {},
  });
  ctx.addComponent("recorder", {
    element: new THREE.Group(),
    children: [],
    onRecordStart: { addListener() {}, removeListener() {} },
    // The walk-in hideout keeps the shutter (bottom centre): filming the trip through the door is the point.
    buttonVisible: lobs(true, (v) => capture.setVisible(v || !!hideoutPortal?.active)),
    corner: lobs(capture.settings.corner, (v) => {
      capture.settings.corner = v;
      capture.apply();
    }),
    startRecording: () => capture.status === "idle" && capture.toggle(),
  });

  /* Bobo's Hideout + BOBO OS (+ Bobo's Arcade), bound to the game as in Mattercraft */
  mode = new CollectorHubMode(ctx, {});
  anchor.add(mode.element);
  mode.gameNode.value = "game";
  mode.endpoint.value = qs.get("endpoint") || "";
  mode.modelUrl.value = "/hub/evade/room.glb";
  mode.globeUrl.value = "/evade/where-is-bobo/index.html";
  mode.arcadeUrl.value = "/evade/arcade/games.json";
  mode.showTestCode.value = qs.has("test");
  // Testing: BOBO OS (with the arcade) is home for everyone. At launch: "afterActivation" (merch code).
  mode.homeScreen.value = qs.get("home") || "always";
  // Fans who haven't unlocked the room land in Cola Run (the room asks for a merch code). ?start=myRoom|lounge.
  mode.startIn.value = qs.get("start") || "colaRun";
  mode.roomFit.value = "bothFloors";
  // Walk-in hideout: life size, so no pinch/twist resizing of the room.
  if (PORTAL_HIDEOUT) mode.allowAdjust.value = false;
  mode.buildTimeline.value = "lounge-excited";
  mode.roomTimeline.value = "lounge-purr";
  ctx.constructed.then(() => {
    hub = mode.hub;
    if (hub && PORTAL_HIDEOUT) gateHubLoad(hub);
    // Walk-in hideout (default): a door opens where Bobo stands; through it, the one-storey hideout.
    if (hub && PORTAL_HIDEOUT)
      hideoutPortal = setupHideoutPortal({
        hub,
        camera,
        renderer,
        canvas,
        anchor,
        player,
        onEvent: platformEvent,
        onDiag: (name, extra) => {
          if (name === "hideout_ready") wh.busy(""); // the heavy part is over
          step(name, extra);
        },
        // Placing the door: Place is bottom centre, the shutter stays bottom right (filming the door going down
        // is part of the fun); the joystick is already away in the hideout.
        onCancel: () => mode.leave(),
        maxTex: IOS ? 512 : 2048,
        ready: () => wh.settled(),
        busy: () => game.gameState === "playing" || !!game.isCountingDown,
        onActive: (on) => {
          // Closing because placement was reset: back to placing, so Place keeps the bottom centre.
          stick.hidden = on || !game.isPlaced || replacing;
          capture.setVisible(true);
        },
      });
    // Reset placement (the game's button, and BOBO OS > Move scene) moves the DOOR while the hideout is out,
    // and keeps the room as it is; the Cola Run board is only re-placed when you're on the board.
    if (hideoutPortal) {
      const resetBoard = game._resetPlacement.bind(game);
      game._resetPlacement = () => (hideoutPortal.active && hideoutPortal.move() ? undefined : resetBoard());
    }
    // Classic hideout (no door): the arcade machine in the room. Walk Bobo up to it (or tap it) to open Bobo's Arcade.
    else if (hub)
      cabinet = addArcadeCabinet({
        hub,
        player,
        camera,
        canvas,
        open: () => {
          hub.prompt(null);
          hub.openArcade();
          platformEvent("custom", { action: "arcade_open", from: "cabinet" });
        },
      });
  });

  // Deep links: ?mode=arcade|play|record|lounge|hideout, ?hub=CODE (merch QR).
  // arcade = back from another experience: place the board, then BOBO OS opens on Bobo's Arcade.
  const deep = qs.get("mode") || (qs.get("hub") ? "hideout" : "");
  game.showIntroOnLoad.value = !deep;
  ctx.markConstructed();
  if (deep === "arcade") {
    game.startRoundOnPlace.value = false;
    game.onPlace.addListener(() => setTimeout(() => hub?.openArcade(), 400));
  } else if (deep === "hideout") ctx.constructed.then(() => !qs.get("hub") && mode.open());
  else if (deep === "lounge") game.enterLounge();
  else if (deep === "play" || deep === "record") {
    game.startGame();
    if (deep === "record")
      game.onGameStart.addListener(() => capture.status === "idle" && capture.toggle());
  }

  window.__cr = {
    get hideoutPortal() {
      return hideoutPortal;
    },
    game,
    mode,
    anchor,
    player,
    camera,
    scene,
    renderer,
    tlog,
    capture,
    get hub() {
      return hub;
    },
    get size() {
      return size;
    },
  };
}

/* ── platform events (Where is Bobo? globe + analytics), same as the other EVADE experiences ── */
const SID = Math.random().toString(36).slice(2, 12);
function platformEvent(kind, extra = {}) {
  if (qs.has("nolog")) return;
  try {
    fetch("/api/bobo/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: kind, source: SOURCE, sessionId: SID, props: extra }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* offline */
  }
}

/* ── the hideout's heavy loading waits for a quiet moment ── */
// Loading the room, decoding its textures and compiling its shaders stall the page for seconds, and SLAM loses
// the room when it misses frames (Samsung: minutes of LIMITED; iPhone: the camera path ran away 14 m while the
// room loaded during the first seconds). So it waits until tracking has settled and no round is running, or
// until the fan asks for the room (its "Getting Bobo's room ready…" prompt lets it go at once).
function gateHubLoad(h) {
  const load = h.load.bind(h);
  let release;
  const go = new Promise((r) => (release = r));
  const prompt = h.prompt.bind(h);
  h.prompt = (t, ...a) => {
    if (t) release();
    return prompt(t, ...a);
  };
  const t0 = performance.now();
  const iv = setInterval(() => {
    const quiet = game.gameState !== "playing" && !game.isCountingDown;
    const waited = performance.now() - t0;
    if (quiet && ((wh.settled() && waited > 4000) || waited > 45000)) release();
  }, 500);
  go.then(() => {
    clearInterval(iv);
    wh.busy("hideout");
    step("hub_load", { settled: wh.settled() });
  });
  h.load = (...a) => go.then(() => load(...a));
}

/* ── placing: the board follows the floor in the middle of the screen ── */
const ray = new THREE.Raycaster();
const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();
const centre = new THREE.Vector2(0, 0);
function followFloor(dt) {
  const placing = placeAnchor.placementMode.value;
  let ok = false;
  if (placing) {
    ray.setFromCamera(centre, camera);
    if (ray.ray.intersectPlane(floor, hit)) {
      const d = hit.distanceTo(camera.position);
      ok = d > 0.25 && d < 8 * CAM_H;
    }
    if (ok) {
      const first = !anchor.visible;
      anchor.position.lerp(hit, first ? 1 : 1 - Math.exp(-14 * dt));
      // Face the board's front (+z) toward the player.
      anchor.rotation.y = Math.atan2(
        camera.position.x - anchor.position.x,
        camera.position.z - anchor.position.z,
      );
      reticle.position.copy(anchor.position).setY(0.002);
      reticle.scale.setScalar(size * 1.4);
      anchor.visible = true;
    }
    reticle.visible = ok;
    anchor.scale.setScalar(size);
  } else reticle.visible = false;
  placeAnchor.placementValid.value = !placing || ok;
}

/* ── Bobo: camera-relative joystick, run / idle / lounge pose blend ── */
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();
const dir = new THREE.Vector3();
let moving = 0;
function moveBobo(dt) {
  const mv = new THREE.Vector2(stickV.x, stickV.y);
  if (keys.has("arrowleft") || keys.has("a")) mv.x -= 1;
  if (keys.has("arrowright") || keys.has("d")) mv.x += 1;
  if (keys.has("arrowup") || keys.has("w")) mv.y -= 1;
  if (keys.has("arrowdown") || keys.has("s")) mv.y += 1;
  if (mv.length() > 1) mv.normalize();
  if (!game.isPlaced || !player.visible) mv.set(0, 0);
  if (mv.lengthSq() > 0.01) {
    camera.getWorldDirection(fwd).setY(0);
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
    fwd.normalize();
    right.set(-fwd.z, 0, fwd.x);
    dir.copy(right).multiplyScalar(mv.x).addScaledVector(fwd, -mv.y);
    dir.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -anchor.rotation.y); // into the board's frame
    const speed = 5.2; // game units per second, as in the Mattercraft scene
    player.position.x += dir.x * speed * dt;
    player.position.z += dir.z * speed * dt;
    // In the hideout the room has its own walls; on the board the arena edge stops him.
    if (!inRoom()) {
      const r = Math.hypot(player.position.x, player.position.z);
      if (r > ARENA - 0.6) player.position.multiplyScalar((ARENA - 0.6) / r);
    }
    let dy = Math.atan2(dir.x, dir.z) - player.rotation.y;
    dy = ((((dy + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
    player.rotation.y += dy * (1 - Math.exp(-12 * dt));
  }
  moving += ((mv.lengthSq() > 0.01 ? 1 : 0) - moving) * (1 - Math.exp(-10 * dt));
  if (emote && moving > 0.5) setEmote(null); // walking off ends the pose
  const em = emote ? 1 - moving : 0;
  for (const [n, a] of Object.entries(emoteActs)) a.weight = n === emote ? em : 0;
  if (runAct && idleAct) {
    runAct.weight = moving;
    idleAct.weight = (1 - moving) * (1 - em);
  }
}

/* ── the 8th Wall pipeline ── */
let lastHub = "";
let lastT = 0,
  built = false,
  frames = 0,
  fpsT = 0;
const app = {
  name: "cola-run",
  onStart: () => {
    buildScene(XR8.Threejs.xrScene())
      .then(() => {
        built = true;
      })
      .catch((e) => showError("Couldn't start the game", String(e?.message || e)));
  },
  onUpdate: () => {
    const now = performance.now();
    const gap = lastT ? now - lastT : 16;
    const dt = Math.min(0.1, gap / 1000);
    lastT = now;
    frames++;
    // A frame that took over half a second: a shader compile or texture upload stalled the GPU (the engine
    // loses tracking when this happens). Logged with what the hideout was doing at the time.
    if (gap > 500 && tlog.stalls.length < 200)
      tlog.stalls.push({ t: +((now - tlog.t0) / 1000).toFixed(1), ms: Math.round(gap), hub: hub?.state || "-", door: hideoutPortal ? `${hideoutPortal.active ? 1 : 0}${hideoutPortal.inside ? "i" : ""}` : "-", programs: renderer?.info?.programs?.length });
    if (now - fpsT > 1000) {
      diag.fps = (frames * 1000) / (now - fpsT);
      frames = 0;
      fpsT = now;
      if (tlog.fpsLog.length > 300) tlog.fpsLog.splice(0, 100);
      tlog.fpsLog.push(Math.round(diag.fps));
      // While the door is out: where the phone is (world units) and the door's distance, once a second, so a
      // test shows whether walking really moved the camera (tracking) or the room drifted (it never should).
      if (hideoutPortal?.active && camera) {
        const g = hideoutPortal.portal.group.position;
        const c = camera.position;
        if (tlog.walk.length > 300) tlog.walk.splice(0, 100);
        tlog.walk.push([+((now - tlog.t0) / 1000).toFixed(0), +c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2), +Math.hypot(c.x - g.x, c.z - g.z).toFixed(2), diag.tracking[0], hideoutPortal.inside ? 1 : 0]);
      }
      if (frames === 0 && Math.round(now / 1000) % 3 === 0) saveCrumbs();
      drawDiag();
      flushLog();
    }
    if (!built) return;
    // ?test only: walk the camera without walking (the simulator's feed can't move), before anything reads it.
    if (window.__camWalk && qs.has("test")) camera.position.add(window.__camWalk);
    // The bottom-left button says what it moves.
    if (hideoutPortal) {
      const lbl = document.querySelector(".ohg-resetBox .ohg-roundLbl");
      const want = hideoutPortal.active ? "Move door" : String(game.resetButtonLabel?.value ?? "");
      if (lbl && want && lbl.textContent !== want) {
        lbl.textContent = want;
        lbl.style.display = "";
      }
    }
    if (hub && hub.state !== lastHub) {
      step("hub", { s2: hub.state });
      lastHub = hub.state;
    }
    followFloor(dt);
    moveBobo(dt);
    mixer?.update(dt);
    ctx.step(dt); // triggers, then the game's and the hideout's onBeforeRender
    cabinet?.update(dt);
    hideoutPortal?.update(dt);
  },
  // Right after XR8.Threejs draws: the recorder copies the frame (as Mattercraft's onAfterRender).
  onRender: () => built && capture?.frame(),
  onCameraStatusChange: (ev) => {
    diag.status = ev.status;
    step("camera", { status: ev.status });
    drawDiag();
    if (ev.status === "hasVideo") $("splash").hidden = true;
    else if (ev.status === "failed")
      showError(
        "The camera didn't start",
        "Allow camera access for this site, close other apps using the camera, then try again.",
      );
  },
  listeners: [
    {
      event: "reality.trackingstatus",
      process: ({ detail }) => {
        const tr = `${detail.status}${detail.reason ? ` (${detail.reason})` : ""}`;
        if (tr !== diag.tracking) step("tracking", { s2: tr });
        diag.tracking = tr;
        hideoutPortal?.tracking?.(detail.status);
      },
    },
  ],
};

startBtn.addEventListener("click", () => {
  if (!PHONE && !qs.has("desktop")) return openOnPhone();
  startBtn.disabled = true;
  startBtn.textContent = "Starting camera…";
  unlockAudio();
  try {
    XR8.XrController.configure({ disableWorldTracking: false, scale: "responsive" });
    XR8.addCameraPipelineModules([
      XR8.GlTextureRenderer.pipelineModule(),
      XR8.Threejs.pipelineModule(),
      XR8.XrController.pipelineModule(),
      wh.module,
      app,
      {
        name: "errors",
        onException: (e) => {
          if (e?.type === "permission")
            return showError(
              "Motion access is needed",
              "Cola Run uses your phone's motion sensors to keep Bobo on the floor. Allow motion and orientation access (on iPhone, tap Allow when asked), then try again.",
            );
          const msg = String(e?.message || (typeof e === "object" ? JSON.stringify(e) : e));
          if (/session manager|not supported|unsupported|device/i.test(msg) && diag.status !== "hasVideo") {
            try {
              XR8.stop();
            } catch {
              /* not running */
            }
            return openOnPhone();
          }
          showError(
            "AR stopped",
            e?.message || (typeof e === "object" ? JSON.stringify(e) : String(e)),
          );
        },
      },
    ]);
    XR8.run({
      canvas,
      allowedDevices: XR8.XrConfig.device().MOBILE_AND_HEADSETS,
      cameraConfig: { direction: XR8.XrConfig.camera().BACK },
      verbose: qs.has("verbose"),
    });
  } catch (e) {
    showError("AR couldn't start", String(e?.message || e));
  }
  setTimeout(() => {
    if (diag.status !== "hasVideo" && $("error").hidden) {
      wh.cameraStuck();
      showError(
        "The camera didn't start",
        "Allow camera and motion access, close other apps using the camera, then try again.",
      );
    }
  }, 15000);
});

// Phones only, by device (not touch: touchscreen laptops pass a touch check, then the engine fails with
// "No valid session manager"). On a computer, Start shows a QR to carry on on the phone; ?desktop skips it.
const PHONE =
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
function openOnPhone() {
  showError(
    "Open this on your phone",
    "Cola Run needs your phone's camera and motion sensors to put Bobo on your floor. Scan this to open it there.",
  );
  try {
    window.QRCode?.toString(
      location.href.replace(/[?&](test|desktop)\b[^&]*/g, ""),
      { type: "svg", margin: 0, errorCorrectionLevel: "M" },
      (err, svg) => {
        if (!err) {
          $("qr").innerHTML = svg;
          $("qr").hidden = false;
        }
      },
    );
  } catch {
    /* no QR */
  }
  $("err-retry").textContent = "Close";
  $("err-retry").onclick = () => {
    $("error").hidden = true;
    startBtn.disabled = false;
    startBtn.textContent = "Start";
  };
}
