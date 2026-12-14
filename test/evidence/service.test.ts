import { beforeEach, describe, expect, it } from 'vitest';
import { evidenceNoteText, TIMED_OUT_ERROR, type EvidenceEntry } from '../../src/evidence/model';
import {
  BANNED_REASON,
  EvidenceService,
  evidenceForBmId,
  loadEvidence,
} from '../../src/evidence/service';
import { storageSet } from '../../src/platform/storage';
import type { HttpResult } from '../../src/platform/http';
import { __resetGmStore } from '../mocks/gm';

const SID = '76561198000000042';
const SID2 = '76561198000000043';
const profile = (id: string) => 'https://steamcommunity.com/profiles/' + id;
const NOW = Date.UTC(2026, 11, 13, 20, 0, 0);
const flush = async (n = 30) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0));
};
const stamp = (ms: number) => new Date(ms).toISOString().replace(/\D/g, '').slice(0, 14);
const idOf = (url: string) => /profiles\/(\d+)/.exec(decodeURIComponent(url))![1];
/** archive.ph accepts every submit and lands on a fresh timestamped snapshot. */
const okGet =
  (log: string[], now: () => number = () => NOW) =>
  async (url: string): Promise<HttpResult> => {
    log.push(url);
    return {
      status: 200,
      finalUrl: 'https://archive.ph/' + stamp(now() + 10_000) + '/' + profile(idOf(url)),
      text: '',
    };
  };

describe('EvidenceService', () => {
  beforeEach(() => __resetGmStore());

  it('archives once, stores the link and finds it by player', async () => {
    const log: string[] = [];
    let now = NOW;
    const svc = new EvidenceService({
      get: okGet(log, () => now),
      now: () => now,
      sleep: async () => undefined,
    });
    const seen: string[] = [];
    svc.subscribe((e) => seen.push(e.status));

    expect(svc.archive({ steamId64: SID, bmId: 'p1', name: 'Cheater', reasons: ['CBL 4.5'] })).toBe(
      true,
    );
    await flush();
    expect(seen).toEqual(['queued', 'archiving', 'done']);
    expect(loadEvidence()[SID]).toMatchObject({ status: 'done', bmId: 'p1', reasons: ['CBL 4.5'] });
    expect(evidenceForBmId('p1')).toMatchObject({
      source: 'archive.ph',
      url: 'https://archive.ph/20261213200010/' + profile(SID),
    });
    expect(evidenceForBmId('p2')).toBeNull();

    // Rejoining within the week doesn't archive again.
    now += 3 * 24 * 3600_000;
    expect(svc.archive({ steamId64: SID, bmId: 'p1', name: 'Cheater', reasons: ['CBL 4.5'] })).toBe(
      false,
    );
    // A ban adds the reason; a ban 3 days later gets a fresh capture.
    expect(
      svc.archive({ steamId64: SID, bmId: 'p1', name: 'Cheater', reasons: [BANNED_REASON] }),
    ).toBe(true);
    await flush();
    expect(log).toHaveLength(2);
    expect(loadEvidence()[SID].reasons).toEqual([BANNED_REASON]);
  });

  it('a ban soon after a flagged archive keeps that archive and adds the reason', async () => {
    const log: string[] = [];
    const svc = new EvidenceService({
      get: okGet(log),
      now: () => NOW,
      sleep: async () => undefined,
    });
    svc.archive({ steamId64: SID, bmId: 'p1', name: 'Cheater', reasons: ['1 VAC ban'] });
    await flush();
    expect(
      svc.archive({ steamId64: SID, bmId: 'p1', name: 'Cheater', reasons: [BANNED_REASON] }),
    ).toBe(false);
    expect(log).toHaveLength(1);
    expect(loadEvidence()[SID].reasons).toEqual(['1 VAC ban', BANNED_REASON]);
  });

  it('runs captures one at a time, bans first, with a gap', async () => {
    const order: string[] = [];
    const sleeps: number[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const svc = new EvidenceService({
      get: async (url) => {
        const id = idOf(url);
        order.push(id);
        if (order.length === 1) await gate;
        return {
          status: 200,
          finalUrl: 'https://archive.ph/20261213200010/' + profile(id),
          text: '',
        };
      },
      now: () => NOW,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    });
    svc.archive({ steamId64: '1', bmId: 'a', name: 'A', reasons: ['CBL 3'] });
    svc.archive({ steamId64: '2', bmId: 'b', name: 'B', reasons: ['CBL 3'] });
    svc.archive({ steamId64: '3', bmId: 'c', name: 'C', reasons: [BANNED_REASON] });
    await flush();
    expect(order).toEqual(['1']);
    release();
    await flush(60);
    expect(order).toEqual(['1', '3', '2']);
    expect(sleeps.filter((ms) => ms === 20_000)).toHaveLength(2);
  });

  it('a ban moves a player already waiting to the front, and a failing listener stalls nothing', async () => {
    const order: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const svc = new EvidenceService({
      get: async (url) => {
        const id = idOf(url);
        order.push(id);
        if (order.length === 1) await gate;
        return {
          status: 200,
          finalUrl: 'https://archive.ph/20261213200010/' + profile(id),
          text: '',
        };
      },
      now: () => NOW,
      sleep: async () => undefined,
    });
    svc.subscribe(() => {
      throw new Error('listener broke');
    });
    svc.archive({ steamId64: '1', bmId: 'a', name: 'A', reasons: ['CBL 3'] });
    svc.archive({ steamId64: '2', bmId: 'b', name: 'B', reasons: ['CBL 3'] });
    svc.archive({ steamId64: '3', bmId: 'c', name: 'C', reasons: ['CBL 3'] });
    // "3" is last in line when they get banned.
    expect(svc.archive({ steamId64: '3', bmId: 'c', name: 'C', reasons: [BANNED_REASON] })).toBe(
      false,
    );
    release();
    await flush(60);
    expect(order).toEqual(['1', '3', '2']);
    expect(loadEvidence()['3']).toMatchObject({
      status: 'done',
      reasons: ['CBL 3', BANNED_REASON],
    });
  });

  it('cancels an archive still pending after 30 minutes', async () => {
    // Left "archiving" by a tab that was closed 31 minutes ago.
    const stale: EvidenceEntry = {
      steamId64: SID,
      bmId: 'p1',
      name: 'Gone',
      at: new Date(NOW - 31 * 60_000).toISOString(),
      reasons: ['CBL 4'],
      status: 'archiving',
    };
    storageSet('banEvidence', { [SID]: stale });
    expect(loadEvidence(NOW)[SID]).toMatchObject({ status: 'failed', error: TIMED_OUT_ERROR });
    expect(loadEvidence(NOW - 5 * 60_000)[SID].status).toBe('archiving');

    // Waiting in this tab's own queue for over 30 minutes: cancelled, not archived late.
    let now = NOW;
    const log: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const svc = new EvidenceService({
      get: async (url) => {
        if (!log.length) await gate;
        return okGet(log, () => now)(url);
      },
      now: () => now,
      sleep: async () => undefined,
    });
    svc.archive({ steamId64: '1', bmId: 'a', name: 'A', reasons: ['CBL 3'] });
    svc.archive({ steamId64: '2', bmId: 'b', name: 'B', reasons: ['CBL 3'] });
    await flush();
    now += 31 * 60_000;
    release();
    await flush(60);
    expect(log.map(idOf)).toEqual(['1']);
    expect(loadEvidence(now)['2']).toMatchObject({ status: 'failed', error: TIMED_OUT_ERROR });
    // A cancelled one may be asked for again straight away.
    expect(svc.archive({ steamId64: '2', bmId: 'b', name: 'B', reasons: ['CBL 3'] })).toBe(true);
  });

  it('after a captcha, leaves archive.ph alone for ten minutes', async () => {
    let now = NOW;
    const asked: string[] = [];
    const svc = new EvidenceService({
      get: async (url) => {
        asked.push(url.startsWith('https://archive.ph/') ? 'ph' : 'wb');
        return url.startsWith('https://archive.ph/')
          ? { status: 200, finalUrl: url, text: '<div class="g-recaptcha">' }
          : {
              status: 200,
              finalUrl:
                'https://web.archive.org/web/' + stamp(now + 5_000) + '/' + profile(idOf(url)),
              text: '',
            };
      },
      now: () => now,
      sleep: async () => undefined,
    });
    svc.archive({ steamId64: SID, bmId: 'p1', name: 'A', reasons: ['CBL 3'] });
    svc.archive({ steamId64: SID2, bmId: 'p2', name: 'B', reasons: ['CBL 3'] });
    await flush(60);
    // The first hit the captcha; the second went straight to Wayback.
    expect(asked.filter((a) => a === 'ph')).toHaveLength(1);
    expect(loadEvidence(now)[SID2]).toMatchObject({ status: 'done', source: 'wayback' });

    now += 11 * 60_000;
    svc.archive({ steamId64: '76561198000000044', bmId: 'p3', name: 'C', reasons: ['CBL 3'] });
    await flush(60);
    expect(asked.filter((a) => a === 'ph')).toHaveLength(2);
  });

  it('falls back to the Wayback Machine when archive.ph asks for a captcha', async () => {
    const svc = new EvidenceService({
      get: async (url) =>
        url.startsWith('https://archive.ph/')
          ? { status: 200, finalUrl: url, text: '<div class="g-recaptcha"></div>' }
          : {
              status: 200,
              finalUrl: 'https://web.archive.org/web/20261213200010/' + profile(SID),
              text: '',
            },
      now: () => NOW,
      sleep: async () => undefined,
    });
    svc.archive({ steamId64: SID, bmId: 'p1', name: 'X', reasons: ['CBL 5'] });
    await flush();
    expect(loadEvidence()[SID]).toMatchObject({ status: 'done', source: 'wayback' });
  });

  it('picks up a capture the admin makes on archive.ph by hand', async () => {
    let made = false;
    const svc = new EvidenceService({
      get: async (url) => {
        if (url.startsWith('https://archive.ph/newest/') && made) {
          return {
            status: 200,
            finalUrl: 'https://archive.ph/AbC12',
            text: '<time itemprop="pubdate" datetime="2026-12-13T20:01:00Z">',
          };
        }
        throw new Error('Network error');
      },
      now: () => NOW,
      sleep: async () => undefined,
    });
    svc.archive({ steamId64: SID, bmId: 'p1', name: 'X', reasons: ['CBL 5'] });
    await flush(80);
    expect(loadEvidence()[SID].status).toBe('failed');
    made = true;
    svc.watchManual(SID);
    await flush();
    expect(loadEvidence()[SID]).toMatchObject({
      status: 'done',
      source: 'archive.ph',
      url: 'https://archive.ph/AbC12',
      capturedAt: '2026-12-13T20:01:00.000Z',
    });
  });

  it('records a failure', async () => {
    const svc = new EvidenceService({
      get: async () => {
        throw new Error('Network error');
      },
      now: () => NOW,
      sleep: async () => undefined,
    });
    svc.archive({ steamId64: SID2, bmId: 'p1', name: 'Cheater', reasons: [BANNED_REASON] });
    await flush(80);
    expect(loadEvidence()[SID2]).toMatchObject({ status: 'failed' });
  });

  it('reads entries saved by the ban-only build', () => {
    storageSet('banEvidence', {
      [SID]: {
        steamId64: SID,
        bmId: 'p1',
        name: 'X',
        bannedAt: '2026-12-13T19:00:00Z',
        status: 'done',
        url: 'u',
      },
    });
    expect(evidenceForBmId('p1')).toMatchObject({
      at: '2026-12-13T19:00:00Z',
      reasons: [BANNED_REASON],
    });
  });

  it('writes a note line with the reasons, link and time', () => {
    const e: EvidenceEntry = {
      steamId64: SID,
      bmId: 'p1',
      name: 'Cheater',
      at: '2026-12-13T20:00:00Z',
      reasons: ['CBL 4.5', '1 VAC ban'],
      status: 'done',
      url: 'https://web.archive.org/web/20261213200010/' + profile(SID),
      capturedAt: '2026-12-13T20:00:10.000Z',
    };
    expect(evidenceNoteText(e)).toBe(
      'Steam profile archived (CBL 4.5, 1 VAC ban): https://web.archive.org/web/20261213200010/' +
        profile(SID) +
        ' — captured Sun, 13 Dec 2026 20:00:10 GMT',
    );
  });
});
