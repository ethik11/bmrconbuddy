import { detectBan, type DetectedBan } from '../evidence/ban-detect';
import { isAdminBadgeTitle } from '../players/admin-tag';
import {
  DISCONNECTED_KEEP_MS,
  stampFeedEvent,
  type PlayerFlag,
  type UiFeedEvent,
  type UiPlayer,
} from '../ui/model';
import type { UiStore } from '../ui/store';
import { classifyActivity, classifyActivityPage, type BmActivityMessage } from './activity';
import type { TapEvent } from './tap';

/**
 * Live data adapter: turns what Battlemetrics' own page receives (seen through the
 * passive network tap) into the replacement UI's store.
 *
 * Sources (all read-only, nothing is requested here):
 * - `GET /_api/servers/:id?include=session,identifier` → full roster (sessions +
 *   identifiers, incl. Steam ban counts in identifier metadata).
 * - `GET /_api/activity` → feed backlog.
 * - `/_ws` `{t:"ACTIVITY", p: activityMessage}` → live feed lines.
 * - `/_ws` `{t:"SERVER_UPDATE", p:{id, players:[{action,id,sessionId,metadata}]}}`
 *   → roster changes; `p.details` → match info (map, layer, queue).
 */

interface JsonApiRef {
  type: string;
  id: string;
}
interface JsonApiResource {
  type: string;
  id: string;
  attributes?: Record<string, unknown>;
  relationships?: Record<string, { data?: JsonApiRef | JsonApiRef[] | null } | undefined>;
}
interface MetaEntry {
  key?: unknown;
  value?: unknown;
}

export interface MatchInfo {
  map: string | null;
  nextLayer: string | null;
  teamOne: string | null;
  teamTwo: string | null;
  publicQueue: number | null;
  reservedQueue: number | null;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const num = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
};

function relOne(r: JsonApiResource, name: string): string | null {
  const d = r.relationships?.[name]?.data;
  return d && !Array.isArray(d) ? d.id : null;
}
function relMany(r: JsonApiResource, name: string): string[] {
  const d = r.relationships?.[name]?.data;
  return Array.isArray(d) ? d.map((x) => x.id) : [];
}

export function blankPlayer(bmId: string, name: string): UiPlayer {
  return {
    bmId,
    name,
    steamId64: null,
    eosId: null,
    sessionId: null,
    team: null,
    squad: null,
    squadLeader: false,
    role: null,
    vehicle: null,
    playTimeSec: 0,
    joinedAt: null,
    leftAt: null,
    firstTime: false,
    flags: [],
    isAdmin: false,
    hasNote: false,
    vacBans: 0,
    gameBans: 0,
    cbl: { kind: 'loading' },
  };
}

/** Battlemetrics player-flag ids → name/colour, learned from any flag payload seen. */
export type FlagResolver = (idOrFlag: unknown) => PlayerFlag | null;

const noFlags: FlagResolver = (f) => {
  if (f && typeof f === 'object') {
    const o = f as Record<string, unknown>;
    const a = (o.attributes as Record<string, unknown> | undefined) || o;
    const name = str(a.name);
    if (name) return { name, color: str(a.color) };
  }
  return null;
};

/**
 * Session metadata → team/squad/leader/role/flags. Battlemetrics sends
 * `[{key, value}]` with keys teamID, squadID, isSquadLeader, role, flags (plus
 * vehicle ("BAF_HX60-LOG (Driver)", null on foot), plus id, partyID and partySize,
 * which the UI doesn't use). Updates carry only
 * the changed keys; a null value clears the field.
 */
export function applySessionMetadata(
  p: UiPlayer,
  metadata: unknown,
  resolveFlag: FlagResolver = noFlags,
): UiPlayer {
  if (!Array.isArray(metadata)) return p;
  const out = { ...p };
  for (const m of metadata as MetaEntry[]) {
    const key = typeof m?.key === 'string' ? m.key.toLowerCase().replace(/[^a-z]/g, '') : '';
    if (!key) continue;
    const v = m.value;
    if (key === 'teamid' || key === 'team') {
      const n = num(v);
      out.team = n === 1 || n === 2 ? n : null;
    } else if (key === 'squadid' || key === 'squad') {
      const n = num(v);
      out.squad = n != null && n > 0 ? n : null;
    } else if (key === 'issquadleader' || key === 'squadleader' || key === 'isleader') {
      out.squadLeader = v === true || v === 1 || v === '1' || v === 'true';
    } else if (key === 'role') {
      out.role = str(v);
    } else if (key === 'vehicle') {
      out.vehicle = str(v);
    } else if (key === 'flags') {
      const flags: PlayerFlag[] = [];
      if (Array.isArray(v)) {
        for (const f of v) {
          const r = resolveFlag(f) ?? noFlags(f);
          if (r) flags.push(r);
        }
      }
      out.flags = flags;
      out.isAdmin = flags.some((f) => isAdminBadgeTitle(f.name));
    }
  }
  return out;
}

interface IdentifierLike {
  type?: unknown;
  identifier?: unknown;
  metadata?: unknown;
}

/** Steam/EOS ids and Steam ban counts from identifiers (REST `attributes` or WS objects). */
export function applyIdentifiers(p: UiPlayer, identifiers: IdentifierLike[]): UiPlayer {
  const out = { ...p };
  for (const ia of identifiers) {
    if (!ia) continue;
    const t = String(ia.type || '').toLowerCase();
    const value = str(ia.identifier);
    if (t === 'steamid' && value) {
      out.steamId64 = value;
      const bans = (ia.metadata as { bans?: Record<string, unknown> } | null | undefined)?.bans;
      if (bans) {
        // Steam's full counts, as ban-search tools show them. A Steam profile page can
        // show fewer: it hides bans older than about five years.
        out.vacBans = num(bans.NumberOfVACBans) ?? (bans.VACBanned === true ? 1 : 0);
        out.gameBans = num(bans.NumberOfGameBans) ?? 0;
      }
    } else if (t === 'eosid' && value) {
      out.eosId = value;
    }
  }
  return out;
}

function secondsSince(iso: string | null, now: number): number {
  if (!iso) return 0;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.max(0, Math.round((now - t) / 1000)) : 0;
}

/** Roster from a `/_api/servers/:id?include=session,identifier` payload. */
export function rosterFromServerPayload(
  body: unknown,
  now = Date.now(),
  resolveFlag: FlagResolver = noFlags,
): { players: UiPlayer[]; sessionStart: Map<string, string>; serverName: string | null } | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as { data?: JsonApiResource; included?: JsonApiResource[] };
  if (!b.data || b.data.type !== 'server' || !Array.isArray(b.included)) return null;

  const identifiers = new Map<string, JsonApiResource>();
  for (const r of b.included) if (r && r.type === 'identifier') identifiers.set(r.id, r);

  const players: UiPlayer[] = [];
  const sessionStart = new Map<string, string>();
  for (const s of b.included) {
    if (!s || s.type !== 'session') continue;
    const a = s.attributes || {};
    if (a.stop != null) continue; // ended session
    const bmId = relOne(s, 'player');
    if (!bmId) continue;
    let p = blankPlayer(bmId, str(a.name) || 'Unknown');
    p.sessionId = s.id ? String(s.id) : null;
    p.firstTime = a.firstTime === true;
    const start = str(a.start);
    if (start) sessionStart.set(bmId, start);
    p.playTimeSec = secondsSince(start, now);
    p = applySessionMetadata(p, a.metadata, resolveFlag);
    p = applyIdentifiers(
      p,
      relMany(s, 'identifiers').map(
        (id) => (identifiers.get(id)?.attributes || {}) as IdentifierLike,
      ),
    );
    players.push(p);
  }
  // A load that didn't include the sessions says nothing about who is online:
  // taken as "nobody", it would mark everyone as left.
  if (!players.length && Number(b.data.attributes?.players) > 0) return null;
  const serverName = str(b.data.attributes?.name);
  return { players, sessionStart, serverName };
}

export function matchFromDetails(details: unknown): MatchInfo | null {
  if (!details || typeof details !== 'object') return null;
  const d = details as Record<string, unknown>;
  return {
    map: str(d.map),
    nextLayer: str(d.squad_nextLayer),
    teamOne: str(d.squad_teamOne),
    teamTwo: str(d.squad_teamTwo),
    publicQueue: num(d.squad_publicQueue),
    reservedQueue: num(d.squad_reservedQueue),
  };
}

function isForServer(m: BmActivityMessage, serverId: string): boolean {
  const rel = m.relationships?.servers?.data;
  return !rel || !rel.length || rel.some((r) => r.id === serverId);
}

function pathOf(url: string): string {
  try {
    return new URL(url, 'https://www.battlemetrics.com').pathname;
  } catch {
    return '';
  }
}

interface RosterSnapshot {
  players: UiPlayer[];
  sessionStart: Map<string, string>;
  serverName: string | null;
  maxPlayers: number | null;
  match: MatchInfo | null;
}

export interface LiveAdapter {
  handle(e: TapEvent): void;
  /** Replace the roster (from Battlemetrics' store or a roster response). */
  applyRoster(r: RosterSnapshot): void;
  /** Recompute play time from session start (call every ~30 s). */
  tick(now?: number): void;
  match(): MatchInfo | null;
}

export function createLiveAdapter(
  store: UiStore,
  serverId: string,
  onMatch?: (m: MatchInfo) => void,
  /** A ban seen live on this server (never from history), for evidence capture. */
  onBan?: (ban: DetectedBan) => void,
): LiveAdapter {
  const sessionStart = new Map<string, string>();
  /**
   * Leaves we saw happen (a live `remove` or a "left" feed line): the session they
   * left from and when. Roster snapshots can lag behind these (see applyRoster).
   */
  const seenLeaving = new Map<string, { sessionId: string | null; at: number }>();
  const sawLeave = (p: UiPlayer): void => {
    seenLeaving.set(p.bmId, { sessionId: p.sessionId, at: Date.now() });
  };
  /** Player flags by id, from any `/_api/player-flags` payload the page loads. */
  const flagById = new Map<string, PlayerFlag>();
  const resolveFlag: FlagResolver = (f) =>
    typeof f === 'string' || typeof f === 'number' ? (flagById.get(String(f)) ?? null) : null;
  let match: MatchInfo | null = null;

  const setMatch = (m: MatchInfo | null): void => {
    if (!m) return;
    match = m;
    if (onMatch) onMatch(m);
  };

  /**
   * Set the connected roster. Anyone previously connected who is missing from
   * `connected` is kept as disconnected (greyed out, no team/squad) until
   * DISCONNECTED_KEEP_MS passes; anyone in `connected` is (re)connected.
   */
  const commit = (connected: UiPlayer[], now = Date.now()): void => {
    const ids = new Set(connected.map((p) => p.bmId));
    const nowIso = new Date(now).toISOString();
    const next: UiPlayer[] = connected.map((p) => {
      const start = sessionStart.get(p.bmId) ?? p.joinedAt;
      return p.leftAt || p.joinedAt !== start ? { ...p, leftAt: null, joinedAt: start ?? null } : p;
    });
    for (const old of store.get().players) {
      if (ids.has(old.bmId)) continue;
      if (old.leftAt) {
        if (now - Date.parse(old.leftAt) < DISCONNECTED_KEEP_MS) next.push(old);
      } else {
        next.push({ ...old, leftAt: nowIso, team: null, squad: null, squadLeader: false });
      }
    }
    store.upsertPlayers(next, true);
    store.set({ playerCount: connected.length });
  };

  /** Connected players only (disconnected ones are carried along by `commit`). */
  const connectedPlayers = (): UiPlayer[] => store.get().players.filter((p) => !p.leftAt);

  const stamp = (ev: UiFeedEvent): UiFeedEvent => stampFeedEvent(ev, store.get().players);

  const onActivity = (m: BmActivityMessage): void => {
    if (!isForServer(m, serverId)) return;
    const ev = classifyActivity(m);
    if (!ev) return;
    store.addFeed([stamp(ev)]);
    // Join/leave lines are a fallback for roster changes (SERVER_UPDATE is primary).
    if (ev.category === 'joinleave' && ev.player?.bmId) {
      const id = ev.player.bmId;
      const players = connectedPlayers();
      const existing = players.find((p) => p.bmId === id);
      if (ev.joined && !existing) {
        seenLeaving.delete(id);
        sessionStart.set(id, ev.at);
        // A rejoining player keeps what we knew (CBL result, ids) from before.
        // Not the old session id, though: the next roster brings the new one.
        const known = store.get().players.find((p) => p.bmId === id);
        commit(
          players.concat(
            known ? { ...known, sessionId: null } : blankPlayer(id, ev.player.name || 'Unknown'),
          ),
        );
      } else if (!ev.joined && existing) {
        sawLeave(existing);
        sessionStart.delete(id);
        commit(players.filter((p) => p.bmId !== id));
      }
    }
  };

  /** `p.players[]`: `add` (full player), `update` (changed metadata keys), `remove`. */
  const onServerUpdate = (p: Record<string, unknown>): void => {
    if (String(p.id ?? '') !== serverId) return;
    if (p.details) setMatch(matchFromDetails(p.details));
    if (!Array.isArray(p.players)) return;
    const current = new Map(connectedPlayers().map((x) => [x.bmId, x]));
    let dirty = false;
    for (const u of p.players as Record<string, unknown>[]) {
      const id = u && u.id != null ? String(u.id) : '';
      if (!id) continue;
      const action = String(u.action || '');
      if (action === 'remove') {
        const gone = current.get(id);
        if (gone) sawLeave(gone);
        if (current.delete(id)) dirty = true;
        sessionStart.delete(id);
        continue;
      }
      let player = current.get(id);
      if (action === 'add') {
        seenLeaving.delete(id);
        const base =
          player ?? store.get().players.find((x) => x.bmId === id) ?? blankPlayer(id, 'Unknown');
        player = { ...base, name: str(u.name) || base.name, firstTime: u.firstTime === true };
        const at = str(u.timestamp);
        if (at) sessionStart.set(id, at);
        else if (!sessionStart.has(id)) sessionStart.set(id, new Date().toISOString());
        if (Array.isArray(u.identifiers))
          player = applyIdentifiers(player, u.identifiers as IdentifierLike[]);
      } else if (!player) {
        continue; // update for someone we haven't seen yet; the next roster load covers it
      }
      const session = u.sessionId != null ? String(u.sessionId) : '';
      if (session) player = { ...player, sessionId: session };
      current.set(id, applySessionMetadata(player, u.metadata, resolveFlag));
      dirty = true;
    }
    if (dirty) commit([...current.values()]);
  };

  /**
   * A roster snapshot (the page's own store, or a `/_api/servers` load) can lag
   * behind the live leave events and still list someone who already left. Taking
   * it at its word brought every earlier leaver back as connected, so the
   * Disconnected list only ever held whoever left since the last snapshot. So a
   * player we SAW leave stays gone until they show up on a new session. Only a
   * seen leave counts: a snapshot that merely left someone out is no proof, and
   * the next one puts them back.
   */
  const leftThisSession = (p: UiPlayer): boolean => {
    const left = seenLeaving.get(p.bmId);
    if (!left) return false;
    if (left.sessionId && p.sessionId) return left.sessionId === p.sessionId;
    const start = p.joinedAt ? Date.parse(p.joinedAt) : NaN;
    // No session ids to compare: a session that started before they left is the old one.
    return Number.isFinite(start) && start < left.at - 60_000;
  };

  /** History that arrived before the first roster still needs its teams. */
  let feedStamped = false;

  const applyRoster = (r: RosterSnapshot): void => {
    sessionStart.clear();
    r.sessionStart.forEach((v, k) => sessionStart.set(k, v));
    // Keep enrichment the store already has for known players (CBL lookups, notes).
    const prev = new Map(store.get().players.map((x) => [x.bmId, x]));
    commit(
      r.players
        .filter((p) => !leftThisSession(p))
        .map((p) => {
          const old = prev.get(p.bmId);
          return old ? { ...p, cbl: old.cbl, hasNote: old.hasNote } : p;
        }),
    );
    const patch: Partial<ReturnType<UiStore['get']>> = {};
    if (r.maxPlayers != null) patch.maxPlayers = r.maxPlayers;
    if (r.serverName) patch.serverName = r.serverName;
    if (Object.keys(patch).length) store.set(patch);
    setMatch(r.match);
    if (!feedStamped && r.players.length) {
      feedStamped = true;
      store.restampFeed();
    }
  };

  return {
    applyRoster,

    handle(e: TapEvent): void {
      const body = e.body as Record<string, unknown> | null;
      if (!body || typeof body !== 'object') return;

      if (e.via === 'ws') {
        if (body.t === 'ACTIVITY' && body.p && typeof body.p === 'object') {
          const msg = body.p as BmActivityMessage;
          onActivity(msg);
          if (onBan && isForServer(msg, serverId)) {
            const ban = detectBan(msg);
            if (ban) onBan(ban);
          }
        } else if (body.t === 'SERVER_UPDATE' && body.p && typeof body.p === 'object') {
          onServerUpdate(body.p as Record<string, unknown>);
        }
        return;
      }

      const path = pathOf(e.url);
      if (path === '/_api/activity' && Array.isArray(body.data)) {
        const msgs = (body.data as BmActivityMessage[]).filter((m) => isForServer(m, serverId));
        store.addFeed(classifyActivityPage(msgs).map(stamp));
      } else if (/\/_api\/player-flags\/?$/.test(path) && Array.isArray(body.data)) {
        for (const f of body.data as JsonApiResource[]) {
          const r = noFlags(f);
          if (f && f.id != null && r) flagById.set(String(f.id), r);
        }
      } else if (path === '/_api/servers/' + serverId) {
        const roster = rosterFromServerPayload(body, Date.now(), resolveFlag);
        if (!roster) return;
        const attrs = (body.data as JsonApiResource).attributes || {};
        applyRoster({
          ...roster,
          maxPlayers: num(attrs.maxPlayers),
          match: matchFromDetails(attrs.details),
        });
      }
    },

    tick(now = Date.now()): void {
      for (const [id, left] of seenLeaving) {
        if (now - left.at > DISCONNECTED_KEEP_MS) seenLeaving.delete(id);
      }
      const all = store.get().players;
      const players = all.filter(
        (p) => !p.leftAt || now - Date.parse(p.leftAt) < DISCONNECTED_KEEP_MS,
      );
      let dirty = players.length !== all.length;
      const next = players.map((p) => {
        if (p.leftAt) return p;
        const s = sessionStart.get(p.bmId);
        if (!s) return p;
        const sec = secondsSince(s, now);
        if (sec === p.playTimeSec) return p;
        dirty = true;
        return { ...p, playTimeSec: sec };
      });
      if (dirty) store.upsertPlayers(next, true);
    },

    match: () => match,
  };
}
