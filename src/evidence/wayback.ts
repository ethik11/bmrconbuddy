import type { HttpResult } from '../platform/http';

/**
 * Wayback Machine capture of a Steam profile ("Save Page Now", anonymous).
 * The save request usually ends on the new snapshot; when it doesn't (slow
 * capture, rate limit page), the public availability API is polled for a
 * snapshot taken after the ban. Pure apart from the injected `get` / `sleep`.
 */

export function steamProfileUrl(steamId64: string): string {
  return 'https://steamcommunity.com/profiles/' + steamId64;
}

const SAVE_TIMEOUT_MS = 120_000;
const LOOKUP_TIMEOUT_MS = 20_000;
const POLL_EVERY_MS = 10_000;
const POLL_TRIES = 9;
/** Accept a snapshot taken shortly before we asked (clock skew, quick capture). */
const SKEW_MS = 2 * 60_000;

export interface WaybackCapture {
  url: string;
  /** ISO time of the snapshot. */
  capturedAt: string;
}

/** `20261213204512` → ms since epoch (UTC). */
export function waybackTimestampMs(ts: string): number {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(ts);
  if (!m) return NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
}

function msToWaybackTs(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:T]/g, '').slice(0, 14);
}

const SNAPSHOT_RE =
  /(?:https?:\/\/web\.archive\.org)?\/web\/(\d{14})\/(https?:\/\/steamcommunity\.com\/profiles\/\d{17})\/?/;

/** A snapshot of `targetUrl` in a save response (final URL first, then the page). */
export function snapshotFromSave(
  r: HttpResult,
  steamId64: string,
  sinceMs: number,
): WaybackCapture | null {
  for (const hay of [r.finalUrl, r.text]) {
    const m = SNAPSHOT_RE.exec(hay || '');
    if (!m || m[2].indexOf(steamId64) === -1) continue;
    const at = waybackTimestampMs(m[1]);
    if (at >= sinceMs - SKEW_MS) {
      return {
        url: 'https://web.archive.org/web/' + m[1] + '/' + m[2],
        capturedAt: new Date(at).toISOString(),
      };
    }
  }
  return null;
}

function availabilityUrl(targetUrl: string, sinceMs: number): string {
  return (
    'https://archive.org/wayback/available?url=' +
    encodeURIComponent(targetUrl) +
    '&timestamp=' +
    msToWaybackTs(sinceMs)
  );
}

/** The closest snapshot from the availability API, if taken after `sinceMs`. */
export function snapshotFromAvailability(text: string, sinceMs: number): WaybackCapture | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const closest = (json as { archived_snapshots?: { closest?: Record<string, unknown> } })
    ?.archived_snapshots?.closest;
  if (!closest || closest.available !== true) return null;
  const ts = typeof closest.timestamp === 'string' ? closest.timestamp : '';
  const url = typeof closest.url === 'string' ? closest.url : '';
  const at = waybackTimestampMs(ts);
  if (!url || !(at >= sinceMs - SKEW_MS)) return null;
  return { url: url.replace(/^http:/, 'https:'), capturedAt: new Date(at).toISOString() };
}

export async function captureSteamProfile(
  steamId64: string,
  get: (url: string, timeoutMs: number) => Promise<HttpResult>,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  now: () => number = Date.now,
): Promise<WaybackCapture> {
  const target = steamProfileUrl(steamId64);
  const since = now();
  let saveError: unknown = null;
  try {
    const r = await get('https://web.archive.org/save/' + target, SAVE_TIMEOUT_MS);
    const snap = snapshotFromSave(r, steamId64, since);
    if (snap) return snap;
    if (r.status === 429) throw new Error('Wayback Machine is rate limiting; try again later');
  } catch (e) {
    // Timeouts are common for slow captures; the snapshot may still appear.
    saveError = e;
  }
  for (let i = 0; i < POLL_TRIES; i++) {
    try {
      const r = await get(availabilityUrl(target, since), LOOKUP_TIMEOUT_MS);
      const snap = snapshotFromAvailability(r.text, since);
      if (snap) return snap;
    } catch {
      /* keep polling */
    }
    await sleep(POLL_EVERY_MS);
  }
  throw saveError instanceof Error && /rate limit/i.test(saveError.message)
    ? saveError
    : new Error('No Wayback snapshot appeared');
}
