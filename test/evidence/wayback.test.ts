import { describe, expect, it } from 'vitest';
import type { HttpResult } from '../../src/platform/http';
import {
  captureSteamProfile,
  snapshotFromAvailability,
  snapshotFromSave,
  waybackTimestampMs,
} from '../../src/evidence/wayback';

const SID = '76561198000000042';
const PROFILE = 'https://steamcommunity.com/profiles/' + SID;
const NOW = Date.UTC(2026, 11, 13, 20, 0, 0);
const res = (over: Partial<HttpResult>): HttpResult => ({
  status: 200,
  finalUrl: '',
  text: '',
  ...over,
});

describe('wayback parsing', () => {
  it('reads timestamps as UTC', () => {
    expect(waybackTimestampMs('20261213200000')).toBe(NOW);
  });

  it('takes the snapshot from the save redirect or page, if fresh', () => {
    const fresh = 'https://web.archive.org/web/20261213200105/' + PROFILE;
    expect(snapshotFromSave(res({ finalUrl: fresh }), SID, NOW)).toEqual({
      url: fresh,
      capturedAt: '2026-12-13T20:01:05.000Z',
    });
    expect(
      snapshotFromSave(res({ text: '<a href="/web/20261213200105/' + PROFILE + '">' }), SID, NOW)
        ?.url,
    ).toBe(fresh);
    // An old snapshot is not evidence of the profile at ban time.
    const old = 'https://web.archive.org/web/20220308234245/' + PROFILE;
    expect(snapshotFromSave(res({ finalUrl: old }), SID, NOW)).toBeNull();
  });

  it('reads the availability API', () => {
    const body = (ts: string) =>
      JSON.stringify({
        archived_snapshots: {
          closest: {
            available: true,
            timestamp: ts,
            url: 'http://web.archive.org/web/' + ts + '/' + PROFILE,
          },
        },
      });
    expect(snapshotFromAvailability(body('20261213200130'), NOW)?.url).toBe(
      'https://web.archive.org/web/20261213200130/' + PROFILE,
    );
    expect(snapshotFromAvailability(body('20220308234245'), NOW)).toBeNull();
    expect(snapshotFromAvailability('{"archived_snapshots":{}}', NOW)).toBeNull();
    expect(snapshotFromAvailability('not json', NOW)).toBeNull();
  });
});

describe('captureSteamProfile', () => {
  const noSleep = () => Promise.resolve();

  it('uses the save result when it lands on the snapshot', async () => {
    const urls: string[] = [];
    const snap = await captureSteamProfile(
      SID,
      async (url) => {
        urls.push(url);
        return res({ finalUrl: 'https://web.archive.org/web/20261213200010/' + PROFILE });
      },
      noSleep,
      () => NOW,
    );
    expect(urls).toEqual(['https://web.archive.org/save/' + PROFILE]);
    expect(snap.capturedAt).toBe('2026-12-13T20:00:10.000Z');
  });

  it('polls availability when the save times out', async () => {
    let calls = 0;
    const snap = await captureSteamProfile(
      SID,
      async (url) => {
        calls++;
        if (url.includes('/save/')) throw new Error('Timed out');
        if (calls < 3) return res({ text: '{"archived_snapshots":{}}' });
        return res({
          text: JSON.stringify({
            archived_snapshots: {
              closest: {
                available: true,
                timestamp: '20261213200200',
                url: 'https://web.archive.org/web/20261213200200/' + PROFILE,
              },
            },
          }),
        });
      },
      noSleep,
      () => NOW,
    );
    expect(snap.url).toContain('20261213200200');
  });

  it('gives up with an error when nothing appears', async () => {
    await expect(
      captureSteamProfile(
        SID,
        async () => res({ text: '{}' }),
        noSleep,
        () => NOW,
      ),
    ).rejects.toThrow(/No Wayback snapshot/);
  });
});
