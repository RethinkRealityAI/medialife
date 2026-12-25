// Hold It Together: the host's side. Everybody holds a piece of one tray; this keeps the grips, the tray and the ball.
import { LEVELS } from './levels.js';
import { K, Ball, compile, gripAngles, planeOf, follow } from './sim.js';

export const meta = { id: 'hold', name: 'Hold It Together', tagline: 'One maze, one ball, everyone holds a side', min: 1, max: 4, kind: 'coop', bot: false, levels: LEVELS.length,
  seatAngle: (seat, n) => gripAngles(Math.min(4, Math.max(1, n)))[seat] || 0,
  how: ['<b>Hold your side</b> of the tray. On your own you hold all of it.', '<b>Lift or lower your phone</b> (or drag) to tilt the tray and roll the ball.', '<b>Reach the flag</b> together and miss the holes.'] };   // where a seat's side is (0 = +z, a quarter turn = +x)

const HEARTS = 3, GATE_MAX = 6, GO_BEAT = 0.7, FALL_BEAT = 1.25, WON_BEAT = 1.7, BUILD_BEAT = 1.5, SILENT = 2.5;
const num = (v, m) => (Number.isFinite(v) ? Math.max(-m, Math.min(m, v)) : 0);
const I = (v, k) => Math.round(v * k) || 0;

export function createRules(api) {
  let g = null, lv = null, ball = null, grips = [], angles = [0], clock = 0, at = 0, since = -1, over = false, gateLeft = 0, quietRoster = 0, last = '', seatsNow = [];
  const tilt = { a: 0, b: 0, c: 0, va: 0, vb: 0, vc: 0 }, want = [0, 0, 0], hs = [];
  const present = (p) => { const x = api.players().find((q) => q.id === p); return !x || x.on !== false; };
  const people = (seats) => (seats || []).filter((p) => typeof p === 'string' && p !== 'bot').slice(0, 4);
  const newGrip = (p, old) => old || { p, held: false, h: 0, x: 0, z: 0, tx: 0, tz: 0, t: 0, k: -1, off: -2, seen: 0, at: null };
  const solo = () => grips.length <= 1;

  function layout(list) {                       // hand out the sides again; whoever is still here keeps holding
    const old = new Map(grips.map((o) => [o.p, o]));
    grips = list.map((p) => newGrip(p, old.get(p))); angles = gripAngles(grips.length);
    g.layout = grips.map((o, i) => ({ p: o.p, a: Math.round(angles[i] * 1000) / 1000 })); flags();
  }
  function flags() { g.held = grips.map((o) => (o.held ? 1 : 0)); }
  function spawn(drop) { const c = g.cp >= 0 ? lv.checks[g.cp] : lv.start; ball.put(c.x, c.z, drop ? 0.3 : K.ball); g.n++; }
  function build() {                            // the maze for g.level, from g (so another phone can do it too)
    lv = compile(g.level); ball = new Ball(lv); ball.goal = !lv.key || g.key; ball.gate = g.gate;
  }
  function phase(p) { g.phase = p; at = 0; if (p === 'gather') { since = -1; g.once = g.layout.map((l, i) => g.held[i]); } g.message = p === 'gather' ? 'Everyone grab a side' : p === 'won' ? `Level ${g.level + 1} done` : p === 'fall' ? 'Into the hole' : ''; }

  function level(i) {
    g.level = i; g.got = []; g.key = false; g.gate = false; g.cp = -1; gateLeft = 0; build(); g.goalOpen = ball.goal; spawn(false);
  }
  function finish(win) {
    if (over) return; over = true; phase('over'); g.score = score(win); api.changed();
    const n = g.cleared, lvls = `${n} level${n === 1 ? '' : 's'}`;
    api.over({ winners: win ? grips.map((o) => o.p) : [], text: win ? `You held it together for all ${n} levels.` : n ? `You held it together for ${lvls}.` : 'The ball got away. Try again.', score: g.score });
  }
  const score = (win) => g.cleared * 100 + g.gems * 25 + (win ? g.hearts * 50 : 0);

  function play(dt) {
    const r = ball.step(dt, tilt.b, tilt.c), [x, , z] = ball.p; let ch = false;
    const near = (o, d) => o && Math.hypot(x - o.x, z - o.z) < d && ball.p[1] < 0.09;
    lv.gems.forEach((o, i) => { if (!g.got.includes(i) && near(o, K.gemR)) { g.got.push(i); g.gems++; g.score = score(); ch = true; api.fx('gem', { i }); } });
    if (lv.key && !g.key && near(lv.key, K.gemR)) { g.key = true; ball.goal = g.goalOpen = true; ch = true; api.fx('key', {}); }
    lv.checks.forEach((o, i) => { if (g.cp !== i && near(o, K.checkR)) { g.cp = i; ch = true; api.fx('check', { i }); } });
    if (lv.pad) {
      if (near(lv.pad, K.padR)) { gateLeft = lv.open; if (!g.gate) { g.gate = ball.gate = true; ch = true; api.fx('gate', { open: 1 }); } }
      else if (g.gate) { gateLeft -= dt; if (gateLeft <= 0 && !ball.inGate) { gateLeft = 0; g.gate = ball.gate = false; ch = true; api.fx('gate', { open: 0 }); } }
    }
    if (r === 'goal') { g.cleared++; g.score = score(); phase('won'); ch = true; api.fx('goal', { level: g.level }); }
    if (r === 'hole') { g.hearts--; phase('fall'); ch = true; api.fx('fall', { hearts: g.hearts }); }
    if (ch) api.changed();
  }

  return {
    start(seats, saved) {
      seatsNow = people(seats); over = false; clock = 0; last = '';
      if (saved && saved.g) {
        g = JSON.parse(JSON.stringify(saved.g)); build();
        const held = new Map((g.layout || []).map((l, i) => [l.p, g.held && g.held[i]]));
        grips = []; layout(seatsNow.length ? seatsNow : g.layout.map((l) => l.p));
        for (const o of grips) if (held.get(o.p)) { o.held = true; o.seen = 0; }
        flags(); g.seats = seatsNow.slice(); at = 0; since = g.phase === 'gather' && g.once && g.once.some(Boolean) ? 0 : -1; over = g.phase === 'over';
        const s = saved.snap;
        if (s && s.b) {
          ball.p = s.b.map((v) => v / 1e4); ball.v = s.v ? s.v.map((v) => v / 1e3) : [0, 0, 0]; if (s.q) { const l = Math.hypot(...s.q) || 1; ball.q = s.q.map((v) => v / l); }
          if (s.a) { tilt.a = s.a[0] / 1000; tilt.b = s.a[1] / 1000; tilt.c = s.a[2] / 1000; }
          gateLeft = g.gate ? Math.max(1, (s.e || 0) / 100 * lv.open) : 0;
          if (g.phase === 'fall' || g.phase === 'won') ball.fell = 'hole';
        } else spawn(false);
        if (g.phase === 'build') spawn(false);
        return;
      }
      grips = []; Object.assign(tilt, { a: 0, b: 0, c: 0, va: 0, vb: 0, vc: 0 });
      g = { turn: null, seats: seatsNow.slice(), level: 0, levels: LEVELS.length, hearts: HEARTS, maxHearts: HEARTS, gems: 0, got: [], key: false, gate: false, goalOpen: true, cp: -1, phase: 'gather', layout: [], held: [], once: [], message: '', n: 0, cleared: 0, score: 0 };
      layout(seatsNow); level(0); phase('gather');
    },
    setSeats(seats) {
      seatsNow = people(seats); if (!g) return; g.seats = seatsNow.slice();
      const here = seatsNow.filter(present), stay = grips.filter((o) => here.includes(o.p)).map((o) => o.p);
      const fresh = here.filter((p) => !stay.includes(p));
      if (g.phase === 'gather' && since < 0 && fresh.length) { layout(here); g.once = g.held.slice(); }   // nothing has started yet: come straight in
      else if (stay.length !== grips.length) { const once = new Map(g.layout.map((l, i) => [l.p, g.once[i]])); layout(stay.length ? stay : here); g.once = g.layout.map((l) => once.get(l.p) || 0); }
      api.changed();
    },
    intent(pid, m) {
      if (!g || !m || typeof m !== 'object') return;
      const i = grips.findIndex((o) => o.p === pid), o = grips[i]; if (!o || over) return;
      const k = Number.isFinite(m.k) ? m.k : 0;
      const hold = () => { if (o.held) { o.k = k; return; } o.held = true; o.k = k; o.seen = clock; o.tx = o.tz = o.t = 0; flags(); if (g.phase === 'gather') { g.once[i] = 1; if (since < 0) since = 0; } api.changed(); };
      if (m.t === 'grab') { if (k > o.off) hold(); }
      else if (m.t === 'rel') { o.off = Math.max(o.off, k); if (o.held && k >= o.k) { o.held = false; o.at = null; flags(); api.changed(); } }
      else if (m.t === 'h') {
        if (k <= o.off) return;                                   // a straggler from a hold that already ended
        if (!o.held) hold(); o.seen = clock; o.k = k;
        o.t = num(m.h, 100) / 100; o.tx = num(m.x, 100) / 100; o.tz = num(m.z, 100) / 100;
        const l = Math.hypot(o.tx, o.tz); if (l > 1) { o.tx /= l; o.tz /= l; }
        o.at = Array.isArray(m.p) && m.p.length === 3 ? m.p.map((v) => Math.round(num(v, 400))) : null;
      }
    },
    tick(dt) {
      if (!g) return; clock += dt; at += dt;
      let ch = false;
      for (const o of grips) {
        if (o.held && clock - o.seen > SILENT) { o.held = false; o.at = null; ch = true; }              // the phone went quiet
        if (o.held) { o.h = o.t; o.x = o.tx; o.z = o.tz; } else { const e = Math.exp(-K.letGo * dt); o.h *= e; o.x *= e; o.z *= e; if (Math.abs(o.h) < 0.004) o.h = 0; if (Math.abs(o.x) + Math.abs(o.z) < 0.004) o.x = o.z = 0; }
      }
      if (ch) { flags(); api.changed(); }
      if ((quietRoster += dt) > 1) { quietRoster = 0; if (grips.length > 1 && grips.some((o) => !present(o.p)) && grips.some((o) => present(o.p))) this.setSeats(seatsNow); }
      if (solo()) { const o = grips[0]; want[0] = 0; want[1] = o ? o.x : 0; want[2] = o ? o.z : 0; }
      else { hs.length = grips.length; for (let i = 0; i < grips.length; i++) hs[i] = grips[i].h; planeOf(angles, hs, want); }
      if (g.phase === 'won' || g.phase === 'build' || g.phase === 'over') want[0] = want[1] = want[2] = 0;   // the tray levels itself while the maze changes
      follow(tilt, want, dt); for (const k in tilt) if (Math.abs(tilt[k]) < 2e-4) tilt[k] = 0;

      if (g.phase === 'gather') {
        if (since >= 0 || g.held.some(Boolean)) {
          if (since < 0) { since = 0; g.held.forEach((h, i) => { if (h) g.once[i] = 1; }); }
          since += dt; const all = g.once.length > 0 && g.once.every(Boolean);
          if (!all) at = 0;
          if ((all && at > GO_BEAT) || since > GATE_MAX) { phase('play'); api.changed(); api.fx('go', {}); }
        }
      } else if (g.phase === 'play') play(dt);
      else if (g.phase === 'fall') {
        ball.step(dt, tilt.b, tilt.c);
        if (at > FALL_BEAT) { if (g.hearts <= 0) finish(false); else { spawn(true); ball.gate = g.gate = false; gateLeft = 0; phase('play'); api.changed(); } }
      } else if (g.phase === 'won') {
        ball.step(dt, 0, 0);
        if (at > WON_BEAT) {
          if (g.level + 1 >= LEVELS.length) finish(true);
          else {
            const all = seatsNow.filter(present); if (all.length && all.join() !== grips.map((o) => o.p).join()) layout(all);   // latecomers take a side now
            const heart = g.hearts < HEARTS; if (heart) g.hearts++;
            level(g.level + 1); phase('build'); g.message = heart ? 'One heart back' : ''; api.changed();
          }
        }
      } else if (g.phase === 'build' && at > BUILD_BEAT) { phase('gather'); api.changed(); }
    },
    get g() { return g; },
    /** b ball (1/10000), q spin, a tray [lift, slope x, slope z], h grip heights, j the lone player's lean, i [hits, strength], e gate time left, o phones */
    make(full) {
      const s = { n: g.n, b: [I(ball.p[0], 1e4), I(ball.p[1], 1e4), I(ball.p[2], 1e4)], q: ball.q.map((v) => I(v, 1000)), a: [I(tilt.a, 1000), I(tilt.b, 1000), I(tilt.c, 1000)], h: grips.map((o) => I(o.h, 100)), i: [ball.hits, I(ball.hit, 100)] };
      if (solo() && grips[0]) s.j = [I(grips[0].x, 100), I(grips[0].z, 100)];
      if (g.gate) s.e = I(gateLeft / (lv.open || 1), 100);
      if (grips.some((o) => o.at)) s.o = grips.map((o) => o.at || 0);
      if (full) s.v = ball.v.map((v) => I(v, 1000));
      return s;
    },
    snap() { if (!g) return null; const s = this.make(false), key = JSON.stringify(s); if (key === last) return null; last = key; s.t = Math.round(clock * 1000); return s; },
    snapFull() { if (!g) return null; const s = this.make(true); s.t = Math.round(clock * 1000); return s; },
    dispose() { g = null; grips = []; },
    get dbg() { return { ball, lv, tilt, grips }; },
  };
}
