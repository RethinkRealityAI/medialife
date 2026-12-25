// Chess, host side. Intents: { t:'move', from, to, promo:'q'|'n'|'r'|'b', ply } and { t:'sel', sq } (lossy, sq -1 = none).
import { START, unpack, packBoard, legal, make, inCheck, kingSq, deadPosition, posKey, search, mFrom, mTo, mFlag, mPromo, FL, sideOf, typeOf } from './logic.js';

export const meta = { id: 'chess', name: 'Chess', tagline: 'The classic, on your table', min: 1, max: 2, kind: 'versus', bot: true,
  how: ['<b>Tap a piece,</b> then tap where it goes. The dots show its moves.', '<b>Trap their king</b> to win. Nobody around? You play the house.'] };
const PROMO = { q: 5, r: 4, b: 3, n: 2 }, LET = '.pnbrqk', int = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
const BUDGET = 6;       // ms of house thinking per tick
const now = () => performance.now();

export function createRules(api) {
  let g = null, b = null, moves = [], bot = null, endAt = 0;
  const who = () => g.seats[g.side];
  const load = () => { b = unpack(g, g.side); moves = g.over ? [] : legal(b); bot = null; };

  function fresh(seats) {
    g = { seats: [...seats], side: 0, turn: seats[0], ply: 0, board: START, cast: 15, ep: -1, half: 0, keys: [], last: null, check: -1, taken: ['', ''], over: null };
    load(); g.keys = [posKey(b)];
  }
  function finish(winner, kind) {
    const text = winner >= 0 ? `Checkmate. ${api.name(g.seats[winner])} wins.` : { stale: 'Stalemate. It is a draw.', fifty: 'Draw. Fifty moves with no capture or pawn move.', dead: 'Draw. Nobody has enough pieces left to win.', rep: 'Draw. The same position came up three times.' }[kind];
    g.over = { kind, winner, text, told: false }; g.turn = null; endAt = 1.5;
  }
  function play(m) {
    const from = mFrom(m), to = mTo(m), side = g.side, fl = mFlag(m), u = make(b, m);
    if (u.cap) g.taken[side] += LET[typeOf(u.cap)];
    g.last = { from, to, cap: u.cap ? (fl === FL.EP ? to + (side ? 8 : -8) : to) : -1, castle: fl === FL.CK ? 1 : fl === FL.CQ ? 2 : 0, promo: mPromo(m) ? LET[mPromo(m)] : '' };
    Object.assign(g, { board: packBoard(b.sq), cast: b.cast, ep: b.ep, half: b.half, side: b.side, ply: g.ply + 1 });
    g.turn = who(); g.check = inCheck(b) ? kingSq(b.sq, b.side) : -1;
    if (!b.half) g.keys = []; const key = posKey(b); g.keys.push(key);
    moves = legal(b); bot = null; sel = -1;
    if (!moves.length) finish(g.check >= 0 ? side : -1, g.check >= 0 ? 'mate' : 'stale');
    else if (deadPosition(b.sq)) finish(-1, 'dead');
    else if (g.keys.filter((k) => k === key).length >= 3) finish(-1, 'rep');
    else if (b.half >= 100) finish(-1, 'fifty');
    if (g.over) moves = [];
    api.changed();
  }
  let sel = -1;
  const select = (sq) => { if (sq === sel) return; sel = sq; api.fx('sel', { side: g.side, sq, ply: g.ply }); };

  function think(dt) {
    if (!bot) {
      const open = g.ply < 10;
      bot = { t: 0, delay: 0.8 + Math.random() * 0.7, out: {}, showed: false };
      bot.pos = unpack(g, g.side); bot.run = search(bot.pos, { depth: 3, noise: open ? 14 : 4, seen: g.keys }, bot.out);
    }
    bot.t += dt;
    const t0 = now(); while (!bot.out.done && now() - t0 < BUDGET) if (bot.run.next().done) bot.out.done = true;
    const ready = bot.out.done || (bot.out.depth >= 2 && bot.t > bot.delay + 0.7);
    if (!ready || bot.t < bot.delay - 0.35) return;
    if (!bot.showed) { bot.showed = true; bot.pick = bot.out.move; bot.go = Math.max(bot.t + 0.3, bot.delay); select(mFrom(bot.pick)); return; }   // the house lifts its piece first
    if (bot.t >= bot.go) play(bot.pick);
  }

  return {
    start(seats, saved) {
      endAt = 0; sel = -1;
      if (saved && saved.g && saved.g.board) { g = JSON.parse(JSON.stringify(saved.g)); load(); if (g.over && !g.over.told) endAt = 1.5; if (seats) this.setSeats(seats); } else fresh(seats);
      api.changed();
    },
    setSeats(seats) {
      if (!g) return; const was = g.turn; g.seats = [...seats]; if (!g.over) g.turn = who(); if (was !== g.turn) { bot = null; select(-1); } api.changed();
    },
    intent(pid, msg) {
      if (!g || g.over || !msg || typeof msg !== 'object' || pid === 'bot' || pid !== who()) return;
      if (msg.t === 'sel') { if (msg.sq === -1) select(-1); else if (int(msg.sq, 64) && b.sq[msg.sq] && sideOf(b.sq[msg.sq]) === g.side) select(msg.sq); return; }
      if (msg.t !== 'move' || !int(msg.from, 64) || !int(msg.to, 64) || (msg.ply !== undefined && msg.ply !== g.ply)) return;
      const want = typeof msg.promo === 'string' && Object.hasOwn(PROMO, msg.promo) ? PROMO[msg.promo] : 5;
      const m = moves.find((x) => mFrom(x) === msg.from && mTo(x) === msg.to && (!mPromo(x) || mPromo(x) === want));
      if (m !== undefined) play(m);
    },
    tick(dt) {
      if (!g) return;
      if (g.over) { if (endAt > 0 && (endAt -= dt) <= 0) { g.over.told = true; api.changed(); api.over({ winners: g.over.winner >= 0 ? [g.seats[g.over.winner]] : [], text: g.over.text }); } return; }
      if (who() === 'bot') think(dt);
    },
    get g() { return g; },
    dispose() { bot = null; g = null; },
  };
}
