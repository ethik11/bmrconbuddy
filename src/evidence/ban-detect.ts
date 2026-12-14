import type { BmActivityMessage } from '../data/activity';

/**
 * Recognise a ban in Battlemetrics' live activity, so the banned player's Steam
 * profile can be archived as evidence. Nothing else ever triggers an archive.
 *
 * The exact shape of a ban line has not been observed yet (no ban happened
 * while collecting debug reports), so this accepts the forms Battlemetrics uses
 * for the related lines we have seen (`adminLog:squad:warn` with
 * `data.command`) plus the plain server text. Unbans never match.
 */

export interface DetectedBan {
  /** Battlemetrics player id, when the line links one. */
  bmId: string | null;
  name: string;
  /** SteamID64 when the line carries it. */
  steamId64: string | null;
  at: string;
}

/** `adminLog:squad:ban`, `squad:ban`, `ban:add`… — a `ban` segment, not `unban`. */
const BAN_TYPE = /(^|[:_.])ban(ned)?($|[:_.])/i;
/** RCON command used for the ban (`AdminBan`, `AdminBanById`). */
const BAN_COMMAND = /^\s*AdminBan/i;
/** Plain server text for a ban. */
const BAN_TEXT = [/^Banned player /i, / was banned/i];
const UNBAN = /unban/i;
/** A ban being lifted, edited or running out (`ban:remove`, `ban:update`…) is not a new ban. */
const BAN_CHANGE =
  /(^|[:_.])(remove[d]?|delete[d]?|update[d]?|edit(ed)?|expire[d]?|lift(ed)?)($|[:_.])/i;
/** Warns, kicks and broadcasts carry text the admin typed, which may say "banned". */
const OTHER_ACTION = /warn|kick|broadcast|chat|message/i;

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

function steamIdIn(v: unknown): string | null {
  const s = typeof v === 'number' ? String(v) : str(v);
  return s && /^7656\d{13}$/.test(s) ? s : null;
}

export function detectBan(m: BmActivityMessage): DetectedBan | null {
  if (m.type !== 'activityMessage' || !m.attributes) return null;
  const a = m.attributes;
  const type = a.messageType || '';
  // Player chat can mention "banned"; it is never a ban.
  if (type === 'playerMessage') return null;
  const data = a.data || {};
  const meta = (data.metadata && typeof data.metadata === 'object' ? data.metadata : {}) as Record<
    string,
    unknown
  >;
  const text = a.message || '';
  const command = str(data.command) || '';

  if (UNBAN.test(type) || UNBAN.test(command) || /^\s*unbanned/i.test(text)) return null;
  if (BAN_CHANGE.test(type)) return null;
  const otherAction = OTHER_ACTION.test(type) || /^\s*Admin(Warn|Kick|Broadcast)/i.test(command);
  const isBan =
    BAN_TYPE.test(type) ||
    BAN_COMMAND.test(command) ||
    (!otherAction && BAN_TEXT.some((re) => re.test(text)));
  if (!isBan) return null;

  const rel = m.relationships?.players?.data;
  const bmId = rel && rel.length ? rel[0].id : null;
  const name = str(meta.playerName) || str(data.playerName) || str(data.name) || '';
  const steamId64 =
    steamIdIn(meta.steamID) ||
    steamIdIn(data.steamID) ||
    steamIdIn(meta.steamId) ||
    steamIdIn(data.steamId) ||
    (/(7656\d{13})/.exec(text + ' ' + command)?.[1] ?? null);
  if (!bmId && !name && !steamId64) return null;
  return { bmId, name, steamId64, at: a.timestamp };
}
