import { useMemo } from 'preact/hooks';
import type { UiActions } from '../actions';
import { playerAttention } from '../model';
import { useStore, type UiStore } from '../store';
import { FeedPanel } from './FeedPanel';
import { Icon } from './icons';
import { PlayerPanel } from './PlayerPanel';

function Header({ store, actions }: { store: UiStore; actions: UiActions }) {
  const s = useStore(store, (st) => st);
  const attention = useMemo(() => s.players.filter((p) => playerAttention(p)).length, [s.players]);
  const admins = useMemo(() => s.players.filter((p) => p.isAdmin).length, [s.players]);
  const conn = s.connection;

  return (
    <header class="header">
      <div class="brand">
        {s.serverLabel ? <span class="server-pill">{s.serverLabel}</span> : null}
        <span>RCON Buddy</span>
      </div>
      <div class="stats">
        <span class="stat" title="Players online">
          <b>
            {s.playerCount ?? s.players.length}
            {s.maxPlayers ? '/' + s.maxPlayers : ''}
          </b>
          online
        </span>
        <button
          class="stat stat--attention"
          title="Show players who need attention"
          onClick={() => store.setPrefs({ playerView: 'attention' })}
        >
          <b>{attention}</b> need attention
        </button>
        <button
          class="stat stat--admins"
          title="Show admins online"
          onClick={() => store.setPrefs({ playerView: 'admins' })}
        >
          <b>{admins}</b> admins
        </button>
        <span
          class="stat"
          title={
            conn === 'live'
              ? 'Receiving live data'
              : conn === 'stale'
                ? 'No updates recently'
                : 'Connecting'
          }
        >
          <span class={'conn-dot conn-dot--' + conn} />
          {conn === 'live' ? 'Live' : conn === 'stale' ? 'Stale' : 'Connecting'}
        </span>
      </div>
      <span class="spacer" />
      <button
        class="btn"
        onClick={actions.toggleClassic}
        title="Switch to Battlemetrics' original dashboard"
      >
        <Icon name="layout" /> Classic view
      </button>
      <button class="icon-btn" onClick={actions.openSettings} title="Settings">
        <Icon name="gear" />
      </button>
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
  return (
    <div class="app-wrap">
      <div class="app" style={{ '--server-accent': accent }}>
        <Header store={store} actions={actions} />
        <div class="body">
          <PlayerPanel store={store} actions={actions} />
          <FeedPanel store={store} />
        </div>
      </div>
      <Toast store={store} />
    </div>
  );
}
