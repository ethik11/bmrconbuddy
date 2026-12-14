import { DEBUG_REPORT_ATTR } from '../constants';
import { copyTextToClipboard } from '../platform/clipboard';
import { registerToolkitMenuCommand } from '../platform/menu';
import { storageGet, storageSet } from '../platform/storage';
import { describeShape, describeTree, type TapEvent } from './tap';

/**
 * Receives everything the network tap sees and fans it out to subscribers. Also
 * hosts the opt-in "data shape" debug mode used to learn Battlemetrics' realtime
 * message format. Debug output is structure only (keys/types) — never values.
 */

const DEBUG_KEY = 'debugNetworkShapes';
const SESSION_DEBUG_KEY = 'bssDebugShapes';
const NS = '[BM RCON Buddy tap]';

type Subscriber = (e: TapEvent) => void;

const subscribers = new Set<Subscriber>();
/** Events seen before anything subscribed (the tap starts before the DOM exists). */
const early: TapEvent[] = [];
const EARLY_LIMIT = 200;
/** Something has subscribed before (the dashboard has been open in this tab). */
let hadSubscriber = false;
let debug = false;

function pathOf(url: string): string {
  try {
    const u = new URL(url, location.href);
    return u.host + u.pathname;
  } catch {
    return url.slice(0, 120);
  }
}

// ---- debug report ------------------------------------------------------------

/** Structure samples kept per message kind for the copyable report. */
const SAMPLES_PER_KIND = 2;
const report = new Map<string, unknown[]>();
const kindCounts = new Map<string, number>();
let reportButton: HTMLButtonElement | null = null;

function kindOf(e: TapEvent): string {
  const t =
    e.body && typeof e.body === 'object' && typeof (e.body as { t?: unknown }).t === 'string'
      ? (e.body as { t: string }).t
      : '';
  let sub = '';
  const p = t ? (e.body as { p?: unknown }).p : null;
  if (p && typeof p === 'object') {
    const attrs = (p as { attributes?: { messageType?: unknown } }).attributes;
    if (attrs && typeof attrs.messageType === 'string') sub = ' ' + attrs.messageType;
    else sub = ' p:' + Object.keys(p).sort().join(',');
    const players = (p as { players?: unknown }).players;
    if (Array.isArray(players)) {
      const actions = new Set(players.map((x) => String((x as { action?: unknown })?.action)));
      sub += ' actions:' + [...actions].sort().join('|');
    }
  }
  return e.via + ' ' + pathOf(e.url) + (t ? ' t=' + t : '') + sub;
}

function recordDebug(e: TapEvent): void {
  const kind = kindOf(e);
  kindCounts.set(kind, (kindCounts.get(kind) || 0) + 1);
  const samples = report.get(kind) || [];
  if (samples.length < SAMPLES_PER_KIND) {
    samples.push(describeTree(e.body));
    report.set(kind, samples);
    console.info(NS, 'STRUCTURE', kind, JSON.stringify(samples[samples.length - 1]));
  } else {
    console.info(NS, e.via, pathOf(e.url), describeShape(e.body));
  }
  updateReportButton();
}

function buildReport(): string {
  const kinds = [...report.keys()].sort();
  return JSON.stringify(
    {
      note: 'BM RCON Buddy data-shape report (structure only, no values)',
      page: location.pathname,
      counts: Object.fromEntries(kinds.map((k) => [k, kindCounts.get(k) || 0])),
      samples: Object.fromEntries(kinds.map((k) => [k, report.get(k)])),
    },
    null,
    1,
  );
}

function updateReportButton(): void {
  if (!reportButton) return;
  reportButton.textContent = 'Copy debug report (' + report.size + ' kinds)';
}

/** Floating button (debug mode only) that copies the structure report. */
export function mountDebugReportButton(): void {
  if (!debug || reportButton || !document.body) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute(DEBUG_REPORT_ATTR, '1');
  b.style.cssText =
    'position:fixed;left:12px;bottom:56px;z-index:2147483646;padding:8px 12px;' +
    'border-radius:6px;border:1px solid #2dd4bf;background:#0f2a27;color:#99f6e4;' +
    'font:600 13px system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.5)';
  b.addEventListener('click', () => {
    copyTextToClipboard(buildReport(), (ok) => {
      b.textContent = ok ? 'Copied — paste it to Claude' : 'Copy failed (see console)';
      if (!ok) console.info(NS, 'REPORT', buildReport());
      setTimeout(updateReportButton, 2500);
    });
  });
  reportButton = b;
  updateReportButton();
  document.body.appendChild(b);
}

// ---- fan-out ---------------------------------------------------------------

export function collectTapEvent(e: TapEvent): void {
  if (debug) {
    try {
      recordDebug(e);
    } catch {}
  }
  if (subscribers.size === 0) {
    // With the dashboard closed again (a profile or another server tab), live
    // messages go stale: replayed later they would show old joins as new and
    // repeat old ban notices. Loaded pages (history, rosters) are still kept.
    if (hadSubscriber && e.via === 'ws') return;
    early.push(e);
    if (early.length > EARLY_LIMIT) early.shift();
    return;
  }
  subscribers.forEach((fn) => {
    try {
      fn(e);
    } catch {}
  });
}

/** Subscribe; replays anything captured before the first subscriber. */
export function onTapEvent(fn: Subscriber): () => void {
  subscribers.add(fn);
  hadSubscriber = true;
  if (early.length) {
    const backlog = early.splice(0, early.length);
    backlog.forEach((e) => {
      try {
        fn(e);
      } catch {}
    });
  }
  return () => subscribers.delete(fn);
}

/**
 * Decide whether debug mode is on (call at document-start) and add the menu
 * toggle. On when: the URL contains `bss-debug` (sticks for this browser tab via
 * sessionStorage, so in-app navigation keeps it), or the menu toggle is on.
 */
export function initTapDebug(): void {
  let viaUrl = false;
  try {
    if (/bss-debug/.test(location.href)) sessionStorage.setItem(SESSION_DEBUG_KEY, '1');
    viaUrl = sessionStorage.getItem(SESSION_DEBUG_KEY) === '1';
  } catch {}
  const viaMenu = storageGet<boolean>(DEBUG_KEY, false) === true;
  debug = viaUrl || viaMenu;
  if (debug) {
    console.info(
      NS,
      'data-shape debug mode is ON' +
        (viaUrl ? ' for this browser tab (bss-debug in URL).' : ' (Tampermonkey menu).'),
    );
  }
  registerToolkitMenuCommand(
    debug ? 'Turn off data-shape debug mode' : 'Turn on data-shape debug mode (reload)',
    () => {
      try {
        sessionStorage.removeItem(SESSION_DEBUG_KEY);
      } catch {}
      storageSet(DEBUG_KEY, !debug);
      location.reload();
    },
  );
}
