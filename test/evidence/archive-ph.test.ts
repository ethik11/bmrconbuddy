import { describe, expect, it } from 'vitest';
import {
  archivePhSubmitUrl,
  captureArchivePh,
  findArchivePhSnapshot,
  snapshotFromSubmit,
  snapshotPageTimeMs,
} from '../../src/evidence/archive-ph';
import type { HttpResult } from '../../src/platform/http';

const SID = '76561198000000042';
const PROFILE = 'https://steamcommunity.com/profiles/' + SID;
const NOW = Date.UTC(2026, 11, 13, 20, 0, 0);
const res = (over: Partial<HttpResult>): HttpResult => ({
  status: 200,
  finalUrl: '',
  text: '',
  ...over,
});
const page = (iso: string) => '<time itemprop="pubdate" datetime="' + iso + '">';
const noSleep = () => Promise.resolve();

describe('archive.ph parsing', () => {
  it('builds a fresh-capture submit URL', () => {
    expect(archivePhSubmitUrl(PROFILE)).toBe(
      'https://archive.ph/submit/?anyway=1&url=' + encodeURIComponent(PROFILE),
    );
  });

  it('finds the snapshot from the redirect, a refresh header or the page', () => {
    expect(snapshotFromSubmit(res({ finalUrl: 'https://archive.ph/wip/AbC12' }))?.url).toBe(
      'https://archive.ph/AbC12',
    );
    expect(
      snapshotFromSubmit(
        res({
          finalUrl: 'https://archive.ph/submit/',
          headers: 'Refresh: 0;url=https://archive.ph/wip/Zz9yX\r\n',
        }),
      )?.url,
    ).toBe('https://archive.ph/Zz9yX');
    expect(
      snapshotFromSubmit(res({ finalUrl: 'https://archive.ph/20261213200105/' + PROFILE })),
    ).toEqual({ url: 'https://archive.ph/20261213200105/' + PROFILE, timeMs: NOW + 65_000 });
    // archive.ph's own pages are not snapshots.
    expect(snapshotFromSubmit(res({ finalUrl: 'https://archive.ph/submit/' }))).toBeNull();
    expect(
      snapshotFromSubmit(res({ finalUrl: 'https://archive.ph/newest/' + PROFILE })),
    ).toBeNull();
  });

  it('reads the capture time from a snapshot page', () => {
    expect(snapshotPageTimeMs(page('2026-12-13T20:00:10Z'))).toBe(NOW + 10_000);
    expect(snapshotPageTimeMs('<p>nothing</p>')).toBeNull();
  });
});

describe('captureArchivePh', () => {
  it('submits, waits for the capture and reads its time', async () => {
    const urls: string[] = [];
    let polls = 0;
    const snap = await captureArchivePh(
      SID,
      async (url) => {
        urls.push(url);
        if (url.includes('/submit/')) return res({ finalUrl: 'https://archive.ph/wip/AbC12' });
        polls++;
        return polls < 2
          ? res({ finalUrl: 'https://archive.ph/wip/AbC12' })
          : res({ finalUrl: 'https://archive.ph/AbC12', text: page('2026-12-13T20:00:30Z') });
      },
      noSleep,
      () => NOW,
    );
    expect(urls[0]).toBe(archivePhSubmitUrl(PROFILE));
    expect(snap).toEqual({
      url: 'https://archive.ph/AbC12',
      capturedAt: '2026-12-13T20:00:30.000Z',
    });
  });

  it('gives up on a captcha instead of trying to get past it', async () => {
    await expect(
      captureArchivePh(
        SID,
        async () => res({ text: '<div class="g-recaptcha">' }),
        noSleep,
        () => NOW,
      ),
    ).rejects.toThrow(/captcha/);
  });

  it('refuses an old snapshot', async () => {
    await expect(
      captureArchivePh(
        SID,
        async () => res({ finalUrl: 'https://archive.ph/20220308234245/' + PROFILE }),
        noSleep,
        () => NOW,
      ),
    ).rejects.toThrow(/old snapshot/);
  });

  it('dates an unconfirmed capture "now" only when it saw it in progress', async () => {
    // Sent straight to a finished snapshot whose time can't be read: could be an old one.
    await expect(
      captureArchivePh(
        SID,
        async () => res({ finalUrl: 'https://archive.ph/AbC12' }),
        noSleep,
        () => NOW,
      ),
    ).rejects.toThrow(/did not confirm/);
    // A capture still in progress is ours, even if it never finishes while we wait.
    expect(
      await captureArchivePh(
        SID,
        async () => res({ finalUrl: 'https://archive.ph/wip/AbC12' }),
        noSleep,
        () => NOW,
      ),
    ).toEqual({ url: 'https://archive.ph/AbC12', capturedAt: new Date(NOW).toISOString() });
  });
});

describe('findArchivePhSnapshot', () => {
  it('returns the newest snapshot only if it was made after the click', async () => {
    const get = (iso: string) => async () =>
      res({ finalUrl: 'https://archive.ph/AbC12', text: page(iso) });
    expect(await findArchivePhSnapshot(SID, get('2026-12-13T20:03:00Z'), NOW)).toEqual({
      url: 'https://archive.ph/AbC12',
      capturedAt: '2026-12-13T20:03:00.000Z',
    });
    expect(await findArchivePhSnapshot(SID, get('2026-11-01T10:00:00Z'), NOW)).toBeNull();
  });
});
