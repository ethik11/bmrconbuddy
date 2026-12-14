import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PlayerProfileOverviewUi } from '../../src/profile/overview-ui';
import { storageSet } from '../../src/platform/storage';
import { __resetGmStore } from '../mocks/gm';

const SID = '76561198000000042';
const URL_ =
  'https://web.archive.org/web/20261213200010/https://steamcommunity.com/profiles/' + SID;
const entry = (status: string, extra: Record<string, unknown> = {}) => ({
  banEvidence: {
    [SID]: {
      steamId64: SID,
      bmId: '555',
      name: 'Cheater',
      at: new Date().toISOString(),
      reasons: ['CBL 4.5', '1 VAC ban'],
      status,
      ...extra,
    },
  },
});

describe('archive panel on the player page', () => {
  beforeEach(() => {
    __resetGmStore();
    history.pushState({}, '', '/rcon/players/555');
    document.body.innerHTML =
      '<div class="tiptap ProseMirror" contenteditable="true"></div><div id="root"></div>';
  });
  afterEach(() => history.pushState({}, '', '/'));

  it('appears only for an archived player, updates as the capture finishes, and fills the note', () => {
    const root = document.getElementById('root')!;
    const panel = () => root.querySelector<HTMLElement>('[data-bss-evidence]');
    PlayerProfileOverviewUi.ensureEvidencePanel(root);
    expect(panel()).toBeNull();

    storageSet('banEvidence', entry('queued').banEvidence);
    PlayerProfileOverviewUi.ensureEvidencePanel(root);
    expect(panel()?.textContent).toContain('Queued');
    expect(panel()?.textContent).toContain('CBL 4.5 · 1 VAC ban');

    storageSet(
      'banEvidence',
      entry('done', { url: URL_, capturedAt: '2026-12-13T20:00:10.000Z' }).banEvidence,
    );
    PlayerProfileOverviewUi.ensureEvidencePanel(root);
    PlayerProfileOverviewUi.ensureEvidencePanel(root);
    expect(root.querySelectorAll('[data-bss-evidence]')).toHaveLength(1);
    expect(panel()?.querySelector('a')?.getAttribute('href')).toBe(URL_);

    panel()!.querySelector('button')!.click();
    const editor = document.querySelector('.ProseMirror')!;
    expect(editor.textContent).toContain(URL_);
    expect(editor.textContent).toContain('Steam profile archived (CBL 4.5, 1 VAC ban)');
  });

  it('is not shown on another player page', () => {
    history.pushState({}, '', '/rcon/players/999');
    storageSet('banEvidence', entry('done', { url: URL_ }).banEvidence);
    const root = document.getElementById('root')!;
    PlayerProfileOverviewUi.ensureEvidencePanel(root);
    expect(root.querySelector('[data-bss-evidence]')).toBeNull();
  });
});
