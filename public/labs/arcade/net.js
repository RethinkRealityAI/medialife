// Live AR Arcade: the link between the phones around one table.
//
// Star shape: one phone is the host (it runs the rules), every guest has one link to it. A link works from the first
// second over a server RELAY (small JSON batches in a mailbox, polled) and upgrades itself to two WebRTC data channels
// ('r' reliable + ordered, 'f' lossy for motion) when they open. If they drop, it is back on the relay at once and a
// new offer goes out, with backoff. The app never has to care which one carries a message:
//   - reliable messages are numbered, acknowledged and re-sent across path changes: each arrives once, in order
//   - fast messages are never queued: the newest per `key` wins, an older one arriving late is dropped
//
// Host handover: a guest that hears nothing for 7 s looks at the room and, when the host is stale there too, claims
// the seat (session.succession says who goes first). An old host that comes back finds a higher epoch and joins as a
// guest. Reloading a tab keeps the player (pid + token in sessionStorage, per table).
//
// Server side: src/lib/arcade/server.ts. Testing: ?relay = never use WebRTC, ?nop2p = TURN servers only.

export const CODE_RE = /^[A-HJKMNP-Z2-9]{5}$/;

const API = '/api/arcade/';
const Q = new URLSearchParams(location.search);
const NO_RTC = Q.has('relay') || !window.RTCPeerConnection;
const TURN_ONLY = Q.has('nop2p');

const FLUSH = 450;          // relay: one batch about this often
const PING = 2000;          // on the data channels
const DIRECT_DEAD = 6500;   // no answer to pings: use the relay (the channels get another 6 s to recover)
const SILENT = 7000;        // guest: no sign of the host, look at the room
const GONE = 10000;         // host: guest not heard from
const STALE = 10000;        // server: a host silent this long can be replaced
const RELOAD = 6000;        // a host whose page closed gets this long to come back (it may be a reload)
const RANK = 2500;          // each step down the succession waits this much longer
const RESEND = 7000;        // relay: not acknowledged, send again
const MAX_CHANNEL = 60000;  // bytes per data channel message (bigger ones take the relay)
const MAX_RELAY = 180000;   // bytes per POST (the server takes 200 KB)

const now = () => Date.now();
const enc = new TextEncoder();
const bytes = (s) => enc.encode(s).length;
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b & 255).toString(36).padStart(2, '0')).join('');
const fail = (code, message) => Object.assign(new Error(message || code), { code });

const memory = {
  key: (code) => `arcade:${code}`,
  get(code) { try { return JSON.parse(sessionStorage.getItem(this.key(code))); } catch (e) { return null; } },
  set(code, v) { try { sessionStorage.setItem(this.key(code), JSON.stringify(v)); } catch (e) { /* private mode */ } },
  drop(code) { try { sessionStorage.removeItem(this.key(code)); } catch (e) { /* private mode */ } },
};

async function call(path, { method = 'GET', body, token, keepalive } = {}) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000);
  try {
    const headers = {};
    if (token) headers['x-arcade-token'] = token;
    if (body != null) headers['content-type'] = 'application/json';
    const res = await fetch(API + path, { method, headers, body: body == null ? undefined : typeof body === 'string' ? body : JSON.stringify(body), cache: 'no-store', keepalive, signal: stop.signal });
    let j = null; try { j = await res.json(); } catch (e) { /* not ours (a proxy page) */ }
    if (res.ok && j) return j;
    throw Object.assign(fail('network', `HTTP ${res.status}`), { status: res.status, body: j });
  } catch (e) {
    throw e.code === 'network' ? e : fail('network', String(e && e.message || e));
  } finally { clearTimeout(timer); }
}
const why = (e) => (e.body && e.body.error) || '';

/** ICE gathering done, or good enough: `ms` at most, and shortly after the first address the internet can reach. */
function gathered(pc, wantRelay, ms = 1500) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((res) => {
    let soon = 0;
    const t = setTimeout(done, ms);
    function done() { clearTimeout(t); clearTimeout(soon); pc.removeEventListener('icecandidate', on); pc.removeEventListener('icegatheringstatechange', on); res(); }
    function on(e) {
      if (pc.iceGatheringState === 'complete') return done();
      const c = e.candidate && e.candidate.candidate;
      if (c && !soon && (wantRelay ? / typ relay/ : / typ (srflx|relay)/).test(c)) soon = setTimeout(done, 250);
    }
    pc.addEventListener('icecandidate', on); pc.addEventListener('icegatheringstatechange', on);
  });
}

// ---------------------------------------------------------------- one link (host <-> one guest), both ends
let genClock = 0;
class Link {
  constructor(pid, name) {
    this.pid = pid; this.name = name || 'Player';
    this.on = false; this.link = 'lost'; this.rtt = null;   // what the app reads
    this.inst = ''; this.old = new Set();                   // the other page's id: changes when it reloads
    this.after = 0;                                         // my place in the relay lane
    this.expectBy = 0; this.fails = 0; this.offerAt = 0; this.openAt = 0;
    this.pc = null; this.r = null; this.f = null; this.pcId = ''; this.pcAt = 0;
    this.direct = false; this.heardAt = now(); this.pongAt = 0; this.pingAt = 0; this.sentAt = 0; this.trafficAt = 0;
    this.fresh();
  }
  /** Forget everything in flight, both ways, and start a new numbered stream. */
  fresh() { this.renew(); this.rxGen = 0; this.rxNext = 1; this.acked = 1; this.rxHi = 0; this.rxBuf = new Map(); this.seen = new Map(); this.ackDue = 0; this.gapAt = 0; }
  renew() { this.gen = genClock = Math.max(genClock + 1, now()); this.seq = 0; this.out = []; this.fast = new Map(); this.ctl = {}; }
}

// ---------------------------------------------------------------- the session
class Session {
  constructor(code, { pid, token, ice }, name) {
    this.code = code; this.me = pid; this.name = name;
    this.isHost = false; this.hostPid = null; this.epoch = 0; this.link = 'connecting';
    this.peers = new Map(); this.succession = [];
    this._token = token; this._inst = rid(); this._ice = ice || []; this._iceAt = now();
    this._subs = new Map(); this._early = []; this._live = false;
    this._closed = false; this._turn = 0; this._fseq = now();   // (keeps counting up across a reload)
    this._errs = 0; this._bad = 0; this._pollOkAt = now(); this._roomAt = 0; this._needRoom = false; this._suspectUntil = 0;
    this._beatSeen = 0; this._canSince = 0; this._claimAt = 0; this._claiming = false; this._beatAt = 0; this._beating = false; this._joinAt = now(); this._startAt = now();
    this._flushTimer = 0; this._flushing = false; this._flushedAt = 0; this._flushErrs = 0;
    this._n = { polls: 0, posts: 0, beats: 0, errors: 0, offers: 0, opens: 0, drops: 0, relayIn: 0, relayOut: 0, directIn: 0, directOut: 0, fastDropped: 0, resent: 0, handovers: 0 };
    memory.set(code, { pid, token });
  }

  // ---- public
  on(type, fn) {
    if (!this._subs.has(type)) this._subs.set(type, new Set());
    this._subs.get(type).add(fn);
    // nothing is lost between `await joinRoom()` and the app's first on(): hand it over once its handlers are set
    if (!this._live && !this._waking) { this._waking = true; queueMicrotask(() => { this._live = true; const q = this._early; this._early = []; for (const a of q) this._emit(...a); }); }
    return () => this._subs.get(type).delete(fn);
  }
  /** Returns false when it can't be delivered (nobody there, too big, a lossy message that was skipped). */
  send(to, data, { fast = false, key = '' } = {}) {
    if (this._closed) return false;
    const json = JSON.stringify(data);
    if (json === undefined) return false;
    if (to === this.me || (to === 'host' && this.isHost)) { queueMicrotask(() => { if (!this._closed) this._emit('msg', this.me, JSON.parse(json)); }); return true; }
    let links;
    if (this.isHost) links = to === 'all' ? [...this.peers.values()].filter((l) => l.on) : [this.peers.get(to)].filter((l) => l && l.on);
    else links = to === 'host' || to === this.hostPid ? [this.peers.get(this.hostPid)].filter(Boolean) : [];
    const size = bytes(json);
    if (size > (fast ? MAX_CHANNEL : MAX_RELAY) - 2000) { console.warn(`[arcade net] message of ${size} bytes is too big, not sent`); return false; }
    let ok = links.length > 0 || (this.isHost && to === 'all');
    for (const l of links) ok = (fast ? this._sendFast(l, String(key), json) : this._sendSure(l, json, size)) && ok;
    return ok;
  }
  setName(name) {
    this.name = String(name || '');
    this._post({ op: 'rejoin', name: this.name }).then((j) => this._onRoom(j.room)).catch((e) => this._apiError(e));
  }
  leave() {
    if (this._closed) return Promise.resolve();
    const p = this._post({ op: 'leave' }, true).catch(() => {});
    this._stop(); memory.drop(this.code);
    return p;
  }
  stats() {
    const peers = {}; for (const l of this.peers.values()) peers[l.pid] = { link: l.link, rtt: l.rtt, unacked: l.out.length, buffered: l.r ? l.r.bufferedAmount : 0 };
    return { ...this._n, link: this.link, epoch: this.epoch, isHost: this.isHost, seconds: Math.round((now() - this._startAt) / 1000), peers };
  }

  // ---- events
  _emit(type, ...args) {
    if (!this._live) { if (this._early.length < 500) this._early.push([type, ...args]); return; }
    for (const fn of [...(this._subs.get(type) || [])]) try { fn(...args); } catch (e) { console.error(`[arcade net] '${type}' handler`, e); }
  }
  _setLink(s) { if (this.link !== s) { this.link = s; this._emit('link', s); } }

  // ---- life
  _start(room) {
    if (room.host === this.me) this._beHost(room); else this._follow(room);
    this._lastTick = now(); this._ticker = setInterval(() => this._tick(), 500);
    this._onShow = () => { if (!document.hidden) this._wake(); };
    this._onHide = (e) => {
      if (this.isHost) try { navigator.sendBeacon(API + this.code, JSON.stringify({ op: 'leave', soft: true, pid: this.me, k: this._token })); } catch (er) { /* the heartbeat runs out instead */ }
      if (!e.persisted) for (const l of this.peers.values()) if (l.pc) try { l.pc.close(); } catch (er) { /* closed */ }
    };
    document.addEventListener('visibilitychange', this._onShow); addEventListener('pageshow', this._onShow); addEventListener('online', this._onShow); addEventListener('pagehide', this._onHide);
    this._pollLoop();
  }
  _stop() {
    this._closed = true; clearInterval(this._ticker); clearTimeout(this._flushTimer);
    document.removeEventListener('visibilitychange', this._onShow); removeEventListener('pageshow', this._onShow); removeEventListener('online', this._onShow); removeEventListener('pagehide', this._onHide);
    for (const l of this.peers.values()) this._closePc(l);
    this._kick(true);
  }
  _end(reason) { if (this._closed) return; this._stop(); memory.drop(this.code); this._emit('closed', reason); }
  /** Back from the background, or the network is back: check everything now. */
  _wake() {
    if (this._closed) return;
    this._errs = 0; this._flushErrs = 0; this._needRoom = true;
    for (const l of this.peers.values()) { l.fails = 0; if (!l.pc) l.offerAt = Math.min(l.offerAt, now()); if (l.r) this._ping(l); }
    if (this.isHost) this._beat();
    clearTimeout(this._flushTimer); this._flushTimer = 0; this._schedule();
    this._kick(true);
  }

  // ---- roles
  _beHost(room) {
    const was = this.hostPid, first = !this.epoch;
    for (const l of this.peers.values()) this._closePc(l);
    this.peers.clear(); this._turn++;
    this.isHost = true; this.hostPid = this.me; this.epoch = room.epoch; this._room = room;
    this._beatAt = now(); this._joinAt = now(); this._pollOkAt = now(); this._claiming = false; this._canSince = 0;
    // everybody else at the table: a word through the relay tells them who to talk to now
    for (const [pid, [name, active]] of Object.entries(room.members)) {
      if (pid === this.me || (!active && pid !== was)) continue;
      const l = new Link(pid, name); l.expectBy = pid === was ? 0 : now() + GONE; l.ctl.hi = 1;
      this.peers.set(pid, l);
    }
    this._setLink('host');
    if (!first) { this._n.handovers++; this._emit('role', { isHost: true }); this._emit('host', { hostPid: this.me, epoch: this.epoch }); }
    if (was && was !== this.me) this._emit(room.members[was] ? 'gone' : 'left', { pid: was });
    this._schedule(); this._kick();
  }
  _follow(room) {
    const wasHost = this.isHost, first = !this.epoch;
    for (const l of this.peers.values()) this._closePc(l);
    this.peers.clear(); this._turn++;
    this.isHost = false; this.hostPid = room.host; this.epoch = room.epoch; this._room = room;
    this._canSince = 0; this._claiming = false; this._beatSeen = 0;
    const l = new Link(room.host, (room.members[room.host] || [])[0]); l.offerAt = now(); l.ctl.p = now();
    this.peers.set(room.host, l);
    this._setLink('connecting');
    if (!first) { this._n.handovers++; if (wasHost) this._emit('role', { isHost: false }); this._emit('host', { hostPid: room.host, epoch: room.epoch }); }
    this._schedule(); this._kick();
  }
  _onRoom(room, fromPoll) {
    if (this._closed || !room || room.epoch < this.epoch) return;
    this._room = room; this._roomAt = now();
    if (room.host === this.me) { if (!this.isHost || room.epoch !== this.epoch) return this._beHost(room); }
    else if (this.isHost || room.epoch > this.epoch) this._follow(room);
    for (const l of [...this.peers.values()]) {
      const m = room.members[l.pid];
      if (m) { if (m[0] !== l.name) { l.name = m[0]; if (this.isHost) this._emit('name', { pid: l.pid, name: l.name }); } }
      // only polls count here: a heartbeat's answer can be older than a guest who just came in
      else if (this.isHost && fromPoll) { this._closePc(l); this.peers.delete(l.pid); this._emit('left', { pid: l.pid }); }
    }
    if (!this.isHost) { if (!room.left) this._beatSeen = Math.max(this._beatSeen, now() - room.age); this._state(); this._considerClaim(room); }
  }
  _considerClaim(room) {
    const left = !room.members[room.host];
    const can = left || (this.link === 'lost' && (room.left > RELOAD || room.age > STALE));
    if (!can || document.hidden) { this._canSince = 0; return; }
    const here = (p) => p !== room.host && (p === this.me || (room.members[p] && room.members[p][1]));
    const line = [...new Set((this.succession || []).filter(here))];
    for (const p of Object.keys(room.members).filter(here).sort()) if (!line.includes(p)) line.push(p);
    if (!this._canSince) this._canSince = now();
    this._claimAt = this._canSince + line.indexOf(this.me) * RANK;
    if (now() >= this._claimAt && !this._claiming) this._claim();
  }
  async _claim() {
    this._claiming = true;
    try { const j = await this._post({ op: 'claim', e: this.epoch }); this._onRoom(j.room); }
    catch (e) { this._apiError(e); }
    this._claiming = false;
  }

  // ---- the server
  _post(body, keepalive) { this._n.posts++; return call(this.code, { method: 'POST', token: this._token, keepalive, body: typeof body === 'string' ? body : { pid: this.me, ...body } }); }
  _apiError(e) {
    if (this._closed) return;
    this._n.errors++;
    const w = why(e);
    if ((e.status === 404 && w === 'gone') || (e.status === 403 && w === 'not you')) { if (++this._bad >= 3) this._end(e.status === 404 ? 'gone' : 'removed'); return; }
    if (e.body && e.body.room) this._onRoom(e.body.room);
  }
  async _beat() {
    if (this._beating || this._closed) return;
    this._beating = true; this._beatAt = now(); this._n.beats++;
    try { const j = await this._post({ op: 'beat', e: this.epoch, on: [...this.peers.values()].filter((l) => l.on).map((l) => l.pid) }); if (this.isHost) this._onRoom(j.room); }
    catch (e) { this._beatAt = now() - 3000; this._apiError(e); }
    this._beating = false;
  }
  /** Poll now (while the server is failing, only `force` cuts the wait short). */
  _kick(force) { this._again = true; if (this._unnap && (force || this._errs < 2)) this._unnap(); }
  async _pollLoop() {
    while (!this._closed) {
      const t = now(); this._again = false;
      try { await this._poll(); this._errs = 0; }
      catch (e) { this._errs++; this._apiError(e); }
      if (this._closed) return;
      const wait = this._errs ? Math.min(10000, 1000 * 2 ** (this._errs - 1)) : this._again ? 0 : this._every();
      await new Promise((res) => { const done = () => { clearTimeout(k); this._unnap = null; res(); }; const k = setTimeout(done, Math.max(100, t + wait - now())); this._unnap = done; });
    }
  }
  _every() {
    const t = now();
    if (this.isHost) {
      let on = 0, busy = false;
      for (const l of this.peers.values()) if (l.on) { on++; if (!l.direct && t - l.trafficAt < 60000) busy = true; }
      return busy || t - this._joinAt < 120000 ? 900 : !on && t - this._joinAt > 600000 ? 4000 : 2000;
    }
    const l = this.peers.get(this.hostPid);
    if (this.link === 'direct' && !this._gap(l)) return 25000;
    if (this._canSince) return Math.max(150, Math.min(1000, this._claimAt - t));
    if (this.link === 'lost') return 1000;
    if (this.link === 'connecting' || (l.pc && !l.openAt)) return 500;
    return t - l.trafficAt < 10000 ? 600 : 1200;
  }
  _gap(l) { return l.rxBuf.size > 0 || l.rxHi >= l.rxNext; }
  async _poll() {
    const turn = this._turn, host = this.isHost, ice = now() - this._iceAt > 3 * 3600000 ? '&ice=1' : '';
    let q = `?pid=${this.me}`;
    if (host) q += `&as=host&after=${[...this.peers.values()].filter((l) => l.after).map((l) => `${l.pid}.${l.after}`).join(',')}`;
    else {
      const l = this.peers.get(this.hostPid), t = now();
      q += `&after=${l.after}`;
      if (this._needRoom || this.link !== 'relay' || t < this._suspectUntil || t - this._roomAt > 5000) q += '&room=1';
    }
    this._needRoom = false; this._n.polls++;
    const j = await call(this.code + q + ice, { token: this._token });
    if (this._closed) return;
    this._bad = 0; this._pollOkAt = now();
    if (j.ice) { this._ice = j.ice; this._iceAt = now(); }
    if (turn !== this._turn) return;   // the host changed meanwhile: read again as who I am now
    if (j.room) this._onRoom(j.room, true);
    for (const m of j.msgs) { if (this._closed) return; if (this.isHost === host) this._relayIn(m); }
  }

  // ---- the clock
  _tick() {
    const t = now(), gap = t - this._lastTick; this._lastTick = t;
    if (gap > 2500) {   // the page was frozen (background, a long load): that silence was mine, not theirs
      const d = gap - 500;
      for (const l of this.peers.values()) { l.heardAt += d; if (l.pongAt) l.pongAt += d; if (l.pcAt) l.pcAt += d; if (l.expectBy) l.expectBy += d; }
      if (this._beatSeen) this._beatSeen += d;
      this._pollOkAt += d;
      if (gap > 5000) this._wake();
    }
    if (this.isHost && t - this._beatAt >= 5000) this._beat();
    for (const l of [...this.peers.values()]) {
      if (l.r && l.openAt && t - l.pingAt >= PING - 250) this._ping(l);
      if (l.openAt && t - l.pongAt > DIRECT_DEAD + 6000) this._dropPc(l);
      else if (l.pc && !l.openAt && t - l.pcAt > (this.isHost ? 20000 : 12000)) this._dropPc(l);
      if (l.direct && l.fails && t - l.openAt > 10000) l.fails = 0;
      this._refresh(l);
      if (this._gap(l)) { if (!l.gapAt) l.gapAt = t; else if (t - l.gapAt > 400 && l.direct && !this.isHost) this._kick(); } else l.gapAt = 0;
      if (this.isHost) {
        // over the relay I only know what my last good poll told me
        if (l.on && (l.direct ? t : Math.min(t, this._pollOkAt)) - l.heardAt > GONE) { l.on = false; l.link = 'lost'; l.renew(); this._emit('gone', { pid: l.pid }); }
        else if (l.expectBy && t > l.expectBy) { l.expectBy = 0; if (!l.on) this._emit('gone', { pid: l.pid }); }
      } else {
        this._state();
        if (!l.direct && t - l.sentAt > 4000 && !l.ctl.p) { l.ctl.p = t; }
        if (!NO_RTC && !l.pc && this.link !== 'lost' && t >= l.offerAt) this._offer(l);
      }
      if (!this._closed && this._work(l)) this._schedule();
    }
  }
  /** Guest: how the link to the host stands. */
  _state() {
    if (this.isHost || this._closed) return;
    const l = this.peers.get(this.hostPid);
    const quiet = now() - Math.max(l.heardAt, this._beatSeen) > SILENT;
    const s = l.direct ? 'direct' : quiet ? 'lost' : l.on ? 'relay' : 'connecting';
    l.link = s;
    if (s !== this.link) { if (s === 'lost') { this._needRoom = true; this._kick(); } this._setLink(s); }
  }
  /** Which path a link uses right now; on a change, whatever wasn't acknowledged goes out again the new way. */
  _refresh(l) {
    const d = !!l.openAt && now() - l.pongAt < DIRECT_DEAD;
    if (this.isHost && l.on) l.link = d ? 'direct' : 'relay';
    if (d === l.direct) return;
    l.direct = d;
    if (d) { l.fast.clear(); for (const e of l.out) if (e.size <= MAX_CHANNEL - 2000) this._direct(l, e); }
    else {
      for (const e of l.out) e.t = 0;
      this._suspectUntil = now() + 8000; this._kick(); this._schedule();
    }
    this._state();
  }

  // ---- sending
  _sendSure(l, json, size) {
    if (l.out.length >= 2000) return false;
    const e = { n: ++l.seq, json, size, t: 0 };
    l.out.push(e); l.trafficAt = now();
    if (l.direct && size <= MAX_CHANNEL - 2000) this._direct(l, e); else this._schedule();
    return true;
  }
  _direct(l, e) {
    if (this._tx(l, l.r, `{"g":${l.gen},"s":[[${e.n},${e.json}]]}`)) e.t = now();
  }
  _sendFast(l, key, json) {
    const n = ++this._fseq; l.trafficAt = now();
    if (l.direct) {
      if (l.f.bufferedAmount > 48000) { this._n.fastDropped++; return false; }
      return this._tx(l, l.f, `{"f":[[${n},${JSON.stringify(key)},${json}]]}`);
    }
    if (l.fast.has(key)) this._n.fastDropped++; else if (l.fast.size >= 64) return false;
    l.fast.set(key, [n, json]); this._schedule();
    return true;
  }
  _tx(l, ch, s) {
    try { if (ch && ch.readyState === 'open') { ch.send(s); this._n.directOut++; return true; } } catch (e) { /* closing: the relay takes over */ }
    return false;
  }
  _ping(l) { l.pingAt = now(); l.acked = l.rxNext; this._tx(l, l.f, JSON.stringify({ p: now(), g: l.gen, h: l.seq, a: [l.rxGen, l.rxNext - 1] })); }
  /** Is there anything for the relay to carry on this link? */
  _work(l) {
    if (Object.keys(l.ctl).length || l.fast.size) return true;
    const t = now();
    if (!l.direct && l.ackDue && t >= l.ackDue) return true;
    return l.out.some((e) => (!l.direct || e.size > MAX_CHANNEL - 2000) && (!e.t || t - e.t > RESEND));
  }
  _schedule() {
    if (this._flushTimer || this._flushing || this._closed) return;
    const gap = this._flushErrs ? Math.min(8000, FLUSH * 2 ** this._flushErrs) : FLUSH;
    this._flushTimer = setTimeout(() => { this._flushTimer = 0; this._flush(); }, Math.max(15, this._flushedAt + gap - now()));
  }
  async _flush() {
    if (this._flushing || this._closed) return;
    const t = now(), turn = this._turn, out = [], sent = []; let total = 0;
    for (const l of this.peers.values()) {
      if (!this._work(l) || total > MAX_RELAY * 0.8) continue;
      const head = { i: this._inst, j: l.inst, e: this.epoch, g: l.gen, h: l.seq, a: [l.rxGen, l.rxNext - 1], ...l.ctl };
      if (head.p) { head.p = t; head.rt = l.rtt; }
      const s = [], f = [], used = []; let size = 400 + (head.o || head.w ? bytes(JSON.stringify(head)) : 0);
      for (const e of l.out) {
        if (l.direct && e.size <= MAX_CHANNEL - 2000) continue;
        if (e.t && t - e.t <= RESEND) continue;
        if (total + size + e.size > MAX_RELAY && (used.length || total)) break;
        if (e.t) this._n.resent++;
        size += e.size + 12; s.push(`[${e.n},${e.json}]`); used.push(e);
      }
      for (const [k, [n, json]] of l.fast) { const z = json.length * 3 + 40; if (total + size + z > MAX_RELAY) break; size += z; f.push(`[${n},${JSON.stringify(k)},${json}]`); }
      const m = `${JSON.stringify(head).slice(0, -1)}${s.length ? `,"s":[${s}]` : ''}${f.length ? `,"f":[${f}]` : ''}}`;
      const ctl = l.ctl; l.ctl = {}; l.fast.clear(); l.ackDue = 0; l.sentAt = t; for (const e of used) e.t = t;
      out.push(`{"to":"${l.pid}","m":${m}}`); sent.push({ l, ctl, used }); total += size;
    }
    if (!out.length) return;
    this._flushing = true; this._flushedAt = t; this._n.relayOut += out.length;
    try { await this._post(`{"op":"send","pid":"${this.me}","e":${this.epoch},"out":[${out}]}`); this._flushErrs = 0; }
    catch (e) {
      this._flushErrs++;
      if (turn === this._turn) for (const x of sent) { x.l.ctl = { ...x.ctl, ...x.l.ctl }; for (const u of x.used) u.t = 0; }
      this._apiError(e);
    }
    this._flushing = false;
    if (!this._closed) for (const l of this.peers.values()) if (this._work(l)) { this._schedule(); break; }
  }

  // ---- receiving
  _relayIn({ n, from, age, m }) {
    this._n.relayIn++;
    let l = this.peers.get(from);
    if (this.isHost) {
      if (!l) {
        const who = this._room.members[from]; if (!who) return;
        l = new Link(from, who[0]); this.peers.set(from, l);
      }
      if (n <= l.after) return;
      l.after = n;
      // written for another host, or old news from a guest I don't hear any more (left over from before my reload)
      if (m.e !== this.epoch || l.old.has(m.i) || (age > 12000 && !l.on)) return;
      if (l.inst !== m.i) { this._newPage(l, m.i); this._joinAt = now(); l.on = false; }
      this._heard(l);
      if (m.j && m.j !== this._inst) { l.ctl.hi = 1; this._schedule(); return; }   // it still talks to my previous page
    } else {
      if (m.bye) { this._needRoom = true; this._kick(); return; }
      if (m.e < this.epoch) return;
      if (m.e > this.epoch) { this._follow({ host: from, epoch: m.e, members: this._room.members }); l = this.peers.get(from); }
      if (!l) return;
      if (n > l.after) l.after = n;
      if (l.old.has(m.i)) return;
      if (l.inst !== m.i) { const again = !!l.inst; this._newPage(l, m.i); if (again) { l.ctl.p = now(); this._schedule(); } }
      this._heard(l);
      if (m.j && m.j !== this._inst) return;   // for the page I was before a reload
    }
    if (m.hi && !this.isHost) { l.ctl.p = now(); this._schedule(); }
    this._in(l, m, false);
  }
  /** The other end is a page I haven't talked to (first contact, or it reloaded). */
  _newPage(l, inst) {
    if (l.inst) { l.old.add(l.inst); const { ctl } = l; this._closePc(l); l.fresh(); l.ctl = this.isHost ? {} : ctl; delete l.ctl.o; l.offerAt = now(); l.fails = 0; }
    l.inst = inst;
  }
  _heard(l) {
    l.heardAt = now(); l.expectBy = 0;
    if (!l.on) { l.on = true; l.link = l.direct ? 'direct' : 'relay'; if (this.isHost) this._emit('peer', { pid: l.pid, name: l.name }); }
    if (!this.isHost) { this._canSince = 0; this._state(); }
  }
  _in(l, m, direct) {
    if (m.a && m.a[0] === l.gen) { let k = 0; while (k < l.out.length && l.out[k].n <= m.a[1]) k++; if (k) l.out.splice(0, k); }
    if (m.p) {
      if (direct) this._tx(l, l.f, `{"q":${Number(m.p)}}`);
      else { l.ctl.q = m.p; if (m.rt && !l.direct) l.rtt = m.rt; this._schedule(); }
    }
    if (m.q) { const ms = Math.max(0, now() - m.q); if (direct) { l.rtt = l.rttDirect ? Math.round(l.rtt * 0.7 + ms * 0.3) : ms; l.rttDirect = true; l.pongAt = now(); if (!l.direct) this._refresh(l); } else if (!l.direct) { l.rtt = ms; l.rttDirect = false; } }
    if (m.o && this.isHost) this._answer(l, m.o);
    if (m.w && !this.isHost && l.pc && l.pcId === m.w[0] && l.pc.signalingState === 'have-local-offer') l.pc.setRemoteDescription({ type: 'answer', sdp: m.w[1] }).catch(() => this._dropPc(l));
    if (m.g > l.rxGen) { l.rxGen = m.g; l.rxNext = l.acked = 1; l.rxHi = 0; l.rxBuf.clear(); }
    if (m.g === l.rxGen) {
      if (m.h > l.rxHi) l.rxHi = m.h;
      if (m.s) {
        l.trafficAt = now(); if (!l.ackDue) l.ackDue = now() + 2500;
        for (const [n, d] of m.s) if (n >= l.rxNext) l.rxBuf.set(n, d);
        while (l.rxBuf.has(l.rxNext)) {
          const d = l.rxBuf.get(l.rxNext); l.rxBuf.delete(l.rxNext); l.rxNext++;
          this._emit('msg', l.pid, d);
          if (this._closed || this.peers.get(l.pid) !== l) return;
        }
        if (l.direct && l.rxNext - l.acked > 64) this._ping(l);   // (a burst: let the sender forget them soon)
      }
    }
    if (m.f) {
      l.trafficAt = now();
      for (const [n, k, d] of m.f) {
        if (n <= (l.seen.get(k) || 0)) continue;
        l.seen.set(k, n); this._emit('msg', l.pid, d);
        if (this._closed || this.peers.get(l.pid) !== l) return;
      }
    }
  }

  // ---- WebRTC
  _pc(l, id) {
    const pc = new RTCPeerConnection({ iceServers: this._ice, iceTransportPolicy: TURN_ONLY ? 'relay' : 'all' });
    this._closePc(l); l.pc = pc; l.pcId = id; l.pcAt = now();
    pc.onconnectionstatechange = () => { if (l.pc === pc && (pc.connectionState === 'failed' || pc.connectionState === 'closed')) this._dropPc(l); };
    return pc;
  }
  _channel(l, pc, ch) {
    if (ch.label === 'r') l.r = ch; else if (ch.label === 'f') l.f = ch; else return;
    const open = () => {
      if (l.pc !== pc || l.openAt || !l.r || !l.f || l.r.readyState !== 'open' || l.f.readyState !== 'open') return;
      l.openAt = l.pongAt = now(); this._n.opens++; this._heard(l); this._refresh(l); this._ping(l);
    };
    ch.onopen = open;
    ch.onclose = () => { if (l.pc === pc) this._dropPc(l); };
    ch.onmessage = (e) => {
      if (l.pc !== pc || this._closed) return;
      let m; try { m = JSON.parse(e.data); } catch (er) { return; }
      this._n.directIn++; open(); this._heard(l); this._in(l, m, true);
    };
    open();
  }
  async _describe(pc, make) {
    await pc.setLocalDescription(await make());
    await gathered(pc, TURN_ONLY || JSON.stringify(this._ice).includes('turn:'));
    const { sdp } = pc.localDescription;
    if (!/^a=candidate:/m.test(sdp)) throw new Error('no candidates');
    return sdp;
  }
  async _offer(l) {
    let pc; const id = rid();
    try {
      pc = this._pc(l, id); this._n.offers++;
      this._channel(l, pc, pc.createDataChannel('r', { ordered: true }));
      this._channel(l, pc, pc.createDataChannel('f', { ordered: false, maxRetransmits: 0 }));
      const sdp = await this._describe(pc, () => pc.createOffer());
      if (l.pc !== pc) return;
      l.pcAt = now(); l.ctl.o = [id, sdp]; this._schedule(); this._kick();
    } catch (e) { if (!pc) { l.fails++; l.offerAt = now() + 60000; } else if (l.pc === pc) this._dropPc(l); }
  }
  async _answer(l, [id, sdp]) {
    if (NO_RTC || l.pcId === id) return;
    let pc;
    try {
      pc = this._pc(l, id);
      pc.ondatachannel = (e) => { if (l.pc === pc) this._channel(l, pc, e.channel); };
      await pc.setRemoteDescription({ type: 'offer', sdp });
      const mine = await this._describe(pc, () => pc.createAnswer());
      if (l.pc !== pc) return;
      l.pcAt = now(); l.ctl.w = [id, mine]; this._schedule();
    } catch (e) { if (pc && l.pc === pc) this._dropPc(l); }
  }
  _closePc(l) {
    const { pc } = l; l.pc = l.r = l.f = null; l.pcAt = l.openAt = 0; l.pcId = '';
    if (pc) try { pc.close(); } catch (e) { /* closed */ }
  }
  /** The channels failed or dropped: carry on over the relay, and (guest) try again in a while. */
  _dropPc(l) {
    if (!l.pc || this._closed) return;
    const wasOpen = !!l.openAt; this._closePc(l);
    if (wasOpen) this._n.drops++;
    l.offerAt = now() + Math.min(60000, 1500 * 2 ** l.fails); l.fails++;
    this._refresh(l); this._kick();
  }
}

// ---------------------------------------------------------------- ways in
/** Is there a table with this code? (No credentials needed: for the join screen.) */
export async function peek(code) {
  code = String(code || '').trim().toUpperCase();
  if (!CODE_RE.test(code)) return { ok: false, players: 0, hostName: '' };
  try { const j = await call(code); return { ok: true, players: j.players, hostName: j.hostName }; }
  catch (e) { return { ok: false, players: 0, hostName: '', error: why(e) || 'network' }; }
}
/** Start a table, as its host. */
export async function openRoom({ name } = {}) {
  const j = await call('rooms', { method: 'POST', body: { name } });
  const s = new Session(j.code, j, name); s._start(j.room);
  return s;
}
/** Sit down at a table: as a guest, or as whoever this tab was before a reload (the host too, if nobody took over). */
export async function joinRoom(code, { name } = {}) {
  code = String(code || '').trim().toUpperCase();
  if (!CODE_RE.test(code)) throw fail('gone');
  const refuse = (e) => { const w = why(e); throw w === 'gone' || w === 'full' ? fail(w) : e; };
  const saved = memory.get(code);
  let who = null;
  if (saved && saved.pid && saved.token) {
    try { const j = await call(code, { method: 'POST', token: saved.token, body: { op: 'rejoin', pid: saved.pid, name, ice: true } }); who = { ...saved, ice: j.ice, room: j.room }; }
    catch (e) { if (e.status !== 403) refuse(e); memory.drop(code); }
  }
  if (!who) who = await call(code, { method: 'POST', body: { op: 'join', name } }).catch(refuse);
  let { room } = who;
  // an empty table (its host left or is long silent, nobody else is here): take it over right away
  const others = Object.entries(room.members).some(([p, m]) => p !== who.pid && p !== room.host && m[1]);
  if (room.host !== who.pid && !others && (!room.members[room.host] || room.age > STALE || room.left > RELOAD)) {
    try { room = (await call(code, { method: 'POST', token: who.token, body: { op: 'claim', pid: who.pid, e: room.epoch } })).room; }
    catch (e) { if (e.body && e.body.room) room = e.body.room; }
  }
  const s = new Session(code, who, name); s._start(room);
  return s;
}
