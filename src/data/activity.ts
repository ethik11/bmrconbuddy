import type { ChatChannel, FeedCategory, FeedPlayerRef, UiFeedEvent } from '../ui/model';

/**
 * Battlemetrics activity (`/_api/activity`, JSON:API `activityMessage`) → feed
 * events. Classification uses the structured `messageType` / `source` fields, with
 * a few text rules only for the untyped server echoes (`messageType: "unknown"`).
 */

export interface BmActivityMessage {
  type: string;
  id: string;
  attributes: {
    messageType: string;
    timestamp: string;
    source?: string;
    message: string;
    data?: Record<string, unknown>;
  };
  relationships?: Record<string, { data?: { type: string; id: string }[] | null } | undefined>;
}

const CHANNELS: Record<string, ChatChannel> = {
  ChatAll: 'all',
  ChatTeam: 'team',
  ChatSquad: 'squad',
  ChatAdmin: 'admin',
};

function str(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function idStr(v: unknown): string | null {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return str(v);
}

function firstPlayerId(m: BmActivityMessage): string | null {
  const rel = m.relationships?.players?.data;
  return rel && rel.length ? rel[0].id : null;
}

function cleanName(s: string | null): string {
  return (s || '').trim();
}

/** Server echoes of things the typed rows already record, or plain RCON errors. */
const SYSTEM_TEXT = [/^Remote admin has warned player /, /^Could not find player /, /^ERROR: /];

/** Untyped server lines that are real moderation (kicks/bans by an admin). */
const ADMIN_TEXT = [/ was kicked/i, / was banned/i, /^Kicked player /i, /^Banned player /i];

export function classifyActivity(m: BmActivityMessage): UiFeedEvent | null {
  if (m.type !== 'activityMessage' || !m.attributes) return null;
  const a = m.attributes;
  const data = a.data || {};
  const base = {
    id: m.id,
    at: a.timestamp,
    player: null as FeedPlayerRef | null,
    target: null as FeedPlayerRef | null,
    channel: null as ChatChannel | null,
    joined: null as boolean | null,
  };
  const type = a.messageType || 'unknown';

  if (type === 'playerMessage') {
    const name = cleanName(str(data.playerName));
    return {
      ...base,
      category: 'chat',
      text: str(data.message) ?? a.message,
      player: { bmId: firstPlayerId(m), name },
      channel: CHANNELS[str(data.channel) || ''] ?? 'all',
    };
  }

  if (type === 'squad:teamKill') {
    return {
      ...base,
      category: 'teamkill',
      text: a.message,
      player: { bmId: idStr(data.killerPlayerId), name: cleanName(str(data.killerName)) },
      target: { bmId: idStr(data.victimPlayerId), name: cleanName(str(data.victimName)) },
    };
  }

  if (type === 'event:addPlayer' || type === 'event:removePlayer') {
    return {
      ...base,
      category: 'joinleave',
      text: a.message,
      player: { bmId: firstPlayerId(m), name: cleanName(str(data.name)) },
      joined: type === 'event:addPlayer',
    };
  }

  if (type === 'squad:createdSquad') {
    const squadId = idStr(data.squadID);
    const squadName = cleanName(str(data.squadName));
    const team = cleanName(str(data.teamName));
    return {
      ...base,
      category: 'squad',
      text:
        'created squad' +
        (squadId ? ' ' + squadId : '') +
        (squadName ? ' “' + squadName + '”' : '') +
        (team ? ' · ' + team : ''),
      player: { bmId: firstPlayerId(m), name: cleanName(str(data.playerName)) },
      squad:
        squadId && /^\d+$/.test(squadId) && squadName
          ? { id: Number(squadId), name: squadName }
          : null,
    };
  }

  if (type === 'squad:possessedAdminCamera' || type === 'squad:unpossessedAdminCamera') {
    const name = cleanName(str(data.playerName));
    return {
      ...base,
      category: 'admin',
      text:
        a.message ||
        (type === 'squad:possessedAdminCamera' ? 'entered admin camera' : 'left admin camera'),
      player: name ? { bmId: firstPlayerId(m), name } : null,
    };
  }

  if (type.indexOf('adminLog') === 0) {
    const meta = (data.metadata || {}) as Record<string, unknown>;
    const playerName = cleanName(str(meta.playerName));
    return {
      ...base,
      category: a.source === 'trigger' ? 'trigger' : 'admin',
      text: a.message,
      player: playerName ? { bmId: firstPlayerId(m), name: playerName } : null,
    };
  }

  const text = a.message || '';
  let category: FeedCategory = 'system';
  if (ADMIN_TEXT.some((re) => re.test(text))) category = 'admin';
  else if (SYSTEM_TEXT.some((re) => re.test(text))) category = 'system';
  return { ...base, category, text };
}

/** Classify a page of activity, newest last (Battlemetrics returns newest first). */
export function classifyActivityPage(messages: BmActivityMessage[]): UiFeedEvent[] {
  const out: UiFeedEvent[] = [];
  for (const m of messages) {
    const ev = classifyActivity(m);
    if (ev) out.push(ev);
  }
  out.sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0));
  return out;
}
