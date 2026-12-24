import { describe, expect, it, vi } from 'vitest';
import { prefsToSave, restorePrefs, UiStore } from '../../src/ui/store';

describe('saved preferences', () => {
  it('round-trips the kept settings and leaves searches and the squad filter out', () => {
    const store = new UiStore();
    store.setPrefs({
      playerView: 'attention',
      sortBy: 'squad',
      teamFilter: 2,
      squadFilter: 4,
      playerQuery: 'moss',
      feedQuery: 'tk',
      dimTrigger: false,
      feedShown: { ...store.get().prefs.feedShown, chat: false, system: true },
      chatChannels: { all: false, team: true, squad: true, admin: true },
      noFlash: true,
      colorBlind: 'tritanopia',
    });
    const saved = JSON.parse(JSON.stringify(prefsToSave(store.get().prefs)));
    expect(saved).not.toHaveProperty('playerQuery');
    expect(saved).not.toHaveProperty('squadFilter');

    const back = restorePrefs(saved);
    expect(back.playerView).toBe('attention');
    expect(back.sortBy).toBe('squad');
    expect(back.teamFilter).toBe(2);
    expect(back.dimTrigger).toBe(false);
    expect(back.feedShown.chat).toBe(false);
    expect(back.feedShown.system).toBe(true);
    expect(back.chatChannels.all).toBe(false);
    expect(back.noFlash).toBe(true);
    expect(back.colorBlind).toBe('tritanopia');
    expect(back.playerQuery).toBe('');
    expect(back.squadFilter).toBeNull();
  });

  it('falls back to defaults for missing, unknown or damaged values', () => {
    const defaults = new UiStore().get().prefs;
    expect(restorePrefs(null)).toEqual(defaults);
    expect(restorePrefs('junk')).toEqual(defaults);
    const back = restorePrefs({
      playerView: 'everyone',
      sortBy: 42,
      teamFilter: 3,
      feedShown: { chat: 'no', squad: false, bogus: true },
      chatChannels: null,
      noFlash: 'yes',
      colorBlind: 1,
    });
    expect(back.noFlash).toBe(false);
    expect(back.colorBlind).toBe('off');
    expect(back.playerView).toBe('all');
    expect(back.sortBy).toBe('team');
    expect(back.teamFilter).toBe(0);
    expect(back.feedShown.chat).toBe(true);
    expect(back.feedShown.squad).toBe(false);
    expect(back.feedShown).not.toHaveProperty('bogus');
    expect(back.chatChannels).toEqual(defaults.chatChannels);
  });
});

describe('toasts', () => {
  it('a failed Mod Tools action stays up longer than a note, in its own colour', () => {
    vi.useFakeTimers();
    try {
      const store = new UiStore();
      store.showToast('Copied');
      expect(store.get()).toMatchObject({ toast: 'Copied', toastTone: 'info' });
      vi.advanceTimersByTime(1_700);
      expect(store.get().toast).toBeNull();
      store.showToast("Couldn't kick Alder: not allowed", 'err');
      vi.advanceTimersByTime(5_000);
      expect(store.get()).toMatchObject({ toastTone: 'err' });
      expect(store.get().toast).not.toBeNull();
      vi.advanceTimersByTime(2_100);
      expect(store.get().toast).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
