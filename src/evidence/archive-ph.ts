import type { HttpResult } from '../platform/http';
import { steamProfileUrl, type WaybackCapture } from './wayback';

/**
 * archive.ph (archive.today) capture of a Steam profile — the default archiver.
 *
 * archive.ph has no API: the script asks for the same submit page a person
 * would open. The request carries the admin's own archive.ph cookies, so once
 * they have passed archive.ph's check in their browser it usually goes through.
 * When archive.ph answers with a captcha instead, the capture fails here (the
 * script never tries to get past it) and the caller falls back to the Wayback
 * Machine or the admin's manual click. Pure apart from the injected get/sleep.
 */

const HOST = 'https://archive.ph';
const SUBMIT_TIMEOUT_MS = 60_000;
const LOOKUP_TIMEOUT_MS = 20_000;
const POLL_EVERY_MS = 10_000;
const POLL_TRIES = 12;
/** Accept a snapshot taken shortly before we asked (clock skew). */
const SKEW_MS = 2 * 60_000;
/** Paths on archive.ph that look like snapshot ids but aren't. */
const RESERVED = new Set(['submit', 'search', 'newest', 'oldest', 'timemap', 'timegate']);

/** archive.ph's submit page for a URL (always a fresh capture). */
export function archivePhSubmitUrl(targetUrl: string): string {
  return HOST + '/submit/?anyway=1&url=' + encodeURIComponent(targetUrl);
}

/** A snapshot address: archive.ph/AbCdE, archive.ph/wip/AbCdE or archive.ph/<14-digit time>/<url>. */
interface Snapshot {
  url: string;
  timeMs: number | null;
  /** archive.ph is still making it (a `/wip/` address), so it is certainly new. */
  wip?: boolean;
}

function snapshotFromUrl(u: string): Snapshot | null {
  const ts = /^https?:\/\/archive\.[a-z]+\/(\d{14})\/https?:\/\//.exec(u);
  if (ts) {
    const d = ts[1];
    const ms = Date.UTC(
      +d.slice(0, 4),
      +d.slice(4, 6) - 1,
      +d.slice(6, 8),
      +d.slice(8, 10),
      +d.slice(10, 12),
      +d.slice(12, 14),
    );
    return { url: u, timeMs: ms };
  }
  const m = /^https?:\/\/archive\.[a-z]+\/(wip\/)?([A-Za-z0-9]{4,8})\/?(?:[?#]|$)/.exec(u);
  if (!m || RESERVED.has(m[2].toLowerCase())) return null;
  return { url: HOST + '/' + m[2], timeMs: null, wip: !!m[1] };
}

/** Where archive.ph sent us after a submit: the new (or in-progress) snapshot. */
export function snapshotFromSubmit(r: HttpResult): Snapshot | null {
  const direct = snapshotFromUrl(r.finalUrl);
  if (direct) return direct;
  const refresh =
    /refresh:\s*\d+\s*;\s*url=(\S+)/i.exec(r.headers ?? '') ||
    /http-equiv=["']?refresh["']?[^>]*url=([^"'>\s]+)/i.exec(r.text);
  const viaRefresh = refresh ? snapshotFromUrl(refresh[1]) : null;
  if (viaRefresh) return viaRefresh;
  const wip = /https?:\/\/archive\.[a-z]+\/wip\/([A-Za-z0-9]{4,8})/.exec(r.text);
  return wip ? { url: HOST + '/' + wip[1], timeMs: null, wip: true } : null;
}

function looksLikeCaptcha(text: string): boolean {
  return /g-recaptcha|h-captcha|hcaptcha|cf-turnstile|captcha/i.test(text);
}

/** The capture time printed on an archive.ph snapshot page. */
export function snapshotPageTimeMs(html: string): number | null {
  const m =
    /<time[^>]*itemprop=["']?pubdate["']?[^>]*datetime=["']([^"']+)["']/i.exec(html) ||
    /<time[^>]*datetime=["']([^"']+)["'][^>]*itemprop=["']?pubdate/i.exec(html);
  const t = m ? Date.parse(m[1]) : NaN;
  return Number.isFinite(t) ? t : null;
}

export async function captureArchivePh(
  steamId64: string,
  get: (url: string, timeoutMs: number) => Promise<HttpResult>,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  now: () => number = Date.now,
): Promise<WaybackCapture> {
  const since = now();
  const r = await get(archivePhSubmitUrl(steamProfileUrl(steamId64)), SUBMIT_TIMEOUT_MS);
  if (r.status === 429) throw new Error('archive.ph is rate limiting; try again later');
  const snap = snapshotFromSubmit(r);
  if (!snap) {
    throw new Error(
      looksLikeCaptcha(r.text)
        ? 'archive.ph asked for a captcha'
        : 'archive.ph did not start a capture (HTTP ' + r.status + ')',
    );
  }
  if (snap.timeMs != null) {
    if (snap.timeMs < since - SKEW_MS) throw new Error('archive.ph returned an old snapshot');
    return { url: snap.url, capturedAt: new Date(snap.timeMs).toISOString() };
  }
  // Wait for the capture to finish to read its time; it completes on its own regardless.
  for (let i = 0; i < POLL_TRIES; i++) {
    await sleep(POLL_EVERY_MS);
    try {
      const p = await get(snap.url, LOOKUP_TIMEOUT_MS);
      if (p.status !== 200 || /\/wip\//.test(p.finalUrl)) continue;
      const t = snapshotPageTimeMs(p.text);
      if (t == null) continue;
      if (t < since - SKEW_MS) throw new Error('archive.ph returned an old snapshot');
      return { url: snap.url, capturedAt: new Date(t).toISOString() };
    } catch (e) {
      if (e instanceof Error && /old snapshot/.test(e.message)) throw e;
    }
  }
  // Never confirmed. A capture we saw in progress is ours, so "now" is right for
  // it; any other address could be an older snapshot, which must not be dated now.
  if (!snap.wip) throw new Error('archive.ph did not confirm a new snapshot');
  return { url: snap.url, capturedAt: new Date(since).toISOString() };
}

/**
 * After the admin archived the profile themselves on archive.ph: the newest
 * snapshot, if it was taken after `sinceMs`.
 */
export async function findArchivePhSnapshot(
  steamId64: string,
  get: (url: string, timeoutMs: number) => Promise<HttpResult>,
  sinceMs: number,
): Promise<WaybackCapture | null> {
  const r = await get(HOST + '/newest/' + steamProfileUrl(steamId64), LOOKUP_TIMEOUT_MS);
  const snap = snapshotFromUrl(r.finalUrl);
  if (!snap) return null;
  const t = snap.timeMs ?? snapshotPageTimeMs(r.text);
  if (t == null || t < sinceMs - SKEW_MS) return null;
  return { url: snap.url, capturedAt: new Date(t).toISOString() };
}
