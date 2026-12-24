/**
 * Mod Tools (warn / kick / ban) through Battlemetrics' public API (https://api.battlemetrics.com),
 * authorised by the admin's own personal access token. This module only builds
 * request bodies and reads replies: no network, no storage, so it is unit-tested.
 *
 * - Warn, kick and team swap are Battlemetrics' own Squad commands (`squad:warn` /
 *   `squad:kick` / `squad:forceTeamChange`, as its buttons send them) on the player's current session:
 *   `POST /servers/:id/command`. Each has its own role permission, unlike raw
 *   console commands, which most admin roles can't run.
 * - A ban is a Battlemetrics ban (`POST /bans`) on one of the organization's ban
 *   lists, so it shows on the player's Battlemetrics page like any other ban, and
 *   Battlemetrics kicks them. Its reason is in the org's ban format (`ban-reasons.ts`).
 */
import { banReasonText, banTimeText } from './ban-reasons';
import { formatCopyPlayerInfoBlock } from '../profile/copy-info';

export const BM_API = 'https://api.battlemetrics.com';
/**
 * Battlemetrics' New Access Token page with exactly Mod Tools' permissions ticked
 * (its `?scopes=` list): Add new bans, View ban lists, View RCON information,
 * Execute RCON commands. Nothing else is asked for.
 */
export const BM_TOKEN_SETUP =
  'https://www.battlemetrics.com/developers/token?scopes=' +
  encodeURIComponent('ban:create ban-list:read rcon:read rcon:command');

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
  /**
   * The ban's note on Battlemetrics, normally the Copy Player Info block
   * (`fillBanNote`) with the evidence after "Evidence/Note:". It is also the Discord post.
   */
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

/** Move them to the other team (Battlemetrics' Force Team Change). */
interface TeamSwapRequest {
  kind: 'teamswap';
  target: AdminTarget;
}

export type AdminRequest = WarnRequest | KickRequest | BanRequest | TeamSwapRequest;
export type PlayerCommandKind = 'warn' | 'kick' | 'teamswap';

const COMMANDS: Record<PlayerCommandKind, string> = {
  warn: 'squad:warn',
  kick: 'squad:kick',
  teamswap: 'squad:forceTeamChange',
};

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

/** Units for a custom ban length (a month is 30 days, as in BAN_DURATIONS). */
export const BAN_UNITS: readonly { id: string; one: string; many: string; ms: number }[] = [
  { id: 'hour', one: 'hour', many: 'hours', ms: HOUR },
  { id: 'day', one: 'day', many: 'days', ms: DAY },
  { id: 'week', one: 'week', many: 'weeks', ms: 7 * DAY },
  { id: 'month', one: 'month', many: 'months', ms: 30 * DAY },
];

/** One line, no control characters: what goes after an RCON command. */
function oneLine(text: string): string {
  return text
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Body for `POST /servers/:id/command`: Battlemetrics' own Warn / Kick / Force Team
 * Change, exactly as its buttons send them, on the player's current session. Warn
 * and kick carry the reason; a team swap has none.
 */
export function playerCommandBody(kind: PlayerCommandKind, sessionId: string, text = ''): unknown {
  return {
    data: {
      type: 'rconCommand',
      attributes: {
        command: COMMANDS[kind],
        options: kind === 'teamswap' ? {} : { reason: oneLine(text) },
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

/** A CBL ban without evidence: blocked, but the panel doesn't spell it out. */
export const CBL_NEEDS_EVIDENCE = 'CBL bans need evidence';

/** What's missing before a request can be sent, or null when it's ready. */
export function requestProblem(req: AdminRequest): string | null {
  if (req.kind === 'teamswap') return req.target.sessionId ? null : NOT_ON_SERVER;
  if (req.kind === 'warn' || req.kind === 'kick') {
    if (!req.target.sessionId) return NOT_ON_SERVER;
    if (req.kind === 'warn') return oneLine(req.message) ? null : 'Write the warning first';
    return oneLine(req.reason) ? null : 'Pick the rule they broke';
  }
  if (!req.banListId) return 'Pick a ban list';
  if (!oneLine(req.crime)) return 'Pick the rule they broke';
  if (req.durationMs != null && !(req.durationMs > 0)) return 'Set how long the ban is';
  if (req.cbl && !banNoteEvidence(req.note)) return CBL_NEEDS_EVIDENCE;
  const have = req.identifiers.some((t) =>
    t === 'steamID' ? !!req.target.steamId64 : !!req.target.eosId,
  );
  return have ? null : 'Pick at least one ID to ban';
}

const NOT_ON_SERVER = "They're not on the server right now";

function json(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** A plain-English message for a failed API call. */
export function apiErrorMessage(status: number, text: string): string {
  if (status === 401) return 'BattleMetrics refused your API token. Check it in Settings.';
  if (status === 429)
    return 'BattleMetrics is limiting requests right now. Wait a moment and try again.';
  const body = json(text) as { errors?: { title?: unknown; detail?: unknown }[] } | null;
  const err = body?.errors?.[0];
  const detail = err && (typeof err.detail === 'string' ? err.detail : err.title);
  if (typeof detail === 'string' && detail.trim()) return detail.trim();
  if (status === 403) return "Your API token isn't allowed to do this. Check its permissions.";
  if (status === 404)
    return "BattleMetrics couldn't find this (or your API token can't access it).";
  return 'BattleMetrics returned an error (' + status + '). Try again.';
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

/**
 * "1 day", "5 days", "2 months"; null for a permanent ban. A preset's own label,
 * else the largest unit that fits evenly (so a custom 60 days reads "2 months").
 */
export function durationLabel(durationMs: number | null): string | null {
  if (durationMs == null) return null;
  const preset = BAN_DURATIONS.find((d) => d.ms === durationMs)?.label;
  if (preset) return preset;
  for (const u of [...BAN_UNITS].reverse()) {
    if (durationMs >= u.ms && durationMs % u.ms === 0) {
      const n = durationMs / u.ms;
      return n + ' ' + (n === 1 ? u.one : u.many);
    }
  }
  const minutes = Math.max(1, Math.round(durationMs / 60_000));
  return minutes + (minutes === 1 ? ' minute' : ' minutes');
}

/** The post's "Time": "Perm" or the length. */
export function banLengthText(durationMs: number | null): string {
  return banTimeText(durationLabel(durationMs));
}

/**
 * The ban note in Copy Player Info layout (Name, Steam64, EOS, Crime, Time,
 * Evidence/Note), stacked exactly as admins post it. An empty note gets the whole
 * block; otherwise only the Crime and Time lines are brought up to date, so what
 * the admin typed stays.
 */
export function fillBanNote(
  note: string,
  target: AdminTarget,
  crime: string,
  time: string,
): string {
  if (!note.trim()) {
    return formatCopyPlayerInfoBlock({
      name: target.name,
      steam64: target.steamId64 ?? '',
      eos: target.eosId ?? '',
      crime: oneLine(crime),
      time,
    }).replace(/\n$/, ' ');
  }
  return note
    .replace(/^Crime:.*$/m, 'Crime: ' + oneLine(crime))
    .replace(/^Time:.*$/m, 'Time: ' + time);
}

/** The evidence in a ban note: what follows "Evidence/Note:", or the whole note. */
export function banNoteEvidence(note: string): string {
  const m = /^Evidence\/Note:([\s\S]*)$/m.exec(note);
  return (m ? m[1] : note).trim();
}

/** The ban's reason: `<rule> | Expires: <Perm or length> | Appeal at …`. */
export function banReason(req: BanRequest): string {
  return banReasonText(oneLine(req.crime), banLengthText(req.durationMs));
}

/** The ban as the Discord post and Copy Player Info write it (Name, Steam64, … Evidence/Note). */
export function banPostText(req: BanRequest): string {
  // The note already is the block (what the admin saw and edited): post it as is.
  if (/^Evidence\/Note:/m.test(req.note)) return req.note.replace(/\r\n?/g, '\n').trimEnd();
  return formatCopyPlayerInfoBlock({
    name: req.target.name,
    steam64: req.target.steamId64 ?? '',
    eos: req.target.eosId ?? '',
    crime: oneLine(req.crime),
    time: banLengthText(req.durationMs),
    evidence: req.note.trim(),
  });
}

/** "Warned Kettle", "Kicked Kettle", "Banned Kettle for 1 day". */
export function doneMessage(req: AdminRequest): string {
  if (req.kind === 'warn') return 'Warned ' + req.target.name;
  if (req.kind === 'kick') return 'Kicked ' + req.target.name;
  if (req.kind === 'teamswap') return 'Moved ' + req.target.name + ' to the other team';
  const len = durationLabel(req.durationMs);
  return (
    'Banned ' +
    req.target.name +
    (req.durationMs == null ? ' permanently' : len ? ' for ' + len : '')
  );
}
