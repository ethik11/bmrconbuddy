/**
 * "(2) !admin · " in front of the browser tab's title while players are asking
 * for an admin, so it's seen from another tab. BattleMetrics sets its own title
 * as pages change, so the prefix is put back whenever the title is rewritten.
 */
const PREFIX = /^\(\d+\) !admin · /;

let count = 0;
let watcher: MutationObserver | null = null;

function apply(): void {
  const base = document.title.replace(PREFIX, '');
  const next = count > 0 ? '(' + count + ') !admin · ' + base : base;
  if (document.title !== next) document.title = next;
}

export function setTabBadge(n: number): void {
  count = n;
  apply();
  if (n > 0 && !watcher && document.head) {
    watcher = new MutationObserver(apply);
    watcher.observe(document.head, { subtree: true, childList: true, characterData: true });
  } else if (n === 0 && watcher) {
    watcher.disconnect();
    watcher = null;
  }
}
