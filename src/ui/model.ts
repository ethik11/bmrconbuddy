/**
 * View model for the replacement dashboard UI. Everything the UI renders comes
 * from these plain objects, so the components never touch Battlemetrics' DOM or
 * network shapes directly (adapters in `src/data/` translate into these).
 */

type TeamId = 1 | 2;

export interface PlayerFlag {
  name: string;
  /** CSS color Battlemetrics assigns to the flag (falls back to muted gray). */
  color: string | null;
}

export type CblState =
  | { kind: 'loading' }
  | { kind: 'none' } // not on the CBL, or no reputation data
  | { kind: 'error' }
  | {
      kind: 'ok';
      reputationPoints: number | null;
      riskRating: string | null;
      /** 0 (clean) .. 1 (worst), from cbl/severity. */
      severity: number;
    };

export interface UiPlayer {
  /** Battlemetrics player id (profile at /rcon/players/:bmId). */
  bmId: string;
  name: string;
  steamId64: string | null;
  eosId: string | null;
  team: TeamId | null;
  squad: number | null;
  squadLeader: boolean;
  role: string | null;
  /** Seconds connected this session. */
  playTimeSec: number;
  firstTime: boolean;
  flags: PlayerFlag[];
  isAdmin: boolean;
  hasNote: boolean;
  vacBans: number;
  gameBans: number;
  cbl: CblState;
}

export type FeedCategory =
  'teamkill' | 'admin' | 'chat' | 'squad' | 'joinleave' | 'trigger' | 'system';

export type ChatChannel = 'all' | 'team' | 'squad' | 'admin';

export interface FeedPlayerRef {
  bmId: string | null;
  name: string;
}

export interface UiFeedEvent {
  id: string;
  /** ISO timestamp. */
  at: string;
  category: FeedCategory;
  /** Plain message text (already stripped of the actor's name for chat). */
  text: string;
  /** Who the event is about / who spoke. */
  player: FeedPlayerRef | null;
  /** Second party (team-kill victim). */
  target: FeedPlayerRef | null;
  channel: ChatChannel | null;
  /** Joined vs left, for joinleave. */
  joined: boolean | null;
}

type AttentionLevel = 'high' | 'medium';

export interface Attention {
  level: AttentionLevel;
  reasons: string[];
}

/** CBL severity at or above this counts as "needs attention". */
const CBL_ATTENTION_HIGH = 0.6;
const CBL_ATTENTION_MEDIUM = 0.25;

function flagNamed(p: UiPlayer, name: string): boolean {
  const want = name.toLowerCase();
  return p.flags.some((f) => f.name.trim().toLowerCase() === want);
}

/**
 * Why (if at all) an admin should look at this player. High: problem flags,
 * game-detected cheating history, or a bad CBL record. Medium: softer signals.
 * Admins are never flagged.
 */
export function playerAttention(p: UiPlayer): Attention | null {
  if (p.isAdmin) return null;
  const high: string[] = [];
  const medium: string[] = [];

  if (flagNamed(p, 'Problem Player')) high.push('Problem Player flag');
  if (p.cbl.kind === 'ok' && p.cbl.severity >= CBL_ATTENTION_HIGH) high.push('High CBL risk');
  if (p.vacBans > 0) high.push(p.vacBans === 1 ? 'VAC ban' : p.vacBans + ' VAC bans');

  if (flagNamed(p, 'Sus')) medium.push('Sus flag');
  if (
    p.cbl.kind === 'ok' &&
    p.cbl.severity >= CBL_ATTENTION_MEDIUM &&
    p.cbl.severity < CBL_ATTENTION_HIGH
  ) {
    medium.push('CBL history');
  }
  if (p.gameBans > 0) medium.push(p.gameBans === 1 ? 'Game ban' : p.gameBans + ' game bans');
  if (p.hasNote) medium.push('Has a note');

  if (high.length) return { level: 'high', reasons: high.concat(medium) };
  if (medium.length) return { level: 'medium', reasons: medium };
  return null;
}

/** Lowercased haystack for the player search box. */
export function playerSearchText(p: UiPlayer): string {
  return [p.name, p.steamId64, p.eosId, p.role, p.flags.map((f) => f.name).join(' ')]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

/** "1:05" (h:mm) or "0:07" — matches Battlemetrics' play-time column. */
export function formatPlayTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h + ':' + String(m).padStart(2, '0');
}
