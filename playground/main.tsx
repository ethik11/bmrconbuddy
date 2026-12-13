import { classifyActivityPage } from '../src/data/activity';
import type { UiActions } from '../src/ui/actions';
import { stampFeedEvent } from '../src/ui/model';
import { mountDashboard } from '../src/ui/mount';
import { UiStore } from '../src/ui/store';
import { sampleActivity, samplePlayers } from './fixtures';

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
  players,
});

// Backfill ~10 minutes of history, then keep it ticking.
const start = Date.now() - 10 * 60_000;
const backlog = [];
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
  setView(view) {
    store.set({ view });
    document.getElementById('host')!.classList.toggle('bar-only', view === 'classic');
  },
  openActions(bmId) {
    // Stand-in for Battlemetrics' player page in the warn / kick / ban popup.
    window.open('/player-frame.html#' + bmId, 'bss-actions', 'popup,width=900,height=600');
  },
  openSettings() {
    store.showToast('Settings screen comes next');
  },
};

mountDashboard(document.getElementById('host')!, store, actions);
