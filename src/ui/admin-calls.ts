import type { ChatChannel, FeedPlayerRef, UiFeedEvent } from './model';

/**
 * "!admin" calls: a player typing `!admin <what's wrong>` in chat, the way the
 * org's Discord bot picks them up. Read from the feed, so they need nothing new
 * from BattleMetrics. Repeats from the same player within a few minutes are one
 * call (with a count), and an admin acting on that player afterwards (a warn, a
 * kick…) marks it answered.
 */
export interface AdminCall {
  /** The first request's feed id. */
  id: string;
  /** The latest request (ISO). */
  at: string;
  player: FeedPlayerRef;
  /** What they wrote after "!admin" (latest non-empty one). */
  message: string;
  channel: ChatChannel | null;
  /** How many times they asked. */
  count: number;
  /** An admin action on them since they asked (the feed line), if any. */
  answer: string | null;
}

/** `!admin`, `!admins` (any case) at the start of a chat line. */
const CALL = /^\s*!admins?(?![\p{L}\p{N}_])[\s:,.-]*/iu;

/** Repeats within this long are the same call. */
const MERGE_MS = 5 * 60_000;

/** Calls kept (newest first). */
const MAX_CALLS = 30;

/** The text of an !admin call, or null when this line isn't one. */
export function adminCallText(ev: UiFeedEvent): string | null {
  if (ev.category !== 'chat') return null;
  const m = CALL.exec(ev.text);
  return m ? ev.text.slice(m[0].length).trim() : null;
}

function samePlayer(a: FeedPlayerRef, b: FeedPlayerRef | null): boolean {
  if (!b) return false;
  if (a.bmId && b.bmId) return a.bmId === b.bmId;
  return !!a.name.trim() && a.name.trim() === b.name.trim();
}

/**
 * The calls with these (new, oldest-first) feed events applied: new calls added
 * or merged into a recent one from the same player, and calls answered by an
 * admin action on that player. Returns the same array when nothing changed.
 */
export function withAdminCalls(calls: AdminCall[], events: UiFeedEvent[]): AdminCall[] {
  let out = calls;
  const edit = (): AdminCall[] => (out === calls ? (out = calls.slice()) : out);
  for (const ev of events) {
    const text = adminCallText(ev);
    if (text != null && ev.player) {
      const i = out.findIndex(
        (c) =>
          samePlayer(c.player, ev.player) &&
          !c.answer &&
          Date.parse(ev.at) - Date.parse(c.at) < MERGE_MS,
      );
      if (i >= 0) {
        const c = out[i];
        if (c.at >= ev.at) continue; // already counted (or older than what we have)
        edit().splice(i, 1);
        out.unshift({ ...c, at: ev.at, message: text || c.message, count: c.count + 1 });
      } else {
        edit().unshift({
          id: ev.id,
          at: ev.at,
          player: ev.player,
          message: text,
          channel: ev.channel,
          count: 1,
          answer: null,
        });
      }
      continue;
    }
    if (ev.category === 'admin' && ev.player) {
      out.forEach((c, i) => {
        if (!c.answer && ev.at > c.at && samePlayer(c.player, ev.player)) {
          edit()[i] = { ...c, answer: ev.text };
        }
      });
    }
  }
  if (out.length > MAX_CALLS) out = out.slice(0, MAX_CALLS);
  return out;
}

/** The reply a Reply button fills in (sent as a warn, so it shows on their screen). */
export const CALL_REPLY = 'An admin has seen your request and will be with you shortly.';
