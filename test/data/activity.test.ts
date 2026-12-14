import { describe, it, expect } from 'vitest';
import {
  classifyActivity,
  classifyActivityPage,
  type BmActivityMessage,
} from '../../src/data/activity';

// Shapes mirror real `/_api/activity` messages (Dec 2026); names/ids are made up.
function msg(
  messageType: string,
  message: string,
  extra: Partial<BmActivityMessage['attributes']> = {},
  playerId?: string,
): BmActivityMessage {
  return {
    type: 'activityMessage',
    id: messageType + ':' + message.length,
    attributes: {
      messageType,
      timestamp: '2026-12-13T18:16:22.840Z',
      source: 'server',
      message,
      ...extra,
    },
    relationships: playerId ? { players: { data: [{ type: 'player', id: playerId }] } } : {},
  };
}

describe('classifyActivity', () => {
  it('reads chat with its channel and speaker', () => {
    const ev = classifyActivity(
      msg(
        'playerMessage',
        ' Kettle: need a medic',
        {
          source: 'player',
          data: { playerName: ' Kettle', message: 'need a medic', channel: 'ChatTeam' },
        },
        '42',
      ),
    );
    expect(ev).toMatchObject({
      category: 'chat',
      channel: 'team',
      text: 'need a medic',
      player: { bmId: '42', name: 'Kettle' },
    });
  });

  it('reads team kills with killer and victim ids', () => {
    const ev = classifyActivity(
      msg('squad:teamKill', 'Kettle team killed Mossy', {
        source: 'player',
        data: { killerName: 'Kettle', victimName: 'Mossy', killerPlayerId: 1, victimPlayerId: 2 },
      }),
    );
    expect(ev).toMatchObject({
      category: 'teamkill',
      player: { bmId: '1', name: 'Kettle' },
      target: { bmId: '2', name: 'Mossy' },
    });
  });

  it('separates Trigger warns from human admin actions', () => {
    const trigger = classifyActivity(
      msg(
        'adminLog:squad:warn',
        'Player Kettle was warned (Welcome) by Trigger.',
        {
          source: 'trigger',
          data: { metadata: { playerName: 'Kettle', reason: 'Welcome' } },
        },
        '42',
      ),
    );
    const human = classifyActivity(
      msg(
        'adminLog:squad:warn',
        'Player Kettle was warned (Stop) by Admin.',
        {
          source: 'user',
          data: { metadata: { playerName: 'Kettle', reason: 'Stop' } },
        },
        '42',
      ),
    );
    expect(trigger?.category).toBe('trigger');
    expect(human?.category).toBe('admin');
    expect(human?.player).toEqual({ bmId: '42', name: 'Kettle' });
  });

  it('marks joins and leaves', () => {
    const join = classifyActivity(
      msg('event:addPlayer', 'Kettle joined the server.', { data: { name: 'Kettle' } }, '42'),
    );
    const leave = classifyActivity(
      msg('event:removePlayer', ' Kettle left the server.', { data: { name: ' Kettle' } }, '42'),
    );
    expect(join).toMatchObject({ category: 'joinleave', joined: true, player: { name: 'Kettle' } });
    expect(leave).toMatchObject({
      category: 'joinleave',
      joined: false,
      player: { name: 'Kettle' },
    });
  });

  it('files untyped server echoes and RCON errors as system noise', () => {
    for (const text of [
      'Remote admin has warned player Kettle. Message was "Welcome"',
      'Could not find player 00029d5026a74a1bb6b4c4209748dda3',
      'ERROR: Unable to find player with name or id (000201bf82ee40f7aab1b71e832ad51b)',
    ]) {
      expect(classifyActivity(msg('unknown', text))?.category).toBe('system');
    }
  });

  it('keeps untyped kick/ban lines visible as admin events', () => {
    expect(classifyActivity(msg('unknown', 'Kettle was kicked for spamming'))?.category).toBe(
      'admin',
    );
  });

  it('reads squad creation and admin camera lines', () => {
    const squad = classifyActivity(
      msg(
        'squad:createdSquad',
        'Kettle created squad 3',
        {
          source: 'player',
          data: { playerName: 'Kettle', squadID: 3, squadName: 'INF', teamName: 'USA' },
        },
        '42',
      ),
    );
    expect(squad).toMatchObject({
      category: 'squad',
      text: 'created squad 3 “INF” · USA',
      player: { bmId: '42', name: 'Kettle' },
      squad: { id: 3, name: 'INF' },
    });
    const cam = classifyActivity(
      msg(
        'squad:possessedAdminCamera',
        '[NL] Mod possessed admin camera',
        { data: { playerName: '[NL] Mod' } },
        '7',
      ),
    );
    expect(cam).toMatchObject({ category: 'admin', player: { bmId: '7', name: '[NL] Mod' } });
  });

  it('ignores non-activity records', () => {
    expect(classifyActivity({ ...msg('unknown', 'x'), type: 'organization' })).toBeNull();
  });
});

describe('classifyActivityPage', () => {
  it('returns events oldest first (the API sends newest first)', () => {
    const a = msg('unknown', 'Could not find player a', { timestamp: '2026-12-13T18:00:02Z' });
    const b = msg('unknown', 'Could not find player bb', { timestamp: '2026-12-13T18:00:01Z' });
    expect(classifyActivityPage([a, b]).map((e) => e.at)).toEqual([
      '2026-12-13T18:00:01Z',
      '2026-12-13T18:00:02Z',
    ]);
  });
});
