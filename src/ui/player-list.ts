import { formatVehicle, playerAttention, playerSearchText, type UiPlayer } from './model';
import type { PlayerView, SortBy, SquadNames, TeamFilter } from './store';

/** Pure list shaping for the player panel (filter → sort → group). */

export interface PlayerGroup {
  key: string;
  label: string;
  team: 1 | 2 | null;
  /** The greyed-out "Disconnected" group (players who left recently). */
  disconnected?: boolean;
  /** Squad sub-groups when sorting by squad; otherwise one unnamed bucket. */
  squads: { key: string; label: string | null; squad: number | null; players: UiPlayer[] }[];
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

/**
 * Everything the player search looks through: the player's own text (name, ids,
 * kit, vehicle, flags; the kit carries the faction, e.g. "usa") plus where they
 * are: "team 1", "squad 3" and the squad's name when we know it.
 */
export function playerHaystack(p: UiPlayer, squadNames: SquadNames = {}): string {
  let text = playerSearchText(p);
  if (!p.leftAt && p.team) {
    text += ' team ' + p.team;
    if (p.squad) {
      const name = squadName(squadNames, p.team, p.squad);
      text += ' squad ' + p.squad + (name ? ' ' + name.toLowerCase() : '');
    }
  }
  return text;
}

export interface TeamSquadFilter {
  team: TeamFilter;
  /** null = every squad; 0 = players in no squad. */
  squad: number | null;
}

const NO_FILTER: TeamSquadFilter = { team: 0, squad: null };

/**
 * Players matching the view, team / squad filter and search. Players who left
 * show under All (in their own group) and Disconnected; they have no team, so a
 * team / squad filter hides them.
 */
export function filterPlayers(
  players: UiPlayer[],
  view: PlayerView,
  query: string,
  where: TeamSquadFilter = NO_FILTER,
  squadNames: SquadNames = {},
): UiPlayer[] {
  return players.filter((p) => {
    if (view === 'disconnected') {
      if (!p.leftAt) return false;
      return matchesQuery(playerHaystack(p, squadNames), query);
    }
    if (p.leftAt) {
      if (view !== 'all' || where.team || where.squad != null) return false;
      return matchesQuery(playerHaystack(p, squadNames), query);
    }
    if (where.team && p.team !== where.team) return false;
    if (where.squad != null && (p.squad ?? 0) !== where.squad) return false;
    if (view === 'attention' && !playerAttention(p)) return false;
    if (view === 'admins' && !p.isAdmin) return false;
    return matchesQuery(playerHaystack(p, squadNames), query);
  });
}

function teamLabel(team: 1 | 2 | null, players: UiPlayer[]): string {
  if (!team) return 'No Team';
  const faction = teamFaction(players);
  return 'Team ' + team + (faction ? ' · ' + faction : '');
}

/** Counts for the view buttons; only Disconnected counts players who left. */
export function viewCounts(players: UiPlayer[]): Record<PlayerView, number> {
  const connected = players.filter((p) => !p.leftAt);
  return {
    all: connected.length,
    attention: connected.filter((p) => playerAttention(p)).length,
    admins: connected.filter((p) => p.isAdmin).length,
    disconnected: players.length - connected.length,
  };
}

/** Squad numbers present on a team (0 = no squad, listed last), for the filter. */
export function squadOptions(players: UiPlayer[], team: 1 | 2): number[] {
  const squads = new Set<number>();
  for (const p of players) {
    if (!p.leftAt && p.team === team) squads.add(p.squad ?? 0);
  }
  return [...squads].sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b));
}

/** The faction most of a team's kits belong to (`USA_Rifleman_01` → USA). */
export function teamFaction(players: UiPlayer[]): string | null {
  const counts = new Map<string, number>();
  for (const p of players) {
    const m = p.role ? /^([A-Z]{2,5})_/.exec(p.role) : null;
    if (m) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
  }
  let best: string | null = null;
  let n = 0;
  for (const [f, c] of counts) {
    if (c > n) {
      best = f;
      n = c;
    }
  }
  return best;
}

function disconnectedGroup(players: UiPlayer[]): PlayerGroup[] {
  if (!players.length) return [];
  // Most recently left first.
  const list = players
    .slice()
    .sort((a, b) => (a.leftAt! < b.leftAt! ? 1 : a.leftAt! > b.leftAt! ? -1 : byName(a, b)));
  return [
    {
      key: 'left',
      label: 'Disconnected',
      team: null,
      disconnected: true,
      squads: [{ key: 'left', label: null, squad: null, players: list }],
      count: list.length,
    },
  ];
}

function joinedMs(p: UiPlayer): number {
  const t = p.joinedAt ? Date.parse(p.joinedAt) : NaN;
  return Number.isFinite(t) ? t : -p.playTimeSec * 1000;
}

/** The name a team's squad was given, if we saw it being created. */
function squadName(names: SquadNames, team: number | null, squad: number): string | null {
  return team != null && squad > 0 ? (names[team + ':' + squad]?.name ?? null) : null;
}

export function groupPlayers(
  players: UiPlayer[],
  sortBy: SortBy,
  squadNames: SquadNames = {},
): PlayerGroup[] {
  const left = disconnectedGroup(players.filter((p) => p.leftAt));
  const connected = players.filter((p) => !p.leftAt);
  if (sortBy === 'name' || sortBy === 'recent') {
    const flat =
      sortBy === 'name'
        ? connected.sort(byName)
        : connected.sort((a, b) => joinedMs(b) - joinedMs(a) || byName(a, b));
    return [
      {
        key: 'all',
        label: sortBy === 'name' ? 'Players · A–Z' : 'Players · Newest First',
        team: null,
        squads: [{ key: 'all', label: null, squad: null, players: flat }],
        count: flat.length,
      },
      ...left,
    ];
  }
  const sorted = connected.sort(comparePlayers);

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
    if (sortBy === 'squad') {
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
          label:
            s === 0
              ? 'No Squad'
              : 'Squad ' +
                s +
                (squadName(squadNames, team, s) ? ' · ' + squadName(squadNames, team, s) : ''),
          squad: s,
          // Squad leader first inside a squad.
          players: bySquad
            .get(s)!
            .slice()
            .sort((a, b) => (a.squadLeader === b.squadLeader ? 0 : a.squadLeader ? -1 : 1)),
        }));
    } else {
      squads = [{ key: k, label: null, squad: null, players: list }];
    }
    groups.push({ key: k, label: teamLabel(team, list), team, squads, count: list.length });
  }
  return groups.concat(left);
}

interface ScoreboardSquad {
  key: string;
  /** Squad number; 0 = players in no squad (always listed last). */
  squad: number;
  /** The name the squad was given (e.g. "ARMOR"), when we saw it created. */
  name: string | null;
  /** The vehicle most of the squad sits in (e.g. "M1A2"), or null. */
  vehicle: string | null;
  /** Squad leader first, then by name. */
  players: UiPlayer[];
}

export interface ScoreboardTeam {
  team: 1 | 2;
  faction: string | null;
  /** Everyone connected on the team, whatever the search. */
  count: number;
  /** Real squads on the team (not counting "no squad"). */
  squadCount: number;
  /** Connected players an admin should look at (never admins). */
  flagged: UiPlayer[];
  /** Squads with at least one player matching the search. */
  squads: ScoreboardSquad[];
}

function commonVehicle(players: UiPlayer[]): string | null {
  const counts = new Map<string, number>();
  for (const p of players) {
    const v = formatVehicle(p.vehicle)?.name;
    if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let best: string | null = null;
  let n = 0;
  for (const [v, c] of counts) {
    if (c > n) {
      best = v;
      n = c;
    }
  }
  return best;
}

/**
 * Both teams for the Scoreboard view: connected players only, grouped into squads
 * (in number order, "no squad" last). The search narrows the rows but not the
 * team totals.
 */
export function scoreboardTeams(
  players: UiPlayer[],
  query = '',
  squadNames: SquadNames = {},
): ScoreboardTeam[] {
  return ([1, 2] as const).map((team) => {
    const onTeam = players.filter((p) => !p.leftAt && p.team === team);
    const bySquad = new Map<number, UiPlayer[]>();
    for (const p of onTeam) {
      const s = p.squad ?? 0;
      const list = bySquad.get(s);
      if (list) list.push(p);
      else bySquad.set(s, [p]);
    }
    const squads = [...bySquad.keys()]
      .sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b))
      .map((s): ScoreboardSquad => {
        const members = bySquad.get(s)!;
        return {
          key: team + ':' + s,
          squad: s,
          name: squadName(squadNames, team, s),
          vehicle: s === 0 ? null : commonVehicle(members),
          players: members
            .filter((p) => matchesQuery(playerHaystack(p, squadNames), query))
            .sort((a, b) =>
              a.squadLeader !== b.squadLeader ? (a.squadLeader ? -1 : 1) : byName(a, b),
            ),
        };
      })
      .filter((sq) => sq.players.length > 0);
    return {
      team,
      faction: teamFaction(onTeam),
      count: onTeam.length,
      squadCount: [...bySquad.keys()].filter((s) => s !== 0).length,
      flagged: onTeam.filter((p) => playerAttention(p)),
      squads,
    };
  });
}
