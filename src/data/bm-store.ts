import type { PlayerFlag, UiPlayer } from '../ui/model';
import {
  applyIdentifiers,
  applySessionMetadata,
  blankPlayer,
  matchFromDetails,
  type MatchInfo,
} from './live';

/**
 * Read-only access to Battlemetrics' own Redux store, which already holds the
 * full live roster (it applies its realtime updates there). Reading it needs no
 * network request; we only call `getState()` and `subscribe()`, never `dispatch`.
 *
 * Only these slices are read (never `env`, `account` or anything else):
 * - `sessions.byServerActive[serverId]` → active session ids
 * - `sessions.sessions[id]` → { player_id, name, start (ms), stop, firstTime,
 *   identifierIds, metadata: [{key, value}] }
 * - `players.identifiers[id]` → { type, identifier, metadata: { bans } }
 * - `players.flags[id]` → { name, color } (session `flags` metadata holds ids)
 * - `servers.servers[serverId]` → { name, players, maxPlayers, details }
 */

export interface ReduxLike {
  getState(): unknown;
  subscribe(fn: () => void): () => void;
}

const CONTAINER_KEY_PREFIX = '__reactContainer$';
const MAX_FIBERS = 400;

function isReduxStore(v: unknown): v is ReduxLike {
  return (
    !!v &&
    typeof v === 'object' &&
    typeof (v as ReduxLike).getState === 'function' &&
    typeof (v as ReduxLike).subscribe === 'function' &&
    typeof (v as { dispatch?: unknown }).dispatch === 'function'
  );
}

interface FiberLike {
  memoizedProps?: { store?: unknown } | null;
  child?: FiberLike | null;
  sibling?: FiberLike | null;
}

/** Find the store passed to react-redux's `<Provider store>` near the React root. */
export function findBattlemetricsStore(doc: Document): ReduxLike | null {
  try {
    const root = doc.getElementById('root') as (HTMLElement & Record<string, unknown>) | null;
    if (!root) return null;
    const key = Object.keys(root).find((k) => k.indexOf(CONTAINER_KEY_PREFIX) === 0);
    if (!key) return null;
    const queue: (FiberLike | null | undefined)[] = [root[key] as FiberLike];
    let seen = 0;
    while (queue.length && seen < MAX_FIBERS) {
      const f = queue.shift();
      if (!f) continue;
      seen++;
      const store = f.memoizedProps?.store;
      if (isReduxStore(store)) return store;
      queue.push(f.child, f.sibling);
    }
  } catch {}
  return null;
}

type Dict<T> = Record<string, T | undefined>;

interface BmSession {
  player_id?: unknown;
  name?: unknown;
  start?: unknown;
  stop?: unknown;
  firstTime?: unknown;
  identifierIds?: unknown;
  metadata?: unknown;
}

interface BmState {
  sessions?: { byServerActive?: Dict<unknown>; sessions?: Dict<BmSession> };
  players?: { identifiers?: Dict<Record<string, unknown>>; flags?: Dict<Record<string, unknown>> };
  servers?: { servers?: Dict<Record<string, unknown>> };
}

export interface BmRoster {
  players: UiPlayer[];
  /** bmId → session start, ISO. */
  sessionStart: Map<string, string>;
  serverName: string | null;
  maxPlayers: number | null;
  match: MatchInfo | null;
}

function toIso(v: unknown): string | null {
  if (typeof v === 'number' && Number.isFinite(v)) {
    return new Date(v < 1e12 ? v * 1000 : v).toISOString();
  }
  return typeof v === 'string' && v ? v : null;
}

/** The slices the roster depends on; when none changed, the roster didn't either. */
export function rosterInputs(state: unknown): unknown[] {
  const s = (state || {}) as BmState;
  return [s.sessions, s.players?.identifiers, s.players?.flags, s.servers?.servers];
}

export function rosterFromBmState(
  state: unknown,
  serverId: string,
  now = Date.now(),
): BmRoster | null {
  const s = (state || {}) as BmState;
  const active = s.sessions?.byServerActive?.[serverId];
  const sessions = s.sessions?.sessions;
  if (!Array.isArray(active) || !sessions) return null;
  const identifiers = s.players?.identifiers || {};
  const flagDefs = s.players?.flags || {};
  const resolveFlag = (f: unknown): PlayerFlag | null => {
    const def = typeof f === 'string' || typeof f === 'number' ? flagDefs[String(f)] : null;
    if (!def || typeof def.name !== 'string' || !def.name) return null;
    return { name: def.name, color: typeof def.color === 'string' && def.color ? def.color : null };
  };

  const players: UiPlayer[] = [];
  const sessionStart = new Map<string, string>();
  for (const sid of active) {
    const sess = sessions[String(sid)];
    if (!sess || sess.stop != null || sess.player_id == null) continue;
    const bmId = String(sess.player_id);
    let p = blankPlayer(bmId, typeof sess.name === 'string' && sess.name ? sess.name : 'Unknown');
    p.firstTime = sess.firstTime === true;
    const start = toIso(sess.start);
    if (start) {
      sessionStart.set(bmId, start);
      p.joinedAt = start;
      const t = Date.parse(start);
      p.playTimeSec = Number.isFinite(t) ? Math.max(0, Math.round((now - t) / 1000)) : 0;
    }
    p = applySessionMetadata(p, sess.metadata, resolveFlag);
    const ids = Array.isArray(sess.identifierIds) ? sess.identifierIds : [];
    p = applyIdentifiers(
      p,
      ids.map((i) => identifiers[String(i)]).filter((x): x is Record<string, unknown> => !!x),
    );
    players.push(p);
  }

  const server = s.servers?.servers?.[serverId];
  const num = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) ? v : null;
  return {
    players,
    sessionStart,
    serverName: server && typeof server.name === 'string' ? server.name : null,
    maxPlayers: server ? num(server.maxPlayers) : null,
    match: server ? matchFromDetails(server.details) : null,
  };
}
