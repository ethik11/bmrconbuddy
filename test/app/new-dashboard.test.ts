import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NewDashboard, cblStateFromPayload } from '../../src/app/new-dashboard';
import { blankPlayer } from '../../src/data/live';
import type { EvidenceService } from '../../src/evidence/service';
import type { UiPlayer } from '../../src/ui/model';
import { storageSet } from '../../src/platform/storage';
import type { UiStore } from '../../src/ui/store';
import { __resetGmStore } from '../mocks/gm';
import {
  DASHBOARD_CONSOLE_ATTR,
  DASHBOARD_FIT_ATTR,
  DASHBOARD_HIDE_ATTR,
  DASHBOARD_HOST_ATTR,
  DASHBOARD_VIEW_ATTR,
} from '../../src/constants';

// Mirrors the dashboard structure observed in Dec 2026 (classes are not relied on).
function buildLayout(): void {
  document.body.innerHTML = `
    <main id="RCONContainer">
      <div id="RCONServerLayout">
        <nav><ul><li id="server-commands">Server Commands</li></ul></nav>
        <div class="content">
          <h1>Test Server</h1>
          <div class="body">
            <div class="drawer"><form class="drawer-filter"><input type="text" placeholder="Filter" /><button type="button"></button></form><div class="ReactVirtualized__List"><div data-session="1">row</div></div><div class="tab"></div></div>
            <div class="feed-area">
              <div class="feed"><time datetime="2026-12-13T19:00:00Z">7:00</time></div>
              <form class="console"><input type="text" /><button type="submit">Send</button></form>
            </div>
          </div>
        </div>
      </div>
    </main>`;
}

function bmState(active: string[]) {
  return {
    sessions: {
      byServerActive: { '40375266': active },
      sessions: {
        s1: {
          player_id: 'p1',
          name: 'Kettle',
          start: Date.now() - 60_000,
          stop: null,
          firstTime: false,
          identifierIds: [],
          metadata: [],
        },
        s2: {
          player_id: 'p2',
          name: 'Mossy',
          start: Date.now() - 60_000,
          stop: null,
          firstTime: false,
          identifierIds: [],
          metadata: [],
        },
      },
    },
    players: { identifiers: {}, flags: {} },
    servers: { servers: {} },
  };
}

/** Fake the React root container expando that react-dom puts on #root. */
function attachReactRoot(store: unknown): void {
  const root = document.createElement('div');
  root.id = 'root';
  (root as unknown as Record<string, unknown>)['__reactContainer$test'] = {
    memoizedProps: null,
    child: { memoizedProps: { children: null }, child: { memoizedProps: { store } } },
  };
  document.body.appendChild(root);
}

describe('cblStateFromPayload', () => {
  it('maps errors, misses and ratings', () => {
    expect(cblStateFromPayload(new Error('x'), null)).toEqual({ kind: 'error' });
    expect(cblStateFromPayload(null, { kind: 'notFound' })).toEqual({ kind: 'none' });
    expect(
      cblStateFromPayload(null, {
        kind: 'ok',
        reputationPoints: null,
        riskRating: null,
        reputationRank: null,
        displayName: null,
      }),
    ).toEqual({ kind: 'none' });
    const ok = cblStateFromPayload(null, {
      kind: 'ok',
      reputationPoints: 14,
      riskRating: null,
      reputationRank: 3,
      displayName: 'x',
    });
    expect(ok).toMatchObject({ kind: 'ok', reputationPoints: 14, severity: 0.5 });
  });
});

describe('NewDashboard', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let dash: NewDashboard;

  beforeEach(() => {
    buildLayout();
    fetchMock = vi.fn(() => Promise.resolve({ ok: true } as Response));
    vi.stubGlobal('fetch', fetchMock);
    window.fetch = fetchMock as unknown as typeof fetch;
    dash = new NewDashboard(() => null);
  });

  afterEach(() => {
    dash.stop();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('mounts between the title and the body, hiding BM blocks but keeping the form', () => {
    dash.start('40375266');
    const host = document.querySelector('[' + DASHBOARD_HOST_ATTR + ']')!;
    expect(host).not.toBeNull();
    expect(host.previousElementSibling?.tagName).toBe('H1');
    expect(host.nextElementSibling?.classList.contains('body')).toBe(true);
    expect(host.shadowRoot).not.toBeNull();

    const hidden = (sel: string) => document.querySelector(sel)!.hasAttribute(DASHBOARD_HIDE_ATTR);
    expect(hidden('.drawer')).toBe(true);
    expect(hidden('.feed')).toBe(true);
    expect(hidden('.feed-area')).toBe(false);
    // The console stays usable; the drawer's filter form (first in the DOM) is hidden.
    const consoleForm = document.querySelector('form.console')!;
    // It is marked to be pinned beside the feed (CSS applies only in the new view).
    expect(consoleForm.hasAttribute(DASHBOARD_CONSOLE_ATTR)).toBe(true);
    expect(document.querySelectorAll('[' + DASHBOARD_CONSOLE_ATTR + ']')).toHaveLength(1);
    expect(consoleForm.hasAttribute(DASHBOARD_HIDE_ATTR)).toBe(false);
    expect(consoleForm.closest('[' + DASHBOARD_HIDE_ATTR + ']')).toBeNull();
    expect(
      document.querySelector('form.drawer-filter')!.closest('[' + DASHBOARD_HIDE_ATTR + ']'),
    ).not.toBeNull();
    expect(document.querySelector('.body')!.hasAttribute(DASHBOARD_FIT_ATTR)).toBe(true);
    expect(
      document.querySelector('#server-commands')!.closest('[' + DASHBOARD_HIDE_ATTR + ']'),
    ).toBeNull();
    expect(document.documentElement.getAttribute(DASHBOARD_VIEW_ATTR)).toBe('new');
  });

  it("reads the roster from Battlemetrics' store and follows it, with no requests", async () => {
    vi.useFakeTimers();
    try {
      let state = bmState(['s1']);
      const listeners: (() => void)[] = [];
      const store = {
        getState: vi.fn(() => state),
        subscribe: vi.fn((fn: () => void) => {
          listeners.push(fn);
          return () => listeners.splice(listeners.indexOf(fn), 1);
        }),
        dispatch: vi.fn(),
      };
      attachReactRoot(store);

      dash.start('40375266');
      const host = document.querySelector('[' + DASHBOARD_HOST_ATTR + ']')!;
      expect(host.shadowRoot!.textContent).toContain('Kettle');
      expect(host.shadowRoot!.textContent).not.toContain('Mossy');

      state = bmState(['s1', 's2']);
      listeners.forEach((fn) => fn());
      await vi.advanceTimersByTimeAsync(400); // store-sync throttle, then Preact's re-render
      await vi.runOnlyPendingTimersAsync();
      expect(host.shadowRoot!.textContent).toContain('Mossy');

      expect(fetchMock).not.toHaveBeenCalled();
      expect(store.dispatch).not.toHaveBeenCalled();
      dash.stop();
      expect(listeners).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('archives connected players with CBL 3+, VAC or game bans — once each', () => {
    const requests: { steamId64: string; reasons: string[] }[] = [];
    const evidence = {
      archive: vi.fn((r: { steamId64: string; reasons: string[] }) => {
        requests.push(r);
        return true;
      }),
      subscribe: vi.fn(() => () => undefined),
    };
    dash.stop();
    dash = new NewDashboard(() => null, evidence as unknown as EvidenceService);
    dash.start('40375266');
    const store = (dash as unknown as { store: UiStore }).store;
    const p = (id: string, over: Partial<UiPlayer>): UiPlayer => ({
      ...blankPlayer(id, 'P' + id),
      steamId64: '7656119800000000' + id,
      ...over,
    });
    store.set({
      players: [
        p('1', { vacBans: 1 }),
        p('2', {}),
        p('3', { gameBans: 1, leftAt: '2026-12-13T19:00:00Z' }),
        p('4', { cbl: { kind: 'loading' } }),
      ],
    });
    expect(requests.map((r) => r.steamId64)).toEqual(['76561198000000001']);
    // CBL arrives later for player 4: archived then; player 1 isn't sent again.
    store.set({
      players: [
        p('1', { vacBans: 1 }),
        p('4', { cbl: { kind: 'ok', reputationPoints: 3, riskRating: null, severity: 0.4 } }),
      ],
    });
    expect(requests).toEqual([
      expect.objectContaining({ steamId64: '76561198000000001', reasons: ['1 VAC ban'] }),
      expect.objectContaining({ steamId64: '76561198000000004', reasons: ['CBL 3'] }),
    ]);
  });

  it('asks CBL again for a player who dropped off the list and came back', () => {
    const asked: string[] = [];
    const cbl = {
      enqueue: (sid: string, done: (err: unknown, data: unknown) => void) => {
        asked.push(sid);
        done(null, null);
      },
    };
    dash.stop();
    dash = new NewDashboard(() => cbl as never);
    dash.start('40375266');
    const store = (dash as unknown as { store: UiStore }).store;
    const sid = '76561198000000001';
    const joining = { ...blankPlayer('1', 'Back'), steamId64: sid };
    expect(joining.cbl.kind).toBe('loading');

    store.set({ players: [joining] });
    expect(asked).toEqual([sid]);
    expect(store.get().players[0].cbl.kind).not.toBe('loading');
    // Gone for over half an hour (so forgotten), then back: looked up again.
    store.set({ players: [] });
    store.set({ players: [joining] });
    expect(asked).toEqual([sid, sid]);
    expect(store.get().players[0].cbl.kind).not.toBe('loading');
  });

  it('placing the console settles instead of redrawing every frame', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => frames.push(fn));
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    dash.start('40375266');
    // A console 46 screen pixels tall: 44 of the dashboard's own (6% larger) pixels.
    const form = document.querySelector<HTMLElement>('form.console')!;
    form.getBoundingClientRect = () => ({ height: 46, width: 400, left: 0, top: 0 }) as DOMRect;
    const fit = (): void => (dash as unknown as { fit(): void }).fit();
    fit();
    fit();
    fit();
    // However often the layout is checked, at most one frame is waiting…
    expect(frames).toHaveLength(1);
    // …and once the slot has its height, no further frame is asked for.
    for (let i = 0; i < 5 && frames.length; i++) frames.shift()!(0);
    expect(frames).toHaveLength(0);
    expect((dash as unknown as { store: UiStore }).store.get().consoleHeight).toBe(44);
  });

  it('stop() restores the page completely', () => {
    dash.start('40375266');
    dash.stop();
    expect(document.querySelector('[' + DASHBOARD_HOST_ATTR + ']')).toBeNull();
    expect(document.querySelector('[' + DASHBOARD_HIDE_ATTR + ']')).toBeNull();
    expect(document.querySelector('[' + DASHBOARD_FIT_ATTR + ']')).toBeNull();
    expect(document.querySelector('[' + DASHBOARD_CONSOLE_ATTR + ']')).toBeNull();
    expect(document.documentElement.hasAttribute(DASHBOARD_VIEW_ATTR)).toBe(false);
  });

  it('stays out of the way when the layout is not recognised', () => {
    document.body.innerHTML = '<div id="RCONServerLayout"><h1>x</h1><div>no feed</div></div>';
    dash.start('40375266');
    expect(document.querySelector('[' + DASHBOARD_HOST_ATTR + ']')).toBeNull();
    expect(document.querySelector('[' + DASHBOARD_HIDE_ATTR + ']')).toBeNull();
  });

  it('remembers feed filters and list settings across a reload, but not searches', () => {
    dash.start('40375266');
    const store = (dash as unknown as { store: UiStore }).store;
    store.setPrefs({
      feedShown: { ...store.get().prefs.feedShown, chat: false },
      sortBy: 'name',
      playerQuery: 'moss',
    });
    dash.stop();

    dash = new NewDashboard(() => null);
    dash.start('40375266');
    const prefs = (dash as unknown as { store: UiStore }).store.get().prefs;
    expect(prefs.feedShown.chat).toBe(false);
    expect(prefs.sortBy).toBe('name');
    expect(prefs.playerQuery).toBe('');

    // Put the defaults back for the other tests (storage is shared).
    const again = (dash as unknown as { store: UiStore }).store;
    again.setPrefs({ feedShown: { ...prefs.feedShown, chat: true }, sortBy: 'team' });
  });

  it('a fresh install opens in Remastered; later it opens in the view last used', () => {
    __resetGmStore();
    dash.start('40375266');
    const pressed = (): string | undefined =>
      [
        ...document
          .querySelector('[' + DASHBOARD_HOST_ATTR + ']')!
          .shadowRoot!.querySelectorAll<HTMLElement>('.view-switch button'),
      ].find((b) => b.getAttribute('aria-pressed') === 'true')?.className;
    expect(pressed()).toBe('view-switch--new');
    expect(document.documentElement.getAttribute(DASHBOARD_VIEW_ATTR)).toBe('new');
    dash.stop();

    storageSet('dashboardView', 'scoreboard');
    dash.start('40375266');
    expect(pressed()).toBe('view-switch--scoreboard');
    __resetGmStore();
  });

  it('the top-bar switch moves between all three views and stays in place', async () => {
    dash.start('40375266');
    const host = document.querySelector('[' + DASHBOARD_HOST_ATTR + ']') as HTMLElement;
    const root = host.shadowRoot!;
    const pick = (id: string): HTMLButtonElement =>
      root.querySelector('.view-switch--' + id) as HTMLButtonElement;
    const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

    expect(pick('new').getAttribute('aria-pressed')).toBe('true');

    pick('classic').click();
    await flush();
    expect(document.documentElement.getAttribute(DASHBOARD_VIEW_ATTR)).toBe('classic');
    // Our host (with its top bar) stays; Battlemetrics' blocks show again via CSS.
    expect(host.isConnected).toBe(true);
    expect(root.querySelector('.body')).toBeNull();
    expect(root.querySelector('.sb-body')).toBeNull();
    expect(pick('classic').getAttribute('aria-pressed')).toBe('true');

    pick('scoreboard').click();
    await flush();
    // Both of our views hide Battlemetrics' blocks the same way.
    expect(document.documentElement.getAttribute(DASHBOARD_VIEW_ATTR)).toBe('new');
    expect(root.querySelector('.sb-body')).not.toBeNull();
    expect(root.querySelector('.header-search')).not.toBeNull();

    pick('new').click();
    await flush();
    expect(document.documentElement.getAttribute(DASHBOARD_VIEW_ATTR)).toBe('new');
    expect(root.querySelector('.body')).not.toBeNull();
    expect(root.querySelector('.header-search')!.classList.contains('header-search--off')).toBe(
      true,
    );
  });
});
