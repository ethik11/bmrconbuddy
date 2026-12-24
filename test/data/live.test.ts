import { describe, expect, it } from 'vitest';
import {
  applyIdentifiers,
  applySessionMetadata,
  blankPlayer,
  createLiveAdapter,
  rosterFromServerPayload,
} from '../../src/data/live';
import { UiStore } from '../../src/ui/store';

// Shapes mirror the structure report captured from the live dashboard; all
// names and ids below are made up.
const SERVER = '40375266';
const NOW = Date.parse('2026-12-13T19:00:00Z');

function session(
  id: string,
  player: string,
  name: string,
  meta: [string, unknown][],
  idfs: string[],
) {
  return {
    type: 'session',
    id,
    attributes: {
      firstTime: false,
      start: '2026-12-13T18:30:00Z',
      stop: null,
      name,
      metadata: meta.map(([key, value]) => ({ key, value, private: false })),
      private: false,
    },
    relationships: {
      player: { data: { type: 'player', id: player } },
      server: { data: { type: 'server', id: SERVER } },
      identifiers: { data: idfs.map((i) => ({ type: 'identifier', id: i })) },
    },
  };
}

function identifier(id: string, type: string, value: string, bans?: Record<string, unknown>) {
  return {
    type: 'identifier',
    id,
    attributes: {
      type,
      identifier: value,
      lastSeen: '',
      private: false,
      metadata: bans ? { bans } : null,
    },
    relationships: { player: { data: { type: 'player', id: 'x' } } },
  };
}

const serverPayload = {
  data: {
    type: 'server',
    id: SERVER,
    attributes: {
      name: 'Test Server',
      players: 2,
      maxPlayers: 100,
      details: {
        map: 'Narva',
        squad_nextLayer: 'Gorodok_RAAS_v1',
        squad_teamOne: 'USA',
        squad_teamTwo: 'RGF',
        squad_publicQueue: 3,
        squad_reservedQueue: 0,
      },
    },
  },
  included: [
    session(
      's1',
      'p1',
      'Kettle',
      [
        ['teamID', 1],
        ['squadID', 2],
        ['isSquadLeader', true],
        ['role', 'USA_SL_01'],
      ],
      ['i1', 'i2'],
    ),
    session(
      's2',
      'p2',
      'Mossy',
      [
        ['teamID', 2],
        ['squadID', null],
      ],
      ['i3'],
    ),
    identifier('i1', 'steamID', '76561198000010001', {
      NumberOfVACBans: 1,
      NumberOfGameBans: 2,
      VACBanned: true,
    }),
    identifier('i2', 'eosID', '0002aaaa'),
    identifier('i3', 'steamID', '76561198000010002'),
  ],
};

describe('Steam ban counts', () => {
  it("shows Steam's full VAC count, not the profile page's (which hides old bans)", () => {
    const p = applyIdentifiers(blankPlayer('x', 'X'), [
      {
        type: 'steamID',
        identifier: '76561198000010001',
        metadata: { bans: { NumberOfVACBans: 2, NumberOfGameBans: 1, VACBanned: true } },
      },
    ]);
    expect(p).toMatchObject({ vacBans: 2, gameBans: 1 });
  });
});

describe('rosterFromServerPayload', () => {
  it('builds players from sessions, metadata and identifiers', () => {
    const r = rosterFromServerPayload(serverPayload, NOW)!;
    expect(r.serverName).toBe('Test Server');
    const [a, b] = r.players;
    expect(a).toMatchObject({
      bmId: 'p1',
      sessionId: 's1',
      name: 'Kettle',
      team: 1,
      squad: 2,
      squadLeader: true,
      role: 'USA_SL_01',
      steamId64: '76561198000010001',
      eosId: '0002aaaa',
      vacBans: 1,
      gameBans: 2,
      playTimeSec: 1800,
    });
    expect(b).toMatchObject({ bmId: 'p2', team: 2, squad: null, vacBans: 0 });
  });

  it('ignores payloads that are not a server with included sessions', () => {
    expect(rosterFromServerPayload({ data: [] })).toBeNull();
    expect(rosterFromServerPayload(null)).toBeNull();
  });
});

describe('applySessionMetadata', () => {
  it('tolerates key spelling and clears on null', () => {
    const p = applySessionMetadata(blankPlayer('p', 'n'), [
      { key: 'team_id', value: '2' },
      { key: 'Squad', value: 4 },
      { key: 'squadLeader', value: true },
    ]);
    expect(p).toMatchObject({ team: 2, squad: 4, squadLeader: true });
    expect(applySessionMetadata(p, [{ key: 'squadID', value: null }]).squad).toBeNull();
  });
});

describe('createLiveAdapter', () => {
  const ws = (t: string, p: unknown) => ({
    via: 'ws' as const,
    url: 'wss://www.battlemetrics.com/_ws',
    body: { i: '1', c: 'x', t, p },
  });
  const activity = (
    id: string,
    messageType: string,
    data: Record<string, unknown>,
    player?: string,
    server = SERVER,
  ) => ({
    type: 'activityMessage',
    id,
    attributes: {
      messageType,
      timestamp: '2026-12-13T19:00:0' + id + 'Z',
      source: 'player',
      message: 'm',
      data,
    },
    relationships: {
      servers: { data: [{ type: 'server', id: server }] },
      ...(player ? { players: { data: [{ type: 'player', id: player }] } } : {}),
    },
  });

  it('loads the roster, keeps enrichment, and reports match info', () => {
    const store = new UiStore();
    let map: string | null = null;
    const live = createLiveAdapter(store, SERVER, (m) => (map = m.map));
    store.upsertPlayers([{ ...blankPlayer('p1', 'old'), hasNote: true, cbl: { kind: 'none' } }]);
    live.handle({
      via: 'fetch',
      url: 'https://www.battlemetrics.com/_api/servers/' + SERVER,
      body: serverPayload,
    });
    const s = store.get();
    expect(s.players.map((p) => p.bmId)).toEqual(['p1', 'p2']);
    expect(s.players[0]).toMatchObject({ name: 'Kettle', hasNote: true, cbl: { kind: 'none' } });
    expect(s.playerCount).toBe(2);
    expect(s.maxPlayers).toBe(100);
    expect(map).toBe('Narva');
  });

  it('a late roster snapshot does not bring back players who left', () => {
    const store = new UiStore();
    const live = createLiveAdapter(store, SERVER);
    const snap = (ids: string[], session = (id: string) => 's-' + id) => ({
      players: ids.map((id) => ({ ...blankPlayer(id, id), sessionId: session(id) })),
      sessionStart: new Map<string, string>(),
      serverName: null,
      maxPlayers: null,
      match: null,
    });
    live.applyRoster(snap(['a', 'b', 'c', 'd']));
    const remove = (id: string) =>
      live.handle(
        ws('SERVER_UPDATE', {
          id: SERVER,
          players: [{ action: 'remove', id, sessionId: 's-' + id }],
        }),
      );
    remove('a');
    remove('b');
    // The page's store still lists a and b on their old sessions.
    live.applyRoster(snap(['a', 'b', 'c']));
    remove('c');
    const left = () =>
      store
        .get()
        .players.filter((p) => p.leftAt)
        .map((p) => p.bmId)
        .sort();
    expect(left()).toEqual(['a', 'b', 'c', 'd']);
    expect(store.get().playerCount).toBe(0);
    // A real rejoin comes on a new session.
    live.applyRoster(snap(['a'], () => 'new'));
    expect(left()).toEqual(['b', 'c', 'd']);
    // d was only missing from one snapshot (never seen leaving): the next one brings them back.
    live.applyRoster(snap(['a', 'd'], (id) => (id === 'a' ? 'new' : 's-' + id)));
    expect(left()).toEqual(['b', 'c']);
  });

  it('a server load without its sessions does not empty the roster', () => {
    expect(
      rosterFromServerPayload({
        data: { type: 'server', id: SERVER, attributes: { name: 'S', players: 80 } },
        included: [],
      }),
    ).toBeNull();
  });

  it('adds live feed lines for this server only', () => {
    const store = new UiStore();
    const live = createLiveAdapter(store, SERVER);
    live.handle(
      ws(
        'ACTIVITY',
        activity(
          '1',
          'playerMessage',
          { playerName: 'Kettle', message: 'hi', channel: 'ChatAll' },
          'p1',
        ),
      ),
    );
    live.handle(
      ws(
        'ACTIVITY',
        activity('2', 'playerMessage', { playerName: 'X', message: 'no' }, 'p9', '999'),
      ),
    );
    expect(store.get().feed.map((e) => e.text)).toEqual(['hi']);
  });

  it('tracks joins and leaves from activity and SERVER_UPDATE', () => {
    const store = new UiStore();
    const live = createLiveAdapter(store, SERVER);
    live.handle(ws('ACTIVITY', activity('1', 'event:addPlayer', { name: 'Newbie' }, 'p5')));
    expect(store.get().players.map((p) => p.name)).toEqual(['Newbie']);

    live.handle(
      ws('SERVER_UPDATE', {
        id: SERVER,
        players: [
          { action: 'update', id: 'p5', sessionId: 's5', metadata: [{ key: 'teamID', value: 1 }] },
        ],
      }),
    );
    expect(store.get().players[0]).toMatchObject({ name: 'Newbie', team: 1 });

    live.handle(
      ws('SERVER_UPDATE', {
        id: SERVER,
        players: [{ action: 'add', id: 'p6', sessionId: 's6', metadata: [] }],
      }),
    );
    expect(store.get().players.map((p) => p.bmId)).toEqual(['p5', 'p6']);
    // Mod Tools' warn / kick need the new session.
    expect(store.get().players.find((p) => p.bmId === 'p6')?.sessionId).toBe('s6');

    live.handle(
      ws('SERVER_UPDATE', {
        id: SERVER,
        players: [{ action: 'remove', id: 'p6', sessionId: 's6', metadata: [] }],
      }),
    );
    live.handle(ws('ACTIVITY', activity('2', 'event:removePlayer', { name: 'Newbie' }, 'p5')));
    // Leavers stay listed as disconnected (no team) and don't count as online.
    const left = store.get().players;
    expect(left.map((p) => p.bmId).sort()).toEqual(['p5', 'p6']);
    expect(left.every((p) => p.leftAt && p.team === null)).toBe(true);
    expect(store.get().playerCount).toBe(0);

    // Rejoining brings the same player back as connected.
    live.handle(ws('ACTIVITY', activity('3', 'event:addPlayer', { name: 'Newbie' }, 'p5')));
    const back = store.get().players.find((p) => p.bmId === 'p5')!;
    expect(back.leftAt).toBeNull();
    expect(back.joinedAt).toBeTruthy();
    expect(store.get().playerCount).toBe(1);

    // After 30 minutes a disconnected player is dropped.
    live.tick(Date.now() + 31 * 60_000);
    expect(store.get().players.map((p) => p.bmId)).toEqual(['p5']);
  });

  it('reports live bans for this server only, never from history', () => {
    const store = new UiStore();
    const bans: string[] = [];
    const live = createLiveAdapter(store, SERVER, undefined, (b) => bans.push(b.bmId ?? ''));
    const ban = (id: string, server = SERVER) =>
      activity(id, 'adminLog:squad:ban', { metadata: { playerName: 'Cheater' } }, 'p7', server);
    // History page (REST) — old bans must not trigger an archive.
    live.handle({ via: 'fetch', url: '/_api/activity', body: { data: [ban('1')] } });
    live.handle(ws('ACTIVITY', ban('2', '999')));
    live.handle(
      ws('ACTIVITY', activity('3', 'adminLog:squad:warn', { metadata: { playerName: 'A' } }, 'p8')),
    );
    expect(bans).toEqual([]);
    live.handle(ws('ACTIVITY', ban('4')));
    expect(bans).toEqual(['p7']);
  });

  it('stamps team and admin onto feed names', () => {
    const store = new UiStore();
    const live = createLiveAdapter(store, SERVER);
    store.upsertPlayers([{ ...blankPlayer('p1', 'Kettle'), team: 2, isAdmin: true }]);
    live.handle(
      ws(
        'ACTIVITY',
        activity(
          '1',
          'playerMessage',
          { playerName: 'Kettle', message: 'hi', channel: 'ChatAll' },
          'p1',
        ),
      ),
    );
    expect(store.get().feed[0].player).toMatchObject({ team: 2, isAdmin: true });
  });

  it('history that loads before the roster gets its teams, and squad names, once players are known', () => {
    const store = new UiStore();
    const live = createLiveAdapter(store, SERVER);
    live.handle({
      via: 'fetch',
      url: '/_api/activity',
      body: {
        data: [
          activity(
            '1',
            'squad:createdSquad',
            { playerName: 'Kettle', squadID: 3, squadName: 'INF' },
            'p1',
          ),
        ],
      },
    });
    expect(store.get().feed[0].player?.team).toBeUndefined();
    expect(store.get().squadNames).toEqual({});

    live.handle({ via: 'fetch', url: '/_api/servers/' + SERVER, body: serverPayload });
    expect(store.get().feed[0].player).toMatchObject({ bmId: 'p1', team: 1 });
    expect(store.get().squadNames['1:3']).toMatchObject({ name: 'INF' });
  });

  it('ignores other servers and junk without throwing', () => {
    const store = new UiStore();
    const live = createLiveAdapter(store, SERVER);
    live.handle(ws('SERVER_UPDATE', { id: '999', players: [{ action: 'add', id: 'p1' }] }));
    live.handle(ws('ack', undefined));
    live.handle({ via: 'fetch', url: '/_api/servers/' + SERVER, body: 'nope' });
    expect(store.get().players).toEqual([]);
  });

  it('adds a full player from an add update and reads flags', () => {
    const store = new UiStore();
    const live = createLiveAdapter(store, SERVER);
    live.handle({
      via: 'fetch',
      url: '/_api/player-flags',
      body: {
        data: [
          {
            type: 'playerFlag',
            id: 'f-admin',
            attributes: { name: 'NL Squad Admin', color: '#00fff7' },
          },
        ],
      },
    });
    live.handle(
      ws('SERVER_UPDATE', {
        id: SERVER,
        players: [
          {
            name: 'Newbie',
            action: 'add',
            id: 'p7',
            sessionId: 's7',
            timestamp: '2026-12-13T18:59:00Z',
            firstTime: true,
            identifiers: [
              { id: 'a', type: 'name', identifier: 'Newbie', private: false, metadata: null },
              {
                id: 'b',
                type: 'steamID',
                identifier: '76561198000010007',
                private: false,
                metadata: { bans: { NumberOfVACBans: 0, NumberOfGameBans: 1 } },
              },
              { id: 'c', type: 'BEGUID', identifier: 'x', private: false, metadata: null },
              { id: 'd', type: 'eosID', identifier: '0002bbbb', private: false, metadata: {} },
            ],
            metadata: [
              { key: 'id', value: 12, private: false },
              { key: 'teamID', value: 2, private: false },
              { key: 'squadID', value: null, private: false },
              { key: 'isSquadLeader', value: false, private: false },
              { key: 'role', value: 'RGF_Rifleman_01', private: false },
              { key: 'vehicle', value: 'RGF_BTR-82A (Driver)', private: false },
              {
                key: 'flags',
                value: ['f-admin', { name: 'Sus', color: '#e67e22' }, 'unknown-id'],
                private: false,
              },
            ],
            private: false,
          },
        ],
      }),
    );
    const p = store.get().players[0];
    expect(p).toMatchObject({
      bmId: 'p7',
      name: 'Newbie',
      firstTime: true,
      team: 2,
      squad: null,
      role: 'RGF_Rifleman_01',
      vehicle: 'RGF_BTR-82A (Driver)',
      steamId64: '76561198000010007',
      eosId: '0002bbbb',
      gameBans: 1,
      isAdmin: true,
    });
    expect(p.flags.map((f) => f.name)).toEqual(['NL Squad Admin', 'Sus']);
    expect(store.get().playerCount).toBe(1);

    // An update for someone never seen is ignored (the next roster load covers it).
    live.handle(
      ws('SERVER_UPDATE', {
        id: SERVER,
        players: [
          { action: 'update', id: 'p8', sessionId: 's8', metadata: [{ key: 'teamID', value: 1 }] },
        ],
      }),
    );
    expect(store.get().players.map((x) => x.bmId)).toEqual(['p7']);
  });

  it('tick updates play time from the session start', () => {
    const store = new UiStore();
    const live = createLiveAdapter(store, SERVER);
    live.handle({ via: 'fetch', url: '/_api/servers/' + SERVER, body: serverPayload });
    live.tick(NOW + 60_000);
    expect(store.get().players[0].playTimeSec).toBe(1860);
  });
});
