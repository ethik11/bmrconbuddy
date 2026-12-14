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
  openActions: () => undefined,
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
});
