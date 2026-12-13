import { describe, it, expect } from 'vitest';
import { formatPlayTime, playerAttention, type UiPlayer } from '../../src/ui/model';
import {
  comparePlayers,
  filterPlayers,
  groupPlayers,
  matchesQuery,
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
      ['Team 1', 3],
      ['Team 2', 1],
    ]);
  });

  it('groups by squad with unassigned last and the leader first', () => {
    const team1 = groupPlayers(list, 'squad')[0];
    expect(team1.squads.map((s) => s.label)).toEqual(['Squad 1', 'Unassigned']);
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
