import { describe, it, expect } from 'vitest';
import { cblChipColors, colorBlindModeFrom } from '../../src/cbl/colors';
import {
  displayFlagName,
  formatPlayTime,
  formatRole,
  isAdminMessage,
  isRiskyJoin,
  formatVehicle,
  kitLine,
  riskReasons,
  joinFlashDelayMs,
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
    sessionId: 's-1',
    team: 1,
    squad: 1,
    squadLeader: false,
    role: 'USA_Medic_01',
    vehicle: null,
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
    expect(playerAttention(player({ vacBans: 1 }))?.reasons).toEqual(['1 VAC ban']);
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
    expect(team1.squads.map((s) => s.label)).toEqual(['Squad 1', 'No squad']);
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
    // Each colour-blind type runs between its own "good" and "bad" colours.
    expect(cblChipColors(0, 'protanopia').background).toContain('rgb(90,168,255)');
    expect(cblChipColors(1, 'protanopia').background).toContain('rgb(255,160,31)');
    expect(cblChipColors(0, 'deuteranopia').background).toContain('rgb(71,180,255)');
    expect(cblChipColors(1, 'deuteranopia').background).toContain('rgb(255,106,42)');
    expect(cblChipColors(0, 'tritanopia').background).toContain('rgb(63,224,138)');
    expect(cblChipColors(1, 'tritanopia').background).toContain('rgb(255,61,104)');
    expect(cblChipColors(1, 'tritanopia').color).toBe('#0f172a');
  });

  it('reads a saved colour-blind mode, or off', () => {
    expect(colorBlindModeFrom('tritanopia')).toBe('tritanopia');
    // The early test build's on/off switch used the red–green colours.
    expect(colorBlindModeFrom(true)).toBe('deuteranopia');
    expect(colorBlindModeFrom(false)).toBe('off');
    expect(colorBlindModeFrom('purple')).toBe('off');
    expect(colorBlindModeFrom(undefined)).toBe('off');
  });

  it('flashes a row for the first 60 seconds after joining, in step with the join', () => {
    const now = Date.parse('2026-12-13T20:00:00Z');
    const joined = (ms: number) => player({ joinedAt: new Date(now - ms).toISOString() });
    expect(joinFlashDelayMs(joined(1_200), now)).toBe(-1_200);
    expect(joinFlashDelayMs(joined(59_000), now)).toBe(-59_000);
    expect(joinFlashDelayMs(joined(60_000), now)).toBeNull();
    expect(
      joinFlashDelayMs({ ...joined(1_000), leftAt: new Date(now).toISOString() }, now),
    ).toBeNull();
    expect(joinFlashDelayMs(player({ joinedAt: null }), now)).toBeNull();
  });

  it('flashes red for joins with CBL 3+ or a ban', () => {
    const cbl = (points: number | null) =>
      player({ cbl: { kind: 'ok', reputationPoints: points, riskRating: null, severity: 0.5 } });
    expect(isRiskyJoin(player())).toBe(false);
    expect(isRiskyJoin(cbl(2))).toBe(false);
    expect(isRiskyJoin(cbl(3))).toBe(true);
    expect(isRiskyJoin(cbl(null))).toBe(false);
    expect(isRiskyJoin(player({ vacBans: 1 }))).toBe(true);
    expect(isRiskyJoin(player({ gameBans: 2 }))).toBe(true);
    expect(riskReasons({ ...cbl(4.25), vacBans: 1, gameBans: 2 })).toEqual([
      'CBL 4.3',
      '1 VAC ban',
      '2 game bans',
    ]);
    expect(riskReasons(cbl(2.9))).toEqual([]);
  });

  it('shows the vehicle with the kit', () => {
    expect(formatVehicle('BAF_HX60-LOG (Driver)')).toEqual({ name: 'HX60-LOG', seat: 'Driver' });
    expect(formatVehicle('VDV_BTR-MDM_PKT_RWS (Turret Operator)')).toEqual({
      name: 'BTR-MDM PKT RWS',
      seat: 'Turret Operator',
    });
    expect(formatVehicle(null)).toBeNull();
    expect(kitLine(player({ role: 'USA_Rifleman_01', vehicle: 'USA_M1126_M2 (Driver)' }))).toBe(
      'USA · Rifleman · M1126 M2',
    );
    expect(kitLine(player({ role: 'USA_Rifleman_01' }))).toBe('USA · Rifleman');
    expect(kitLine(player({ role: null }))).toBeNull();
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

  it('show under All and Disconnected, never Attention / Admins or the online count', () => {
    expect(viewCounts(list)).toEqual({ all: 2, attention: 0, admins: 0, disconnected: 2 });
    expect(filterPlayers(list, 'all', '').map((p) => p.bmId)).toEqual(['1', '2', '9', '8']);
    expect(filterPlayers(list, 'admins', '').length).toBe(0);
    expect(filterPlayers(list, 'disconnected', '').map((p) => p.bmId)).toEqual(['9', '8']);
    // A team / squad filter hides them (they have no team).
    expect(filterPlayers(list, 'all', '', { team: 1, squad: null }).map((p) => p.bmId)).toEqual([
      '1',
    ]);
  });

  it('get their own group at the bottom, newest leaver first, in every sort', () => {
    for (const sort of ['team', 'squad', 'name', 'recent'] as const) {
      const groups = groupPlayers(filterPlayers(list, 'all', ''), sort);
      const last = groups[groups.length - 1];
      expect(last.label).toBe('Disconnected');
      expect(last.squads[0].players.map((p) => p.bmId)).toEqual(['8', '9']);
    }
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
    expect(squadOptions(list, 1)).toEqual([2, 7]);
    expect(squadOptions(list, 2)).toEqual([7, 0]);
  });

  it('sorts flat by name or newest join', () => {
    const t = (iso: string) => ({ joinedAt: iso });
    const ps = [
      player({ bmId: 'a', name: 'Zed', ...t('2026-12-13T19:00:00Z') }),
      player({ bmId: 'b', name: 'Amy', ...t('2026-12-13T19:30:00Z') }),
      player({ bmId: 'c', name: 'Moe', ...t('2026-12-13T19:10:00Z') }),
    ];
    expect(ids(groupPlayers(ps, 'name')[0].squads[0].players)).toEqual(['b', 'c', 'a']);
    expect(ids(groupPlayers(ps, 'recent')[0].squads[0].players)).toEqual(['b', 'c', 'a']);
    ps[1] = { ...ps[1], joinedAt: '2026-12-13T18:00:00Z' };
    expect(ids(groupPlayers(ps, 'recent')[0].squads[0].players)).toEqual(['c', 'a', 'b']);
  });
});
