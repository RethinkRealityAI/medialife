// Four in a Row: rules and the house's search. Ported from the client's own AR-Games to plain JS.
// 42 cells, index = row * 7 + col, row 0 at the bottom. A cell is -1 (empty), 0 or 1 (the side).
export const COLS = 7, ROWS = 6;
export const cell = (r, c) => r * COLS + c;
export const ORDER = [3, 2, 4, 1, 5, 0, 6];
const LINES = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
  const er = r + dr * 3, ec = c + dc * 3; if (er < ROWS && ec >= 0 && ec < COLS) LINES.push([0, 1, 2, 3].map((i) => cell(r + dr * i, c + dc * i)));
}
const THROUGH = Array.from({ length: 42 }, (_, i) => LINES.filter((l) => l.includes(i)));
export const lineCount = LINES.length;
export const dropRow = (b, c) => { for (let r = 0; r < ROWS; r++) if (b[cell(r, c)] < 0) return r; return -1; };
/** Every cell of every line of four through the disc just played, or null. */
export function winAt(b, i) {
  const s = b[i]; let out = null;
  for (const l of THROUGH[i]) if (b[l[0]] === s && b[l[1]] === s && b[l[2]] === s && b[l[3]] === s) { out = out || new Set(); l.forEach((x) => out.add(x)); }
  return out && [...out];
}
const wins = (b, i) => { const s = b[i]; for (const l of THROUGH[i]) if (b[l[0]] === s && b[l[1]] === s && b[l[2]] === s && b[l[3]] === s) return true; return false; };

function evaluate(b, me) {
  let s = 0; for (let r = 0; r < ROWS; r++) { const v = b[cell(r, 3)]; if (v >= 0) s += v === me ? 3 : -3; }
  for (const l of LINES) {
    let mine = 0, theirs = 0; for (let k = 0; k < 4; k++) { const v = b[l[k]]; if (v === me) mine++; else if (v >= 0) theirs++; }
    if (mine && theirs) continue;
    if (mine === 3) s += 60; else if (mine === 2) s += 8; if (theirs === 3) s -= 80; else if (theirs === 2) s -= 8;
  }
  return s;
}
function nega(b, turn, depth, a, z) {
  if (!depth) return evaluate(b, turn);
  let best = -1e9;
  for (const c of ORDER) {
    const r = dropRow(b, c); if (r < 0) continue; const i = cell(r, c); b[i] = turn;
    const v = wins(b, i) ? 1e6 + depth : -nega(b, turn ^ 1, depth - 1, -z, -a); b[i] = -1;
    if (v > best) best = v; if (best > a) a = best; if (a >= z) break;
  }
  return best === -1e9 ? 0 : best;
}
/** One column at a time, so the host can spread the work over frames. score(b, side, col) or null when full. */
export function scoreCol(b, side, c, depth = 4) {
  const r = dropRow(b, c); if (r < 0) return null; const i = cell(r, c); b[i] = side;
  const v = wins(b, i) ? 1e7 : -nega(b, side ^ 1, depth - 1, -1e9, 1e9); b[i] = -1; return v;
}
