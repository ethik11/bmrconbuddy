import { DASHBOARD_PREFS_KEY } from './state';
import {
  DASHBOARD_CONSOLE_ATTR,
  DASHBOARD_FIT_ATTR,
  DASHBOARD_HIDE_ATTR,
  DASHBOARD_HOST_ATTR,
  DASHBOARD_VIEW_ATTR,
  SETTINGS_GEAR_ATTR,
  cblSearchUrl,
} from '../constants';
import type { CblReputationService } from '../cbl/service';
import { cblHasReputationOrRiskRating, computeCblChipSeverity01 } from '../cbl/severity';
import { onTapEvent } from '../data/collector';
import type { BanListOption } from '../admin/requests';
import {
  banListsFromBmState,
  findBattlemetricsStore,
  rosterFromBmState,
  rosterInputs,
  type ReduxLike,
} from '../data/bm-store';
import { createLiveAdapter, type LiveAdapter } from '../data/live';
import type { DetectedBan } from '../evidence/ban-detect';
import { BANNED_REASON, EvidenceService, loadEvidence } from '../evidence/service';
import { httpGet } from '../platform/http';
import { copyTextToClipboard } from '../platform/clipboard';
import { pageWindow } from '../platform/page-window';
import { storageGet, storageSet } from '../platform/storage';
import { lookupServerIdentity } from '../server-config';
import type { CblPayload } from '../types';
import type { UiActions } from '../ui/actions';
import { AdminApi, hasApiToken } from './admin-api';
import { riskReasons, type CblState } from '../ui/model';
import { mountDashboard } from '../ui/mount';
import { UI_ZOOM } from '../ui/styles';
import { prefsToSave, restorePrefs, UiStore, type DashboardView } from '../ui/store';

/**
 * Puts the replacement UI on the server dashboard (`/rcon/servers/:id`).
 *
 * Layout (Dec 2026): `#RCONServerLayout` > [sub-nav with Server Commands, content]
 * where content > [h1, body] and body > [players drawer, feed area > [feed, form]].
 * We keep the sub-nav, the title and the RCON command form, hide the players
 * drawer and the feed list, and render our UI between the title and the form.
 * "Classic view" flips an attribute on <html> so Battlemetrics' own blocks show
 * again; nothing is removed from their DOM.
 */

const VIEW_KEY = 'dashboardView';
const SCOREBOARD_FEED_KEY = 'scoreboardFeedWidth';
/** Feed filters and player-list choices, kept between visits (see `prefsToSave`). */
const PREFS_KEY = DASHBOARD_PREFS_KEY;

/** Save the kept preferences whenever they change (not on every store update). */
function savePrefsOnChange(store: UiStore): () => void {
  let prefs = store.get().prefs;
  let saved = JSON.stringify(prefsToSave(prefs));
  return store.subscribe(() => {
    const next = store.get().prefs;
    if (next === prefs) return;
    prefs = next;
    const json = JSON.stringify(prefsToSave(next));
    if (json === saved) return; // e.g. typing in a search box
    saved = json;
    storageSet(PREFS_KEY, prefsToSave(next));
  });
}

/** Saved width of the Scoreboard's feed, if it looks sane. */
function savedFeedWidth(): number | null {
  const v = storageGet<unknown>(SCOREBOARD_FEED_KEY, null);
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
}
const CHECK_MS = 1000;
const TICK_MS = 30_000;
const STALE_MS = 90_000;
/** Coalesce Battlemetrics store changes (it updates on every feed line). */
const STORE_SYNC_MS = 300;

type View = DashboardView;

/** Space kept under our UI so it never touches the window edge. */
const BOTTOM_GAP_PX = 12;
const MIN_HEIGHT_PX = 360;

/*
 * Battlemetrics' console form can't be moved into our shadow DOM (React only
 * sees events inside its own root), so it stays where it is in their DOM and is
 * pinned (position: fixed) over a slot at the bottom of our feed panel. The
 * --bss-c* variables are its slot's rectangle, updated by placeConsole().
 */
const CSS = `
html[${DASHBOARD_VIEW_ATTR}="new"] [${DASHBOARD_HIDE_ATTR}] { display: none !important; }
html[${DASHBOARD_VIEW_ATTR}="new"] [${DASHBOARD_FIT_ATTR}] { height: auto !important; min-height: 0 !important; flex: none !important; padding: 0 !important; margin: 0 !important; transform: none !important; }
html[${DASHBOARD_VIEW_ATTR}="new"] [${DASHBOARD_CONSOLE_ATTR}] {
  position: fixed !important;
  left: var(--bss-cx, 0) !important; top: var(--bss-cy, 0) !important; width: var(--bss-cw, 0) !important;
  visibility: var(--bss-cv, hidden) !important;
  z-index: 50; margin: 0 !important; box-sizing: border-box !important;
  padding: 6px 8px !important;
  background: #181c22 !important;
}
[${DASHBOARD_HOST_ATTR}] { display: block; margin: 4px 0 8px; }
/* Our top bar has its own gear; hide the floating one so it can't cover the list. */
html[${DASHBOARD_VIEW_ATTR}="new"] [${SETTINGS_GEAR_ATTR}] { display: none !important; }
`;

/** Battlemetrics CBL payload → the UI's CBL state. */
export function cblStateFromPayload(err: unknown, data: CblPayload | null): CblState {
  if (err || !data || data.kind === 'error') return { kind: 'error' };
  if (data.kind !== 'ok' || !cblHasReputationOrRiskRating(data)) return { kind: 'none' };
  return {
    kind: 'ok',
    reputationPoints: data.reputationPoints,
    riskRating: data.riskRating,
    severity: computeCblChipSeverity01(data),
  };
}

interface Anchors {
  h1: HTMLElement;
  body: HTMLElement;
  form: HTMLElement | null;
}

/** Locate title, dashboard body and command form by structure (no emotion classes). */
function findAnchors(): Anchors | null {
  const layout = document.getElementById('RCONServerLayout');
  const h1 = layout?.querySelector<HTMLElement>('h1');
  let body = h1?.nextElementSibling as HTMLElement | null | undefined;
  while (body && body.hasAttribute(DASHBOARD_HOST_ATTR)) {
    body = body.nextElementSibling as HTMLElement | null;
  }
  if (!h1 || !body) return null;
  // Sanity check: the body must hold the feed (timestamps) or the player list.
  if (!body.querySelector('time, div[data-session], .ReactVirtualized__List')) return null;
  return { h1, body, form: findCommandForm(body) };
}

/**
 * The RCON console form (message box + Send). The player drawer has several
 * filter forms too (Filter, Name, Team, Squad…), which come first in the DOM, so
 * prefer a form with a submit button and fall back to the last form.
 */
function findCommandForm(body: HTMLElement): HTMLElement | null {
  const forms = Array.from(body.querySelectorAll<HTMLElement>('form'));
  const withSubmit = forms.filter((f) =>
    f.querySelector('button[type="submit"], input[type="submit"]'),
  );
  return withSubmit[withSubmit.length - 1] ?? forms[forms.length - 1] ?? null;
}

/** Hide everything in `body` except the command form; release fixed heights on its path. */
function markBattlemetricsBlocks(a: Anchors): void {
  const keep = a.form;
  const visit = (el: HTMLElement): void => {
    el.setAttribute(DASHBOARD_FIT_ATTR, '');
    for (const child of Array.from(el.children) as HTMLElement[]) {
      if (child === keep) continue;
      if (keep && child.contains(keep)) visit(child);
      else child.setAttribute(DASHBOARD_HIDE_ATTR, '');
    }
  };
  visit(a.body);
  // Only one console: clear the mark from any form Battlemetrics replaced.
  document.querySelectorAll('[' + DASHBOARD_CONSOLE_ATTR + ']').forEach((el) => {
    if (el !== keep) el.removeAttribute(DASHBOARD_CONSOLE_ATTR);
  });
  if (keep && !keep.hasAttribute(DASHBOARD_CONSOLE_ATTR))
    keep.setAttribute(DASHBOARD_CONSOLE_ATTR, '');
}

const CONSOLE_VARS = ['--bss-cx', '--bss-cy', '--bss-cw', '--bss-cv'];

function unmarkAll(): void {
  document.querySelectorAll<HTMLElement>('[' + DASHBOARD_CONSOLE_ATTR + ']').forEach((el) => {
    for (const v of CONSOLE_VARS) el.style.removeProperty(v);
  });
  for (const attr of [DASHBOARD_HIDE_ATTR, DASHBOARD_FIT_ATTR, DASHBOARD_CONSOLE_ATTR]) {
    document.querySelectorAll('[' + attr + ']').forEach((el) => el.removeAttribute(attr));
  }
}

export class NewDashboard {
  private serverId: string | null = null;
  private store: UiStore | null = null;
  private live: LiveAdapter | null = null;
  private host: HTMLElement | null = null;
  private styleEl: HTMLStyleElement | null = null;
  private unmount: (() => void) | null = null;
  private unsubscribers: (() => void)[] = [];
  /** The pending frame that will place the console again (0 = none). */
  private consoleFrame = 0;
  private timers: ReturnType<typeof setInterval>[] = [];
  private cblRequested = new Set<string>();
  private lastWsAt = 0;
  private warned = false;
  private bmStore: ReduxLike | null = null;
  private bmUnsub: (() => void) | null = null;
  private bmSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private lastInputs: unknown[] = [];
  /** SteamIDs already sent to the archiver for being flagged (this page load). */
  private flaggedSent = new Set<string>();
  /** Mod Tools (warn / kick / ban) for this server, with the admin's API token. */
  private admin: AdminApi | null = null;

  constructor(
    private readonly cbl: () => CblReputationService | null,
    private readonly evidence: EvidenceService = new EvidenceService({ get: httpGet }),
  ) {}

  get running(): boolean {
    return this.serverId != null;
  }

  start(serverId: string): void {
    if (this.serverId === serverId) return;
    this.stop();
    this.serverId = serverId;

    const id = lookupServerIdentity(serverId);
    const store = new UiStore({
      serverLabel: id.label,
      serverAccent: id.accent,
      view: this.view(),
      scoreboardFeedWidth: savedFeedWidth(),
      prefs: restorePrefs(storageGet<unknown>(PREFS_KEY, null)),
      apiTokenSet: hasApiToken(),
    });
    this.store = store;
    this.admin = new AdminApi(serverId);
    this.live = createLiveAdapter(
      store,
      serverId,
      (m) => {
        const queue =
          m.publicQueue == null && m.reservedQueue == null
            ? null
            : (m.publicQueue ?? 0) + (m.reservedQueue ?? 0);
        const s = store.get();
        if (s.map !== m.map || s.queue !== queue) store.set({ map: m.map, queue });
      },
      (ban) => this.onBan(ban),
    );
    store.set({ evidence: loadEvidence() });

    this.unsubscribers.push(
      onTapEvent((e) => {
        if (e.via === 'ws') {
          this.lastWsAt = Date.now();
          if (store.get().connection !== 'live') store.set({ connection: 'live' });
        }
        this.live?.handle(e);
      }),
      store.subscribe(() => this.enrichCbl()),
      savePrefsOnChange(store),
      store.subscribe(() => this.archiveFlagged()),
      this.evidence.subscribe((e) => {
        if (this.store !== store) return;
        store.set({ evidence: { ...store.get().evidence, [e.steamId64]: e } });
        // Flagged players are archived quietly (the row chip shows it); bans get a toast.
        if (!e.reasons.includes(BANNED_REASON)) return;
        const who = e.name || 'Unknown player';
        if (e.status === 'done') store.showToast('Archived ' + who + "'s Steam profile", 'ok');
        else if (e.status === 'failed') {
          store.showToast("Couldn't archive " + who + "'s Steam profile — see their details");
        }
      }),
    );

    this.ensureStyle();
    this.setView(this.view());
    this.check();
    this.timers.push(
      setInterval(() => this.check(), CHECK_MS),
      setInterval(() => this.live?.tick(), TICK_MS),
    );
    // Keep the pinned console on its slot as the window scrolls or resizes.
    const onLayout = (): void => this.fit();
    window.addEventListener('resize', onLayout);
    window.addEventListener('scroll', onLayout, true);
    this.unsubscribers.push(() => {
      window.removeEventListener('resize', onLayout);
      window.removeEventListener('scroll', onLayout, true);
    });
  }

  stop(): void {
    this.timers.forEach((t) => clearInterval(t));
    this.timers = [];
    this.unsubscribers.forEach((u) => u());
    this.unsubscribers = [];
    if (this.bmUnsub) this.bmUnsub();
    this.bmUnsub = null;
    this.bmStore = null;
    if (this.bmSyncTimer) clearTimeout(this.bmSyncTimer);
    this.bmSyncTimer = null;
    this.lastInputs = [];
    if (this.consoleFrame) cancelAnimationFrame(this.consoleFrame);
    this.consoleFrame = 0;
    if (this.unmount) this.unmount();
    this.unmount = null;
    this.host?.remove();
    this.host = null;
    unmarkAll();
    document.documentElement.removeAttribute(DASHBOARD_VIEW_ATTR);
    this.store = null;
    this.live = null;
    this.admin = null;
    this.serverId = null;
    this.cblRequested.clear();
    this.lastWsAt = 0;
  }

  private view(): View {
    const v = storageGet<string>(VIEW_KEY, 'new');
    return v === 'classic' || v === 'scoreboard' ? v : 'new';
  }

  private setView(v: View): void {
    storageSet(VIEW_KEY, v);
    // Both of our views hide Battlemetrics' blocks the same way; only Classic shows them.
    document.documentElement.setAttribute(DASHBOARD_VIEW_ATTR, v === 'classic' ? 'classic' : 'new');
    if (this.store && this.store.get().view !== v) this.store.set({ view: v });
    this.fit();
  }

  private ensureStyle(): void {
    if (this.styleEl && this.styleEl.isConnected) return;
    const s = document.createElement('style');
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
    this.styleEl = s;
  }

  /** (Re)attach to Battlemetrics' layout; React may re-render it at any time. */
  private check(): void {
    const store = this.store;
    if (!store) return;
    if (
      this.lastWsAt &&
      Date.now() - this.lastWsAt > STALE_MS &&
      store.get().connection === 'live'
    ) {
      store.set({ connection: 'stale' });
    }
    this.followBattlemetricsStore();
    const a = findAnchors();
    if (!a) {
      if (!this.warned && document.readyState === 'complete') {
        this.warned = true;
        console.warn(
          '[BM RCON Buddy] Could not find the dashboard layout — showing the classic view. Battlemetrics may have changed its markup.',
        );
      }
      return;
    }
    if (!store.get().serverName) {
      store.set({ serverName: (a.h1.textContent || '').trim() });
    }
    if (!this.host || !this.host.isConnected || this.host.nextElementSibling !== a.body) {
      this.mountHost(a);
    }
    markBattlemetricsBlocks(a);
    this.fit();
  }

  private mountHost(a: Anchors): void {
    if (!this.store) return;
    if (this.unmount) this.unmount();
    this.host?.remove();
    const host = document.createElement('div');
    host.setAttribute(DASHBOARD_HOST_ATTR, '');
    a.body.parentElement?.insertBefore(host, a.body);
    this.host = host;
    this.unmount = mountDashboard(host, this.store, this.actions());
  }

  /**
   * Battlemetrics keeps the live roster in its own Redux store; read it (no
   * requests) and follow its changes. Read-only: getState/subscribe only.
   */
  private followBattlemetricsStore(): void {
    if (this.bmStore) return;
    const bm = findBattlemetricsStore(pageWindow().document);
    if (!bm) return;
    this.bmStore = bm;
    this.bmUnsub = bm.subscribe(() => {
      if (this.bmSyncTimer) return;
      this.bmSyncTimer = setTimeout(() => {
        this.bmSyncTimer = null;
        this.syncFromBattlemetrics();
      }, STORE_SYNC_MS);
    });
    this.syncFromBattlemetrics();
  }

  /** Ban lists from Battlemetrics' page store (read-only), or null. */
  private pageBanLists(): BanListOption[] | null {
    const serverId = this.serverId;
    if (!serverId) return null;
    this.followBattlemetricsStore();
    try {
      return this.bmStore ? banListsFromBmState(this.bmStore.getState(), serverId) : null;
    } catch {
      return null;
    }
  }

  private syncFromBattlemetrics(): void {
    const bm = this.bmStore;
    const serverId = this.serverId;
    if (!bm || !serverId || !this.live) return;
    let state: unknown;
    try {
      state = bm.getState();
    } catch {
      return;
    }
    const inputs = rosterInputs(state);
    if (
      inputs.length === this.lastInputs.length &&
      inputs.every((x, i) => x === this.lastInputs[i])
    ) {
      return;
    }
    this.lastInputs = inputs;
    const roster = rosterFromBmState(state, serverId);
    if (roster) this.live.applyRoster(roster);
  }

  /**
   * Our views: fill the window from our top edge to the bottom (the console now
   * sits inside our feed column), then pin the console over its slot.
   * Classic view: just our top bar.
   */
  private fit(): void {
    const host = this.host;
    if (!host || !host.isConnected) return;
    if (!this.store || this.store.get().view === 'classic') {
      if (host.style.height) host.style.height = '';
      return;
    }
    const topInDoc = host.getBoundingClientRect().top + window.scrollY;
    const h = Math.max(MIN_HEIGHT_PX, Math.floor(window.innerHeight - topInDoc - BOTTOM_GAP_PX));
    if (host.style.height !== h + 'px') host.style.height = h + 'px';
    this.placeConsole();
  }

  /** Size the feed panel's console slot to the form, and pin the form over it. */
  private placeConsole(): void {
    const store = this.store;
    const form = document.querySelector<HTMLElement>('[' + DASHBOARD_CONSOLE_ATTR + ']');
    if (!store) return;
    // The slot lives inside the scaled dashboard: size it in its own CSS pixels.
    const formH = form ? Math.ceil(form.getBoundingClientRect().height / UI_ZOOM) : 0;
    if (store.get().consoleHeight !== formH) {
      store.set({ consoleHeight: formH });
      // The slot resizes on the next render; place the form after it.
      this.placeConsoleSoon();
      return;
    }
    const slot = this.host?.shadowRoot?.querySelector('.console-slot');
    if (!form || !slot) return;
    const r = slot.getBoundingClientRect();
    const vars: [string, string][] = [
      ['--bss-cx', Math.round(r.left) + 'px'],
      ['--bss-cy', Math.round(r.top) + 'px'],
      ['--bss-cw', Math.round(r.width) + 'px'],
      ['--bss-cv', r.width > 0 ? 'visible' : 'hidden'],
    ];
    for (const [k, v] of vars) {
      if (form.style.getPropertyValue(k) !== v) form.style.setProperty(k, v);
    }
    // Its height depends on the width it just got (wrapping): settle next frame.
    // (Measured the same way as above, or this would never settle.)
    if (Math.ceil(form.getBoundingClientRect().height / UI_ZOOM) !== formH) {
      this.placeConsoleSoon();
    }
  }

  /** Place the console again next frame; at most one such frame is ever waiting. */
  private placeConsoleSoon(): void {
    if (this.consoleFrame) return;
    this.consoleFrame = requestAnimationFrame(() => {
      this.consoleFrame = 0;
      this.placeConsole();
    });
  }

  /**
   * Archive the Steam profile of every connected player with a CBL record of
   * 3+, a VAC ban or a game ban — those online now and anyone who joins later.
   * CBL and Steam ban data can arrive after the player does, so this re-runs on
   * every roster change; each player is only sent once per page load (the
   * service also skips anyone archived in the last week).
   */
  private archiveFlagged(): void {
    const store = this.store;
    if (!store) return;
    for (const p of store.get().players) {
      if (p.leftAt || !p.steamId64 || this.flaggedSent.has(p.steamId64)) continue;
      const reasons = riskReasons(p);
      if (!reasons.length) continue;
      this.flaggedSent.add(p.steamId64);
      this.evidence.archive({ steamId64: p.steamId64, bmId: p.bmId, name: p.name, reasons });
    }
  }

  /** A ban was seen live: archive the banned player's Steam profile as evidence. */
  private onBan(ban: DetectedBan): void {
    const store = this.store;
    if (!store) return;
    const players = store.get().players;
    const p =
      (ban.bmId && players.find((x) => x.bmId === ban.bmId)) ||
      (ban.steamId64 && players.find((x) => x.steamId64 === ban.steamId64)) ||
      (ban.name ? players.find((x) => x.name.trim() === ban.name) : undefined);
    const steamId64 = ban.steamId64 || p?.steamId64 || null;
    const name = ban.name || p?.name || 'Unknown player';
    if (!steamId64) {
      store.showToast("Couldn't archive " + name + "'s Steam profile — no SteamID64 known", 'err');
      return;
    }
    const reasons = [BANNED_REASON, ...(p ? riskReasons(p) : [])];
    if (this.evidence.archive({ steamId64, bmId: ban.bmId || p?.bmId || null, name, reasons })) {
      store.showToast('Archiving ' + name + "'s Steam profile…");
    }
  }

  /** Look up CBL reputation for players that have a SteamID and no result yet. */
  private enrichCbl(): void {
    const store = this.store;
    const cbl = this.cbl();
    if (!store || !cbl) return;
    for (const p of store.get().players) {
      const sid = p.steamId64;
      if (!sid || p.cbl.kind !== 'loading' || this.cblRequested.has(sid)) continue;
      this.cblRequested.add(sid);
      cbl.enqueue(sid, (err, data) => {
        // Answered: a player who leaves, drops off the list and rejoins is asked for again.
        this.cblRequested.delete(sid);
        if (this.store !== store) return;
        const state = cblStateFromPayload(err, data);
        const matches = store.get().players.filter((x) => x.steamId64 === sid);
        if (matches.length) store.upsertPlayers(matches.map((x) => ({ ...x, cbl: state })));
      });
    }
  }

  private actions(): UiActions {
    const toast = (t: string): void => this.store?.showToast(t);
    return {
      copy(text, label) {
        copyTextToClipboard(text, (ok) => toast(ok ? 'Copied ' + label : "Couldn't copy " + label));
      },
      profileUrl: (bmId) => '/rcon/players/' + encodeURIComponent(bmId),
      cblUrl: (steamId64) => cblSearchUrl(steamId64),
      steamUrl: (steamId64) =>
        'https://steamcommunity.com/profiles/' + encodeURIComponent(steamId64),
      banSearchUrl: (steamId64) =>
        'https://bansearch.com/?steamid=' + encodeURIComponent(steamId64),
      watchManualArchive: (steamId64) => this.evidence.watchManual(steamId64),
      setView: (v) => this.setView(v),
      saveScoreboardFeedWidth: (px) => {
        storageSet(SCOREBOARD_FEED_KEY, px);
        this.store?.set({ scoreboardFeedWidth: px });
      },
      saveApiToken: async (token) => {
        if (!this.admin) return { ok: false, message: 'Open a server first.' };
        const r = await this.admin.saveToken(token);
        this.store?.set({ apiTokenSet: hasApiToken(), apiTokenProblem: r.ok ? null : r.message });
        return r;
      },
      banLists: async () => {
        // First what Battlemetrics' own ban form offers (already on the page);
        // the API is the fallback when the page hasn't loaded them.
        const fromPage = this.pageBanLists();
        if (fromPage?.length) return fromPage;
        if (!this.admin) throw new Error('Open a server first.');
        return this.admin.banLists();
      },
      // The panel doesn't wait on this: the admin carries on, and the result pops up.
      runAdminAction: async (req) => {
        const store = this.store;
        const key = req.target.bmId + ':' + req.kind;
        store?.set({ adminSending: [...store.get().adminSending, key] });
        const r = this.admin
          ? await this.admin.run(req)
          : { ok: false, message: 'Open a server first.' };
        if (store) {
          store.set({ adminSending: store.get().adminSending.filter((k) => k !== key) });
          store.showToast(
            r.ok
              ? r.message
              : "Couldn't " +
                  (req.kind === 'teamswap' ? 'team swap' : req.kind) +
                  ' ' +
                  req.target.name +
                  ': ' +
                  r.message,
            r.ok ? 'ok' : 'err',
          );
        }
        return r;
      },
    };
  }
}
