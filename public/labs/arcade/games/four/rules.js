// Four in a Row, host side. Intents: { t:'drop', col, ply } and { t:'hover', col } (lossy).
import { COLS, ROWS, ORDER, cell, dropRow, winAt, scoreCol } from './logic.js';

export const meta = { id: 'four', name: 'Four in a Row', tagline: 'Drop discs, line up four', min: 1, max: 2, kind: 'versus', bot: true,
  how: ['<b>Tap a column</b> to drop a disc.', '<b>Line up four</b> across, down or diagonally before they do.'] };
const isCol = (c) => Number.isInteger(c) && c >= 0 && c < COLS;

export function createRules(api) {
  let g = null, b = null, bot = null, endAt = 0, hover = -1;
  const who = () => g.seats[g.side];
  const load = () => { b = Array.from(g.cells, (c) => (c === '.' ? -1 : +c)); bot = null; };
  const point = (col) => { if (col !== hover) { hover = col; api.fx('hover', { side: g.side, col, ply: g.ply }); } };

  function drop(col) {
    const row = dropRow(b, col); if (row < 0) return false;
    const i = cell(row, col), side = g.side; b[i] = side;
    g.cells = b.map((v) => (v < 0 ? '.' : v)).join(''); g.ply++; g.last = { col, row, side }; g.side = side ^ 1; g.turn = who(); bot = null; hover = -1;
    const win = winAt(b, i);
    if (win) { g.win = win; g.over = { winner: side, text: `Four in a row. ${api.name(g.seats[side])} wins.`, told: false }; }
    else if (b.every((v) => v >= 0)) g.over = { winner: -1, text: 'The board is full. It is a draw.', told: false };
    if (g.over) { g.turn = null; endAt = 1.6; }
    api.changed(); return true;
  }
  function think(dt) {
    if (!bot) bot = { t: 0, delay: 0.7 + Math.random() * 0.55, i: 0, best: -Infinity, cols: [], wander: false };
    bot.t += dt;
    if (bot.i < 7) { const c = ORDER[bot.i++], v = scoreCol(b, g.side, c); if (v !== null) { if (v > bot.best) { bot.best = v; bot.cols = [c]; } else if (v === bot.best) bot.cols.push(c); } return; }
    if (bot.pick === undefined) bot.pick = bot.cols[Math.floor(Math.random() * bot.cols.length)];
    if (!bot.wander && bot.t > 0.3) { bot.wander = true; point(Math.max(0, Math.min(6, bot.pick + (Math.random() < 0.5 ? -1 : 1)))); }
    if (bot.t > bot.delay - 0.25) point(bot.pick);
    if (bot.t >= bot.delay) drop(bot.pick);
  }

  return {
    start(seats, saved) {
      endAt = 0; hover = -1;
      if (saved && saved.g && saved.g.cells) { g = JSON.parse(JSON.stringify(saved.g)); load(); if (g.over && !g.over.told) endAt = 1.6; if (seats) this.setSeats(seats); }
      else { g = { seats: [...seats], side: 0, turn: seats[0], ply: 0, cells: '.'.repeat(COLS * ROWS), last: null, win: null, over: null }; load(); }
      api.changed();
    },
    setSeats(seats) { if (!g) return; g.seats = [...seats]; if (!g.over) { const was = g.turn; g.turn = who(); if (was !== g.turn) bot = null; } api.changed(); },
    intent(pid, msg) {
      if (!g || g.over || !msg || typeof msg !== 'object' || pid === 'bot' || pid !== who() || !isCol(msg.col)) return;
      if (msg.t === 'hover') point(msg.col);
      else if (msg.t === 'drop' && (msg.ply === undefined || msg.ply === g.ply)) drop(msg.col);
    },
    tick(dt) {
      if (!g) return;
      if (g.over) { if (endAt > 0 && (endAt -= dt) <= 0) { g.over.told = true; api.changed(); api.over({ winners: g.over.winner >= 0 ? [g.seats[g.over.winner]] : [], text: g.over.text }); } return; }
      if (who() === 'bot') think(dt);
    },
    get g() { return g; },
    dispose() { g = null; bot = null; },
  };
}
