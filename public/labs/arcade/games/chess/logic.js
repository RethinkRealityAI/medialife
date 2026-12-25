// Chess rules and the house's search. Ported from the client's own AR-Games (games/chess/logic.ts) to plain JS:
// same move generation, tables and negamax, on an int board with make / unmake and a search that runs in slices.
// Squares: a1 = 0 .. h8 = 63 (rank * 8 + file). Side 0 = white, 1 = black.
// A piece is type | side << 3, type 1..6 = P N B R Q K, 0 = empty.
export const FILE = (s) => s & 7, RANK = (s) => s >> 3, SQ = (r, f) => r * 8 + f;
const CH = '.PNBRQK..pnbrqk';
export const START = 'RNBQKBNRPPPPPPPP................................pppppppprnbqkbnr';
export const typeOf = (p) => p & 7, sideOf = (p) => p >> 3;
export const squareName = (s) => 'abcdefgh'[FILE(s)] + (RANK(s) + 1);

/** Public position <-> search position. pos = { board: 64 chars, cast: bits 1 K 2 Q 4 k 8 q, ep: square or -1, half } */
export function unpack(p, side) {
  const sq = new Uint8Array(64);
  for (let i = 0; i < 64; i++) { const k = CH.indexOf(p.board[i]); sq[i] = p.board[i] === '.' ? 0 : k; }
  return { sq, cast: p.cast, ep: p.ep, half: p.half, side };
}
export const packBoard = (sq) => { let s = ''; for (let i = 0; i < 64; i++) s += CH[sq[i]]; return s; };

// knight / king steps and sliding rays per square, built once
const N_D = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const B_D = [[1, 1], [1, -1], [-1, 1], [-1, -1]], R_D = [[1, 0], [-1, 0], [0, 1], [0, -1]], K_D = [...B_D, ...R_D];
const step = (ds) => Array.from({ length: 64 }, (_, s) => ds.map(([a, b]) => [RANK(s) + a, FILE(s) + b]).filter(([r, f]) => r >= 0 && r < 8 && f >= 0 && f < 8).map(([r, f]) => SQ(r, f)));
const rays = (ds) => Array.from({ length: 64 }, (_, s) => ds.map(([a, b]) => { const o = []; let r = RANK(s) + a, f = FILE(s) + b; while (r >= 0 && r < 8 && f >= 0 && f < 8) { o.push(SQ(r, f)); r += a; f += b; } return o; }).filter((o) => o.length));
const KN = step(N_D), KG = step(K_D), BR = rays(B_D), RR = rays(R_D), QR = rays(K_D);

export function attacked(sq, s, by) {
  const c = by << 3, r = RANK(s), f = FILE(s), pr = by ? r + 1 : r - 1;
  if (pr >= 0 && pr < 8) { if (f > 0 && sq[pr * 8 + f - 1] === (c | 1)) return true; if (f < 7 && sq[pr * 8 + f + 1] === (c | 1)) return true; }
  const kn = KN[s]; for (let i = 0; i < kn.length; i++) if (sq[kn[i]] === (c | 2)) return true;
  const kg = KG[s]; for (let i = 0; i < kg.length; i++) if (sq[kg[i]] === (c | 6)) return true;
  for (const [set, t] of [[BR[s], 3], [RR[s], 4]]) for (let i = 0; i < set.length; i++) {
    const ray = set[i];
    for (let j = 0; j < ray.length; j++) { const p = sq[ray[j]]; if (p) { if (p === (c | t) || p === (c | 5)) return true; break; } }
  }
  return false;
}
export const kingSq = (sq, side) => sq.indexOf((side << 3) | 6);
export const inCheck = (b, side = b.side) => attacked(b.sq, kingSq(b.sq, side), side ^ 1);

// a move is an int: from | to << 6 | flag << 12 | promoted type << 15
export const FL = { NONE: 0, DOUBLE: 1, EP: 2, CK: 3, CQ: 4 };
const M = (f, t, fl = 0, pr = 0) => f | (t << 6) | (fl << 12) | (pr << 15);
export const mFrom = (m) => m & 63, mTo = (m) => (m >> 6) & 63, mFlag = (m) => (m >> 12) & 7, mPromo = (m) => m >> 15;

function pseudo(b, capsOnly) {
  const { sq, side } = b, out = [], c = side << 3, dir = side ? -8 : 8, home = side ? 6 : 1, last = side ? 0 : 7;
  const pawn = (f, t, fl) => { if (RANK(t) === last) out.push(M(f, t, 0, 5), M(f, t, 0, 4), M(f, t, 0, 3), M(f, t, 0, 2)); else out.push(M(f, t, fl)); };
  for (let s = 0; s < 64; s++) {
    const p = sq[s]; if (!p || p >> 3 !== side) continue;
    const t = p & 7;
    if (t === 1) {
      const one = s + dir, f = FILE(s);
      if (one >= 0 && one < 64) {
        if (!sq[one] && (!capsOnly || RANK(one) === last)) { pawn(s, one, 0); if (!capsOnly && RANK(s) === home && !sq[one + dir]) out.push(M(s, one + dir, 1)); }
        for (const d of [-1, 1]) { if (f + d < 0 || f + d > 7) continue; const to = one + d; if (sq[to] ? sq[to] >> 3 !== side : false) pawn(s, to, 0); else if (to === b.ep) out.push(M(s, to, 2)); }
      }
    } else if (t === 2 || t === 6) {
      for (const to of t === 2 ? KN[s] : KG[s]) { const q = sq[to]; if (q ? q >> 3 !== side : !capsOnly) out.push(M(s, to)); }
      if (t === 6 && !capsOnly) {
        const h = side ? 56 : 0, k = b.cast & (side ? 4 : 1), q = b.cast & (side ? 8 : 2), e = side ^ 1;
        if (s === h + 4 && (k || q) && !attacked(sq, s, e)) {
          if (k && !sq[h + 5] && !sq[h + 6] && sq[h + 7] === (c | 4) && !attacked(sq, h + 5, e) && !attacked(sq, h + 6, e)) out.push(M(s, h + 6, 3));
          if (q && !sq[h + 3] && !sq[h + 2] && !sq[h + 1] && sq[h] === (c | 4) && !attacked(sq, h + 3, e) && !attacked(sq, h + 2, e)) out.push(M(s, h + 2, 4));
        }
      }
    } else {
      for (const ray of t === 3 ? BR[s] : t === 4 ? RR[s] : QR[s]) for (let j = 0; j < ray.length; j++) {
        const q = sq[ray[j]]; if (!q) { if (!capsOnly) out.push(M(s, ray[j])); continue; }
        if (q >> 3 !== side) out.push(M(s, ray[j])); break;
      }
    }
  }
  return out;
}
const RIGHTS = new Uint8Array(64).fill(15); RIGHTS[0] = 13; RIGHTS[7] = 14; RIGHTS[4] = 12; RIGHTS[56] = 7; RIGHTS[63] = 11; RIGHTS[60] = 3;
/** Play a move in place. Returns what undo() needs. */
export function make(b, m) {
  const f = m & 63, t = (m >> 6) & 63, fl = (m >> 12) & 7, pr = m >> 15, sq = b.sq, p = sq[f], side = b.side;
  const u = { m, cap: sq[t], cast: b.cast, ep: b.ep, half: b.half };
  sq[t] = pr ? (side << 3) | pr : p; sq[f] = 0;
  if (fl === 2) { const v = t + (side ? 8 : -8); u.cap = sq[v]; sq[v] = 0; }
  else if (fl === 3) { sq[t - 1] = sq[t + 1]; sq[t + 1] = 0; } else if (fl === 4) { sq[t + 1] = sq[t - 2]; sq[t - 2] = 0; }
  b.cast &= RIGHTS[f] & RIGHTS[t]; b.ep = fl === 1 ? (f + t) >> 1 : -1; b.half = (p & 7) === 1 || u.cap ? 0 : b.half + 1; b.side ^= 1;
  return u;
}
export function undo(b, u) {
  const m = u.m, f = m & 63, t = (m >> 6) & 63, fl = (m >> 12) & 7, sq = b.sq; b.side ^= 1;
  sq[f] = m >> 15 ? (b.side << 3) | 1 : sq[t]; sq[t] = u.cap;
  if (fl === 2) { sq[t] = 0; sq[t + (b.side ? 8 : -8)] = u.cap; }
  else if (fl === 3) { sq[t + 1] = sq[t - 1]; sq[t - 1] = 0; } else if (fl === 4) { sq[t - 2] = sq[t + 1]; sq[t + 1] = 0; }
  b.cast = u.cast; b.ep = u.ep; b.half = u.half;
}
export function legal(b) {
  return pseudo(b).filter((m) => { const u = make(b, m), ok = !inCheck(b, b.side ^ 1); undo(b, u); return ok; });
}
export function perft(b, d) { if (!d) return 1; let n = 0; for (const m of legal(b)) { const u = make(b, m); n += perft(b, d - 1); undo(b, u); } return n; }

/** King against king, or with a single minor piece, or only same-coloured bishops: nobody can mate. */
export function deadPosition(sq) {
  let minors = 0, knights = 0, shade = 0;
  for (let s = 0; s < 64; s++) { const t = sq[s] & 7; if (!t || t === 6) continue; if (t === 1 || t === 4 || t === 5) return false; minors++; if (t === 2) knights++; else shade |= 1 << ((RANK(s) + FILE(s)) & 1); }
  return minors <= 1 || (!knights && shade !== 3);
}
/** Short key for the repetition rule: pieces, side, castling, and the en passant square only when it can be used. */
export function posKey(b) {
  const ep = b.ep >= 0 && legal(b).some((m) => mFlag(m) === FL.EP) ? b.ep : 64;
  let h1 = 0x811c9dc5, h2 = 0x1b873593; const mix = (v) => { h1 = Math.imul(h1 ^ v, 16777619); h2 = Math.imul(h2 + v + 1, 0x5bd1e995); h2 ^= h2 >>> 15; };
  for (let i = 0; i < 64; i++) mix(b.sq[i]); mix(b.side); mix(b.cast); mix(ep);
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}

// ---------------------------------------------------------------- the house: eval + search
const VAL = [0, 100, 320, 330, 500, 900, 0];
const PST = [null,
  [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, -20, -20, 10, 10, 5, 5, -5, -10, 0, 0, -10, -5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, 5, 10, 25, 25, 10, 5, 5, 10, 10, 20, 30, 30, 20, 10, 10, 50, 50, 50, 50, 50, 50, 50, 50, 0, 0, 0, 0, 0, 0, 0, 0],
  [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 5, 5, 0, -20, -40, -30, 5, 10, 15, 15, 10, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 10, 15, 15, 10, 0, -30, -40, -20, 0, 0, 0, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  [-20, -10, -10, -10, -10, -10, -10, -20, -10, 5, 0, 0, 0, 0, 5, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 0, 0, 0, 0, 0, 0, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  [0, 0, 0, 5, 5, 0, 0, 0, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 5, 10, 10, 10, 10, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 5, 0, 0, 0, 0, -10, -10, 5, 5, 5, 5, 5, 0, -10, 0, 0, 5, 5, 5, 5, 0, -5, -5, 0, 5, 5, 5, 5, 0, -5, -10, 0, 5, 5, 5, 5, 0, -10, -10, 0, 0, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  [20, 30, 10, 0, 0, 10, 30, 20, 20, 20, 0, 0, 0, 0, 20, 20, -10, -20, -20, -20, -20, -20, -20, -10, -20, -30, -30, -40, -40, -30, -30, -20, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30]];
function evaluate(b) {
  let s = 0, heavy = 0; const k = [0, 0];
  for (let i = 0; i < 64; i++) {
    const p = b.sq[i]; if (!p) continue; const t = p & 7, w = !(p >> 3);
    if (t === 6) { k[p >> 3] = i; continue; } if (t > 1) heavy += VAL[t];
    const v = VAL[t] + PST[t][w ? i : i ^ 56]; s += w ? v : -v;
  }
  if (heavy > 2600) s += PST[6][k[0]] - PST[6][k[1] ^ 56];
  else {   // endgame: kings come out, and the stronger side drives the other king to the edge
    const mid = (q) => Math.abs(RANK(q) * 2 - 7) + Math.abs(FILE(q) * 2 - 7), near = Math.abs(RANK(k[0]) - RANK(k[1])) + Math.abs(FILE(k[0]) - FILE(k[1]));
    if (Math.abs(s) > 250) s += s > 0 ? 6 * mid(k[1]) - 5 * near : -6 * mid(k[0]) + 5 * near; else s += 3 * (mid(k[1]) - mid(k[0]));
  }
  return b.side ? -s : s;
}
const order = (b, ms) => ms.map((m) => { const v = b.sq[mTo(m)]; return [m, (v ? 10 * VAL[v & 7] - VAL[b.sq[mFrom(m)] & 7] + 1000 : 0) + (mPromo(m) === 5 ? 8000 : 0)]; }).sort((x, y) => y[1] - x[1]).map((x) => x[0]);

/** Search as a generator: it yields every few hundred positions, so the caller decides how long to run per frame.
 *  Deepens 1, 2 .. depth and leaves the best finished answer in out.move. history: keys already seen (repetition). */
export function* search(b, { depth = 3, noise = 0, rnd = Math.random, seen = [] } = {}, out = {}) {
  let count = 0; const tick = () => (++count & 127) === 0;
  function* quiet(a, z, d) {
    let s = evaluate(b); if (s >= z || !d) return s; if (s > a) a = s;
    for (const m of order(b, pseudo(b, true))) {
      const u = make(b, m); if (inCheck(b, b.side ^ 1)) { undo(b, u); continue; }
      if (tick()) yield;
      const v = -(yield* quiet(-z, -a, d - 1)); undo(b, u); if (v > s) s = v; if (s > a) a = s; if (a >= z) break;
    }
    return s;
  }
  function* nega(d, a, z, ply) {
    if (b.half >= 100 || deadPosition(b.sq)) return 0;
    if (!d) return yield* quiet(a, z, 4);
    let best = -1e9, any = false;
    for (const m of order(b, pseudo(b))) {
      const u = make(b, m); if (inCheck(b, b.side ^ 1)) { undo(b, u); continue; }
      any = true; if (tick()) yield;
      const v = -(yield* nega(d - 1, -z, -a, ply + 1)); undo(b, u); if (v > best) best = v; if (best > a) a = best; if (a >= z) break;
    }
    return any ? best : inCheck(b) ? -100000 + ply : 0;
  }
  let roots = order(b, legal(b)); out.move = roots[0]; out.depth = 0;
  for (let d = 1; d <= depth; d++) {
    let best = -1e9; const res = [];
    for (const m of roots) {
      const u = make(b, m); let v = seen.includes(posKey(b)) ? 0 : null;
      if (v === null) v = -(yield* nega(d - 1, -1e9, -(best - noise - 1), 1));
      undo(b, u); res.push([m, v]); if (v > best) best = v;
    }
    res.sort((x, y) => y[1] - x[1]); roots = res.map((r) => r[0]);
    const pool = res.filter((r) => r[1] >= best - noise); out.move = pool[Math.floor(rnd() * pool.length)][0]; out.score = best; out.depth = d;
    if (Math.abs(best) > 90000) break;
  }
  out.done = true;
}
