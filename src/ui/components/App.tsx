import type { UiActions } from '../actions';
import { useStore, type UiStore } from '../store';
import { FeedPanel } from './FeedPanel';
import { Icon } from './icons';
import { PlayerPanel } from './PlayerPanel';

/**
 * Top bar. Stays in the same place in both views so the view toggle never moves;
 * the empty `tools` area is where future tools go.
 */
function Header({ store, actions }: { store: UiStore; actions: UiActions }) {
  const label = useStore(store, (s) => s.serverLabel);
  const view = useStore(store, (s) => s.view);
  return (
    <header class="header">
      <div class="brand">
        {label ? <span class="server-pill">{label}</span> : null}
        <span>RCON Buddy</span>
      </div>
      <div class="tools" />
      <button
        class={'btn view-toggle' + (view === 'classic' ? ' view-toggle--classic' : '')}
        onClick={() => actions.setView(view === 'new' ? 'classic' : 'new')}
        title={
          view === 'new'
            ? "Switch to Battlemetrics' original dashboard"
            : 'Switch back to the RCON Buddy dashboard'
        }
      >
        <Icon name="layout" /> {view === 'new' ? 'Classic view' : 'RCON Buddy view'}
      </button>
      <button
        class="icon-btn"
        onClick={(e) => {
          // Keep this click from reaching the settings panel's "click outside" handler.
          e.stopPropagation();
          actions.openSettings();
        }}
        title="Settings"
      >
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
        ) : null}
      </div>
      <Toast store={store} />
    </div>
  );
}
