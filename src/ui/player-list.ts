import { playerAttention, playerSearchText, type UiPlayer } from './model';
import type { GroupBy, PlayerView } from './store';

/** Pure list shaping for the player panel (filter → sort → group). */

export interface PlayerGroup {
  key: string;
  label: string;
  team: 1 | 2 | null;
  /** Squad sub-groups when grouping by squad; otherwise one unnamed bucket. */
  squads: { key: string; label: string | null; players: UiPlayer[] }[];
  count: number;
}

const LEVEL_RANK = { high: 0, medium: 1 } as const;

function byName(a: UiPlayer, b: UiPlayer): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
}

/** Attention first (high, then medium), then admins, then everyone by name. */
export function comparePlayers(a: UiPlayer, b: UiPlayer): number {
  const aa = playerAttention(a);
  const bb = playerAttention(b);
  const ar = aa ? LEVEL_RANK[aa.level] : 2;
  const br = bb ? LEVEL_RANK[bb.level] : 2;
  if (ar !== br) return ar - br;
  if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1;
  return byName(a, b);
}

/**
 * Text search. Plain text is a case-insensitive substring; `/re/flags` is a regex,
 * matching the existing filter syntax admins already know.
 */
export function matchesQuery(haystack: string, query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  const re = /^\/(.+)\/([gimsuy]*)$/.exec(q);
  if (re) {
    try {
      return new RegExp(re[1], re[2]).test(haystack);
    } catch {
      return true; // half-typed regex: don't blank the list
    }
  }
  return haystack.indexOf(q.toLowerCase()) !== -1;
}

export function filterPlayers(players: UiPlayer[], view: PlayerView, query: string): UiPlayer[] {
  return players.filter((p) => {
    if (view === 'attention' && !playerAttention(p)) return false;
    if (view === 'admins' && !p.isAdmin) return false;
    return matchesQuery(playerSearchText(p), query);
  });
}

function teamLabel(team: 1 | 2 | null): string {
  return team ? 'Team ' + team : 'No team';
}

export function groupPlayers(players: UiPlayer[], groupBy: GroupBy): PlayerGroup[] {
  const sorted = players.slice().sort(comparePlayers);
  if (groupBy === 'none') {
    return [
      {
        key: 'all',
        label: 'Players',
        team: null,
        squads: [{ key: 'all', label: null, players: sorted }],
        count: sorted.length,
      },
    ];
  }

  const teams = new Map<string, UiPlayer[]>();
  for (const p of sorted) {
    const k = String(p.team ?? 0);
    const list = teams.get(k);
    if (list) list.push(p);
    else teams.set(k, [p]);
  }

  const order = ['1', '2', '0'];
  const groups: PlayerGroup[] = [];
  for (const k of order) {
    const list = teams.get(k);
    if (!list) continue;
    const team = k === '0' ? null : (Number(k) as 1 | 2);
    let squads: PlayerGroup['squads'];
    if (groupBy === 'squad') {
      const bySquad = new Map<number, UiPlayer[]>();
      for (const p of list) {
        const s = p.squad ?? 0;
        const sl = bySquad.get(s);
        if (sl) sl.push(p);
        else bySquad.set(s, [p]);
      }
      squads = [...bySquad.keys()]
        .sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b))
        .map((s) => ({
          key: k + ':' + s,
          label: s === 0 ? 'Unassigned' : 'Squad ' + s,
          // Squad leader first inside a squad.
          players: bySquad
            .get(s)!
            .slice()
            .sort((a, b) => (a.squadLeader === b.squadLeader ? 0 : a.squadLeader ? -1 : 1)),
        }));
    } else {
      squads = [{ key: k, label: null, players: list }];
    }
    groups.push({ key: k, label: teamLabel(team), team, squads, count: list.length });
  }
  return groups;
}
