import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetGmStore } from '../mocks/gm';
import { AdminApi, hasApiToken } from '../../src/app/admin-api';
import type { AdminTarget, BanRequest } from '../../src/admin/requests';
import type { HttpResult } from '../../src/platform/http';

interface Sent {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: string;
}

const kettle: AdminTarget = {
  bmId: '123',
  name: 'Kettle',
  steamId64: '76561198000010001',
  eosId: null,
  sessionId: 'sess-9',
};

const SERVER = JSON.stringify({
  data: { relationships: { organization: { data: { id: '7' } } } },
});

/** A fake Battlemetrics API: answers by path, records every request. */
function fakeApi(answers: Record<string, { status: number; text?: string }> = {}) {
  const sent: Sent[] = [];
  const send = (req: Sent): Promise<HttpResult> => {
    sent.push(req);
    const path = req.url.replace('https://api.battlemetrics.com', '');
    const key = Object.keys(answers).find((k) => path.startsWith(k));
    const a = key ? answers[key] : { status: 200, text: '{}' };
    return Promise.resolve({ status: a.status, finalUrl: req.url, text: a.text ?? '{}' });
  };
  return { sent, send };
}

describe('AdminApi', () => {
  beforeEach(() => __resetGmStore());

  it('saves a token, checks it against the server, and can remove it', async () => {
    const api = fakeApi({ '/servers/42': { status: 200, text: SERVER } });
    const admin = new AdminApi('42', api.send);
    const r = await admin.saveToken('  Bearer abc123  ');
    expect(r).toEqual({ ok: true, message: 'Token works on this server.' });
    expect(hasApiToken()).toBe(true);
    expect(api.sent[0].url).toBe('https://api.battlemetrics.com/servers/42?include=organization');
    expect(api.sent[0].headers?.Authorization).toBe('Bearer abc123');

    await admin.saveToken(null);
    expect(hasApiToken()).toBe(false);
  });

  it('reports a refused token', async () => {
    const admin = new AdminApi('42', fakeApi({ '/servers/42': { status: 401 } }).send);
    const r = await admin.saveToken('bad');
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/refused your API token/);
  });

  it("warns with Battlemetrics' own squad:warn on the player's session", async () => {
    const api = fakeApi({ '/servers/42': { status: 200, text: SERVER } });
    const admin = new AdminApi('42', api.send);
    await admin.saveToken('abc');
    const w = await admin.run({ kind: 'warn', target: kettle, message: 'Follow SL' });
    expect(w).toEqual({ ok: true, message: 'Warned Kettle' });
    const cmd = api.sent[1];
    expect(cmd.method).toBe('POST');
    expect(cmd.url).toBe('https://api.battlemetrics.com/servers/42/command');
    expect(JSON.parse(cmd.body!).data).toEqual({
      type: 'rconCommand',
      attributes: { command: 'squad:warn', options: { reason: 'Follow SL' } },
      relationships: { session: { data: { type: 'session', id: 'sess-9' } } },
    });
  });

  it('bans on the chosen list in the ban format, and leaves the kick to Battlemetrics', async () => {
    const api = fakeApi({ '/servers/42': { status: 200, text: SERVER }, '/bans': { status: 201 } });
    const admin = new AdminApi('42', api.send, () => Date.UTC(2026, 11, 15));
    await admin.saveToken('abc');
    const req: BanRequest = {
      kind: 'ban',
      target: kettle,
      crime: 'Rule 4: Cheating',
      note: '',
      durationMs: null,
      banListId: 'bl-1',
      identifiers: ['steamID'],
      orgWide: true,
      autoAddEnabled: true,
      cbl: false,
    };
    const r = await admin.run(req);
    expect(r).toEqual({ ok: true, message: 'Banned Kettle permanently' });
    const posted = api.sent.find((s) => s.url.endsWith('/bans'))!;
    const body = JSON.parse(posted.body!);
    expect(body.data.relationships.organization.data.id).toBe('7');
    expect(body.data.relationships.banList.data.id).toBe('bl-1');
    expect(body.data.attributes.reason).toBe(
      'Rule 4: Cheating | Expires: Perm | Appeal at discord.gg/northernlightsgaming',
    );
    // No separate kick: Battlemetrics kicks a banned player itself.
    expect(api.sent.filter((s) => s.url.endsWith('/command'))).toHaveLength(0);
  });

  it('stops waiting after 20 seconds when nothing answers', async () => {
    const api = fakeApi({ '/servers/42': { status: 200, text: SERVER } });
    const admin = new AdminApi('42', (req) =>
      req.url.endsWith('/command') ? new Promise<HttpResult>(() => undefined) : api.send(req),
    );
    await admin.saveToken('abc');
    vi.useFakeTimers();
    const pending = admin.run({ kind: 'warn', target: kettle, message: 'hi' });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await pending).toEqual({
      ok: false,
      message:
        "BattleMetrics didn't answer. Check in game whether it went through before trying again.",
    });
  });
  afterEach(() => vi.useRealTimers());

  it('a send that times out or fails reads as "check in game", and status 0 is no success', async () => {
    const api = fakeApi({ '/servers/42': { status: 200, text: SERVER } });
    let mode: 'fail' | 'zero' = 'fail';
    const admin = new AdminApi('42', (req) =>
      req.url.endsWith('/command')
        ? mode === 'fail'
          ? Promise.reject(new Error('Timed out'))
          : Promise.resolve<HttpResult>({ status: 0, text: '' } as HttpResult)
        : api.send(req),
    );
    await admin.saveToken('abc');
    expect((await admin.run({ kind: 'kick', target: kettle, reason: 'AFK' })).message).toBe(
      "BattleMetrics didn't answer. Check in game whether it went through before trying again.",
    );
    mode = 'zero';
    expect((await admin.run({ kind: 'kick', target: kettle, reason: 'AFK' })).ok).toBe(false);
  });

  it('passes Battlemetrics errors on and never sends without a token', async () => {
    const api = fakeApi({
      '/servers/42/command': {
        status: 403,
        text: JSON.stringify({ errors: [{ detail: 'Missing permission' }] }),
      },
      '/servers/42': { status: 200, text: SERVER },
    });
    const admin = new AdminApi('42', api.send);
    expect(await admin.run({ kind: 'kick', target: kettle, reason: 'x' })).toEqual({
      ok: false,
      message: 'Add your BattleMetrics API token in Settings.',
    });
    expect(api.sent).toHaveLength(0);
    await admin.saveToken('abc');
    expect(await admin.run({ kind: 'kick', target: kettle, reason: 'x' })).toEqual({
      ok: false,
      message: 'Missing permission',
    });
  });
});
