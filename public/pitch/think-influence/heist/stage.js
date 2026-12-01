// Proposal page hero: a simulated scan, then the real game. Move the mouse (or drag on touch) and the phone follows;
// its screen is a "camera" looking through at the page. Hold it over the pack: it locks, scans, the pack bursts, and
// the Brainrot Heist base drops into the stage, playable with the mouse (same world.js as the AR game).
import { mountDiorama } from './diorama.js?v=2';
import { RARITY } from './world.js?v=2';

const $ = (id) => document.getElementById(id);
const stage = $('stage'), scan = $('scan'), phone = $('scanPhone'), world = $('scanWorld'), pack = $('scanPack');
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const setState = (s) => { stage.dataset.state = s; };

// ---------------------------------------------------------------- the game (paused until the scan)
const D = mountDiorama($('stage3d'), {
  auto: false, floor: null, paused: true,
  onHud: (h) => { $('stCash').textContent = D.money(h.cash); $('stPs').textContent = D.money(h.perSec) + '/s'; $('stClock').textContent = String(Math.max(0, Math.ceil(D.H.ROUND - D.H.state.time))); $('stHud').classList.toggle('low', D.H.state.running && D.H.ROUND - D.H.state.time <= 10); },
  onLand: () => { setTimeout(() => { if (stage.dataset.state === 'drop') { setState('ready'); $('stGo').hidden = false; $('stGo').focus({ preventScroll: true }); } }, 500); },
});
window.__dio = D;
const H = D.H;
let banT = 0;
function banner(text, cls = '') { const b = $('stBan'); b.hidden = false; b.className = 'stage-ban ' + cls; b.textContent = text; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; clearTimeout(banT); banT = setTimeout(() => { b.hidden = true; }, 1900); }
let rAt = 0;
H.on((type, p) => {
  if (stage.dataset.state !== 'play') return;
  if (type === 'raider') { const n = performance.now(); if (n - rAt > 2500) { rAt = n; banner(p.n > 1 ? 'Raiders!' : 'Raider!', 'red'); } }
  if (type === 'secret') banner('Secret brainrot!', 'gold');
  if (type === 'lost') banner('Stolen back!', 'red');
  if (type === 'steal' && ['legendary', 'mythic', 'secret'].includes(p.def.rarity)) banner(RARITY[p.def.rarity].label + '!', p.def.rarity === 'secret' ? 'gold' : 'red');
  if (type === 'end') endGame(p);
});
function startGame() {
  $('stGo').hidden = true; $('stEnd').hidden = true; $('stTip').hidden = false;
  H.idle(false); H.reset(); H.start(); H.gift('bananito');
  setState('play'); $('stHud').hidden = false; banner('Steal!', 'gold');
  setTimeout(() => { $('stTip').hidden = true; }, 5000);
}
const rnd4 = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
function endGame(p) {
  setState('over'); $('stTip').hidden = true;
  $('stEndT').textContent = D.money(p.perSec) + '/s';
  $('stEndLine').textContent = `${p.stolen.length} in your base · ${p.bonks} raider${p.bonks === 1 ? '' : 's'} bonked · ${p.lost} lost`;
  $('stEndReward').textContent = p.best && p.best.rarity === 'secret' ? 'Golden Bandito trail' : p.perSec >= 2000 ? 'Mythic frost aura' : p.perSec >= 500 ? 'Legendary pizza boost' : 'Bandito mask emote';
  $('stEndCode').textContent = 'PM-' + rnd4() + '-' + rnd4();
  setTimeout(() => { $('stEnd').hidden = false; $('stAgain').focus({ preventScroll: true }); }, 700);
}
$('stGo').onclick = startGame;
$('stAgain').onclick = startGame;
$('stRescan').onclick = () => { $('stEnd').hidden = true; $('stHud').hidden = true; H.reset(); H.idle(false); D.pause(true); resetScan(); };

// ---------------------------------------------------------------- the phone (mouse = phone)
const ph = { x: 0, y: 0, tx: 0, ty: 0, w: 0, h: 0, lockT: 0, raf: 0 };
function layout() {
  const r = stage.getBoundingClientRect();
  ph.w = phone.offsetWidth; ph.h = phone.offsetHeight;
  world.style.width = r.width + 'px'; world.style.height = r.height + 'px';
  const pr = pack.getBoundingClientRect(), im = world.querySelector('img');
  im.style.left = (pr.left - r.left) + 'px'; im.style.top = (pr.top - r.top) + 'px'; im.style.width = pr.width + 'px'; im.style.height = pr.height + 'px';
  im.style.transform = getComputedStyle(pack).transform === 'none' ? '' : getComputedStyle(pack).transform;
}
function parkPhone() { const r = stage.getBoundingClientRect(); ph.tx = r.width * 0.78; ph.ty = r.height * 0.5; if (!ph.x) { ph.x = ph.tx; ph.y = ph.ty; } }
function resetScan() {
  setState('scan'); ph.lockT = 0; scan.classList.remove('lock', 'burst', 'launch'); parkPhone(); layout(); loop();
}
let dragging = false;
function pointTo(e) { const r = stage.getBoundingClientRect(); ph.tx = e.clientX - r.left; ph.ty = e.clientY - r.top; }
stage.addEventListener('pointermove', (e) => { if (stage.dataset.state !== 'scan') return; if (e.pointerType === 'mouse' || dragging) pointTo(e); });
stage.addEventListener('pointerdown', (e) => { if (stage.dataset.state !== 'scan' || e.target.closest('button')) return; dragging = true; pointTo(e); try { stage.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } });
addEventListener('pointerup', () => { dragging = false; });
stage.addEventListener('pointerleave', (e) => { if (stage.dataset.state === 'scan' && e.pointerType === 'mouse' && !ph.lockT) parkPhone(); });
function loop() {
  cancelAnimationFrame(ph.raf);
  const tick = () => {
    if (stage.dataset.state !== 'scan') return;
    const r = stage.getBoundingClientRect();
    const k = REDUCED ? 1 : 0.22; ph.x += (ph.tx - ph.x) * k; ph.y += (ph.ty - ph.y) * k;
    const x = Math.max(ph.w * 0.5, Math.min(r.width - ph.w * 0.5, ph.x)), y = Math.max(ph.h * 0.5, Math.min(r.height - ph.h * 0.5, ph.y));
    const tilt = Math.max(-8, Math.min(8, (ph.tx - ph.x) * 0.08));
    phone.style.transform = `translate(${x - ph.w / 2}px, ${y - ph.h / 2}px) rotate(${tilt}deg)`;
    // the screen looks through at the page, a little zoomed like a real camera
    const Z = 1.25, sx = x, sy = y;
    world.style.transform = `translate(${ph.w / 2 - sx * Z}px, ${ph.h / 2 - sy * Z}px) scale(${Z})`;
    // is the pack's centre inside the middle of the screen?
    const pr = pack.getBoundingClientRect(), cx = pr.left - r.left + pr.width / 2, cy = pr.top - r.top + pr.height / 2;
    const on = Math.abs(cx - x) < ph.w * 0.36 && Math.abs(cy - y) < ph.h * 0.3;
    if (on) { ph.lockT += 1 / 60; scan.classList.add('lock'); } else if (ph.lockT < 0.55) { ph.lockT = 0; scan.classList.remove('lock'); }
    if (ph.lockT >= 0.55) return found();
    ph.raf = requestAnimationFrame(tick);
  };
  ph.raf = requestAnimationFrame(tick);
}
// burst rays (flat SVG, alternating yellow and white)
(() => { const g = $('scanRays'); let h = ''; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, b = a + 0.12; h += `<path d="M0 0L${Math.cos(a) * 60} ${Math.sin(a) * 60}L${Math.cos(b) * 60} ${Math.sin(b) * 60}Z" fill="${i % 2 ? '#ffffff' : '#ffd400'}"/>`; } g.innerHTML = h; })();
function found() {
  setState('found'); $('scanTip').hidden = true;
  scan.classList.add('lock', 'burst');
  setTimeout(() => { scan.classList.add('launch'); }, REDUCED ? 200 : 1300);
  setTimeout(() => { setState('drop'); D.dropIn(); }, REDUCED ? 300 : 1750);
}
$('scanSkip').onclick = () => { ph.tx = pack.getBoundingClientRect().left - stage.getBoundingClientRect().left + pack.offsetWidth / 2; ph.ty = pack.getBoundingClientRect().top - stage.getBoundingClientRect().top + pack.offsetHeight / 2; found(); };

new ResizeObserver(() => { layout(); if (stage.dataset.state === 'scan') parkPhone(); }).observe(stage);
if (pack.complete) resetScan(); else pack.addEventListener('load', resetScan, { once: true });

// the QR in the demo section
try { const url = new URL('heist/', location.href).href; window.QRCode && QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }, (e, svg) => { if (!e && $('demoQr')) $('demoQr').innerHTML = svg; }); } catch (e) { /* no QR */ }
