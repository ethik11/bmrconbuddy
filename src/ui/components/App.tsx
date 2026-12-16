import { useState } from 'preact/hooks';
import { BM_TOKEN_PAGE, type AdminResult } from '../../admin/requests';
import type { ColorBlindMode } from '../../cbl/colors';
import type { UiActions } from '../actions';
import { useStore, type DashboardView, type UiStore } from '../store';
import { ColorBlindContext } from './chips';
import { FeedPanel } from './FeedPanel';
import { Icon } from './icons';
import { PlayerPanel } from './PlayerPanel';
import { ScoreboardView } from './ScoreboardView';

const VIEWS: { id: DashboardView; label: string; title: string }[] = [
  { id: 'classic', label: 'Classic', title: "Battlemetrics' original dashboard" },
  { id: 'new', label: 'Remastered', title: 'RCON Buddy player list and feed' },
  { id: 'scoreboard', label: 'Scoreboard', title: 'Both teams side by side, squad by squad' },
];

/**
 * The admin's Battlemetrics API token, for Mod Tools (warn / kick / ban). It's never shown
 * again once saved; a new one can replace it, or it can be removed.
 */
function TokenBox({ store, actions }: { store: UiStore; actions: UiActions }) {
  const tokenSet = useStore(store, (s) => s.apiTokenSet);
  const problem = useStore(store, (s) => s.apiTokenProblem);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<AdminResult | null>(null);
  const save = async (token: string | null): Promise<void> => {
    setBusy(true);
    const r = await actions.saveApiToken(token);
    setBusy(false);
    setStatus(r);
    if (r.ok) setDraft('');
  };
  return (
    <div class="token-box">
      <p class={'token-state' + (tokenSet && problem ? ' token-state--bad' : '')}>
        {!tokenSet
          ? 'Not set yet.'
          : problem
            ? 'Saved, but Battlemetrics didn’t accept it: ' + problem
            : 'Saved: Mod Tools work from a player’s details.'}
        {tokenSet ? (
          <button class="link-btn" disabled={busy} onClick={() => void save(null)}>
            Remove
          </button>
        ) : null}
      </p>
      <div class="token-row">
        <input
          class="search token-input"
          type="password"
          autoComplete="off"
          spellcheck={false}
          placeholder={tokenSet ? 'Paste a new token to replace it' : 'Paste your token'}
          aria-label="Battlemetrics API token"
          value={draft}
          onInput={(e) => setDraft((e.target as HTMLInputElement).value)}
        />
        <button
          class="btn btn--sm"
          disabled={!draft.trim() || busy}
          onClick={() => void save(draft)}
        >
          {busy ? 'Checking…' : 'Save'}
        </button>
      </div>
      {status ? (
        <p class={'admin-result ' + (status.ok ? 'admin-result--ok' : 'admin-result--err')}>
          {status.message}
        </p>
      ) : null}
      <p class="more-hint">
        Make one on{' '}
        <a href={BM_TOKEN_PAGE} target="_blank" rel="noopener noreferrer">
          Battlemetrics’ Developers page
        </a>{' '}
        (it needs bans, ban lists and RCON commands). It stays in this browser only, and actions are
        logged under your name.
      </p>
    </div>
  );
}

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
        class="btn btn--sm settings-btn"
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
              <span class="more-hint">Joins and team kills get a steady tint instead</span>
            </label>
            <label class="more-item cb-pick">
              Colour-blind mode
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
              <span class="more-hint">
                Recolours the whole dashboard and the CBL scores for that type of colour vision
              </span>
            </label>
            <div class="more-title">Battlemetrics API token</div>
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
      <SettingsMenu store={store} actions={actions} />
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
    </ColorBlindContext.Provider>
  );
}
