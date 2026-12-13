import { classifyActivityPage } from '../src/data/activity';
import type { UiActions } from '../src/ui/actions';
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
store.addFeed(classifyActivityPage(backlog));
setTimeout(() => store.set({ connection: 'live' }), 600);
setInterval(() => store.addFeed(classifyActivityPage(sampleActivity(players, new Date()))), 2_500);

const actions: UiActions = {
  copy(text, label) {
    void navigator.clipboard?.writeText(text).catch(() => undefined);
    store.showToast('Copied ' + label + ': ' + text);
  },
  profileUrl: (bmId) => '#profile-' + bmId,
  cblUrl: (id) => 'https://communitybanlist.com/search/' + id,
  steamUrl: (id) => 'https://steamcommunity.com/profiles/' + id,
  openCommands(p) {
    store.showToast('Would open Battlemetrics commands for ' + p.name + ' (no action taken)');
  },
  toggleClassic() {
    store.showToast('Would switch to the classic Battlemetrics view');
  },
  openSettings() {
    store.showToast('Settings screen comes next');
  },
};

mountDashboard(document.getElementById('host')!, store, actions);
