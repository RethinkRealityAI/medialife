// Prints public/deck/ to public/deck/MEDIALIFE-Deck.pdf: one 1600x900 page per slide, stills instead of clips,
// text and links stay live. Needs Playwright (npm i -g playwright && npx playwright install chromium).
//   npx serve public -l 8200      (any static server for public/)
//   node scripts/build-deck-pdf.mjs [http://localhost:8200]
// Chrome stores WebP pictures uncompressed (a 50 MB file), so each one becomes a JPEG at its printed size first.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] || 'http://localhost:8200';
const out = fileURLToPath(new URL('../public/deck/MEDIALIFE-Deck.pdf', import.meta.url));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(`${base}/deck/?pdf`, { waitUntil: 'networkidle' });
await page.emulateMedia({ media: 'screen' });
await page.evaluate(async (site) => {
  // links in a file must be full addresses; links between slides stay inside the document
  document.querySelectorAll('main a[href]').forEach((a) => {
    const h = a.getAttribute('href');
    if (h.startsWith('/')) a.href = site + h;
    else if (!/^(#|https?:|mailto:)/.test(h)) a.href = `${site}/deck/${h}`;
  });
  const shrink = async (src, w, h, cover) => {
    const i = new Image(); i.src = src; await i.decode();
    const k = Math.min(1, 1.7 * (cover ? Math.max : Math.min)(w / i.naturalWidth, h / i.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height);
    const px = g.getImageData(0, 0, c.width, c.height).data; let clear = false;
    for (let p = 3; p < px.length; p += 4) if (px[p] < 250) { clear = true; break; }
    return clear ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', .84);
  };
  await Promise.all([...document.querySelectorAll('main img')].filter((i) => !/\.svg/.test(i.src)).map(async (i) => {
    i.src = await shrink(i.src, i.offsetWidth, i.offsetHeight, getComputedStyle(i).objectFit !== 'contain');
  }));
  // Chrome does not print video posters reliably, so each clip's still becomes its background
  await Promise.all([...document.querySelectorAll('main video')].map(async (v) => {
    const css = getComputedStyle(v), still = await shrink(v.poster, v.offsetWidth, v.offsetHeight, true);
    Object.assign(v.style, { backgroundImage: `url("${still}")`, backgroundSize: css.objectFit, backgroundPosition: css.objectPosition, backgroundRepeat: 'no-repeat' });
    if (css.width === 'auto' || !css.aspectRatio.includes('/')) v.style.width = `${v.offsetWidth}px`;
    v.removeAttribute('poster');
  }));
  await document.fonts.ready;
  await Promise.all([...document.images].map((i) => i.decode().catch(() => console.error('missing', i.src))));
}, 'https://medialife.ai');
await page.pdf({ path: out, width: '1600px', height: '899.9px', printBackground: true, tagged: true, outline: false });
await browser.close();
// Chrome rounds the page up a hair, which shows as a white line at the bottom: crop it (same length, so offsets hold)
writeFileSync(out, readFileSync(out, 'latin1').replaceAll('[0 0 1200 675.12]', '[0 .2 1200 675.1]'), 'latin1');
console.log('wrote', out);
