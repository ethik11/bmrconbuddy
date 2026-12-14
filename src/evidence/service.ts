import { storageGet, storageSet } from '../platform/storage';
import type { HttpResult } from '../platform/http';
import { cancelIfStale, PENDING_TIMEOUT_MS, TIMED_OUT_ERROR, type EvidenceEntry } from './model';
import { captureArchivePh, findArchivePhSnapshot } from './archive-ph';
import { captureSteamProfile, type WaybackCapture } from './wayback';

/**
 * Evidence archiver: archives a player's Steam profile on archive.ph (or the
 * Wayback Machine when archive.ph won't take it) when they are banned, or when they are on the server with a CBL record of 3+,
 * a VAC ban or a game ban. Results live in GM storage so the Battlemetrics
 * player page (any tab) can show them.
 *
 * Captures run one at a time with a gap between them: the Wayback Machine
 * rate-limits Save Page Now, and a full server can have a dozen flagged players.
 */

const STORAGE_KEY = 'banEvidence';
const MAX_ENTRIES = 500;
/** A flagged player isn't archived again within this window… */
const FLAGGED_REPEAT_MS = 7 * 24 * 3600_000;
/** …but a ban gets a fresh capture unless the last one is this recent. */
const BAN_REPEAT_MS = 24 * 3600_000;
/** A failed capture may be tried again after this. */
const RETRY_FAILED_MS = 3600_000;
/** After archive.ph asks for a captcha, go straight to the Wayback Machine for this long. */
const CAPTCHA_PAUSE_MS = 10 * 60_000;
/** Pause between captures. */
const GAP_MS = 20_000;
/** Wait after the Wayback Machine says "too many requests". */
const RATE_LIMIT_WAIT_MS = 5 * 60_000;
const RATE_LIMIT_TRIES = 3;
/** After the admin opens archive.ph themselves: look for their snapshot this often / long. */
const MANUAL_EVERY_MS = 15_000;
const MANUAL_TRIES = 40;

type Capture = WaybackCapture & { source: 'archive.ph' | 'wayback' };

const errorText = (e: unknown): string => (e instanceof Error ? e.message : 'Archive failed');

export const BANNED_REASON = 'Banned';

type Entries = Record<string, EvidenceEntry>;

/** Builds before 1.9.0.913 stored `bannedAt` and no reasons. */
function normalize(e: EvidenceEntry & { bannedAt?: string }): EvidenceEntry {
  if (e.at && Array.isArray(e.reasons)) return e;
  return {
    ...e,
    at: e.at || e.bannedAt || new Date(0).toISOString(),
    reasons: e.reasons || [BANNED_REASON],
  };
}

/** Every record; an archive left queued or in progress for 30 minutes reads as cancelled. */
export function loadEvidence(now: number = Date.now()): Entries {
  const raw = storageGet<Entries | null>(STORAGE_KEY, null);
  if (!raw || typeof raw !== 'object') return {};
  const out: Entries = {};
  for (const [k, e] of Object.entries(raw)) {
    if (e && e.steamId64) out[k] = cancelIfStale(normalize(e), now);
  }
  return out;
}

function saveEvidence(entries: Entries): void {
  const list = Object.values(entries).sort((a, b) => (a.at < b.at ? 1 : -1));
  const kept: Entries = {};
  for (const e of list.slice(0, MAX_ENTRIES)) kept[e.steamId64] = e;
  storageSet(STORAGE_KEY, kept);
}

/** The archive record for a Battlemetrics player, if any. */
export function evidenceForBmId(bmId: string): EvidenceEntry | null {
  let best: EvidenceEntry | null = null;
  for (const e of Object.values(loadEvidence())) {
    if (e.bmId === bmId && (!best || e.at > best.at)) best = e;
  }
  return best;
}

export interface ArchiveRequest {
  steamId64: string;
  bmId: string | null;
  name: string;
  reasons: string[];
}

export interface EvidenceDeps {
  get: (url: string, timeoutMs: number) => Promise<HttpResult>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export class EvidenceService {
  private listeners = new Set<(e: EvidenceEntry) => void>();
  private queue: string[] = [];
  /** SteamIDs this tab has queued or is archiving. */
  private pending = new Set<string>();
  private running = false;
  /** SteamIDs whose manual archive.ph capture this tab is looking for. */
  private watching = new Set<string>();
  /** archive.ph asked for a captcha: it is skipped until this time. */
  private archivePhPausedUntil = 0;

  constructor(private readonly deps: EvidenceDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private sleep(ms: number): Promise<void> {
    return (this.deps.sleep ?? ((t) => new Promise((r) => setTimeout(r, t))))(ms);
  }

  /** Called with every entry change (queued, archiving, done, failed). */
  subscribe(fn: (e: EvidenceEntry) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private put(e: EvidenceEntry): void {
    const all = loadEvidence(0);
    all[e.steamId64] = e;
    saveEvidence(all);
    // One listener failing must not stop the others, or stall the capture queue.
    this.listeners.forEach((fn) => {
      try {
        fn(e);
      } catch (err) {
        console.warn('[BM RCON Buddy] archive listener failed', err);
      }
    });
  }

  /**
   * Queue an archive of this player's Steam profile. Returns false when it's
   * already archived recently or in progress (new reasons are still recorded).
   */
  archive(req: ArchiveRequest): boolean {
    const now = this.now();
    const banned = req.reasons.includes(BANNED_REASON);
    const prev = loadEvidence(now)[req.steamId64];
    if (prev) {
      const age = now - Date.parse(prev.at);
      const pendingHere = this.pending.has(req.steamId64);
      // (One left pending for 30 minutes already reads as failed: see `cancelIfStale`.)
      const pendingElsewhere = prev.status === 'queued' || prev.status === 'archiving';
      const skip =
        pendingHere ||
        pendingElsewhere ||
        (prev.status === 'done' && age < (banned ? BAN_REPEAT_MS : FLAGGED_REPEAT_MS)) ||
        // A cancelled (timed-out) one was never really tried, so it may go again at once.
        (prev.status === 'failed' &&
          prev.error !== TIMED_OUT_ERROR &&
          !banned &&
          age < RETRY_FAILED_MS);
      if (skip) {
        const added = req.reasons.filter((r) => !prev.reasons.includes(r));
        if (added.length || (req.bmId && !prev.bmId)) {
          this.put({ ...prev, bmId: prev.bmId || req.bmId, reasons: [...prev.reasons, ...added] });
        }
        // Already waiting in this tab's queue when the ban lands: bans still go first.
        const queuedAt = banned ? this.queue.indexOf(req.steamId64) : -1;
        if (queuedAt > 0) {
          this.queue.splice(queuedAt, 1);
          this.queue.unshift(req.steamId64);
        }
        return false;
      }
    }
    this.put({
      steamId64: req.steamId64,
      bmId: req.bmId,
      name: req.name,
      at: new Date(now).toISOString(),
      reasons: [...req.reasons],
      status: 'queued',
    });
    this.pending.add(req.steamId64);
    // Bans jump the queue.
    if (banned) this.queue.unshift(req.steamId64);
    else this.queue.push(req.steamId64);
    void this.pump();
    return true;
  }

  private latest(id: string, fallback: EvidenceEntry): EvidenceEntry {
    // Raw on purpose: a capture that is running must not read as timed out to itself.
    return loadEvidence(0)[id] ?? fallback;
  }

  private async pump(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      let first = true;
      while (this.queue.length) {
        if (!first) await this.sleep(GAP_MS);
        first = false;
        const id = this.queue.shift()!;
        const entry = loadEvidence(0)[id];
        if (!entry) {
          this.pending.delete(id);
          continue;
        }
        // Waited in line for 30 minutes: cancel it rather than archive that late.
        if (this.now() - Date.parse(entry.at) >= PENDING_TIMEOUT_MS) {
          this.put({ ...entry, status: 'failed', error: TIMED_OUT_ERROR });
          this.pending.delete(id);
          first = true;
          continue;
        }
        this.put({ ...entry, status: 'archiving' });
        let rateLimited = 0;
        for (;;) {
          try {
            const snap = await this.capture(id);
            const cur = this.latest(id, entry);
            this.put({
              ...cur,
              status: 'done',
              url: snap.url,
              capturedAt: snap.capturedAt,
              source: snap.source,
              error: undefined,
            });
            break;
          } catch (err) {
            const message = errorText(err);
            if (/rate limit/i.test(message) && ++rateLimited < RATE_LIMIT_TRIES) {
              await this.sleep(RATE_LIMIT_WAIT_MS);
              continue;
            }
            this.put({ ...this.latest(id, entry), status: 'failed', error: message });
            break;
          }
        }
        this.pending.delete(id);
      }
    } finally {
      this.running = false;
    }
  }

  /** archive.ph first; the Wayback Machine if archive.ph won't take it. */
  private async capture(id: string): Promise<Capture> {
    try {
      // A captcha won't go away by asking again: leave archive.ph alone for a while.
      if (this.now() < this.archivePhPausedUntil) {
        throw new Error('archive.ph asked for a captcha a moment ago');
      }
      return {
        ...(await captureArchivePh(id, this.deps.get, this.deps.sleep, this.deps.now)),
        source: 'archive.ph',
      };
    } catch (phErr) {
      if (/asked for a captcha$/.test(errorText(phErr))) {
        this.archivePhPausedUntil = this.now() + CAPTCHA_PAUSE_MS;
      }
      try {
        return {
          ...(await captureSteamProfile(id, this.deps.get, this.deps.sleep, this.deps.now)),
          source: 'wayback',
        };
      } catch (wbErr) {
        throw new Error(errorText(phErr) + '; Wayback: ' + errorText(wbErr), { cause: wbErr });
      }
    }
  }

  /**
   * The admin opened archive.ph's submit page themselves (after an automatic
   * capture failed): watch for their snapshot and record it when it appears.
   */
  watchManual(steamId64: string): void {
    const entry = loadEvidence(this.now())[steamId64];
    if (!entry || this.watching.has(steamId64) || this.pending.has(steamId64)) return;
    this.watching.add(steamId64);
    const since = this.now();
    // A fresh attempt: restart its clock, or an old record would read as timed out.
    this.put({
      ...entry,
      at: new Date(since).toISOString(),
      status: 'archiving',
      error: undefined,
    });
    void (async () => {
      try {
        for (let i = 0; i < MANUAL_TRIES; i++) {
          await this.sleep(MANUAL_EVERY_MS);
          const snap = await findArchivePhSnapshot(steamId64, this.deps.get, since).catch(
            () => null,
          );
          if (snap) {
            this.put({
              ...this.latest(steamId64, entry),
              status: 'done',
              url: snap.url,
              capturedAt: snap.capturedAt,
              source: 'archive.ph',
              error: undefined,
            });
            return;
          }
        }
        // An automatic capture may have finished meanwhile (a ban, say): keep it.
        const cur = this.latest(steamId64, entry);
        if (cur.status === 'done') return;
        this.put({
          ...cur,
          status: 'failed',
          error: 'No archive.ph snapshot found yet — finish it on archive.ph, then try again',
        });
      } finally {
        this.watching.delete(steamId64);
      }
    })();
  }
}
