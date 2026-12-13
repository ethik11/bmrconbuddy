import { describe, it, expect } from 'vitest';
import {
  cblChipColors,
  displayFlagName,
  formatPlayTime,
  formatRole,
  isAdminMessage,
  isNewPlayer,
  playerAttention,
  type UiFeedEvent,
  type UiPlayer,
} from '../../src/ui/model';
import {
  comparePlayers,
  filterPlayers,
  groupPlayers,
  matchesQuery,
  squadOptions,
  viewCounts,
} from '../../src/ui/player-list';

function player(over: Partial<UiPlayer> = {}): UiPlayer {
  return {
    bmId: '1',
    name: 'Kettle',
    steamId64: '76561198000010001',
    eosId: '0002aaaabbbbccccddddeeeeffff0000',
    team: 1,
    squad: 1,
    squadLeader: false,
    role: 'USA_Medic_01',
    playTimeSec: 600,
    joinedAt: null,
    leftAt: null,
    firstTime: false,
    flags: [],
    isAdmin: false,
    hasNote: false,
    vacBans: 0,
    gameBans: 0,
    cbl: { kind: 'none' },
    ...over,
  };
}

describe('playerAttention', () => {
  it('is null for a clean player and for admins', () => {
    expect(playerAttention(player())).toBeNull();
    expect(playerAttention(player({ isAdmin: true, vacBans: 3 }))).toBeNull();
  });

  it('is high for Problem Player, VAC bans or a bad CBL record', () => {
    expect(
      playerAttention(player({ flags: [{ name: 'Problem Player', color: null }] }))?.level,
    ).toBe('high');
    expect(playerAttention(player({ vacBans: 1 }))?.reasons).toEqual(['VAC ban']);
    expect(
      playerAttention(
        player({ cbl: { kind: 'ok', reputationPoints: 14, riskRating: '8/10', severity: 0.8 } }),
      )?.level,
    ).toBe('high');
  });

  it('is medium for softer signals, listing every reason', () => {
    const a = playerAttention(
      player({ hasNote: true, gameBans: 2, flags: [{ name: 'Sus', color: null }] }),
    );
    expect(a).toEqual({ level: 'medium', reasons: ['Sus flag', '2 game bans', 'Has a note'] });
  });
});

describe('matchesQuery', () => {
  it('does case-insensitive substring and /regex/ matching', () => {
    expect(matchesQuery('kettle usa_medic_01', 'MEDIC')).toBe(true);
    expect(matchesQuery('kettle', '/^ket/')).toBe(true);
    expect(matchesQuery('kettle', '/^ott/')).toBe(false);
    expect(matchesQuery('kettle', '/[unclosed/')).toBe(true);
    expect(matchesQuery('kettle', '   ')).toBe(true);
  });
});

describe('filterPlayers / groupPlayers', () => {
  const list = [
    player({ bmId: '1', name: 'Zed', team: 2, squad: 2 }),
    player({ bmId: '2', name: 'Amy', team: 1, squad: 1, squadLeader: true }),
    player({ bmId: '3', name: 'Bob', team: 1, squad: 1, vacBans: 1 }),
    player({ bmId: '4', name: 'Cat', team: 1, squad: null, isAdmin: true }),
  ];

  it('filters by view and search', () => {
    expect(filterPlayers(list, 'attention', '').map((p) => p.name)).toEqual(['Bob']);
    expect(filterPlayers(list, 'admins', '').map((p) => p.name)).toEqual(['Cat']);
    expect(filterPlayers(list, 'all', 'zed').map((p) => p.name)).toEqual(['Zed']);
  });

  it('sorts attention, then admins, then by name', () => {
    expect(
      list
        .slice()
        .sort(comparePlayers)
        .map((p) => p.name),
    ).toEqual(['Bob', 'Cat', 'Amy', 'Zed']);
  });

  it('groups by team (team 1 first)', () => {
    const g = groupPlayers(list, 'team');
    expect(g.map((x) => [x.label, x.count])).toEqual([
      ['Team 1 · USA', 3],
      ['Team 2 · USA', 1],
    ]);
  });

  it('groups by squad with unassigned last and the leader first', () => {
    const team1 = groupPlayers(list, 'squad')[0];
    expect(team1.squads.map((s) => s.label)).toEqual(['Squad 1', 'No Squad']);
    expect(team1.squads[0].players[0].name).toBe('Amy');
  });
});

describe('formatPlayTime', () => {
  it('formats h:mm', () => {
    expect(formatPlayTime(0)).toBe('0:00');
    expect(formatPlayTime(7 * 60 + 59)).toBe('0:07');
    expect(formatPlayTime(3600 + 5 * 60)).toBe('1:05');
  });
});

describe('display helpers', () => {
  it('turns kit ids into readable names', () => {
    expect(formatRole('PLA_SL_06')).toBe('PLA · Squad Leader');
    expect(formatRole('USA_Rifleman_01')).toBe('USA · Rifleman');
    expect(formatRole('RGF_LAT_02')).toBe('RGF · Light AT');
    expect(formatRole('CAF_SLCrewman_01')).toBe('CAF · Crew Leader');
    expect(formatRole('USMC_CombatEngineer_01')).toBe('USMC · Combat Engineer');
    expect(formatRole('Medic')).toBe('Medic');
    expect(formatRole(null)).toBeNull();
  });

  it('shortens long flag names', () => {
    expect(displayFlagName('NL Community')).toBe('NL');
    expect(displayFlagName('Regular')).toBe('Regular');
  });

  it('colours CBL from green (low) to red (high)', () => {
    expect(cblChipColors(0).background).toContain('hsl(118,');
    expect(cblChipColors(1).background).toContain('hsl(0,');
    expect(cblChipColors(0.9).color).toBe('#f8fafc');
  });

  it('marks players NEW for a minute after joining', () => {
    const now = Date.parse('2026-12-13T20:00:00Z');
    const joined = (ms: number) => player({ joinedAt: new Date(now - ms).toISOString() });
    expect(isNewPlayer(joined(10_000), now)).toBe(true);
    expect(isNewPlayer(joined(61_000), now)).toBe(false);
    expect(isNewPlayer({ ...joined(10_000), leftAt: new Date(now).toISOString() }, now)).toBe(
      false,
    );
  });

  it('flags admin messages: admin channel or an admin speaking', () => {
    const ev = (over: Partial<UiFeedEvent>): UiFeedEvent => ({
      id: '1',
      at: '2026-12-13T20:00:00Z',
      category: 'chat',
      text: 'hi',
      player: { bmId: '1', name: 'A' },
      target: null,
      channel: 'all',
      joined: null,
      ...over,
    });
    expect(isAdminMessage(ev({}))).toBe(false);
    expect(isAdminMessage(ev({ channel: 'admin' }))).toBe(true);
    expect(isAdminMessage(ev({ player: { bmId: '1', name: 'A', isAdmin: true } }))).toBe(true);
    expect(isAdminMessage(ev({ category: 'teamkill', channel: null }))).toBe(false);
  });
});

describe('disconnected players', () => {
  const left = player({ bmId: '9', name: 'Gone', team: null, leftAt: '2026-12-13T19:55:00Z' });
  const admin = player({ bmId: '8', isAdmin: true, leftAt: '2026-12-13T19:56:00Z', team: null });
  const list = [player(), player({ bmId: '2', team: 2 }), left, admin];

  it('only show under the Disconnected view and its count', () => {
    expect(viewCounts(list)).toEqual({ all: 2, attention: 0, admins: 0, disconnected: 2 });
    expect(filterPlayers(list, 'all', '').map((p) => p.bmId)).toEqual(['1', '2']);
    expect(filterPlayers(list, 'admins', '').length).toBe(0);
    expect(filterPlayers(list, 'disconnected', '').map((p) => p.bmId)).toEqual(['9', '8']);
  });

  it('are grouped together, newest leaver first', () => {
    const groups = groupPlayers(filterPlayers(list, 'disconnected', ''), 'team');
    expect(groups.map((g) => g.label)).toEqual(['Disconnected']);
    expect(groups[0].squads[0].players.map((p) => p.bmId)).toEqual(['8', '9']);
  });
});

describe('team / squad filter', () => {
  const list = [
    player({ bmId: '1', team: 1, squad: 7 }),
    player({ bmId: '2', team: 1, squad: 2 }),
    player({ bmId: '3', team: 2, squad: 7 }),
    player({ bmId: '4', team: 2, squad: null }),
  ];
  const ids = (ps: UiPlayer[]) => ps.map((p) => p.bmId);

  it('narrows to a team, a squad, or both', () => {
    expect(ids(filterPlayers(list, 'all', '', { team: 1, squad: null }))).toEqual(['1', '2']);
    expect(ids(filterPlayers(list, 'all', '', { team: 0, squad: 7 }))).toEqual(['1', '3']);
    expect(ids(filterPlayers(list, 'all', '', { team: 2, squad: 7 }))).toEqual(['3']);
    expect(ids(filterPlayers(list, 'all', '', { team: 2, squad: 0 }))).toEqual(['4']);
  });

  it('lists the squads present on a team, no-squad last', () => {
    expect(squadOptions(list, 0)).toEqual([
      { squad: 2, count: 1 },
      { squad: 7, count: 2 },
      { squad: 0, count: 1 },
    ]);
    expect(squadOptions(list, 1).map((o) => o.squad)).toEqual([2, 7]);
  });
});
