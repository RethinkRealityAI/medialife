// World-tracking health for 8th Wall engine-binary pages (SLAM): keeps the frame rate up so tracking holds,
// tells the page when SLAM has settled, and logs what happened on the phone.
//
// Why (Android world-tracking investigation, 2026-11-18): on the same Samsung phone the light world pages
// (Bobo Hoops, Bobo Portal) held NORMAL tracking at ~57 fps, while the walk-in hideout dropped to 25-40 fps with
// 0.5-10 s main-thread stalls and sat in LIMITED for minutes; on iPhone the hideout ran at 5-15 fps while it loaded
// and the camera path drifted 14 m upward. SLAM needs every camera frame and on-time motion samples: long frames
// and stalls (shader compiles, texture uploads, GLB parsing) during the first seconds or while walking make the
// map slip, so content "travels with you" or "flies away". Samsung Internet also gets only a 640x480 camera from
// the engine (Chrome gets 960x720+), which gives SLAM fewer features to hold on to.
//
// Use (plain ES module, no dependencies):
//   import { worldHealth } from '/evade/xr/world-health.js';
//   const wh = worldHealth({ page: 'cola-run', canvas, baseDpr: 1.5 });   // call BEFORE XR8.run (camera wrap)
//   XR8.addCameraPipelineModules([..., XR8.XrController.pipelineModule(), wh.module, app]);
//   wh.sizeCanvas();                    // instead of the page's own canvas sizing (adaptive pixel ratio)
//   if (!wh.settled()) { /* keep Place disabled: "Hold still a moment…" */ }
//   wh.busy(true) / wh.busy(false)      // around heavy work (loading a room); stalls are logged against it
//   wh.restart()                        // after XR8.stop() + XR8.run() (camera swap): SLAM starts over
//   diagBody.health = wh.snapshot()     // pages with their own kc-diag record; or { post: true } to post here
//
// URL knobs for phone A/B tests: ?dpr=1|1.25|1.5|2 (start / max pixel ratio), ?adapt=0 (fixed ratio),
// ?cam=720 (ask Android for a 960x720 camera, the engine's Chrome size, also on Samsung Internet), ?diag (overlay).
//
// Sharp mode (2026-12, opts.hd: true): the engine's own camera request is small (Samsung Internet 640x480, of which a
// tall phone shows only about 300x640), so the page asks for the best 4:3 camera the phone should hold (4:3 because
// that is what the engine tracks on), draws up to 1080 px wide while the frame rate allows, and remembers a smaller
// camera for this phone if even the lowest pixel ratio can't keep up. ?cam=1440|1080|720|engine picks one by hand.
//   const wh = worldHealth({ page, canvas, hd: true, baseDpr: 2 });
//   wh.boost()          // just before recording: draw at full sharpness if the phone is keeping up
//   wh.cameraStuck()    // the stream opened but no picture came: use a smaller camera next time

const qs = new URLSearchParams(location.search);
const now = () => performance.now();

// Pass-through camera wrapper: records what the camera really delivers (label, size, fps), and with ?cam=720
// asks Android for the size the engine already uses on Chrome. Installed once, before XR8.run.
const cam = { label: '', width: 0, height: 0, frameRate: 0, asked: '', tier: '', askFailed: '' };
let wrapped = false;
let hd = false;
const IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Sharp-mode camera sizes, best first (landscape numbers; a phone held upright gets them turned).
const TIERS = { 1440: [1920, 1440], 1080: [1440, 1080], 720: [960, 720] };
const LOWER = { 1440: '1080', 1080: '720' };
const TIER_KEY = 'ar-cam-tier';
const TIER_DAYS = 14; // then the best camera gets another chance (browser and OS updates, a cooler phone)
function pickTier() {
  const forced = qs.get('cam');
  if (forced === 'engine' || TIERS[forced]) return forced;
  try {
    const s = JSON.parse(localStorage.getItem(TIER_KEY) || 'null');
    if (s && TIERS[s.tier] && Date.now() - s.at < TIER_DAYS * 864e5) return String(s.tier);
  } catch (e) { /* private mode */ }
  if (IOS) return '1440'; // iPhones report no memory size
  const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
  return mem >= 6 && cores >= 8 ? '1440' : mem >= 4 ? '1080' : '720';
}
function lowerTier() {
  const next = LOWER[cam.tier];
  if (!next || qs.has('cam')) return '';
  try { localStorage.setItem(TIER_KEY, JSON.stringify({ tier: next, at: Date.now() })); } catch (e) { return ''; }
  return next;
}
function wrapCamera() {
  if (wrapped || !navigator.mediaDevices?.getUserMedia) return;
  wrapped = true;
  const md = navigator.mediaDevices;
  const orig = md.getUserMedia.bind(md);
  const android = /Android/i.test(navigator.userAgent);
  const note = (stream) => {
    const t = stream.getVideoTracks?.()[0];
    if (t) {
      const s = t.getSettings?.() || {};
      Object.assign(cam, { label: t.label || '', width: s.width || 0, height: s.height || 0, frameRate: Math.round(s.frameRate || 0) });
    }
    return stream;
  };
  md.getUserMedia = (c) => {
    const v = c && c.video;
    if (hd && v && typeof v === 'object' && TIERS[cam.tier]) {
      const [w, h] = TIERS[cam.tier];
      // iPhones keep the engine's minimums next to our ideal (the request proven on Off the Chain). Android's are
      // "exact" sizes, which would win over any ideal.
      const video = IOS
        ? { ...v, width: { ...(v.width || {}), ideal: w }, height: { ...(v.height || {}), ideal: h } }
        : { ...v, width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 30 } };
      cam.asked = `${w}x${h}`;
      return orig({ ...c, video }).catch((e) => {
        cam.askFailed = String((e && e.name) || e);
        if (cam.askFailed === 'NotAllowedError') throw e; // the fan said no: don't ask twice
        return orig(c); // anything else: the engine's own request
      }).then(note);
    }
    if (c && c.video && typeof c.video === 'object' && android && qs.get('cam') === '720') {
      c = { ...c, video: { ...c.video, width: { ideal: 960 }, height: { ideal: 720 } } };
      cam.asked = '960x720';
    }
    return orig(c).then(note);
  };
}

export function worldHealth(opts = {}) {
  const page = opts.page || 'world';
  const canvas = opts.canvas;
  hd = !!opts.hd;
  if (hd) cam.tier = pickTier();
  const sharp = hd && (cam.tier === '1440' || cam.tier === '1080');
  // Sharp mode climbs from baseDpr to 1080 px across (more is invisible on a phone and only costs frames).
  const fullDpr = Math.min(3, devicePixelRatio || 1, 1080 / Math.max(1, Math.min(innerWidth, innerHeight)));
  const startDpr = Math.min(3, Math.max(1, +qs.get('dpr') || (hd && !sharp ? 1.5 : opts.baseDpr) || 1.5));
  const maxDpr = sharp && !qs.get('dpr') ? Math.max(1, Math.round(fullDpr * 1000) / 1000) : startDpr;
  const minDpr = Math.min(maxDpr, opts.minDpr || 1);
  const adapt = qs.get('adapt') !== '0' && opts.adapt !== false;
  const settleMs = opts.settleMs || 1200;
  wrapCamera();

  const sid = `${page.slice(0, 12)}-${Math.random().toString(36).slice(2, 10)}`.replace(/[^a-z0-9-]/g, '');
  const t0 = now();
  const s = (t) => Math.round((t - t0) / 100) / 10; // seconds since load, 0.1 s
  let dpr = Math.min(startDpr, maxDpr);
  let runAt = 0, frames = 0, last = 0, secT = 0, secN = 0, fps = 0;
  let status = '', normalSince = 0, lastStall = -1e9, busyWhat = '';
  let lowFor = 0, highFor = 0, slowFor = 0;
  let ceil = maxDpr, raisedAt = -1e9; // sharp mode: the ratio this phone proved it can't hold, less one step
  const log = { fps: [], tracking: [], stalls: [], dpr: [[0, dpr]], restarts: 0 };

  function sizeCanvas() {
    if (!canvas) return;
    const r = Math.min(devicePixelRatio || 1, dpr);
    const w = Math.round(innerWidth * r), h = Math.round(innerHeight * r);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }
  function setDpr(v, why) {
    v = Math.round(Math.min(ceil, Math.max(minDpr, v)) * 1000) / 1000;
    if (v === dpr) return;
    if (v > dpr) raisedAt = now();
    else if (hd && !busyWhat && now() - raisedAt < 20000) ceil = v; // couldn't hold the step up: don't bounce between the two
    dpr = v; log.dpr.push([s(now()), dpr, why]); sizeCanvas();
  }

  function frame() {
    const t = now();
    if (last) {
      const gap = t - last;
      if (gap > 250) { // a stall: the engine got no frame and no motion samples for this long
        lastStall = t;
        if (log.stalls.length < 40) log.stalls.push([s(t), Math.round(gap), busyWhat || '', status]);
      }
    }
    last = t; frames++; secN++;
    if (t - secT >= 1000) {
      fps = Math.round((secN * 1000) / (t - (secT || t - 1000)));
      secT = t; secN = 0;
      if (log.fps.length < 600) log.fps.push(fps);
      if (adapt && runAt && t - runAt > 3000) {
        // under 40 fps for 2 s: draw fewer pixels. Back up only after 8 s well over 55 fps.
        lowFor = fps < 40 ? lowFor + 1 : 0;
        highFor = fps > 55 ? highFor + 1 : 0;
        if (lowFor >= 2) { setDpr(dpr - (hd && fps < 28 ? 0.5 : 0.25), `fps ${fps}`); lowFor = 0; }
        else if (highFor >= (hd ? 5 : 8) && dpr < ceil) { setDpr(dpr + 0.25, `fps ${fps}`); highFor = 0; }
        // Still slow for 15 s with the fewest pixels, and nothing loading: a smaller camera on the next visit.
        // (Not now: a new camera size mid-game would restart tracking and lose the placement.)
        slowFor = hd && fps < 26 && dpr <= minDpr && !busyWhat ? slowFor + 1 : 0;
        if (slowFor === 15) log.nextTier = lowerTier();
      }
      drawDiag();
    }
  }

  function onStatus(st, reason) {
    const t = now();
    const v = st + (reason && reason !== 'UNSPECIFIED' ? ` (${reason})` : '');
    if (v === status) return;
    status = v;
    normalSince = st === 'NORMAL' ? t : 0;
    if (log.tracking.length < 80) log.tracking.push([s(t), v]);
  }

  const module = {
    name: 'world-health',
    onStart: () => { runAt = now() || 1; last = 0; normalSince = 0; status = ''; },
    onUpdate: ({ processCpuResult }) => {
      frame();
      const r = processCpuResult && processCpuResult.reality;
      if (r && r.trackingStatus) onStatus(r.trackingStatus, r.trackingReason);
    },
    listeners: [{ event: 'reality.trackingstatus', process: ({ detail }) => onStatus(detail.status, detail.reason) }],
  };

  // Settled = NORMAL for settleMs, no stall in the last second, and a few seconds of frames since this run began.
  function settled() {
    const t = now();
    return !!(normalSince && runAt && t - normalSince >= settleMs && t - lastStall > 1000 && t - runAt > 1500);
  }

  function snapshot() {
    return {
      v: 1, dpr, maxDpr, ceil, nextTier: log.nextTier || '', fpsNow: fps, tracking: status, cam: { ...cam },
      settled: settled(), restarts: log.restarts,
      fpsLog: log.fps.slice(-180), trackLog: log.tracking, stalls: log.stalls, dprLog: log.dpr,
    };
  }

  // Standalone posting (pages without their own kc-diag record): every 20 s and when the page hides.
  let posted = 0;
  function post() {
    if (!opts.post) return;
    const body = JSON.stringify({ page, sid, secs: Math.round((now() - t0) / 1000), health: snapshot(), screen: [innerWidth, innerHeight, devicePixelRatio], ua: navigator.userAgent, ...(opts.extra ? opts.extra() : {}) });
    if (body.length > 90000) return;
    try {
      if (!(navigator.sendBeacon && navigator.sendBeacon('/api/ar/kc-diag', new Blob([body], { type: 'application/json' }))))
        fetch('/api/ar/kc-diag', { method: 'POST', body, keepalive: true });
    } catch (e) { /* offline */ }
    posted = now();
  }
  if (opts.post) {
    setInterval(() => { if (runAt && now() - posted > 20000) post(); }, 5000);
    addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') post(); });
    addEventListener('pagehide', post);
  }

  let diagEl = null;
  function drawDiag() {
    if (!qs.has('diag')) return;
    if (!diagEl) {
      diagEl = document.createElement('pre');
      diagEl.setAttribute('aria-hidden', 'true');
      diagEl.style.cssText = 'position:fixed;left:8px;top:calc(env(safe-area-inset-top,0px) + 56px);z-index:99;margin:0;padding:4px 6px;font:11px/1.3 ui-monospace,monospace;color:#fff;background:#000a;border-radius:6px;pointer-events:none;white-space:pre';
      document.body.appendChild(diagEl);
    }
    const st = log.stalls[log.stalls.length - 1];
    diagEl.textContent = `slam ${status || '-'}${settled() ? ' ✓' : ''}  fps ${fps}  dpr ${dpr}\ncam ${cam.width}x${cam.height}@${cam.frameRate}${cam.asked ? ' (asked ' + cam.asked + ')' : ''}` + (st ? `\nstall ${st[1]} ms @${st[0]}s ${st[2]}` : '');
  }

  return {
    module, sizeCanvas, settled, snapshot, post, sid,
    get fps() { return fps; },
    get dpr() { return dpr; },
    get tracking() { return status; },
    busy(what) { busyWhat = what ? String(what === true ? 'busy' : what) : ''; },
    // Before recording: full sharpness now, unless this phone is already struggling (the clip copies the canvas).
    boost() { if (sharp && adapt && fps >= 45) setDpr(ceil, 'record'); },
    cameraStuck() { if (hd && cam.width) log.nextTier = lowerTier(); },
    restart() { log.restarts++; runAt = now() || 1; normalSince = 0; status = ''; last = 0; lowFor = highFor = 0; },
  };
}
