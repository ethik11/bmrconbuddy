import { unsafeWindow } from '$';

/**
 * The page's real `window` (Tampermonkey's `unsafeWindow`). The network tap must
 * wrap Battlemetrics' own fetch/XHR/WebSocket, which live on this object rather
 * than on the userscript sandbox's window.
 */
export function pageWindow(): Window & typeof globalThis {
  return (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
}
