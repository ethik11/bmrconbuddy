import { describe, expect, it } from 'vitest';
import { BAN_RULES, hiddenBanList, isCblList } from '../../src/admin/ban-reasons';
import {
  apiErrorMessage,
  banBody,
  banPostText,
  banReason,
  banListsFrom,
  banNoteEvidence,
  doneMessage,
  durationLabel,
  fillBanNote,
  newBanUid,
  orgIdFromServer,
  playerCommandBody,
  requestProblem,
  type AdminTarget,
  type BanRequest,
} from '../../src/admin/requests';

const kettle: AdminTarget = {
  bmId: '123',
  name: 'Kettle',
  steamId64: '76561198000010001',
  eosId: '0002aaaabbbbccccddddeeeeffff0000',
  sessionId: 'sess-9',
};

function ban(over: Partial<BanRequest> = {}): BanRequest {
  return {
    kind: 'ban',
    target: kettle,
    crime: 'Rule 4: Cheating',
    note: 'clip: example',
    durationMs: 86_400_000,
    banListId: 'bl-1',
    identifiers: ['steamID', 'eosID'],
    orgWide: true,
    autoAddEnabled: false,
    cbl: false,
    ...over,
  };
}

describe('warn and kick', () => {
  it("send Battlemetrics' own Squad commands on the player's session, as its buttons do", () => {
    expect(playerCommandBody('warn', 'sess-9', 'Stop\n  team killing')).toEqual({
      data: {
        type: 'rconCommand',
        attributes: { command: 'squad:warn', options: { reason: 'Stop team killing' } },
        relationships: { session: { data: { type: 'session', id: 'sess-9' } } },
      },
    });
    expect(
      (playerCommandBody('kick', 'sess-9', 'AFK') as { data: { attributes: { command: string } } })
        .data.attributes.command,
    ).toBe('squad:kick');
    expect(playerCommandBody('teamswap', 'sess-9')).toEqual({
      data: {
        type: 'rconCommand',
        attributes: { command: 'squad:forceTeamChange', options: {} },
        relationships: { session: { data: { type: 'session', id: 'sess-9' } } },
      },
    });
    expect(doneMessage({ kind: 'teamswap', target: kettle })).toBe(
      'Moved ' + kettle.name + ' to the other team',
    );
  });

  it('need them on the server', () => {
    const away = { ...kettle, sessionId: null };
    expect(requestProblem({ kind: 'warn', target: away, message: 'hi' })).toBe(
      "They're not on the server right now",
    );
    expect(requestProblem({ kind: 'kick', target: away, reason: 'AFK' })).toBe(
      "They're not on the server right now",
    );
    expect(requestProblem({ kind: 'teamswap', target: away })).toBe(
      "They're not on the server right now",
    );
  });
});

describe('ban body', () => {
  const ctx = { serverId: '42', orgId: '7', now: Date.UTC(2026, 11, 15, 12), uid: 'rcbabc' };

  it('has every field of the ban and links org, server, player and list', () => {
    const body = banBody(ban(), ctx) as {
      data: { attributes: Record<string, unknown>; relationships: Record<string, unknown> };
    };
    expect(body.data.attributes).toEqual({
      uid: 'rcbabc',
      timestamp: '2026-12-15T12:00:00.000Z',
      reason: 'Rule 4: Cheating | Expires: 1 day | Appeal at discord.gg/northernlightsgaming',
      note: 'clip: example',
      expires: '2026-12-16T12:00:00.000Z',
      identifiers: [
        { type: 'steamID', identifier: '76561198000010001', manual: true },
        { type: 'eosID', identifier: '0002aaaabbbbccccddddeeeeffff0000', manual: true },
      ],
      orgWide: true,
      autoAddEnabled: false,
      nativeEnabled: null,
    });
    expect(body.data.relationships).toEqual({
      organization: { data: { type: 'organization', id: '7' } },
      server: { data: { type: 'server', id: '42' } },
      player: { data: { type: 'player', id: '123' } },
      banList: { data: { type: 'banList', id: 'bl-1' } },
    });
  });

  it('permanent bans never expire; unchecked or unknown IDs are left out', () => {
    const body = banBody(ban({ durationMs: null, identifiers: ['steamID'], note: '  ' }), ctx) as {
      data: { attributes: { expires: unknown; identifiers: unknown[]; note: unknown } };
    };
    expect(body.data.attributes.expires).toBeNull();
    expect(body.data.attributes.note).toBeNull();
    expect(body.data.attributes.identifiers).toHaveLength(1);
    const noEos = banBody(ban({ target: { ...kettle, eosId: null } }), ctx) as {
      data: { attributes: { identifiers: unknown[] } };
    };
    expect(noEos.data.attributes.identifiers).toHaveLength(1);
  });

  it('makes a short random uid', () => {
    expect(newBanUid(() => 0)).toBe('rcb000000000');
    expect(newBanUid()).toMatch(/^rcb[0-9a-z]{9}$/);
  });
});

describe('what stops a request', () => {
  it('needs text, a list and an ID', () => {
    expect(requestProblem({ kind: 'warn', target: kettle, message: '  ' })).toBe(
      'Write the warning first',
    );
    expect(requestProblem({ kind: 'kick', target: kettle, reason: 'AFK' })).toBeNull();
    expect(requestProblem(ban({ crime: ' ' }))).toBe('Pick the rule they broke');
    expect(requestProblem(ban({ cbl: true, note: '' }))).toBe('CBL bans need evidence');
    expect(requestProblem(ban({ cbl: true, note: 'clip' }))).toBeNull();
    expect(requestProblem(ban({ banListId: '' }))).toBe('Pick a ban list');
    expect(requestProblem(ban({ identifiers: [] }))).toBe('Pick at least one ID to ban');
    expect(
      requestProblem(ban({ identifiers: ['eosID'], target: { ...kettle, eosId: null } })),
    ).toBe('Pick at least one ID to ban');
    expect(requestProblem(ban())).toBeNull();
  });
});

describe('reading Battlemetrics replies', () => {
  it('explains errors in plain words', () => {
    expect(apiErrorMessage(401, '')).toMatch(/refused your API token/);
    expect(apiErrorMessage(429, '')).toMatch(/limiting requests/);
    expect(
      apiErrorMessage(
        400,
        JSON.stringify({ errors: [{ title: 'Bad', detail: 'Reason too long' }] }),
      ),
    ).toBe('Reason too long');
    expect(apiErrorMessage(403, 'not json')).toMatch(/isn't allowed/);
    expect(apiErrorMessage(500, '')).toBe('BattleMetrics returned an error (500). Try again.');
  });

  it('finds the organization and the ban lists', () => {
    expect(
      orgIdFromServer(
        JSON.stringify({ data: { relationships: { organization: { data: { id: '7' } } } } }),
      ),
    ).toBe('7');
    expect(orgIdFromServer('{}')).toBeNull();
    const lists = banListsFrom(
      JSON.stringify({
        data: [
          { id: 'b', attributes: { name: 'Zeta', defaultIdentifiers: ['steamID', 5] } },
          { id: 'a', attributes: { name: 'Alpha', defaultAutoAddEnabled: true } },
          { attributes: { name: 'no id' } },
        ],
      }),
    );
    expect(lists.map((l) => l.name)).toEqual(['Alpha', 'Zeta']);
    expect(lists[0].defaultAutoAdd).toBe(true);
    expect(lists[1].defaultIdentifiers).toEqual(['steamID']);
    expect(banListsFrom('junk')).toEqual([]);
  });

  it('writes the reason in the ban format, and the Discord post', () => {
    expect(banReason(ban({ durationMs: null }))).toBe(
      'Rule 4: Cheating | Expires: Perm | Appeal at discord.gg/northernlightsgaming',
    );
    expect(banPostText(ban({ durationMs: null, note: 'clip in evidence' }))).toBe(
      [
        'Name: Kettle',
        'Steam64: 76561198000010001',
        'EOS: 0002aaaabbbbccccddddeeeeffff0000',
        'Crime: Rule 4: Cheating',
        'Time: Perm',
        'Evidence/Note: clip in evidence',
      ].join('\n'),
    );
  });

  it('fills the ban note in the Copy Player Info layout and keeps what the admin typed', () => {
    const fresh = fillBanNote('', kettle, '', 'Perm');
    expect(fresh).toBe(
      [
        'Name: Kettle',
        'Steam64: 76561198000010001',
        'EOS: 0002aaaabbbbccccddddeeeeffff0000',
        'Crime: ',
        'Time: Perm',
        'Evidence/Note: ',
      ].join('\n'),
    );
    const typed = fresh + 'said a slur in all chat\nclip: https://example.com/c';
    const updated = fillBanNote(
      typed,
      kettle,
      'Rule 1: Offensive Language / Hate Speech',
      '5 days',
    );
    expect(updated.split('\n').slice(3)).toEqual([
      'Crime: Rule 1: Offensive Language / Hate Speech',
      'Time: 5 days',
      'Evidence/Note: said a slur in all chat',
      'clip: https://example.com/c',
    ]);
    expect(banNoteEvidence(fresh)).toBe('');
    expect(banNoteEvidence(updated)).toBe('said a slur in all chat\nclip: https://example.com/c');
    expect(banNoteEvidence('just evidence')).toBe('just evidence');
    // The post is the note as the admin left it.
    expect(banPostText(ban({ note: updated + '\n\n' }))).toBe(updated);
  });

  it('names custom ban lengths', () => {
    expect(durationLabel(null)).toBeNull();
    expect(durationLabel(86_400_000)).toBe('1 day');
    expect(durationLabel(5 * 86_400_000)).toBe('5 days');
    expect(durationLabel(21 * 86_400_000)).toBe('3 weeks');
    expect(durationLabel(60 * 86_400_000)).toBe('2 months');
    expect(durationLabel(36 * 3_600_000)).toBe('36 hours');
    expect(requestProblem(ban({ durationMs: 0 }))).toBe('Set how long the ban is');
    expect(requestProblem(ban({ cbl: true, note: fillBanNote('', kettle, 'x', 'Perm') }))).toBe(
      'CBL bans need evidence',
    );
  });

  it('knows CBL lists, and hides the old GC list', () => {
    expect(isCblList('Northern Lights Gaming - CBL')).toBe(true);
    expect(isCblList('Northern Lights Gaming - Non CBL')).toBe(false);
    expect(isCblList('Northern Lights Gaming - Non-CBL')).toBe(false);
    expect(isCblList('Northern Lights Gaming GC')).toBe(false);
    expect(hiddenBanList('Northern Lights Gaming GC')).toBe(true);
    expect(hiddenBanList('Northern Lights Gaming - CBL')).toBe(false);
    expect(BAN_RULES).toContain('Rule 1: Offensive Language / Hate Speech');
  });

  it('says what was done', () => {
    expect(doneMessage({ kind: 'warn', target: kettle, message: 'x' })).toBe('Warned Kettle');
    expect(doneMessage(ban())).toBe('Banned Kettle for 1 day');
    expect(doneMessage(ban({ durationMs: null }))).toBe('Banned Kettle permanently');
  });
});
