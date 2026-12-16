import { afterEach, describe, expect, it, vi } from 'vitest';
import { blankPlayer } from '../../src/data/live';
import type { UiActions } from '../../src/ui/actions';
import type { UiFeedEvent } from '../../src/ui/model';
import { mountDashboard } from '../../src/ui/mount';
import { UiStore } from '../../src/ui/store';

const actions: UiActions = {
  copy: () => undefined,
  profileUrl: (bmId) => '/rcon/players/' + bmId,
  cblUrl: (id) => 'cbl:' + id,
  steamUrl: (id) => 'steam:' + id,
  banSearchUrl: (id) => 'bansearch:' + id,
  watchManualArchive: () => undefined,
  setView: () => undefined,
  saveScoreboardFeedWidth: () => undefined,
  saveApiToken: () => Promise.resolve({ ok: true, message: '' }),
  banLists: () => Promise.resolve([]),
  runAdminAction: () => Promise.resolve({ ok: true, message: '' }),
};

function chat(id: string, bmId: string, name: string): UiFeedEvent {
  return {
    id,
    at: '2026-12-13T20:00:00Z',
    category: 'chat',
    text: 'hi',
    player: { bmId, name },
    target: null,
    channel: 'all',
    joined: null,
  };
}

describe('feed player names', () => {
  let unmount: (() => void) | null = null;
  afterEach(() => {
    unmount?.();
    unmount = null;
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('jump to connected players and open the profile of players who left', () => {
    const store = new UiStore();
    store.upsertPlayers([
      blankPlayer('p1', 'Here'),
      { ...blankPlayer('p2', 'Gone'), leftAt: '2026-12-13T20:01:00Z' },
    ]);
    store.addFeed([chat('1', 'p1', 'Here'), chat('2', 'p2', 'Gone')]);
    const host = document.createElement('div');
    document.body.appendChild(host);
    unmount = mountDashboard(host, store, actions);
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);

    const names = [...host.shadowRoot!.querySelectorAll<HTMLElement>('.ev .who')];
    names.find((n) => n.textContent === 'Here')!.click();
    expect(store.get().focusedPlayer).toBe('p1');
    expect(open).not.toHaveBeenCalled();

    names.find((n) => n.textContent === 'Gone')!.click();
    expect(open).toHaveBeenCalledWith('/rcon/players/p2', '_blank', 'noopener');
  });

  it("a jump opens the player's details and scrolls there; a later jump scrolls again", async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    const store = new UiStore();
    store.upsertPlayers([blankPlayer('p1', 'Here'), blankPlayer('p2', 'Other')]);
    store.addFeed([chat('1', 'p1', 'Here')]);
    const host = document.createElement('div');
    document.body.appendChild(host);
    unmount = mountDashboard(host, store, actions);
    const root = host.shadowRoot!;
    const name = root.querySelector<HTMLElement>('.ev .who')!;
    const row = (): HTMLElement =>
      [...root.querySelectorAll<HTMLElement>('.player')].find((r) =>
        r.textContent!.includes('Here'),
      )!;
    expect(row().getAttribute('aria-expanded')).toBe('false');

    name.click();
    await new Promise((r) => setTimeout(r, 80));
    expect(row().getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelectorAll('.p-detail')).toHaveLength(1);
    expect(scrolled).toHaveBeenCalledTimes(1);

    // The jump is over a moment later (nothing stays highlighted)…
    await new Promise((r) => setTimeout(r, 1100));
    expect(store.get().focusedPlayer).toBeNull();
    expect(row().getAttribute('aria-expanded')).toBe('true');
    // …so clicking the name again jumps again.
    name.click();
    await new Promise((r) => setTimeout(r, 80));
    expect(scrolled).toHaveBeenCalledTimes(2);
  });

  it('a jump clears only the search, view or team filter that hides the player', () => {
    const store = new UiStore();
    const here = { ...blankPlayer('p1', 'Here'), team: 1 as const, squad: 2 };
    store.upsertPlayers([here]);

    // Nothing hides them: preferences are left alone.
    store.setPrefs({ playerQuery: 'her', teamFilter: 1, sortBy: 'squad' });
    const before = store.get().prefs;
    store.focusPlayer(here);
    expect(store.get().prefs).toBe(before);
    expect(store.get().focusedPlayer).toBe('p1');

    // A search that doesn't match, the Admins view and the other team's filter.
    store.setPrefs({ playerQuery: 'zzz', playerView: 'admins', teamFilter: 2, squadFilter: 1 });
    store.focusPlayer(here);
    expect(store.get().prefs).toMatchObject({
      playerQuery: '',
      playerView: 'all',
      teamFilter: 0,
      squadFilter: null,
      sortBy: 'squad',
    });

    // The Scoreboard only has the search; the Remastered list's filters stay.
    store.set({ view: 'scoreboard' });
    store.setPrefs({ playerQuery: 'zzz', playerView: 'admins', teamFilter: 2 });
    store.focusPlayer(here);
    expect(store.get().prefs).toMatchObject({
      playerQuery: '',
      playerView: 'admins',
      teamFilter: 2,
    });
  });

  it('Enter on a button inside a player row presses that button, not the row', async () => {
    const copy = vi.fn();
    const store = new UiStore();
    store.upsertPlayers([{ ...blankPlayer('p1', 'Here'), steamId64: '76561190000000001' }]);
    const host = document.createElement('div');
    document.body.appendChild(host);
    unmount = mountDashboard(host, store, { ...actions, copy });
    const row = host.shadowRoot!.querySelector<HTMLElement>('.player')!;
    const button = row.querySelector<HTMLButtonElement>('.p-actions button')!;

    const key = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    button.dispatchEvent(key);
    await new Promise((r) => setTimeout(r, 20));
    expect(key.defaultPrevented).toBe(false);
    expect(row.getAttribute('aria-expanded')).toBe('false');

    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await new Promise((r) => setTimeout(r, 20));
    expect(row.getAttribute('aria-expanded')).toBe('true');
  });
});
