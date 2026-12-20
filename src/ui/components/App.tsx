import { useState } from 'preact/hooks';
import type { ColorBlindMode } from '../../cbl/colors';
import type { UiActions } from '../actions';
import { useStore, type DashboardView, type UiStore } from '../store';
import { AdminCallsMenu } from './AdminCalls';
import { ColorBlindContext } from './chips';
import { ErrorBoundary } from './ErrorBoundary';
import { FeedPanel } from './FeedPanel';
import { Icon } from './icons';
import { PlayerPanel } from './PlayerPanel';
import { ScoreboardView } from './ScoreboardView';
import { TokenBox } from './TokenBox';

const VIEWS: { id: DashboardView; label: string; title: string }[] = [
  { id: 'classic', label: 'Classic', title: "BattleMetrics' original dashboard" },
  { id: 'new', label: 'Remastered', title: 'RCON Buddy player list and feed' },
  { id: 'scoreboard', label: 'Scoreboard', title: 'Both teams side by side, squad by squad' },
];

const CB_MODES: { id: ColorBlindMode; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'protanopia', label: 'Red-weak (protanopia)' },
  { id: 'deuteranopia', label: 'Green-weak (deuteranopia)' },
  { id: 'tritanopia', label: 'Blue-weak (tritanopia)' },
];

/** Dashboard settings (gear in the top bar): display options and the API token. */
function SettingsMenu({ store, actions }: { store: UiStore; actions: UiActions }) {
  const prefs = useStore(store, (s) => s.prefs);
  const [open, setOpen] = useState(false);
  return (
    <div class="more settings">
      <button
        class="btn settings-btn"
        aria-expanded={open}
        aria-label="Settings"
        title="Settings"
        onClick={() => setOpen(!open)}
      >
        <Icon name="gear" />
      </button>
      {open ? (
        <>
          <div class="more-scrim" onClick={() => setOpen(false)} />
          <div class="more-menu settings-menu" role="menu">
            <div class="more-title">Display</div>
            <label class="more-item">
              <input
                type="checkbox"
                checked={prefs.noFlash}
                onChange={() => store.setPrefs({ noFlash: !prefs.noFlash })}
              />
              Turn off flashing
              <span class="more-hint">Joins and team kills get a steady tint instead.</span>
            </label>
            <label class="more-item">
              <input
                type="checkbox"
                checked={prefs.quietCalls}
                onChange={() => store.setPrefs({ quietCalls: !prefs.quietCalls })}
              />
              Turn off !admin alerts
              <span class="more-hint">
                No popup, pulse or count in the tab title. The !admin button still keeps count.
              </span>
            </label>
            <label class="more-item cb-pick">
              Color-blind mode
              <select
                class="select"
                value={prefs.colorBlind}
                onChange={(e) =>
                  store.setPrefs({
                    colorBlind: (e.target as HTMLSelectElement).value as ColorBlindMode,
                  })
                }
              >
                {CB_MODES.map((m) => (
                  <option key={m.id} value={m.id} selected={m.id === prefs.colorBlind}>
                    {m.label}
                  </option>
                ))}
              </select>
              <span class="more-hint more-hint--flush">
                Recolors the dashboard and CBL scores for this type of color vision.
              </span>
            </label>
            <div class="more-title">BattleMetrics API token</div>
            <TokenBox store={store} actions={actions} />
          </div>
        </>
      ) : null}
    </div>
  );
}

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
        {count != null || queue != null ? (
          <span class={queue ? undefined : 'muted'} title="Waiting to join (public + reserved)">
            {queue ?? 0} in queue
          </span>
        ) : null}
      </div>
      <div class="tools" />
      {/* Always there (hidden outside the Scoreboard), so the view switch never moves. */}
      <input
        class={'search header-search' + (view === 'scoreboard' ? '' : ' header-search--off')}
        type="search"
        placeholder="Search name, SteamID64, kit, vehicle, squad, flag…"
        value={query}
        tabIndex={view === 'scoreboard' ? 0 : -1}
        aria-hidden={view !== 'scoreboard'}
        onInput={(e) => store.setPrefs({ playerQuery: (e.target as HTMLInputElement).value })}
        aria-label="Search players"
      />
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
      <AdminCallsMenu store={store} actions={actions} />
      <SettingsMenu store={store} actions={actions} />
    </header>
  );
}

function Toast({ store }: { store: UiStore }) {
  const toast = useStore(store, (s) => s.toast);
  const tone = useStore(store, (s) => s.toastTone);
  return toast ? (
    <div class={'toast toast--' + tone} role="status">
      {toast}
    </div>
  ) : null;
}

export function App({ store, actions }: { store: UiStore; actions: UiActions }) {
  const accent = useStore(store, (s) => s.serverAccent);
  const view = useStore(store, (s) => s.view);
  const noFlash = useStore(store, (s) => s.prefs.noFlash);
  const colorBlind = useStore(store, (s) => s.prefs.colorBlind);
  return (
    <ColorBlindContext.Provider value={colorBlind}>
      <div class={'app-wrap' + (colorBlind !== 'off' ? ' cb--' + colorBlind : '')}>
        <div
          class={
            'app' + (view === 'classic' ? ' app--bar-only' : '') + (noFlash ? ' app--calm' : '')
          }
          style={{ '--server-accent': accent }}
        >
          <ErrorBoundary label="The top bar">
            <Header store={store} actions={actions} />
          </ErrorBoundary>
          {view === 'new' ? (
            <div class="body">
              <ErrorBoundary label="The player list">
                <PlayerPanel store={store} actions={actions} />
              </ErrorBoundary>
              <ErrorBoundary label="The live feed">
                <FeedPanel store={store} actions={actions} />
              </ErrorBoundary>
            </div>
          ) : view === 'scoreboard' ? (
            <ErrorBoundary label="The Scoreboard">
              <ScoreboardView store={store} actions={actions} />
            </ErrorBoundary>
          ) : null}
        </div>
        <Toast store={store} />
      </div>
    </ColorBlindContext.Provider>
  );
}
