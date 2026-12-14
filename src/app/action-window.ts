import {
  ACTION_WINDOW_ATTR,
  DASHBOARD_HIDE_ATTR,
  DEBUG_REPORT_ATTR,
  SETTINGS_GEAR_ATTR,
  SETTINGS_PANEL_ATTR,
} from '../constants';

/**
 * Warn / kick / ban window. Battlemetrics refuses to be shown inside another
 * page (the browser reports "refused to connect"), so the player page opens in a
 * compact popup window instead. When the userscript runs in that popup it
 * restyles the page to match the RCON Buddy UI. Only looks change: Battlemetrics'
 * own buttons, dialogs and confirmations are untouched, and everything the admin
 * does there is sent by Battlemetrics.
 */

/** `window.name` of the popup; it survives Battlemetrics' in-app navigation. */
const WINDOW_NAME = 'bss-actions';
const STYLE_ID = 'bss-action-window-style';
const WIDTH = 1100;
const HEIGHT = 860;
const REMARK_MS = 400;

const CSS = `
html[${ACTION_WINDOW_ATTR}], html[${ACTION_WINDOW_ATTR}] body {
  background: #121519 !important;
  font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif !important;
}
html[${ACTION_WINDOW_ATTR}] body { padding: 0 !important; margin: 0 !important; }
html[${ACTION_WINDOW_ATTR}] [${DASHBOARD_HIDE_ATTR}] { display: none !important; }
html[${ACTION_WINDOW_ATTR}] body::before {
  content: 'RCON Buddy · Warn / kick / ban — actions are confirmed and sent by Battlemetrics';
  display: block;
  padding: 8px 14px;
  background: #181c22;
  border-bottom: 1px solid #2a313c;
  border-left: 4px solid #2dd4bf;
  color: #aab4c3;
  font: 600 12px system-ui, sans-serif;
}
html[${ACTION_WINDOW_ATTR}] .bss-action-content {
  margin: 0 !important; padding: 12px 16px !important; max-width: none !important; width: 100% !important;
}
html[${ACTION_WINDOW_ATTR}] [${SETTINGS_GEAR_ATTR}],
html[${ACTION_WINDOW_ATTR}] [${SETTINGS_PANEL_ATTR}],
html[${ACTION_WINDOW_ATTR}] [${DEBUG_REPORT_ATTR}] { display: none !important; }
`;

/** Open (or re-use and focus) the popup on a player's Battlemetrics page. */
export function openActionWindow(url: string): void {
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - WIDTH) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - HEIGHT) / 2));
  const features = `popup,width=${WIDTH},height=${HEIGHT},left=${left},top=${top}`;
  const w = window.open(url, WINDOW_NAME, features);
  if (w) w.focus();
  else window.open(url, '_blank', 'noopener'); // popup blocked: fall back to a tab
}

export function isActionWindow(win: Window = window): boolean {
  return win.name === WINDOW_NAME;
}

/** The player-page content: everything outside it (site nav, footer) is hidden. */
function findContent(doc: Document): HTMLElement | null {
  return (
    doc.getElementById('RCONPlayerPage') ||
    doc.getElementById('RCONContainer') ||
    doc.querySelector<HTMLElement>('main')
  );
}

/** Hide every sibling along the path from <body> down to the player content. */
function hideChromeAround(doc: Document): void {
  const content = findContent(doc);
  if (!content || !doc.body || !doc.body.contains(content)) return;
  content.classList.add('bss-action-content');
  let el: HTMLElement = content;
  while (el !== doc.body && el.parentElement) {
    for (const sib of Array.from(el.parentElement.children) as HTMLElement[]) {
      if (sib === el || sib.tagName === 'SCRIPT' || sib.tagName === 'STYLE') continue;
      // Keep Battlemetrics' dialogs and menus (rendered at the body level) usable.
      // A container hidden while it was empty is shown again once a dialog is in it.
      if (
        sib.getAttribute('role') === 'dialog' ||
        sib.querySelector('[role="dialog"]') ||
        /modal|popover|tooltip|dropdown|portal|menu/i.test(String(sib.className || ''))
      ) {
        sib.removeAttribute(DASHBOARD_HIDE_ATTR);
        continue;
      }
      sib.setAttribute(DASHBOARD_HIDE_ATTR, '');
    }
    el = el.parentElement;
  }
}

let installed = false;

/** Restyle the popup's page, and keep it restyled as Battlemetrics re-renders. */
export function decorateActionWindow(doc: Document = document): void {
  if (installed) return;
  installed = true;
  doc.documentElement.setAttribute(ACTION_WINDOW_ATTR, '');
  if (!doc.getElementById(STYLE_ID)) {
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(style);
  }
  hideChromeAround(doc);
  let pending: ReturnType<typeof setTimeout> | null = null;
  new MutationObserver(() => {
    if (pending) return;
    pending = setTimeout(() => {
      pending = null;
      hideChromeAround(doc);
    }, REMARK_MS);
  }).observe(doc.documentElement, { childList: true, subtree: true });
}
