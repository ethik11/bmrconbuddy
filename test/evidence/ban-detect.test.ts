import { describe, expect, it } from 'vitest';
import type { BmActivityMessage } from '../../src/data/activity';
import { detectBan } from '../../src/evidence/ban-detect';

function msg(
  messageType: string,
  data: Record<string, unknown> = {},
  message = '',
  player?: string,
): BmActivityMessage {
  return {
    type: 'activityMessage',
    id: '1',
    attributes: { messageType, timestamp: '2026-12-13T20:00:00Z', message, data },
    relationships: player ? { players: { data: [{ type: 'player', id: player }] } } : {},
  };
}

describe('detectBan', () => {
  it('recognises ban log lines, commands and server text', () => {
    expect(
      detectBan(msg('adminLog:squad:ban', { metadata: { playerName: 'Cheater' } }, 'x', 'p1')),
    ).toMatchObject({ bmId: 'p1', name: 'Cheater' });
    expect(
      detectBan(
        msg('adminLog:squad:command', { command: 'AdminBan "Cheater" 0 cheating' }, '', 'p1'),
      ),
    ).toMatchObject({ bmId: 'p1' });
    expect(
      detectBan(msg('unknown', {}, 'Banned player 7. [steamid=76561198000000042] Cheater')),
    ).toMatchObject({ steamId64: '76561198000000042' });
    expect(
      detectBan(msg('squad:ban', { steamID: '76561198000000042', playerName: 'Cheater' })),
    ).toMatchObject({ steamId64: '76561198000000042', name: 'Cheater' });
  });

  it('ignores everything that is not a ban', () => {
    expect(
      detectBan(msg('playerMessage', { playerName: 'A', message: 'he was banned lol' }, 'x', 'p1')),
    ).toBeNull();
    expect(
      detectBan(msg('adminLog:squad:warn', { command: 'AdminWarn A x' }, '', 'p1')),
    ).toBeNull();
    expect(detectBan(msg('adminLog:squad:unban', {}, '', 'p1'))).toBeNull();
    expect(
      detectBan(msg('adminLog:squad:command', { command: 'AdminUnban 7656' }, '', 'p1')),
    ).toBeNull();
    expect(detectBan(msg('event:removePlayer', { name: 'Bandit' }, '', 'p1'))).toBeNull();
    expect(detectBan(msg('adminLog:squad:kick', {}, 'Kicked player Bandit', 'p1'))).toBeNull();
  });

  it('a ban being lifted, edited or expiring is not a new ban', () => {
    for (const type of ['ban:remove', 'ban:update', 'adminLog:ban:expired', 'ban.delete']) {
      expect(detectBan(msg(type, { playerName: 'A' }, '', 'p1'))).toBeNull();
    }
    expect(detectBan(msg('ban:add', { playerName: 'A' }, '', 'p1'))).not.toBeNull();
  });

  it('a warn or kick whose text says "banned" is not a ban', () => {
    expect(
      detectBan(
        msg('adminLog:squad:warn', { command: 'AdminWarn A x' }, 'A was banned before', 'p1'),
      ),
    ).toBeNull();
    expect(
      detectBan(
        msg(
          'adminLog:squad:command',
          { command: 'AdminKick A he was banned' },
          'A was banned',
          'p1',
        ),
      ),
    ).toBeNull();
    expect(detectBan(msg('unknown', {}, 'Cheater was banned', 'p1'))).not.toBeNull();
  });

  it('needs someone to archive', () => {
    expect(detectBan(msg('adminLog:squad:ban', {}, ''))).toBeNull();
  });
});
