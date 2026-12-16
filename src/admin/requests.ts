/**
 * Mod Tools (warn / kick / ban) through Battlemetrics' public API (https://api.battlemetrics.com),
 * authorised by the admin's own personal access token. This module only builds
 * request bodies and reads replies: no network, no storage, so it is unit-tested.
 *
 * - Warn and kick are Battlemetrics' own Squad commands (`squad:warn` / `squad:kick`,
 *   as its Warn / Kick buttons send them) on the player's current session:
 *   `POST /servers/:id/command`. Each has its own role permission, unlike raw
 *   console commands, which most admin roles can't run.
 * - A ban is a Battlemetrics ban (`POST /bans`) on one of the organization's ban
 *   lists, so it shows on the player's Battlemetrics page like any other ban, and
 *   Battlemetrics kicks them. Its reason is in the org's ban format (`ban-reasons.ts`).
 */
import { banReasonText, banTimeText } from './ban-reasons';
import { formatCopyPlayerInfoBlock } from '../profile/copy-info';

export const BM_API = 'https://api.battlemetrics.com';
/** Where an admin makes a personal access token. */
export const BM_TOKEN_PAGE = 'https://www.battlemetrics.com/developers';

export type AdminActionKind = 'warn' | 'kick' | 'ban';
export type BanIdentifierType = 'steamID' | 'eosID';

/** Who an action is for. */
export interface AdminTarget {
  bmId: string;
  name: string;
  steamId64: string | null;
  eosId: string | null;
  /** Their current Battlemetrics session on this server (warn / kick need it). */
  sessionId: string | null;
}

interface WarnRequest {
  kind: 'warn';
  target: AdminTarget;
  message: string;
}

interface KickRequest {
  kind: 'kick';
  target: AdminTarget;
  reason: string;
}

export interface BanRequest {
  kind: 'ban';
  target: AdminTarget;
  /** The rule broken (or a reason of the admin's own): the post's "Crime". */
  crime: string;
  /** Evidence: kept with the ban on Battlemetrics, and the post's "Evidence/Note". */
  note: string;
  /** How long; null = permanent. */
  durationMs: number | null;
  banListId: string;
  identifiers: BanIdentifierType[];
  orgWide: boolean;
  autoAddEnabled: boolean;
  /** A Community Ban List list: it needs evidence. */
  cbl: boolean;
}

export type AdminRequest = WarnRequest | KickRequest | BanRequest;

export interface AdminResult {
  ok: boolean;
  message: string;
}

export interface BanListOption {
  id: string;
  name: string;
  /** Identifier types the list bans by default (e.g. steamID, eosID), when it says. */
  defaultIdentifiers: string[] | null;
  defaultAutoAdd: boolean | null;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Ban lengths offered in the dropdown, like Battlemetrics' own ban page. */
export const BAN_DURATIONS: readonly { label: string; ms: number | null }[] = [
  { label: '1 hour', ms: HOUR },
  { label: '6 hours', ms: 6 * HOUR },
  { label: '1 day', ms: DAY },
  { label: '3 days', ms: 3 * DAY },
  { label: '1 week', ms: 7 * DAY },
  { label: '2 weeks', ms: 14 * DAY },
  { label: '1 month', ms: 30 * DAY },
  { label: '3 months', ms: 90 * DAY },
  { label: 'Permanent', ms: null },
];

/** One line, no control characters: what goes after an RCON command. */
function oneLine(text: string): string {
  return text
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Body for `POST /servers/:id/command`: Battlemetrics' own Warn / Kick, exactly as
 * its buttons send them (the reason on the player's current session).
 */
export function playerCommandBody(kind: 'warn' | 'kick', sessionId: string, text: string): unknown {
  return {
    data: {
      type: 'rconCommand',
      attributes: {
        command: kind === 'warn' ? 'squad:warn' : 'squad:kick',
        options: { reason: oneLine(text) },
      },
      relationships: { session: { data: { type: 'session', id: sessionId } } },
    },
  };
}

/** A fresh ban uid (Battlemetrics needs one per ban; it is used for syncing). */
export function newBanUid(random: () => number = Math.random): string {
  let s = 'rcb';
  for (let i = 0; i < 9; i++) s += Math.floor(random() * 36).toString(36);
  return s;
}

/** Body for `POST /bans`. */
export function banBody(
  req: BanRequest,
  ctx: { serverId: string; orgId: string; now: number; uid: string },
): unknown {
  const ids: { type: BanIdentifierType; identifier: string; manual: true }[] = [];
  if (req.identifiers.includes('steamID') && req.target.steamId64) {
    ids.push({ type: 'steamID', identifier: req.target.steamId64, manual: true });
  }
  if (req.identifiers.includes('eosID') && req.target.eosId) {
    ids.push({ type: 'eosID', identifier: req.target.eosId, manual: true });
  }
  const note = oneLineKeepBreaks(req.note);
  return {
    data: {
      type: 'ban',
      attributes: {
        uid: ctx.uid,
        timestamp: new Date(ctx.now).toISOString(),
        reason: oneLine(banReason(req)),
        note: note || null,
        expires: req.durationMs == null ? null : new Date(ctx.now + req.durationMs).toISOString(),
        identifiers: ids,
        orgWide: req.orgWide,
        autoAddEnabled: req.autoAddEnabled,
        nativeEnabled: null,
      },
      relationships: {
        organization: { data: { type: 'organization', id: ctx.orgId } },
        server: { data: { type: 'server', id: ctx.serverId } },
        player: { data: { type: 'player', id: req.target.bmId } },
        banList: { data: { type: 'banList', id: req.banListId } },
      },
    },
  };
}

/** Notes may keep their line breaks; just trim and drop control characters. */
function oneLineKeepBreaks(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(/\t/g, ' ').trim();
}

/** What's missing before a request can be sent, or null when it's ready. */
export function requestProblem(req: AdminRequest): string | null {
  if (req.kind === 'warn' || req.kind === 'kick') {
    if (!req.target.sessionId) return "They're not on the server right now";
    if (req.kind === 'warn') return oneLine(req.message) ? null : 'Write the warning first';
    return oneLine(req.reason) ? null : 'Pick the rule they broke';
  }
  if (!req.banListId) return 'Pick a ban list';
  if (!oneLine(req.crime)) return 'Pick the rule they broke';
  if (req.cbl && !req.note.trim()) return 'CBL bans need evidence';
  const have = req.identifiers.some((t) =>
    t === 'steamID' ? !!req.target.steamId64 : !!req.target.eosId,
  );
  return have ? null : 'Pick at least one ID to ban';
}

function json(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** A plain-English message for a failed API call. */
export function apiErrorMessage(status: number, text: string): string {
  if (status === 401) return 'Battlemetrics refused your API token. Check it in Settings.';
  if (status === 429) return 'Battlemetrics says too many requests. Wait a moment and try again.';
  const body = json(text) as { errors?: { title?: unknown; detail?: unknown }[] } | null;
  const err = body?.errors?.[0];
  const detail = err && (typeof err.detail === 'string' ? err.detail : err.title);
  if (typeof detail === 'string' && detail.trim()) return detail.trim();
  if (status === 403) return "Your API token isn't allowed to do this. Check its permissions.";
  if (status === 404) return "Battlemetrics couldn't find that (or your token can't see it).";
  return 'Battlemetrics answered with an error (' + status + ').';
}

/** The server's organization id, from `GET /servers/:id?include=organization`. */
export function orgIdFromServer(text: string): string | null {
  const body = json(text) as {
    data?: { relationships?: { organization?: { data?: { id?: unknown } } } };
  } | null;
  const id = body?.data?.relationships?.organization?.data?.id;
  return typeof id === 'string' || typeof id === 'number' ? String(id) : null;
}

/** Ban lists from `GET /ban-lists`, sorted by name. */
export function banListsFrom(text: string): BanListOption[] {
  const body = json(text) as { data?: unknown } | null;
  const rows = Array.isArray(body?.data) ? (body.data as Record<string, unknown>[]) : [];
  const out: BanListOption[] = [];
  for (const r of rows) {
    const id = r?.id;
    const a = (r?.attributes ?? {}) as Record<string, unknown>;
    if (typeof id !== 'string' && typeof id !== 'number') continue;
    out.push({
      id: String(id),
      name: typeof a.name === 'string' && a.name.trim() ? a.name.trim() : 'Ban list ' + id,
      defaultIdentifiers: Array.isArray(a.defaultIdentifiers)
        ? a.defaultIdentifiers.filter((x): x is string => typeof x === 'string')
        : null,
      defaultAutoAdd: typeof a.defaultAutoAddEnabled === 'boolean' ? a.defaultAutoAddEnabled : null,
    });
  }
  return out.sort((x, y) => x.name.localeCompare(y.name));
}

/** "1 day", or null for a permanent ban. */
function lengthLabel(durationMs: number | null): string | null {
  if (durationMs == null) return null;
  return BAN_DURATIONS.find((d) => d.ms === durationMs)?.label ?? null;
}

/** The ban's reason: `<rule> | Expires: <Perm or length> | Appeal at …`. */
export function banReason(req: BanRequest): string {
  return banReasonText(oneLine(req.crime), banTimeText(lengthLabel(req.durationMs)));
}

/** The ban as the Discord post and Copy Player Info write it (Name, Steam64, … Evidence/Note). */
export function banPostText(req: BanRequest): string {
  return formatCopyPlayerInfoBlock({
    name: req.target.name,
    steam64: req.target.steamId64 ?? '',
    eos: req.target.eosId ?? '',
    crime: oneLine(req.crime),
    time: banTimeText(lengthLabel(req.durationMs)),
    evidence: req.note.trim(),
  });
}

/** "Warned Kettle", "Kicked Kettle", "Banned Kettle for 1 day". */
export function doneMessage(req: AdminRequest): string {
  if (req.kind === 'warn') return 'Warned ' + req.target.name;
  if (req.kind === 'kick') return 'Kicked ' + req.target.name;
  const len = BAN_DURATIONS.find((d) => d.ms === req.durationMs)?.label;
  return (
    'Banned ' +
    req.target.name +
    (req.durationMs == null ? ' permanently' : len ? ' for ' + len : '')
  );
}
