import { evidenceNoteText, type EvidenceEntry } from '../evidence/model';
import { archivePhSubmitUrl } from '../evidence/archive-ph';
import { steamProfileUrl } from '../evidence/wayback';

/**
 * "Steam profile archive" box on the Battlemetrics player page (Overview tab,
 * under Copy Player Info / Note Menu). Pure DOM: the caller supplies the entry
 * and what "Insert into note" does, so the playground can render it too.
 */

export const EVIDENCE_PANEL_ATTR = 'data-bss-evidence';

const timeFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Changes whenever the panel should re-render. */
export function evidencePanelKey(e: EvidenceEntry): string {
  return [e.status, e.url ?? '', e.reasons.join(','), e.error ?? ''].join('|');
}

export function buildEvidencePanel(
  e: EvidenceEntry,
  onInsert: (text: string, button: HTMLButtonElement) => void,
  onManualArchive: () => void = () => undefined,
): HTMLElement {
  const box = document.createElement('div');
  box.className = 'bss-toolkit-evidence bss-toolkit-evidence--' + e.status;
  box.setAttribute(EVIDENCE_PANEL_ATTR, evidencePanelKey(e));

  const head = document.createElement('div');
  head.className = 'bss-toolkit-evidence-head';
  head.textContent = 'Steam profile archive';
  box.appendChild(head);

  if (e.reasons.length) {
    const why = document.createElement('div');
    why.className = 'bss-toolkit-evidence-why';
    why.textContent = e.reasons.join(' · ');
    box.appendChild(why);
  }

  const link = (href: string, text: string): HTMLAnchorElement => {
    const a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = text;
    return a;
  };
  const line = (text: string, cls = ''): HTMLDivElement => {
    const d = document.createElement('div');
    d.className = 'bss-toolkit-evidence-line ' + cls;
    d.textContent = text;
    return d;
  };

  if (e.status === 'done' && e.url) {
    const a = link(e.url, (e.source === 'archive.ph' ? 'archive.ph' : 'Wayback') + ' snapshot');
    a.className = 'bss-toolkit-evidence-link';
    box.appendChild(a);
    if (e.capturedAt) box.appendChild(line('Captured ' + timeFmt.format(new Date(e.capturedAt))));
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bss-toolkit-btn bss-toolkit-btn--block bss-toolkit-btn--primary';
    btn.textContent = 'Insert into note';
    btn.title = 'Adds the link to the note box (keeping what you typed); review it and click Save';
    btn.addEventListener('click', () => onInsert(evidenceNoteText(e), btn));
    box.appendChild(btn);
  } else if (e.status === 'failed') {
    box.appendChild(line('Archive failed' + (e.error ? ': ' + e.error : ''), 'is-bad'));
    const a = link(archivePhSubmitUrl(steamProfileUrl(e.steamId64)), 'Archive on archive.ph');
    a.className = 'bss-toolkit-btn bss-toolkit-btn--block bss-toolkit-btn--primary';
    a.title =
      'Opens archive.ph with their profile filled in. Finish it there (it may ask for a captcha); the link is picked up automatically.';
    a.addEventListener('click', () => onManualArchive());
    box.appendChild(a);
  } else {
    box.appendChild(
      line(
        e.status === 'queued'
          ? 'Queued — archiving shortly (keep the RCON dashboard open)'
          : 'Archiving…',
      ),
    );
  }
  return box;
}

export function evidencePanelCssRules(): string[] {
  return [
    '.bss-toolkit-evidence {',
    '  display: flex;',
    '  flex-direction: column;',
    '  gap: 6px;',
    '  padding: 10px 12px;',
    '  border: 1px solid #2a3340;',
    '  border-left: 3px solid #60a5fa;',
    '  border-radius: 6px;',
    '  background: #0e131a;',
    '  color: #c9d2de;',
    '  font-size: 12.5px;',
    '}',
    '.bss-toolkit-evidence--failed { border-left-color: #f59e0b; }',
    '.bss-toolkit-evidence--queued, .bss-toolkit-evidence--archiving { border-left-color: #64748b; }',
    '.bss-toolkit-evidence-head {',
    '  font-weight: 700;',
    '  font-size: 11px;',
    '  letter-spacing: .5px;',
    '  text-transform: uppercase;',
    '  color: #93c5fd;',
    '}',
    '.bss-toolkit-evidence-why { color: #fca5a5; font-weight: 600; }',
    '.bss-toolkit-evidence-line { color: #8b97a8; }',
    '.bss-toolkit-evidence-line.is-bad { color: #fbbf24; }',
    '.bss-toolkit-evidence-link { color: #93c5fd !important; text-decoration: underline; font-weight: 600; }',
  ];
}
