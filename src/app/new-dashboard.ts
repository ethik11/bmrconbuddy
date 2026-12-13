import {
  DASHBOARD_FIT_ATTR,
  DASHBOARD_HIDE_ATTR,
  DASHBOARD_HOST_ATTR,
  DASHBOARD_SWITCH_ATTR,
  DASHBOARD_VIEW_ATTR,
  cblSearchUrl,
} from '../constants';
import type { CblReputationService } from '../cbl/service';
import { cblHasReputationOrRiskRating, computeCblChipSeverity01 } from '../cbl/severity';
import { onTapEvent } from '../data/collector';
import {
  findBattlemetricsStore,
  rosterFromBmState,
  rosterInputs,
  type ReduxLike,
} from '../data/bm-store';
import { createLiveAdapter, type LiveAdapter } from '../data/live';
import { copyTextToClipboard } from '../platform/clipboard';
import { pageWindow } from '../platform/page-window';
import { storageGet, storageSet } from '../platform/storage';
import { lookupServerIdentity } from '../server-config';
import { SettingsPanel } from '../settings/panel';
import type { CblPayload } from '../types';
import type { UiActions } from '../ui/actions';
import type { CblState } from '../ui/model';
import { mountDashboard } from '../ui/mount';
import { UiStore } from '../ui/store';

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
const CHECK_MS = 1000;
const TICK_MS = 30_000;
const STALE_MS = 90_000;
/** Coalesce Battlemetrics store changes (it updates on every feed line). */
const STORE_SYNC_MS = 300;

type View = 'new' | 'classic';

const CSS = `
html[${DASHBOARD_VIEW_ATTR}="new"] [${DASHBOARD_HIDE_ATTR}] { display: none !important; }
html[${DASHBOARD_VIEW_ATTR}="new"] [${DASHBOARD_FIT_ATTR}] { height: auto !important; min-height: 0 !important; flex: none !important; }
html[${DASHBOARD_VIEW_ATTR}="classic"] [${DASHBOARD_HOST_ATTR}] { display: none !important; }
[${DASHBOARD_HOST_ATTR}] { display: block; margin: 4px 0 8px; min-height: 420px; }
[${DASHBOARD_SWITCH_ATTR}] {
  position: fixed; right: 16px; bottom: 16px; z-index: 2147483640; display: none;
  padding: 8px 12px; border-radius: 6px; border: 1px solid #2dd4bf; background: #0f2a27;
  color: #99f6e4; font: 600 13px system-ui, sans-serif; cursor: pointer;
  box-shadow: 0 4px 14px rgba(0,0,0,.5);
}
html[${DASHBOARD_VIEW_ATTR}="classic"] [${DASHBOARD_SWITCH_ATTR}] { display: block; }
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
  return { h1, body, form: body.querySelector<HTMLElement>('form') };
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
}

function unmarkAll(): void {
  for (const attr of [DASHBOARD_HIDE_ATTR, DASHBOARD_FIT_ATTR]) {
    document.querySelectorAll('[' + attr + ']').forEach((el) => el.removeAttribute(attr));
  }
}

export class NewDashboard {
  private serverId: string | null = null;
  private store: UiStore | null = null;
  private live: LiveAdapter | null = null;
  private host: HTMLElement | null = null;
  private switchBtn: HTMLButtonElement | null = null;
  private styleEl: HTMLStyleElement | null = null;
  private unmount: (() => void) | null = null;
  private unsubscribers: (() => void)[] = [];
  private timers: ReturnType<typeof setInterval>[] = [];
  private cblRequested = new Set<string>();
  private lastWsAt = 0;
  private warned = false;
  private bmStore: ReduxLike | null = null;
  private bmUnsub: (() => void) | null = null;
  private bmSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private lastInputs: unknown[] = [];

  constructor(private readonly cbl: () => CblReputationService | null) {}

  get running(): boolean {
    return this.serverId != null;
  }

  start(serverId: string): void {
    if (this.serverId === serverId) return;
    this.stop();
    this.serverId = serverId;

    const id = lookupServerIdentity(serverId);
    const store = new UiStore({ serverLabel: id.label, serverAccent: id.accent });
    this.store = store;
    this.live = createLiveAdapter(store, serverId);

    this.unsubscribers.push(
      onTapEvent((e) => {
        if (e.via === 'ws') {
          this.lastWsAt = Date.now();
          if (store.get().connection !== 'live') store.set({ connection: 'live' });
        }
        this.live?.handle(e);
      }),
      store.subscribe(() => this.enrichCbl()),
    );

    this.ensureStyle();
    this.setView(this.view());
    this.check();
    this.timers.push(
      setInterval(() => this.check(), CHECK_MS),
      setInterval(() => this.live?.tick(), TICK_MS),
    );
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
    if (this.unmount) this.unmount();
    this.unmount = null;
    this.host?.remove();
    this.host = null;
    this.switchBtn?.remove();
    this.switchBtn = null;
    unmarkAll();
    document.documentElement.removeAttribute(DASHBOARD_VIEW_ATTR);
    this.store = null;
    this.live = null;
    this.serverId = null;
    this.cblRequested.clear();
    this.lastWsAt = 0;
  }

  private view(): View {
    return storageGet<string>(VIEW_KEY, 'new') === 'classic' ? 'classic' : 'new';
  }

  private setView(v: View): void {
    storageSet(VIEW_KEY, v);
    document.documentElement.setAttribute(DASHBOARD_VIEW_ATTR, v);
    if (v === 'new') this.fit();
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
    this.ensureSwitch();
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

  private ensureSwitch(): void {
    if (this.switchBtn && this.switchBtn.isConnected) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute(DASHBOARD_SWITCH_ATTR, '');
    b.textContent = 'Back to RCON Buddy view';
    b.addEventListener('click', () => this.setView('new'));
    document.body.appendChild(b);
    this.switchBtn = b;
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

  /** Size our UI to fill the window down to Battlemetrics' command form. */
  private fit(): void {
    const host = this.host;
    if (!host || !host.isConnected) return;
    const top = host.getBoundingClientRect().top;
    const formBlock = findAnchors()?.form?.getBoundingClientRect().height ?? 0;
    const h = Math.max(420, Math.floor(window.innerHeight - top - formBlock - 20));
    if (host.style.height !== h + 'px') host.style.height = h + 'px';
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
        copyTextToClipboard(text, (ok) => toast(ok ? 'Copied ' + label : 'Copy failed'));
      },
      profileUrl: (bmId) => '/rcon/players/' + encodeURIComponent(bmId),
      cblUrl: (steamId64) => cblSearchUrl(steamId64),
      steamUrl: (steamId64) =>
        'https://steamcommunity.com/profiles/' + encodeURIComponent(steamId64),
      openCommands: (p) => {
        window.open('/rcon/players/' + encodeURIComponent(p.bmId), '_blank', 'noopener');
      },
      toggleClassic: () => this.setView('classic'),
      openSettings: () => SettingsPanel.open(),
    };
  }
}
