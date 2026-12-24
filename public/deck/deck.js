import { FORMATS, EVADE, PROJECTS, GROUPS } from './data.js?v=1';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement, q = new URLSearchParams(location.search);
const pdf = q.has('pdf');                       // one slide per page, stills instead of clips (scripts/build-deck-pdf.mjs)
const small = matchMedia('(max-width: 820px), (max-height: 520px)');
let flow = !pdf && small.matches;               // phones get a scrolling page
root.classList.toggle('flow', flow); root.classList.toggle('pdf', pdf);

/* ------------------------------------------------ tiles from data.js */
const src = (m) => m, posterOf = (x) => x.poster || (x.m ? x.m.replace(/\.mp4$/, '.webp') : x.i);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
function card(x, small) {
  const b = pdf && x.url ? el('a', { href: x.url, className: 'card' }) : el('button', { type: 'button', className: 'card' }); b.dataset.k = x.k || '';
  const med = x.m ? el('video', { muted: true, loop: true, playsInline: true, preload: 'none', poster: posterOf(x), className: 'med' }) : el('img', { src: x.i, alt: '', loading: 'lazy', className: 'med' });
  if (x.m) { med.dataset.src = src(x.m); med.setAttribute('muted', ''); }
  if (x.pos) med.style.objectPosition = x.pos;
  if (x.fit) { med.style.objectFit = x.fit; b.style.background = x.bg; med.style.paddingBottom = '2.6rem'; }
  b.append(med, el('span', {}, el('b', { textContent: x.t }), small ? el('small', { textContent: x.s }) : document.createTextNode(x.d)));
  b.onclick = () => openSheet(x);
  return b;
}
$('#formatsGrid').append(...FORMATS.map((x) => card(x)));
$('#evadeGrid').append(...EVADE.map((x) => card({ c: 'EVADE', ...x })));
const projects = PROJECTS.filter((x) => !x.hide);
$('#projectsGrid').append(...projects.map((x) => card(x, true)));
for (const [k, label] of GROUPS) {
  const b = el('button', { type: 'button', textContent: label }); b.setAttribute('aria-pressed', k === 'all');
  b.onclick = () => {
    $$('#filters button').forEach((o) => o.setAttribute('aria-pressed', o === b));
    $$('#projectsGrid .card').forEach((c) => { const off = k !== 'all' && c.dataset.k !== k; c.classList.toggle('dim', off); c.tabIndex = off ? -1 : 0; });
    if (flow) requestAnimationFrame(scanVideos);
  };
  $('#filters').append(b);
}

/* ------------------------------------------------ slides */
const slides = $$('.s'), N = slides.length; let cur = -1;
slides.forEach((s, i) => { s.dataset.n = `${i + 1} / ${N}`; $$('[data-a]', s).forEach((a, k) => a.style.setProperty('--i', Math.min(k, 9))); });
$('#menuList').append(...slides.map((s, i) => {
  const b = el('button', { type: 'button' }, el('i', { textContent: i + 1 }), s.dataset.name); b.onclick = () => { $('#menu').close(); go(i); };
  return el('li', {}, b);
}));

function mark(i) {
  if (i === cur) return; const was = cur; cur = i;
  $('#here').textContent = slides[i].dataset.name; $('#count').textContent = `${i + 1} / ${N}`; $('#prog').style.width = `${(i + 1) / N * 100}%`;
  $('#prev').disabled = i === 0; $('#next').disabled = i === N - 1;
  $$('#menuList button').forEach((b, k) => k === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
  if (was >= 0) history.replaceState(null, '', i ? `#${slides[i].id}` : location.pathname + location.search);
}
function go(i, focus) {
  i = Math.max(0, Math.min(N - 1, i));
  if (flow) { slides[i].scrollIntoView(); return; }
  if (i === cur) return;
  mark(i);
  slides.forEach((s, k) => { s.classList.toggle('on', k === i); s.inert = k !== i; });
  // the next slide's pictures and first frames are ready before you get there
  [i + 1, i + 2].forEach((k) => slides[k] && $$('img[loading=lazy]', slides[k]).forEach((im) => { im.loading = 'eager'; }));
  scanVideos(); scenes(i);
  if (focus) slides[i].focus?.({ preventScroll: true });
}
const byHash = () => Math.max(0, slides.findIndex((s) => `#${s.id}` === location.hash));
document.addEventListener('click', (e) => {
  const t = e.target.closest('a[href^="#"],[data-next],[data-go],[data-live],[data-close]'); if (!t) return;
  if (t.matches('[data-close]')) { t.closest('dialog').close(); return; }
  if (t.dataset.live) { openLive(t.dataset.live, t.dataset.title); return; }
  if (t.classList.contains('skip')) return;
  const id = t.dataset.go || t.getAttribute('href')?.slice(1);
  e.preventDefault(); go(t.hasAttribute('data-next') ? cur + 1 : slides.findIndex((s) => s.id === id));
});
addEventListener('hashchange', () => go(byHash()));
$('#prev').onclick = () => go(cur - 1); $('#next').onclick = () => go(cur + 1); $('#gridBtn').onclick = () => $('#menu').showModal();
$('#full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.().catch(() => {});
if (!root.requestFullscreen) $('#full').hidden = true;
addEventListener('keydown', (e) => {
  if (flow || e.metaKey || e.ctrlKey || e.altKey || $('dialog[open]') || e.target.closest('#phone,model-viewer')) return;
  const onButton = e.target.closest('button,a'), k = e.key;
  if (['ArrowRight', 'PageDown', 'ArrowDown'].includes(k) || (k === ' ' && !onButton)) { e.preventDefault(); go(cur + 1); }
  else if (['ArrowLeft', 'PageUp', 'ArrowUp'].includes(k)) { e.preventDefault(); go(cur - 1); }
  else if (k === 'Home') go(0); else if (k === 'End') go(N - 1);
  else if (k === 'o' || k === 'g') $('#menu').showModal(); else if (k === 'f') $('#full').click(); else if (k === 'm') $('#motion').click();
});
// one wheel gesture = one slide (trackpads keep sending events after the fingers lift)
let quiet = 0, moved = 0;
addEventListener('wheel', (e) => {
  if (flow || e.ctrlKey || $('dialog[open]') || e.target.closest('model-viewer')) return;
  const now = performance.now(), fresh = now - quiet > 160; quiet = now;
  if (Math.abs(e.deltaY) < 8 || now - moved < 650 || (!fresh && now - moved < 1300)) return;
  moved = now; go(cur + Math.sign(e.deltaY));
}, { passive: true });
let tx = null;
addEventListener('touchstart', (e) => { tx = flow || e.touches.length > 1 || $('dialog[open]') || e.target.closest('#lens,#kc,model-viewer') ? null : [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
addEventListener('touchend', (e) => { if (!tx) return; const dx = e.changedTouches[0].clientX - tx[0], dy = e.changedTouches[0].clientY - tx[1]; tx = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) go(cur - Math.sign(dx)); }, { passive: true });

/* ------------------------------------------------ clips: only what is on screen plays */
let still = false; try { still = localStorage.getItem('ml-deck-still') === '1'; } catch {}
const playing = new Set();
function play(v) { if (!v.src) v.src = v.dataset.src; v.muted = true; playing.add(v); if (!still) v.play().catch(() => {}); }
function stop(v) { playing.delete(v); v.pause(); }
let inView = new Set();
function scanVideos() {
  if (pdf) return;
  $$('main video').forEach((v) => {
    const want = flow ? inView.has(v) : slides[cur].contains(v);
    if (want && !playing.has(v)) play(v); else if (!want && playing.has(v)) stop(v);
  });
}
$('#motion').onclick = () => setStill(!still);
function setStill(on) {
  still = on; root.classList.toggle('still', on); $('#motion').setAttribute('aria-pressed', on); $('#motion').setAttribute('aria-label', on ? 'Play motion' : 'Pause motion');
  try { localStorage.setItem('ml-deck-still', on ? '1' : '0'); } catch {}
  playing.forEach((v) => on ? v.pause() : v.play().catch(() => {}));
}
document.addEventListener('visibilitychange', () => playing.forEach((v) => document.hidden || still ? v.pause() : v.play().catch(() => {})));

/* ------------------------------------------------ cover: the phone is a window onto the living wall */
{
  const lens = $('#lens'), phone = $('#phone'), on = $('#wallOn'), hint = $('#lensHint');
  let x = .5, y = .45, gx = .5, gy = .45, touched = false, down = false, t0 = performance.now(), W = 0, H = 0, pw = 0, ph = 0;
  const measure = () => { W = lens.clientWidth; H = lens.clientHeight; pw = phone.offsetWidth; ph = phone.offsetHeight; };
  const draw = () => {
    const l = x * (W - pw), t = y * (H - ph), set = (k, v) => { phone.style.setProperty(k, `${v}px`); on.style.setProperty(k, `${v}px`); };
    set('--l', l); set('--t', t); on.style.setProperty('--rr', `${W - l - pw}px`); on.style.setProperty('--b', `${H - t - ph}px`); phone.setAttribute('aria-valuenow', Math.round(x * 100));
  };
  const aim = (e) => { const r = lens.getBoundingClientRect(); gx = Math.max(0, Math.min(1, (e.clientX - r.left - pw / 2) / (r.width - pw))); gy = Math.max(0, Math.min(1, (e.clientY - r.top - ph / 2) / (r.height - ph))); if (!touched) { touched = true; hint.classList.add('off'); } };
  lens.addEventListener('pointerdown', (e) => { down = true; try { lens.setPointerCapture(e.pointerId); } catch {} aim(e); });
  lens.addEventListener('pointermove', (e) => { if (down || e.pointerType === 'mouse') aim(e); });
  ['pointerup', 'pointercancel'].forEach((n) => lens.addEventListener(n, () => { down = false; }));
  phone.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, -.15], ArrowDown: [0, .15] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); touched = true; hint.classList.add('off'); gx = Math.max(0, Math.min(1, gx + d[0])); gy = Math.max(0, Math.min(1, gy + d[1])); });
  const tick = (now) => {
    const live = flow ? inView.has(on.firstElementChild) || cur <= 0 : cur === 0;
    if (live && W) {
      if (!touched && !still) { const s = (now - t0) / 1000; gx = .5 + .5 * Math.sin(s * .62); gy = .42 + .2 * Math.sin(s * .9 + 1); }
      const k = matchMedia('(prefers-reduced-motion: reduce)').matches && !touched ? .02 : .13; x += (gx - x) * k; y += (gy - y) * k; draw();
    }
    requestAnimationFrame(tick);
  };
  measure(); draw(); new ResizeObserver(() => { measure(); draw(); }).observe(lens);
  if (!pdf) requestAnimationFrame(tick);
}

/* ------------------------------------------------ 3D, loaded only when its slide is next */
let kcOn = false, mvOn = false;
async function keychain() {
  if (kcOn || pdf) return; kcOn = true;
  const box = $('#kc'), canvas = $('canvas', box), img = $('img', box);
  try {
    const { dangleKeychain } = await import('/evade/keychain/dangle.js');
    box.classList.add('pre'); canvas.style.display = 'block';
    const frame = () => {
      // offsets, not getBoundingClientRect: the box may still be sliding in
      const cx = box.offsetWidth / 2 - canvas.offsetLeft - img.offsetWidth / 2, cy = -canvas.offsetTop;
      const x = cx + .589 * img.offsetWidth, y = cy + .01 * img.offsetHeight;
      return { clasp: { x, y }, height: .9757 * img.offsetHeight, hook: { x, y: y - 2 } };
    };
    dangleKeychain({ canvas, hitArea: box, frame, onReady(api) {
      const r = api.rig; r.cable.visible = false; r.P.copy(r.rest); r.V.set(0, 0, 0); r.taut = true; box.classList.add('is3d'); api.nudge(1, 1.25);
      box.addEventListener('pointerdown', () => $('.hint', box).classList.add('off'), { once: true });
    } });
  } catch { canvas.style.display = 'none'; }
}
async function characters() {
  if (mvOn || pdf) return; mvOn = true;
  try { await import('/activated-merch/vendor/model-viewer.min.js'); } catch { return; }
  $$('.mv[data-glb]').forEach((box) => {
    const d = box.dataset, mv = document.createElement('model-viewer');
    for (const [k, v] of Object.entries({ src: d.glb, alt: $('img', box).alt, 'animation-name': d.wave, autoplay: '', 'camera-controls': '', 'disable-zoom': '', 'disable-pan': '', 'interaction-prompt': 'none', 'touch-action': 'pan-y', 'camera-orbit': d.orbit, 'environment-image': 'neutral', 'shadow-intensity': '.6', exposure: '1.05' })) mv.setAttribute(k, v);
    let back; const wave = () => { clearTimeout(back); mv.animationName = d.wave; mv.currentTime = 0; mv.play(); back = setTimeout(() => { mv.animationName = d.idle; mv.play(); }, 3600); };
    mv.addEventListener('load', () => { box.classList.add('ok'); wave(); }, { once: true });
    mv.addEventListener('click', wave); box.append(mv);
  });
}
function scenes(i) {
  const near = (id) => { const k = slides.findIndex((s) => s.id === id); return k === i || k === i + 1; };
  if (near('evade')) keychain();
  if (near('characters')) characters();
}

/* ------------------------------------------------ pop-ups */
function openSheet(x) {
  const m = $('#shM'); m.replaceChildren(x.m ? el('video', { src: x.m, poster: posterOf(x), muted: true, loop: true, playsInline: true, autoplay: true, controls: still }) : el('img', { src: x.i, alt: x.t }));
  $('#shS').textContent = [x.c, x.s].filter(Boolean).join(' · '); $('#shT').textContent = x.t; $('#shD').textContent = x.more || x.d;
  const a = $('#shA'); a.replaceChildren();
  if (x.live) { const b = el('button', { type: 'button', className: 'btn', textContent: 'Open it here' }); b.onclick = () => { $('#sheet').close(); openLive(x.live, x.t); }; a.append(b); }
  if (x.url && x.qr) {
    if (!flow && !x.live) a.append(el('div', { className: 'qr' }, el('img', { src: `qr/${x.qr}.svg`, alt: `QR code to ${x.t}` }), el('p', {}, el('b', { textContent: 'Try it on your phone' }), 'Scan the code. It opens in the browser.')));
    a.append(el('a', { className: flow ? 'btn' : 'lnk', href: x.url, target: '_blank', rel: 'noopener', textContent: flow ? 'Try it now' : 'Open the page' }));
  } else if (x.go) { const b = el('button', { type: 'button', className: 'btn', textContent: 'See the slide' }); b.onclick = () => { $('#sheet').close(); go(slides.findIndex((s) => s.id === x.go)); }; a.append(b); }
  else a.append(el('a', { className: 'btn', href: `mailto:hello@medialife.ai?subject=${encodeURIComponent(`Demo: ${x.t}`)}`, textContent: 'Ask for a demo' }));
  $('#sheet').showModal();
}
function openLive(url, title) { $('#lvT').textContent = title; $('#lvO').href = url; $('#lvF').src = url; $('#live').showModal(); }
$('#live').addEventListener('close', () => { $('#lvF').src = 'about:blank'; });
$('#sheet').addEventListener('close', () => $('#shM').replaceChildren());
$$('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
$('#share').onclick = async () => {
  const url = 'https://medialife.ai/deck/';
  if (navigator.share && flow) { navigator.share({ title: 'MEDIALIFE', url }).catch(() => {}); return; }
  try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { toast(url); }
};
let tt; function toast(s) { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2200); }

/* ------------------------------------------------ start */
function startFlow() {
  const vio = new IntersectionObserver((es) => { es.forEach((e) => e.isIntersecting ? inView.add(e.target) : inView.delete(e.target)); scanVideos(); }, { threshold: .25 });
  $$('main video').forEach((v) => vio.observe(v));
  const aio = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('seen'); aio.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px' });
  $$('[data-a]').forEach((a) => { a.style.setProperty('--i', 0); aio.observe(a); });
  const sio = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { const i = slides.indexOf(e.target); mark(i); scenes(i); } }), { rootMargin: '-45% 0px -50% 0px' });
  slides.forEach((s) => sio.observe(s));
  if (location.hash) requestAnimationFrame(() => slides[byHash()].scrollIntoView({ behavior: 'instant' }));
}
if (still) setStill(true);
if (pdf) $$('img[loading=lazy]').forEach((i) => { i.loading = 'eager'; });
else if (flow) startFlow();
else go(byHash());
// turning a tablet or resizing across the line needs the other layout
small.addEventListener('change', () => { if (!pdf && !document.fullscreenElement && small.matches !== flow) location.reload(); });
