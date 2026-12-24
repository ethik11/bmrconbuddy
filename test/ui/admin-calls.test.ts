import { afterEach, describe, expect, it } from 'vitest';
import { blankPlayer } from '../../src/data/live';
import { adminCallText, withAdminCalls } from '../../src/ui/admin-calls';
import type { UiActions } from '../../src/ui/actions';
import type { UiFeedEvent } from '../../src/ui/model';
import { mountDashboard } from '../../src/ui/mount';
import { UiStore } from '../../src/ui/store';

function chat(id: string, at: string, bmId: string, name: string, text: string): UiFeedEvent {
  return {
    id,
    at,
    category: 'chat',
    text,
    player: { bmId, name },
    target: null,
    channel: 'all',
    joined: null,
  };
}

function admin(id: string, at: string, bmId: string, name: string, text: string): UiFeedEvent {
  return { ...chat(id, at, bmId, name, text), category: 'admin', channel: null };
}

describe('!admin requests', () => {
  it('reads "!admin" (any case, with or without a message) and nothing else', () => {
    const t = (text: string) => adminCallText(chat('1', 'x', 'p', 'P', text));
    expect(t('!admin heli is being trolled')).toBe('heli is being trolled');
    expect(t('  !ADMIN: teamkiller in squad 3')).toBe('teamkiller in squad 3');
    expect(t('!admins')).toBe('');
    expect(t('!administrator')).toBeNull();
    expect(t('need an !admin here')).toBeNull();
    expect(adminCallText(admin('1', 'x', 'p', 'P', '!admin'))).toBeNull();
  });

  it('merges repeats from one player, newest first, and marks calls an admin acted on', () => {
    let calls = withAdminCalls(
      [],
      [
        chat('1', '2026-12-15T20:00:00Z', 'p1', 'Kettle', '!admin tk'),
        chat('2', '2026-12-15T20:01:00Z', 'p2', 'Moss', '!admin'),
        chat('3', '2026-12-15T20:02:00Z', 'p1', 'Kettle', '!admin still being tk-ed'),
      ],
    );
    expect(calls.map((c) => [c.player.name, c.count, c.message])).toEqual([
      ['Kettle', 2, 'still being tk-ed'],
      ['Moss', 1, ''],
    ]);
    const same = withAdminCalls(calls, [chat('4', '2026-12-15T20:03:00Z', 'p3', 'X', 'gg')]);
    expect(same).toBe(calls);

    calls = withAdminCalls(calls, [
      admin('5', '2026-12-15T20:04:00Z', 'p1', 'Kettle', 'Warned Kettle: help is coming'),
    ]);
    expect(calls[0].answer).toBe('Warned Kettle: help is coming');
    expect(calls[1].answer).toBeNull();
  });
});

describe('the !admin menu', () => {
  let unmount: (() => void) | null = null;
  afterEach(() => {
    unmount?.();
    unmount = null;
    document.body.innerHTML = '';
  });

  it('counts waiting requests, lists them with the admins in game, and settles them', async () => {
    const views: string[] = [];
    const actions: UiActions = {
      copy: () => undefined,
      profileUrl: (bmId) => '/rcon/players/' + bmId,
      cblUrl: (id) => 'cbl:' + id,
      steamUrl: (id) => 'steam:' + id,
      banSearchUrl: (id) => 'bansearch:' + id,
      watchManualArchive: () => undefined,
      setView: (v) => views.push(v),
      saveScoreboardFeedWidth: () => undefined,
      saveApiToken: () => Promise.resolve({ ok: true, message: '' }),
      banLists: () => Promise.resolve([]),
      runAdminAction: () => Promise.resolve({ ok: true, message: '' }),
    };
    const recent = (min: number): string => new Date(Date.now() - min * 60_000).toISOString();
    const store = new UiStore({ view: 'classic', callsSeenAt: recent(10) });
    store.upsertPlayers([
      { ...blankPlayer('p1', 'Kettle'), team: 1, squad: 3 },
      { ...blankPlayer('p2', 'Moss'), team: 2 },
      { ...blankPlayer('p9', 'Warden'), isAdmin: true },
    ]);
    document.title = 'Server';
    const host = document.createElement('div');
    document.body.appendChild(host);
    unmount = mountDashboard(host, store, actions);
    const root = host.shadowRoot!;
    const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
    const btn = root.querySelector<HTMLButtonElement>('.calls-btn')!;
    const n = (): string => btn.querySelector('.calls-n')!.textContent!;
    expect(n()).toBe('0');

    store.addFeed([
      chat('1', recent(2), 'p1', 'Kettle', '!admin heli trolling'),
      chat('2', recent(1), 'p2', 'Moss', '!admin'),
    ]);
    await tick();
    expect(n()).toBe('2');
    expect(btn.classList.contains('calls-btn--new')).toBe(true);
    expect(store.get().toastTone).toBe('call');
    expect(document.title).toBe('(2) !admin · Server');

    btn.click();
    await tick();
    expect(btn.classList.contains('calls-btn--new')).toBe(false);
    expect(root.querySelector('.calls-admins')!.textContent).toContain('Warden');
    expect(root.textContent).not.toContain('Reply');
    const kettle = [...root.querySelectorAll('.call')].find((c) =>
      c.textContent!.includes('Kettle'),
    )!;
    expect(kettle.querySelector('.call-msg')!.textContent).toBe('heli trolling');
    expect(kettle.querySelector('.call-where')!.textContent).toContain('Team 1 · Squad 3');

    // Dismiss: off the count, still listed as dismissed (with Undo).
    kettle.querySelector<HTMLButtonElement>('.call-dismiss')!.click();
    await tick();
    expect(n()).toBe('1');
    expect(root.querySelector('.call--done .call-why')!.textContent).toBe('Dismissed');

    // Settles by itself when an admin acts on the player.
    store.addFeed([admin('3', recent(0), 'p2', 'Moss', 'Moss was warned (stop) by Warden')]);
    await tick();
    expect(n()).toBe('0');
    expect(document.title).toBe('Server');
    expect(root.textContent).toContain('Handled: Moss was warned (stop) by Warden');

    // Show: leaves Classic and opens their details.
    root.querySelector<HTMLButtonElement>('.calls-admin')!.click();
    await tick();
    expect(views).toEqual(['new']);
    expect(store.get().focusedPlayer).toBe('p9');
  });

  it('with alerts off, only counts: no popup, pulse or tab title', async () => {
    const actions = {
      copy: () => undefined,
      profileUrl: (bmId: string) => '/rcon/players/' + bmId,
      cblUrl: (id: string) => 'cbl:' + id,
      steamUrl: (id: string) => 'steam:' + id,
      banSearchUrl: (id: string) => 'bansearch:' + id,
      watchManualArchive: () => undefined,
      setView: () => undefined,
      saveScoreboardFeedWidth: () => undefined,
      saveApiToken: () => Promise.resolve({ ok: true, message: '' }),
      banLists: () => Promise.resolve([]),
      runAdminAction: () => Promise.resolve({ ok: true, message: '' }),
    } satisfies UiActions;
    const recent = (min: number): string => new Date(Date.now() - min * 60_000).toISOString();
    const store = new UiStore({ view: 'classic', callsSeenAt: recent(10) });
    store.setPrefs({ quietCalls: true });
    store.upsertPlayers([{ ...blankPlayer('p1', 'Kettle'), team: 1 }]);
    document.title = 'Server';
    const host = document.createElement('div');
    document.body.appendChild(host);
    unmount = mountDashboard(host, store, actions);
    const root = host.shadowRoot!;
    store.addFeed([chat('1', recent(1), 'p1', 'Kettle', '!admin help')]);
    await new Promise((r) => setTimeout(r, 0));
    const btn = root.querySelector<HTMLButtonElement>('.calls-btn')!;
    expect(btn.querySelector('.calls-n')!.textContent).toBe('1');
    expect(btn.classList.contains('calls-btn--new')).toBe(false);
    expect(btn.classList.contains('calls-btn--waiting')).toBe(false);
    expect(store.get().toastTone).not.toBe('call');
    expect(document.title).toBe('Server');
  });
});
