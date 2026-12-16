import { PROFILE_OVERVIEW_ACTIONS_ATTR, PROFILE_PATH_ATTR } from '../constants';
import { EvidenceService, evidenceForBmId } from '../evidence/service';
import { httpGet } from '../platform/http';
import { copyTextToClipboard } from '../platform/clipboard';
import { EVIDENCE_PANEL_ATTR, buildEvidencePanel, evidencePanelKey } from './evidence-panel';
import { extractProfilePlayerCopyInfo, formatCopyPlayerInfoBlock } from './copy-info';
import { findProfileCopyAnchorH1, isProfileOverviewTab } from './identifiers';
import {
  NOTE_TEMPLATE_REASONS,
  buildNoteTemplateText,
  appendToProfileNoteEditor,
  fillProfileNoteEditor,
} from './note-templates';

/**
 * Mounted under h1 on the Overview tab only: a "Copy Player Info" button plus a
 * Warn/Kick "Note Menu" that fills the ProseMirror editor. The document-level
 * outside-click listener is bound exactly once for the page's lifetime (and, as
 * in the original, never unbound).
 */
function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Watches for a capture the admin makes on archive.ph from this page. */
let archiver: EvidenceService | null = null;
function manualArchiver(): EvidenceService {
  return (archiver ??= new EvidenceService({ get: httpGet }));
}

export const PlayerProfileOverviewUi = {
  outsideClickBound: false,

  removeAll(): void {
    const nodes = document.querySelectorAll('[' + PROFILE_OVERVIEW_ACTIONS_ATTR + ']');
    for (let i = 0; i < nodes.length; i++) nodes[i].remove();
  },

  removeStaleInjections(): void {
    const nodes = document.querySelectorAll('[' + PROFILE_OVERVIEW_ACTIONS_ATTR + ']');
    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i].getAttribute(PROFILE_PATH_ATTR);
      if (p && p !== location.pathname) nodes[i].remove();
    }
  },

  buildNoteMenu(root: HTMLElement): void {
    const wrap = document.createElement('div');
    wrap.className = 'bss-toolkit-note-menu';

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'bss-toolkit-btn bss-toolkit-btn--block';
    toggle.textContent = 'Note Menu';

    const menu = document.createElement('div');
    menu.className = 'bss-toolkit-note-dropdown';

    const submenu = document.createElement('div');
    submenu.className = 'bss-toolkit-note-dropdown bss-toolkit-note-submenu';

    function closeAll(): void {
      menu.classList.remove('is-open');
      submenu.classList.remove('is-open');
    }

    (['Warn', 'Kick'] as const).forEach((action) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.textContent = action;
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        submenu.innerHTML = '';
        NOTE_TEMPLATE_REASONS.forEach((reason) => {
          const reasonBtn = document.createElement('button');
          reasonBtn.type = 'button';
          reasonBtn.textContent = reason;
          reasonBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            fillProfileNoteEditor(buildNoteTemplateText(action, reason));
            closeAll();
          });
          submenu.appendChild(reasonBtn);
        });
        submenu.classList.add('is-open');
        menu.classList.remove('is-open');
      });
      menu.appendChild(item);
    });

    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = menu.classList.contains('is-open');
      closeAll();
      if (!open) menu.classList.add('is-open');
    });

    if (!PlayerProfileOverviewUi.outsideClickBound) {
      PlayerProfileOverviewUi.outsideClickBound = true;
      document.addEventListener('click', () => {
        const opens = document.querySelectorAll(
          '.bss-toolkit-note-dropdown.is-open, .bss-toolkit-note-submenu.is-open',
        );
        for (let i = 0; i < opens.length; i++) opens[i].classList.remove('is-open');
      });
    }

    wrap.appendChild(toggle);
    wrap.appendChild(menu);
    wrap.appendChild(submenu);
    root.appendChild(wrap);
  },

  onCopyClick(btn: HTMLButtonElement): void {
    const info = extractProfilePlayerCopyInfo();
    const text = formatCopyPlayerInfoBlock(info);
    const label = btn.getAttribute('data-label-default') || 'Copy Player Info';
    copyTextToClipboard(text, (ok) => {
      if (!ok) {
        btn.textContent = "Couldn't copy";
        setTimeout(() => {
          btn.textContent = label;
        }, 1600);
        return;
      }
      btn.textContent = 'Copied';
      btn.classList.add('bss-toolkit-btn--copied');
      setTimeout(() => {
        btn.textContent = label;
        btn.classList.remove('bss-toolkit-btn--copied');
      }, 1400);
    });
  },

  /**
   * When this player's Steam profile was archived (banned, or flagged for CBL /
   * VAC / game bans), show the archive under the buttons. "Insert into note"
   * only fills the note editor; the admin reviews and saves it. Re-renders as
   * the capture moves from queued to done.
   */
  ensureEvidencePanel(root: HTMLElement): void {
    const m = /\/rcon\/players\/(\d+)/.exec(location.pathname);
    const entry = m ? evidenceForBmId(m[1]) : null;
    const current = root.querySelector('[' + EVIDENCE_PANEL_ATTR + ']');
    if (!entry) {
      current?.remove();
      return;
    }
    if (current && current.getAttribute(EVIDENCE_PANEL_ATTR) === evidencePanelKey(entry)) return;
    const steamId64 = entry.steamId64;
    const panel = buildEvidencePanel(
      entry,
      (text, btn) => {
        if (appendToProfileNoteEditor(escapeHtml(text))) {
          btn.textContent = 'Inserted — review and click Save';
        } else {
          copyTextToClipboard(text);
          btn.textContent = 'No note box open — copied instead';
        }
        setTimeout(() => {
          btn.textContent = 'Insert into note';
        }, 2500);
      },
      () => manualArchiver().watchManual(steamId64),
    );
    if (current) current.replaceWith(panel);
    else root.appendChild(panel);
  },

  run(): void {
    if (!/\/rcon\/players\/\d+/.test(location.pathname)) return;

    this.removeStaleInjections();

    if (!isProfileOverviewTab()) {
      this.removeAll();
      return;
    }

    const h1 = findProfileCopyAnchorH1();
    if (!h1) {
      this.removeAll();
      return;
    }

    const existing = document.querySelector('[' + PROFILE_OVERVIEW_ACTIONS_ATTR + ']');
    if (
      existing &&
      existing.getAttribute(PROFILE_PATH_ATTR) === location.pathname &&
      existing.previousElementSibling === h1
    ) {
      // The archive may finish while this page is open (e.g. the action popup).
      this.ensureEvidencePanel(existing as HTMLElement);
      return;
    }

    if (existing) existing.remove();

    const root = document.createElement('div');
    root.className = 'bss-toolkit-profile-actions';
    root.setAttribute(PROFILE_OVERVIEW_ACTIONS_ATTR, '1');
    root.setAttribute(PROFILE_PATH_ATTR, location.pathname);

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'bss-toolkit-btn bss-toolkit-btn--block bss-toolkit-btn--primary';
    copyBtn.textContent = 'Copy Player Info';
    copyBtn.setAttribute('data-label-default', 'Copy Player Info');
    copyBtn.addEventListener('click', () => {
      PlayerProfileOverviewUi.onCopyClick(copyBtn);
    });
    root.appendChild(copyBtn);

    this.buildNoteMenu(root);
    this.ensureEvidencePanel(root);
    h1.insertAdjacentElement('afterend', root);
  },
};
