// Render the flyer + clue panels to PNG, then build 8th Wall image targets from them.
// node scripts/build-izigenia/render.mjs [qrUrl] [flyer,rook,...]   (don't pipe to head: EPIPE kills it mid-run)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { execFileSync } from 'node:child_process';
import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname);
const qr = process.argv[2] || 'https://medialife.ai/pitch/izigenia/case/';
const out = path.resolve(here, '../../public/pitch/izigenia/case/targets');
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1200, height: 1600 } });
const only = process.argv[3] ? process.argv[3].split(',') : ['flyer', 'rook', 'pip', 'orbi'];
for (const t of only) {
  // the printable art (with the QR) is what people see and test against; the TARGET is built from the same art with
  // the QR left blank: a QR's hundreds of identical high-contrast corners swamp the feature set and the engine
  // never found the flyer in the camera simulator with it in.
  const shoot = async (extra, file, jpg) => { await pg.goto('file://' + path.join(here, 'print.html') + `?t=${t}&qr=${encodeURIComponent(qr)}${extra}`); await pg.waitForSelector('body[data-ready="1"]', { timeout: 30000 }); await pg.screenshot(jpg ? { path: file, type: 'jpeg', quality: 88 } : { path: file }); };
  const png = path.join(here, `out-${t}.png`);
  if (t === 'flyer') { await shoot('', path.join(out, 'iz-flyer-print.jpg'), true); await shoot('&noqr', png); } else await shoot('', png);
  const r = execFileSync('python3', [path.join(here, 'build_target.py'), png, 'iz-' + t, out, '/pitch/izigenia/case/targets/', '--print-height-mm', t === 'flyer' ? '279' : '1219']).toString();
  console.log(t, r.trim().split('\n').slice(-2).join(' | '));
}
await b.close();
