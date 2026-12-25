import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import { namedStore, namespaceFromRequest, type ArStore } from "@/lib/ar/store.server";
import { iceServers } from "@/lib/holocast/server";

// Live AR Arcade: the meeting point for the phones around one table.
//
// The games run on the phones: one is the host, the others each have a link to it (public/labs/arcade/net.js).
// This API only introduces them (room codes, WebRTC offers and answers), relays small JSON batches when there is
// no direct path, and decides who is host when the host's phone goes away.
//
// Storage (store "arcade-<ns>", Netlify Blobs; ns = prod / preview / dev by host):
//   r/<CODE>/room        who is here, who is host, the host's last heartbeat (RoomRecord)
//   r/<CODE>/to/<pid>    host -> that member (Lane). Carries the member's token hash, so their poll is ONE read
//   r/<CODE>/up/<pid>    that member -> host (Lane)
// Each lane has a single writer, so busy tables never fight over one record. The host reads room + lanes.
//
// A member proves who they are with the secret token from create / join (header x-arcade-token, or `k` in a POST
// body for sendBeacon, which can't set headers). Members can only write to the host; only the host writes to members.

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

const open = (req: Request) => namedStore(`arcade-${namespaceFromRequest(req)}`);

// easy to read out loud and type (no 0/O, 1/I/L), the Holocast alphabet
const CODE_ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const ID_ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const CODE_RE = /^[A-HJKMNP-Z2-9]{5}$/;
const PID_RE = /^[A-Za-z0-9]{8}$/;

const LIMITS = {
  roomMs: 12 * 3600_000,
  active: 8, // people at a table at once
  members: 32, // remembered members, so someone who dropped out can come back
  activeMs: 45_000, // seen this recently = at the table (the host's heartbeat lists who it hears)
  staleMs: 10_000, // host silent this long = the seat can be claimed
  bodyBytes: 200 * 1024,
  laneMsgs: 120,
  laneBytes: 400 * 1024,
  laneMs: 20_000, // a phone that missed more than this gets the whole state again anyway
  name: 16,
};

interface Member {
  name: string;
  at: number; // last seen
  th: string; // token hash
}
interface RoomRecord {
  v: 1;
  code: string;
  createdAt: number;
  host: string;
  epoch: number; // bumps on every host change
  hostBeat: number;
  leftAt: number; // when the host's page went away (it may be a reload), 0 = it is here
  members: Record<string, Member>;
}
interface LaneMsg {
  n: number;
  from: string;
  at: number;
  size: number;
  m: unknown;
}
interface Lane {
  th: string;
  createdAt: number; // of the room
  seq: number;
  msgs: LaneMsg[];
}
type Body = Record<string, unknown>;

const roomKey = (code: string) => `r/${code}/room`;
const toKey = (code: string, pid: string) => `r/${code}/to/${pid}`;
const upKey = (code: string, pid: string) => `r/${code}/up/${pid}`;

const rand = (abc: string, n: number) => {
  const b = randomBytes(n);
  let s = "";
  for (let i = 0; i < n; i++) s += abc[b[i] % abc.length];
  return s;
};
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
function sameHash(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
const cleanName = (s: unknown) =>
  Array.from(
    (typeof s === "string" ? s.slice(0, 200) : "")
      .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/gu, " ")
      .replace(/\s+/g, " ")
      .trim(),
  )
    .slice(0, LIMITS.name)
    .join("")
    .trim() || "Player";

/** Thrown inside an update to answer without writing. */
class Refusal extends Error {
  status: number;
  body: Body;
  constructor(status: number, body: Body) {
    super("refused");
    this.status = status;
    this.body = body;
  }
}
async function guard(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof Refusal) return json({ ok: false, ...err.body }, err.status);
    throw err;
  }
}
const gone = () => new Refusal(404, { error: "gone" });

/* ── the record ─────────────────────────────────────────────────────────── */

const expired = (createdAt: number) => Date.now() - createdAt > LIMITS.roomMs;
const member = (r: RoomRecord, pid: string): Member | null =>
  Object.hasOwn(r.members, pid) ? r.members[pid] : null;
const isActive = (m: Member, now: number) => now - m.at < LIMITS.activeMs;
const actives = (r: RoomRecord, now: number) =>
  Object.values(r.members).filter((m) => isActive(m, now)).length;
const hostStale = (r: RoomRecord, now: number) => r.leftAt > 0 || now - r.hostBeat > LIMITS.staleMs;

async function readTwice<T>(st: ArStore, key: string): Promise<T | null> {
  const v = await st.getJSON<T>(key);
  if (v) return v;
  // the dev file store can read a record while it is half written; a room that is really gone costs one more read
  await new Promise((r) => setTimeout(r, 40));
  return st.getJSON<T>(key);
}
async function dropRoom(st: ArStore, code: string) {
  for (const k of await st.list(`r/${code}/`)) await st.del(k).catch(() => undefined);
}
async function loadRoom(st: ArStore, code: string): Promise<RoomRecord> {
  if (!CODE_RE.test(code)) throw gone();
  const r = await readTwice<RoomRecord>(st, roomKey(code));
  if (!r || expired(r.createdAt)) throw gone();
  return r;
}
/** Change the room as `pid` (token checked on the very record being changed). */
function changeRoom(
  st: ArStore,
  code: string,
  who: { pid: string; token: string } | null,
  fn: (r: RoomRecord, now: number) => void,
): Promise<RoomRecord> {
  return st.update<RoomRecord>(roomKey(code), (r) => {
    if (!r || expired(r.createdAt)) throw gone();
    if (who) authorise(r, who.pid, who.token);
    fn(r, Date.now());
    return r;
  });
}
function authorise(r: RoomRecord, pid: string, token: string): Member {
  const m = PID_RE.test(pid) ? member(r, pid) : null;
  if (!m || !token || !sameHash(hash(token), m.th)) throw new Refusal(403, { error: "not you" });
  return m;
}

/** What members get to know: who is here, who is host, ms since the host was heard, ms since it left (0 = here). */
function info(r: RoomRecord) {
  const now = Date.now();
  const members: Record<string, [string, 0 | 1]> = {};
  for (const [pid, m] of Object.entries(r.members))
    members[pid] = [m.name, isActive(m, now) ? 1 : 0];
  return {
    host: r.host,
    epoch: r.epoch,
    age: now - r.hostBeat,
    left: r.leftAt ? now - r.leftAt + 1 : 0,
    members,
  };
}

/* ── lanes ──────────────────────────────────────────────────────────────── */

const newLane = (th: string, createdAt: number): Lane => ({ th, createdAt, seq: 0, msgs: [] });

async function push(st: ArStore, key: string, base: Lane, from: string, m: unknown, size: number) {
  await st.update<Lane>(key, (cur) => {
    const lane = cur ?? base;
    const now = Date.now();
    lane.msgs = lane.msgs.filter((x) => now - x.at < LIMITS.laneMs);
    // time-based, so a lane that is made again never counts below a reader's place in the old one
    lane.seq = Math.max(lane.seq + 1, now);
    lane.msgs.push({ n: lane.seq, from, at: now, size, m });
    let bytes = lane.msgs.reduce((a, x) => a + x.size, 0);
    while (lane.msgs.length > LIMITS.laneMsgs || (bytes > LIMITS.laneBytes && lane.msgs.length > 1))
      bytes -= lane.msgs.shift()!.size;
    return lane;
  });
}
const unread = (lane: Lane | null, after: number) => {
  const now = Date.now();
  return (lane?.msgs ?? [])
    .filter((x) => x.n > after && now - x.at < LIMITS.laneMs)
    .map((x) => ({ n: x.n, from: x.from, age: now - x.at, m: x.m }));
};

/* ── ICE servers (STUN, and Cloudflare TURN when the site has keys) ─────── */

let iceCache: { at: number; list: unknown[] } | null = null;
async function ice(): Promise<unknown[]> {
  // TURN credentials last 6 h; sharing one set for a few minutes saves a call to Cloudflare per join
  if (iceCache && Date.now() - iceCache.at < 10 * 60_000) return iceCache.list;
  const slow = new Promise<null>((r) => setTimeout(() => r(null), 2500));
  const list = await Promise.race([iceServers().catch(() => null), slow]);
  if (!list) return [{ urls: "stun:stun.l.google.com:19302" }];
  iceCache = { at: Date.now(), list };
  return list;
}

/* ── handlers ───────────────────────────────────────────────────────────── */

async function readBody(req: Request): Promise<Body> {
  if (Number(req.headers.get("content-length") ?? 0) > LIMITS.bodyBytes)
    throw new Refusal(413, { error: "too big" });
  const text = await req.text();
  if (Buffer.byteLength(text) > LIMITS.bodyBytes) throw new Refusal(413, { error: "too big" });
  try {
    const b: unknown = text ? JSON.parse(text) : {};
    if (b && typeof b === "object" && !Array.isArray(b)) return b as Body;
  } catch {
    /* below */
  }
  throw new Refusal(400, { error: "bad json" });
}

/** Now and then, tidy away a few tables from earlier days. */
async function sweep(st: ArStore) {
  if (Math.random() > 0.12) return;
  const codes = [...new Set((await st.list("r/")).map((k) => k.split("/")[1]))];
  const start = Math.floor(Math.random() * Math.max(1, codes.length));
  for (const code of codes.slice(start, start + 6)) {
    const r = await st.getJSON<RoomRecord>(roomKey(code));
    if (r && expired(r.createdAt)) await dropRoom(st, code);
  }
}

/** POST /api/arcade/rooms { name }: a new table, with the caller as host. */
export function createRoom(req: Request): Promise<Response> {
  return guard(async () => {
    const b = await readBody(req);
    const st = await open(req);
    const pid = rand(ID_ABC, 8);
    const token = rand(ID_ABC, 28);
    const th = hash(token);
    for (let i = 0; i < 6; i++) {
      const code = rand(CODE_ABC, 5);
      const old = await st.getJSON<RoomRecord>(roomKey(code));
      if (old && !expired(old.createdAt)) continue;
      if (old) await dropRoom(st, code);
      const now = Date.now();
      const room: RoomRecord = {
        v: 1,
        code,
        createdAt: now,
        host: pid,
        epoch: 1,
        hostBeat: now,
        leftAt: 0,
        members: { [pid]: { name: cleanName(b.name), at: now, th } },
      };
      await st.setJSON(roomKey(code), room);
      const [servers] = await Promise.all([
        ice(),
        st.setJSON(toKey(code, pid), newLane(th, now)),
        sweep(st).catch(() => undefined),
      ]);
      return json({ ok: true, code, pid, token, ice: servers, room: info(room) }, 201);
    }
    return json({ ok: false, error: "try again" }, 503);
  });
}

/**
 * GET /api/arcade/<CODE>
 *   no credentials                                 peek: { ok, players, hostName }
 *   ?pid=..&after=<n>[&room=1][&ice=1]             my mailbox (one read; two with room=1)
 *   ?pid=..&as=host&after=<pid>.<n>,<pid>.<n>      the host's: every member's lane, always with the room
 */
export function getRoom(req: Request, code: string): Promise<Response> {
  return guard(async () => {
    if (!CODE_RE.test(code)) throw gone();
    const st = await open(req);
    const q = new URL(req.url).searchParams;
    const pid = q.get("pid") ?? "";
    const token = req.headers.get("x-arcade-token") ?? "";
    if (!pid && !token) {
      const r = await loadRoom(st, code);
      const now = Date.now();
      return json({ ok: true, players: actives(r, now), hostName: member(r, r.host)?.name ?? "" });
    }
    if (!PID_RE.test(pid) || !token) throw new Refusal(403, { error: "not you" });
    const after = q.get("after") ?? "";
    const servers = q.get("ice") === "1" ? ice() : undefined;

    if (q.get("as") === "host") {
      const r = await loadRoom(st, code);
      authorise(r, pid, token);
      if (r.host !== pid) return json({ ok: false, error: "not host", room: info(r) }, 409);
      const place = new Map<string, number>();
      for (const part of after.slice(0, 2000).split(",")) {
        const [p, n] = part.split(".");
        if (PID_RE.test(p)) place.set(p, Number(n) || 0);
      }
      const others = Object.keys(r.members).filter((p) => p !== pid);
      const lanes = await Promise.all(others.map((p) => st.getJSON<Lane>(upKey(code, p))));
      const msgs = lanes.flatMap((lane, i) => unread(lane, place.get(others[i]) ?? 0));
      return json({ ok: true, msgs, room: info(r), ice: await servers });
    }

    const [lane, r] = await Promise.all([
      st.getJSON<Lane>(toKey(code, pid)),
      q.get("room") === "1" ? loadRoom(st, code) : null,
    ]);
    if (lane) {
      if (expired(lane.createdAt)) throw gone();
      if (!sameHash(hash(token), lane.th)) throw new Refusal(403, { error: "not you" });
    }
    // no lane (or a room to describe): the room record says whether this is still a member
    const room = r ?? (lane ? null : await loadRoom(st, code));
    if (room) authorise(room, pid, token);
    return json({
      ok: true,
      msgs: unread(lane, Number(after) || 0),
      room: r ? info(r) : undefined,
      ice: await servers,
    });
  });
}

/**
 * POST /api/arcade/<CODE> { op, pid, k? (token, when there is no header), ... }
 *   join   { name }                       a new member -> { pid, token, ice, room }
 *   rejoin { name?, ice? }                the same member again (a reload, a new name)
 *   send   { e, out: [{ to, m }] }        relay: members reach the host only, the host reaches members
 *   beat   { e, on: [pid], name? }        the host is alive, and who it hears
 *   claim  { e }                          become host: only while the epoch matches and the host is stale
 *   leave  { soft? }                      gone for good; soft = the page is closing (may be a reload)
 */
export function postRoom(req: Request, code: string): Promise<Response> {
  return guard(async () => {
    if (!CODE_RE.test(code)) throw gone();
    const b = await readBody(req);
    const st = await open(req);
    if (b.op === "join") return join(st, code, b);
    const pid = typeof b.pid === "string" ? b.pid : "";
    const token = req.headers.get("x-arcade-token") ?? (typeof b.k === "string" ? b.k : "");
    if (!PID_RE.test(pid) || !token) throw new Refusal(403, { error: "not you" });
    const who = { pid, token };
    switch (b.op) {
      case "send":
        return send(st, code, who, b);
      case "rejoin": {
        const r = await changeRoom(st, code, who, (x, now) => {
          const m = x.members[pid];
          if (!isActive(m, now) && actives(x, now) >= LIMITS.active)
            throw new Refusal(409, { error: "full" });
          m.at = now;
          if (typeof b.name === "string") m.name = cleanName(b.name);
          if (x.host === pid) {
            x.hostBeat = now;
            x.leftAt = 0;
          }
        });
        return json({ ok: true, room: info(r), ice: b.ice ? await ice() : undefined });
      }
      case "beat": {
        const on = Array.isArray(b.on) ? b.on.slice(0, LIMITS.members) : [];
        const r = await changeRoom(st, code, who, (x, now) => {
          if (x.host !== pid || x.epoch !== b.e)
            throw new Refusal(409, { error: "not host", room: info(x) });
          x.hostBeat = now;
          x.leftAt = 0;
          x.members[pid].at = now;
          if (typeof b.name === "string") x.members[pid].name = cleanName(b.name);
          for (const p of on) {
            const m = typeof p === "string" ? member(x, p) : null;
            if (m) m.at = now;
          }
        });
        return json({ ok: true, room: info(r) });
      }
      case "claim": {
        await changeRoom(st, code, who, (x, now) => {
          if (x.host === pid && x.epoch !== b.e) return; // an earlier claim whose answer got lost
          if (x.epoch !== b.e || !hostStale(x, now))
            throw new Refusal(409, { error: "not now", room: info(x) });
          x.host = pid;
          x.epoch++;
          x.hostBeat = now;
          x.leftAt = 0;
          x.members[pid].at = now;
        });
        // read back: under heavy contention update() can give up without writing
        const r = await loadRoom(st, code);
        return json({ ok: r.host === pid, room: info(r) }, r.host === pid ? 200 : 409);
      }
      case "leave": {
        const soft = b.soft === true;
        const r = await changeRoom(st, code, who, (x) => {
          if (x.host === pid) x.leftAt = Date.now();
          else if (soft) throw new Refusal(200, { ok: true });
          if (!soft) delete x.members[pid];
        });
        if (soft) return json({ ok: true });
        // the host said goodbye: nudge everybody to look at the room, so the next one takes over at once
        const now = Date.now();
        const rest = r.host === pid ? Object.keys(r.members) : [];
        await Promise.all([
          st.del(toKey(code, pid)),
          st.del(upKey(code, pid)),
          ...rest
            .filter((p) => isActive(r.members[p], now))
            .map((p) =>
              push(
                st,
                toKey(code, p),
                newLane(r.members[p].th, r.createdAt),
                pid,
                { e: r.epoch, bye: 1 },
                20,
              ),
            ),
        ]);
        return json({ ok: true });
      }
      default:
        return json({ ok: false, error: "unknown op" }, 400);
    }
  });
}

async function join(st: ArStore, code: string, b: Body): Promise<Response> {
  const pid = rand(ID_ABC, 8);
  const token = rand(ID_ABC, 28);
  const th = hash(token);
  await loadRoom(st, code);
  const dropped: string[] = [];
  const r = await changeRoom(st, code, null, (x, now) => {
    if (actives(x, now) >= LIMITS.active) throw new Refusal(409, { error: "full" });
    // forget whoever has been away longest, never the host
    dropped.length = 0;
    const away = Object.keys(x.members)
      .filter((p) => p !== x.host)
      .sort((p, q) => x.members[p].at - x.members[q].at);
    while (Object.keys(x.members).length >= LIMITS.members && away.length) {
      const p = away.shift()!;
      dropped.push(p);
      delete x.members[p];
    }
    x.members[pid] = { name: cleanName(b.name), at: now, th };
  });
  const [servers] = await Promise.all([
    ice(),
    st.setJSON(toKey(code, pid), newLane(th, r.createdAt)),
    ...dropped.flatMap((p) => [st.del(toKey(code, p)), st.del(upKey(code, p))]),
  ]);
  return json({ ok: true, code, pid, token, ice: servers, room: info(r) }, 201);
}

async function send(
  st: ArStore,
  code: string,
  who: { pid: string; token: string },
  b: Body,
): Promise<Response> {
  const r = await loadRoom(st, code);
  const me = authorise(r, who.pid, who.token);
  // the sender missed a handover: tell it, and deliver nothing
  if (b.e !== r.epoch) return json({ ok: false, error: "moved", room: info(r) }, 409);
  const out = Array.isArray(b.out) ? b.out : [];
  if (!out.length || out.length > LIMITS.active * 2) throw new Refusal(400, { error: "bad out" });
  const jobs: Promise<void>[] = [];
  const seen = new Set<string>();
  for (const item of out as unknown[]) {
    const x = item && typeof item === "object" ? (item as Body) : {};
    const to = typeof x.to === "string" ? x.to : "";
    if (!x.m || typeof x.m !== "object" || seen.has(to))
      throw new Refusal(400, { error: "bad out" });
    seen.add(to);
    const size = Buffer.byteLength(JSON.stringify(x.m));
    if (r.host === who.pid) {
      const m = to !== who.pid && PID_RE.test(to) ? member(r, to) : null;
      if (!m) continue; // left a moment ago
      jobs.push(push(st, toKey(code, to), newLane(m.th, r.createdAt), who.pid, x.m, size));
    } else {
      if (to !== r.host) throw new Refusal(403, { error: "host only" });
      jobs.push(push(st, upKey(code, who.pid), newLane(me.th, r.createdAt), who.pid, x.m, size));
    }
  }
  await Promise.all(jobs);
  return json({ ok: true });
}
