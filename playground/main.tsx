import { classifyActivityPage } from '../src/data/activity';
import type { UiActions } from '../src/ui/actions';
import { stampFeedEvent } from '../src/ui/model';
import { mountDashboard } from '../src/ui/mount';
import { UI_ZOOM } from '../src/ui/styles';
import { UiStore } from '../src/ui/store';
import { sampleActivity, samplePlayers, sampleSquadCreations } from './fixtures';

/**
 * Local design playground: renders the replacement dashboard with made-up data and
 * a fake live feed. Nothing here talks to Battlemetrics. Run with `pnpm playground`.
 */

const players = samplePlayers();
const store = new UiStore({
  serverName: 'Sample server',
  serverLabel: 'NL #1',
  serverAccent: '#2dd4bf',
  playerCount: players.length,
  maxPlayers: 98,
  map: 'Narva RAAS v1',
  queue: 3,
  // Open with #scoreboard (or #classic) to start in that view.
  view:
    location.hash === '#scoreboard'
      ? 'scoreboard'
      : location.hash === '#classic'
        ? 'classic'
        : 'new',
  players,
});

// Backfill ~10 minutes of history, then keep it ticking.
const start = Date.now() - 10 * 60_000;
const backlog = [];
backlog.push(...sampleSquadCreations(players, new Date(start)));
for (let t = 0; t < 120; t++) backlog.push(...sampleActivity(players, new Date(start + t * 5_000)));
store.addFeed(classifyActivityPage(backlog).map((e) => stampFeedEvent(e, players)));
setTimeout(() => store.set({ connection: 'live' }), 600);
setInterval(
  () =>
    store.addFeed(
      classifyActivityPage(sampleActivity(players, new Date())).map((e) =>
        stampFeedEvent(e, players),
      ),
    ),
  2_500,
);

const actions: UiActions = {
  copy(text, label) {
    void navigator.clipboard?.writeText(text).catch(() => undefined);
    store.showToast('Copied ' + label + ': ' + text);
  },
  profileUrl: (bmId) => '#profile-' + bmId,
  cblUrl: (id) => 'https://communitybanlist.com/search/' + id,
  steamUrl: (id) => 'https://steamcommunity.com/profiles/' + id,
  banSearchUrl: (id) => 'https://bansearch.com/?steamid=' + id,
  watchManualArchive: (id) => store.showToast('Watching for an archive.ph snapshot of ' + id),
  setView(view) {
    store.set({ view });
    document.getElementById('host')!.classList.toggle('bar-only', view === 'classic');
  },
  saveScoreboardFeedWidth(px) {
    store.set({ scoreboardFeedWidth: px });
  },
  openActions(bmId) {
    // Stand-in for Battlemetrics' player page in the warn / kick / ban popup.
    window.open('/player-frame.html#' + bmId, 'bss-actions', 'popup,width=900,height=600');
  },
};

mountDashboard(document.getElementById('host')!, store, actions);

// Size preview: ?scale=1.1 draws the whole dashboard 10% larger.
const scale = Number(new URLSearchParams(location.search).get('scale'));
if (scale > 0) {
  const host = document.getElementById('host')!;
  host.style.zoom = String(scale);
  host.style.height = 'calc((100vh - 140px) / ' + scale + ')';
}

// Stand-in for Battlemetrics' console form, pinned over the feed's console slot
// the same way the userscript pins the real one.
store.set({ consoleHeight: Math.ceil(46 / UI_ZOOM) });
const fakeConsole = document.createElement('form');
fakeConsole.className = 'fake-console';
fakeConsole.innerHTML =
  '<input placeholder="Nickname" /><input placeholder="Message or command (stand-in)" /><button type="button">Send</button>';
document.body.appendChild(fakeConsole);
const pinConsole = (): void => {
  const slot = document.getElementById('host')!.shadowRoot?.querySelector('.console-slot');
  const r = slot?.getBoundingClientRect();
  fakeConsole.style.display = r && r.width ? 'flex' : 'none';
  if (r)
    Object.assign(fakeConsole.style, {
      left: r.left + 'px',
      top: r.top + 'px',
      width: r.width + 'px',
    });
  requestAnimationFrame(pinConsole);
};
pinConsole();

// Sample profile archives (made-up): archived, archiving, queued, failed.
{
  const [a, b, c, d] = [players[19], players[27], players[36], players[3]];
  type Status = 'done' | 'archiving' | 'queued' | 'failed';
  const entry = (p: (typeof players)[number], status: Status, reasons: string[]) => ({
    steamId64: p.steamId64!,
    bmId: p.bmId,
    name: p.name,
    at: new Date().toISOString(),
    reasons,
    status,
    ...(status === 'done'
      ? {
          url: 'https://archive.ph/AbC12',
          source: 'archive.ph' as const,
          capturedAt: new Date().toISOString(),
        }
      : {}),
    ...(status === 'failed' ? { error: 'No Wayback snapshot appeared' } : {}),
  });
  store.set({
    evidence: {
      [a.steamId64!]: entry(a, 'done', ['2 VAC bans', '1 game ban']),
      [b.steamId64!]: entry(b, 'archiving', ['Banned']),
      [c.steamId64!]: entry(c, 'failed', ['CBL 5']),
      [d.steamId64!]: entry(d, 'queued', ['CBL 14']),
    },
  });
}

// Screenshot helper: open with #filters to show the feed Filters menu open.
if (location.hash === '#filters') {
  setTimeout(() => {
    const r = document.getElementById('host')!.shadowRoot!;
    r.querySelectorAll<HTMLButtonElement>('.cat-icon')[5]?.click();
    r.querySelector<HTMLButtonElement>('.filters-btn')?.click();
  }, 800);
}
