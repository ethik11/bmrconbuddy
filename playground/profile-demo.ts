import { CssInjector } from '../src/dom/css';
import { buildEvidencePanel } from '../src/profile/evidence-panel';

// Made-up player and archive record.
const style = document.createElement('style');
style.textContent = CssInjector.buildRules().join('\n');
document.head.appendChild(style);

const root = document.getElementById('root')!;
root.appendChild(
  buildEvidencePanel(
    {
      steamId64: '76561198000010019',
      bmId: '555',
      name: 'Paperclip',
      at: new Date().toISOString(),
      reasons: ['CBL 14', '1 VAC ban'],
      status: 'done',
      url: 'https://archive.ph/AbC12',
      source: 'archive.ph',
      capturedAt: new Date().toISOString(),
    },
    (text, btn) => {
      document.querySelector('.ProseMirror')!.textContent = text;
      btn.textContent = 'Inserted — review and click Save';
    },
  ),
);
if (location.hash === '#inserted')
  root.querySelector<HTMLButtonElement>('.bss-toolkit-evidence button')!.click();
