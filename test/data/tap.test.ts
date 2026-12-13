import { describe, it, expect, vi } from 'vitest';
import {
  describeShape,
  describeTree,
  installNetworkTap,
  isBattlemetricsDataUrl,
  type TapEvent,
} from '../../src/data/tap';

class FakeWS extends EventTarget {
  static OPEN = 1;
  sent: unknown[] = [];
  constructor(public url: string) {
    super();
  }
  send(d: unknown): void {
    this.sent.push(d);
  }
}

function fakeWindow(fetchImpl: typeof fetch) {
  return { fetch: fetchImpl, WebSocket: FakeWS } as unknown as Window & typeof globalThis;
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('isBattlemetricsDataUrl', () => {
  it('matches Battlemetrics API + realtime traffic only', () => {
    expect(isBattlemetricsDataUrl('/_api/servers/1')).toBe(true);
    expect(isBattlemetricsDataUrl('https://www.battlemetrics.com/_api/activity?x=1')).toBe(true);
    expect(isBattlemetricsDataUrl('https://api.battlemetrics.com/players/1')).toBe(true);
    expect(isBattlemetricsDataUrl('wss://ws.battlemetrics.com/')).toBe(true);
    expect(isBattlemetricsDataUrl('https://www.battlemetrics.com/assets/app.js')).toBe(false);
    expect(isBattlemetricsDataUrl('https://communitybanlist.com/graphql')).toBe(false);
    expect(isBattlemetricsDataUrl('https://evil.example/battlemetrics.com/_api/')).toBe(false);
  });
});

describe('installNetworkTap', () => {
  it('reports matching JSON fetches and hands back the original response untouched', async () => {
    const body = { data: [{ type: 'activityMessage', id: '1' }] };
    const original = new Response(JSON.stringify(body), {
      headers: { 'content-type': 'application/vnd.api+json' },
    });
    const fetchImpl = vi.fn().mockResolvedValue(original);
    const win = fakeWindow(fetchImpl as unknown as typeof fetch);
    const seen: TapEvent[] = [];
    installNetworkTap(win, (e) => seen.push(e));

    const res = await win.fetch('/_api/activity', { method: 'GET' });
    await tick();
    await tick();

    expect(fetchImpl).toHaveBeenCalledWith('/_api/activity', { method: 'GET' });
    expect(res).toBe(original);
    expect(await res.json()).toEqual(body); // body still readable by the page
    expect(seen).toEqual([{ via: 'fetch', url: '/_api/activity', body }]);
  });

  it('ignores non-matching URLs and non-JSON responses', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        new Response('{}', { headers: { 'content-type': 'application/json' } }),
      )
      .mockResolvedValueOnce(new Response('<html>', { headers: { 'content-type': 'text/html' } }));
    const win = fakeWindow(fetchImpl as unknown as typeof fetch);
    const seen: TapEvent[] = [];
    installNetworkTap(win, (e) => seen.push(e));

    await win.fetch('https://example.com/data.json');
    await win.fetch('/_api/page');
    await tick();
    expect(seen).toEqual([]);
  });

  it('listens to incoming WebSocket messages without sending anything', () => {
    const win = fakeWindow(vi.fn() as unknown as typeof fetch);
    const seen: TapEvent[] = [];
    installNetworkTap(win, (e) => seen.push(e));

    const ws = new win.WebSocket('wss://ws.battlemetrics.com/') as unknown as FakeWS;
    expect(ws).toBeInstanceOf(FakeWS);
    ws.dispatchEvent(new MessageEvent('message', { data: '{"t":"player","d":{}}' }));
    ws.dispatchEvent(new MessageEvent('message', { data: 'not json' }));

    expect(ws.sent).toEqual([]);
    expect(seen).toEqual([
      { via: 'ws', url: 'wss://ws.battlemetrics.com/', body: { t: 'player', d: {} } },
    ]);
  });

  it('never lets a throwing listener break the page', async () => {
    const original = new Response('{"a":1}', { headers: { 'content-type': 'application/json' } });
    const win = fakeWindow(vi.fn().mockResolvedValue(original) as unknown as typeof fetch);
    installNetworkTap(win, () => {
      throw new Error('boom');
    });
    await expect(win.fetch('/_api/x')).resolves.toBe(original);
  });

  it('installs only once per window', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(new Response('{}', { headers: { 'content-type': 'application/json' } }));
    const win = fakeWindow(fetchImpl as unknown as typeof fetch);
    const seen: TapEvent[] = [];
    installNetworkTap(win, (e) => seen.push(e));
    installNetworkTap(win, (e) => seen.push(e));
    await win.fetch('/_api/x');
    await tick();
    await tick();
    expect(seen).toHaveLength(1);
  });
});

describe('describeTree', () => {
  it('keeps structure and schema names but no player data', () => {
    const tree = describeTree({
      i: 7,
      c: 'server:40375266',
      t: 'ACTIVITY',
      p: {
        data: {
          type: 'activityMessage',
          id: 'secret-id',
          attributes: { messageType: 'squad:teamKill', message: 'Kettle team killed Mossy' },
        },
        included: [
          { type: 'player', id: '42', attributes: { name: 'Kettle' } },
          { type: 'player', id: '43', attributes: { name: 'Mossy' } },
          { type: 'identifier', id: '9', attributes: { identifier: '76561198000010001' } },
        ],
      },
      byId: { '76561198000010001': { name: 'Kettle' }, '76561198000010002': { name: 'Mossy' } },
    });
    const json = JSON.stringify(tree);
    for (const secret of ['secret-id', 'Kettle', 'Mossy', '76561198000010001', 'server:40375266']) {
      expect(json).not.toContain(secret);
    }
    expect(tree).toMatchObject({
      i: 'number',
      c: 'string',
      t: 'ACTIVITY',
      p: {
        data: {
          type: 'activityMessage',
          attributes: { messageType: 'squad:teamKill', message: 'string' },
        },
        included: ['×3', { type: 'player' }, { type: 'identifier' }],
      },
      byId: { '<id>': { name: 'string' } },
    });
  });
});

describe('describeShape', () => {
  it('summarises JSON:API types and keys without values', () => {
    const s = describeShape({
      data: [{ type: 'activityMessage', id: 'secret-id', attributes: { message: 'hello' } }],
      included: [{ type: 'user' }, { type: 'user' }, { type: 'organization' }],
      links: {},
    });
    expect(s).toBe('data[1]:activityMessage included:user×2,organization×1 keys:links');
    expect(s).not.toContain('secret');
    expect(s).not.toContain('hello');
  });
});
