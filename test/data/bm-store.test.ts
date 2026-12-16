import { describe, expect, it } from 'vitest';
import {
  banListsFromBmState,
  findBattlemetricsStore,
  rosterFromBmState,
  rosterInputs,
} from '../../src/data/bm-store';

// Mirrors the slices of Battlemetrics' Redux state observed in Dec 2026; all
// names and ids are made up.
const SERVER = '40375266';
const NOW = Date.parse('2026-12-13T19:00:00Z');

function state() {
  return {
    env: { csrfToken: 'must-not-be-read' },
    sessions: {
      byServerActive: { [SERVER]: ['s1', 's2', 'gone'] },
      sessions: {
        s1: {
          id: 's1',
          player_id: 'p1',
          server_id: SERVER,
          name: 'Kettle',
          start: NOW - 30 * 60_000,
          stop: null,
          firstTime: true,
          identifierIds: ['i1', 'i2'],
          metadata: [
            { key: 'teamID', value: 1, private: false },
            { key: 'squadID', value: 3, private: false },
            { key: 'isSquadLeader', value: true, private: false },
            { key: 'role', value: 'USA_SL_01', private: false },
            { key: 'flags', value: ['f-admin', 'f-unknown'], private: false },
          ],
        },
        s2: {
          id: 's2',
          player_id: 'p2',
          name: 'Mossy',
          start: NOW - 60_000,
          stop: NOW - 1000, // ended: not active even though listed
          identifierIds: [],
          metadata: [],
        },
      },
    },
    players: {
      identifiers: {
        i1: {
          type: 'steamID',
          identifier: '76561198000010001',
          metadata: { bans: { NumberOfVACBans: 0, NumberOfGameBans: 2, VACBanned: false } },
        },
        i2: { type: 'eosID', identifier: '0002aaaa', metadata: null },
      },
      flags: { 'f-admin': { id: 'f-admin', name: 'NL Squad Admin', color: '#00fff7' } },
    },
    servers: {
      servers: {
        [SERVER]: {
          name: 'Test Server',
          maxPlayers: 100,
          details: { map: 'Narva', squad_nextLayer: 'Gorodok' },
        },
      },
    },
  };
}

describe('rosterFromBmState', () => {
  it('builds active players with metadata, identifiers and resolved flags', () => {
    const r = rosterFromBmState(state(), SERVER, NOW)!;
    expect(r.players).toHaveLength(1);
    expect(r.players[0]).toMatchObject({
      bmId: 'p1',
      // Mod Tools' warn / kick need the live session.
      sessionId: 's1',
      name: 'Kettle',
      firstTime: true,
      team: 1,
      squad: 3,
      squadLeader: true,
      role: 'USA_SL_01',
      steamId64: '76561198000010001',
      eosId: '0002aaaa',
      gameBans: 2,
      vacBans: 0,
      isAdmin: true,
      playTimeSec: 1800,
      flags: [{ name: 'NL Squad Admin', color: '#00fff7' }],
    });
    expect(r.sessionStart.get('p1')).toBe(new Date(NOW - 30 * 60_000).toISOString());
    expect(r).toMatchObject({
      serverName: 'Test Server',
      maxPlayers: 100,
      match: { map: 'Narva', nextLayer: 'Gorodok' },
    });
  });

  it('returns null when the server has no active-session index yet', () => {
    expect(rosterFromBmState({}, SERVER)).toBeNull();
    expect(rosterFromBmState(state(), '999')).toBeNull();
  });

  it('exposes the slices it depends on for cheap change checks', () => {
    const s = state();
    const a = rosterInputs(s);
    expect(rosterInputs(s).every((x, i) => x === a[i])).toBe(true);
    expect(a).not.toContain(s.env);
  });
});

describe('findBattlemetricsStore', () => {
  const store = {
    getState: () => ({}),
    subscribe: () => () => undefined,
    dispatch: () => undefined,
  };

  it('finds the Provider store under the React root', () => {
    document.body.innerHTML = '<div id="root"></div>';
    const root = document.getElementById('root') as unknown as Record<string, unknown>;
    root['__reactContainer$abc'] = { child: { sibling: { memoizedProps: { store } } } };
    expect(findBattlemetricsStore(document)).toBe(store);
  });

  it('returns null without a React root or store', () => {
    document.body.innerHTML = '<div id="root"></div>';
    expect(findBattlemetricsStore(document)).toBeNull();
    document.body.innerHTML = '';
    expect(findBattlemetricsStore(document)).toBeNull();
  });
});

describe('banListsFromBmState', () => {
  const account = {
    account: {
      organizations: [
        {
          org_id: '9',
          servers: ['111'],
          ban_lists: [{ list_id: 'x', name: 'Other org', perm_create: true }],
        },
        {
          org_id: '7',
          servers: [SERVER],
          ban_lists: [
            {
              list_id: 'b',
              name: 'Sample Org - Non CBL',
              perm_create: true,
              default_identifiers: ['steamID', 'eosID'],
              default_auto_add_enabled: false,
            },
            { list_id: 'a', name: 'Sample Org - CBL', perm_create: true },
            { list_id: 'c', name: 'Read only', perm_create: false },
          ],
        },
      ],
    },
  };

  it("offers what Battlemetrics' own ban form does: this server's org, lists you can add to", () => {
    expect(banListsFromBmState(account, SERVER)).toEqual([
      { id: 'a', name: 'Sample Org - CBL', defaultIdentifiers: null, defaultAutoAdd: null },
      {
        id: 'b',
        name: 'Sample Org - Non CBL',
        defaultIdentifiers: ['steamID', 'eosID'],
        defaultAutoAdd: false,
      },
    ]);
  });

  it("is null when the page hasn't loaded them", () => {
    expect(banListsFromBmState({}, SERVER)).toBeNull();
    expect(banListsFromBmState(account, '555')).toBeNull();
    expect(banListsFromBmState(null, SERVER)).toBeNull();
  });
});
