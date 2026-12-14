import type { UiActions } from '../actions';
import { useStore, type DashboardView, type UiStore } from '../store';
import { FeedPanel } from './FeedPanel';
import { PlayerPanel } from './PlayerPanel';
import { ScoreboardView } from './ScoreboardView';

const VIEWS: { id: DashboardView; label: string; title: string }[] = [
  { id: 'classic', label: 'Classic', title: "Battlemetrics' original dashboard" },
  { id: 'new', label: 'Remastered', title: 'RCON Buddy player list and feed' },
  { id: 'scoreboard', label: 'Scoreboard', title: 'Both teams side by side, squad by squad' },
];

/**
 * Top bar, the same in every view so the view switch never moves: server, map,
 * players and queue on the left; the Scoreboard's player search and the view
 * switch on the right.
 */
function Header({ store, actions }: { store: UiStore; actions: UiActions }) {
  const label = useStore(store, (s) => s.serverLabel);
  const view = useStore(store, (s) => s.view);
  const map = useStore(store, (s) => s.map);
  const queue = useStore(store, (s) => s.queue);
  const count = useStore(store, (s) => s.playerCount);
  const max = useStore(store, (s) => s.maxPlayers);
  const query = useStore(store, (s) => s.prefs.playerQuery);
  return (
    <header class="header">
      <div class="brand">
        {label ? <span class="server-pill">{label}</span> : null}
        <span>RCON Buddy</span>
      </div>
      <div class="match">
        {map ? <b title="Current layer">{map}</b> : null}
        {count != null ? (
          <span title="Players connected">
            {count}
            {max ? '/' + max : ''} players
          </span>
        ) : null}
        {queue ? <span title="Waiting to join (public + reserved)">queue {queue}</span> : null}
      </div>
      <div class="tools" />
      {view === 'scoreboard' ? (
        <input
          class="search header-search"
          type="search"
          placeholder="Find player, kit, squad, SteamID…"
          value={query}
          onInput={(e) => store.setPrefs({ playerQuery: (e.target as HTMLInputElement).value })}
          aria-label="Search players"
        />
      ) : null}
      <div class="seg view-switch" role="group" aria-label="Dashboard view">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            class={'view-switch--' + v.id}
            title={v.title}
            aria-pressed={view === v.id}
            onClick={() => actions.setView(v.id)}
          >
            {v.label}
          </button>
        ))}
      </div>
    </header>
  );
}

function Toast({ store }: { store: UiStore }) {
  const toast = useStore(store, (s) => s.toast);
  return toast ? (
    <div class="toast" role="status">
      {toast}
    </div>
  ) : null;
}

export function App({ store, actions }: { store: UiStore; actions: UiActions }) {
  const accent = useStore(store, (s) => s.serverAccent);
  const view = useStore(store, (s) => s.view);
  return (
    <div class="app-wrap">
      <div
        class={'app' + (view === 'classic' ? ' app--bar-only' : '')}
        style={{ '--server-accent': accent }}
      >
        <Header store={store} actions={actions} />
        {view === 'new' ? (
          <div class="body">
            <PlayerPanel store={store} actions={actions} />
            <FeedPanel store={store} actions={actions} />
          </div>
        ) : view === 'scoreboard' ? (
          <ScoreboardView store={store} actions={actions} />
        ) : null}
      </div>
      <Toast store={store} />
    </div>
  );
}
