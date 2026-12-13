import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { UiActions } from '../actions';
import { formatPlayTime, playerAttention, type UiPlayer } from '../model';
import { filterPlayers, groupPlayers } from '../player-list';
import { useStore, type GroupBy, type PlayerView, type UiStore } from '../store';
import { Icon } from './icons';

function CblChip({ p }: { p: UiPlayer }) {
  const c = p.cbl;
  if (c.kind === 'loading') return <span class="chip chip--muted">CBL …</span>;
  if (c.kind !== 'ok') return null;
  const tone = c.severity >= 0.6 ? 'chip--red' : c.severity >= 0.25 ? 'chip--orange' : '';
  const label = c.reputationPoints != null ? 'CBL ' + c.reputationPoints : 'CBL';
  const detail = [
    c.reputationPoints != null ? 'Reputation points ' + c.reputationPoints : null,
    c.riskRating ? 'Risk ' + c.riskRating : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <span class={'chip ' + tone} title={'Community Ban List · ' + detail}>
      {label}
    </span>
  );
}

function PlayerChips({ p }: { p: UiPlayer }) {
  return (
    <>
      {p.isAdmin ? <span class="chip chip--admin">Admin</span> : null}
      {p.squadLeader ? <span class="chip chip--sl">SL</span> : null}
      <CblChip p={p} />
      {p.vacBans > 0 ? (
        <span class="chip chip--red" title={p.vacBans + ' VAC ban(s)'}>
          VAC{p.vacBans > 1 ? ' ×' + p.vacBans : ''}
        </span>
      ) : null}
      {p.gameBans > 0 ? (
        <span class="chip chip--orange" title={p.gameBans + ' game ban(s)'}>
          Game ban{p.gameBans > 1 ? ' ×' + p.gameBans : ''}
        </span>
      ) : null}
      {p.hasNote ? (
        <span class="chip" title="This player has a note">
          <Icon name="note" /> Note
        </span>
      ) : null}
      {p.flags
        .filter((f) => !/admin/i.test(f.name))
        .map((f) => (
          <span class="chip" key={f.name} title={'Flag: ' + f.name}>
            <span class="flag-dot" style={f.color ? { background: f.color } : undefined} />
            {f.name}
          </span>
        ))}
    </>
  );
}

function PlayerRow({
  p,
  actions,
  open,
  focused,
  onToggle,
}: {
  p: UiPlayer;
  actions: UiActions;
  open: boolean;
  focused: boolean;
  onToggle: () => void;
}) {
  const att = playerAttention(p);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focused && ref.current) ref.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [focused]);

  const cls = [
    'player',
    att ? 'player--' + att.level : p.isAdmin ? 'player--admin' : '',
    open ? 'player--open' : '',
    focused ? 'player--focused' : '',
  ].join(' ');

  const stop = (e: Event): void => e.stopPropagation();

  return (
    <div
      ref={ref}
      class={cls}
      onClick={onToggle}
      role="button"
      tabIndex={0}
      aria-expanded={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onToggle();
        }
      }}
    >
      <div class="p-main">
        {p.firstTime ? (
          <span class="star" title="First time on server">
            <Icon name="star" />
          </span>
        ) : null}
        <span class={'p-name' + (p.isAdmin ? ' p-name--admin' : '')} title={p.name}>
          {p.name}
        </span>
        <PlayerChips p={p} />
      </div>
      <div class="p-sub">
        <span title="Play time this session">{formatPlayTime(p.playTimeSec)}</span>
        {p.role ? <span title="Role">{p.role}</span> : null}
        {att ? <span class="reasons">{att.reasons.join(' · ')}</span> : null}
      </div>
      <div class="p-actions" onClick={stop}>
        {p.steamId64 ? (
          <button
            class="icon-btn"
            title="Copy SteamID64"
            onClick={() => actions.copy(p.steamId64!, 'SteamID64')}
          >
            <Icon name="copy" />
          </button>
        ) : null}
        <a class="icon-btn" href={actions.profileUrl(p.bmId)} title="Open Battlemetrics profile">
          <Icon name="user" />
        </a>
        <button
          class="icon-btn"
          title="Warn / kick / ban in Battlemetrics (opens the player page in a new tab)"
          onClick={() => actions.openCommands(p)}
        >
          <Icon name="menu" />
        </button>
      </div>
      {open ? (
        <dl class="p-detail" onClick={stop}>
          <dt>SteamID64</dt>
          <dd>
            <span class="mono">{p.steamId64 ?? '—'}</span>
            {p.steamId64 ? (
              <button
                class="icon-btn"
                title="Copy SteamID64"
                onClick={() => actions.copy(p.steamId64!, 'SteamID64')}
              >
                <Icon name="copy" />
              </button>
            ) : null}
          </dd>
          <dt>EOS ID</dt>
          <dd>
            <span class="mono">{p.eosId ?? '—'}</span>
            {p.eosId ? (
              <button
                class="icon-btn"
                title="Copy EOS ID"
                onClick={() => actions.copy(p.eosId!, 'EOS ID')}
              >
                <Icon name="copy" />
              </button>
            ) : null}
          </dd>
          <dt>Team / squad</dt>
          <dd>
            {p.team ? 'Team ' + p.team : '—'} · {p.squad ? 'Squad ' + p.squad : 'No squad'}
            {p.squadLeader ? ' (leader)' : ''}
          </dd>
          <dt>Flags</dt>
          <dd>{p.flags.length ? p.flags.map((f) => f.name).join(', ') : 'None'}</dd>
          {att ? (
            <>
              <dt>Why flagged</dt>
              <dd class="reasons">{att.reasons.join(' · ')}</dd>
            </>
          ) : null}
          <div class="links">
            <a class="btn" href={actions.profileUrl(p.bmId)}>
              <Icon name="user" /> Profile
            </a>
            {p.steamId64 ? (
              <a
                class="btn"
                href={actions.cblUrl(p.steamId64)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon name="external" /> CBL
              </a>
            ) : null}
            {p.steamId64 ? (
              <a
                class="btn"
                href={actions.steamUrl(p.steamId64)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon name="external" /> Steam
              </a>
            ) : null}
            <button class="btn" onClick={() => actions.openCommands(p)}>
              <Icon name="external" /> Warn / kick / ban
            </button>
          </div>
        </dl>
      ) : null}
    </div>
  );
}

const VIEWS: { id: PlayerView; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'attention', label: 'Attention' },
  { id: 'admins', label: 'Admins' },
];

export function PlayerPanel({ store, actions }: { store: UiStore; actions: UiActions }) {
  const players = useStore(store, (s) => s.players);
  const prefs = useStore(store, (s) => s.prefs);
  const focused = useStore(store, (s) => s.focusedPlayer);
  const [openId, setOpenId] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      all: players.length,
      attention: filterPlayers(players, 'attention', '').length,
      admins: filterPlayers(players, 'admins', '').length,
    }),
    [players],
  );
  const groups = useMemo(
    () => groupPlayers(filterPlayers(players, prefs.playerView, prefs.playerQuery), prefs.groupBy),
    [players, prefs.playerView, prefs.playerQuery, prefs.groupBy],
  );
  const shown = groups.reduce((n, g) => n + g.count, 0);

  return (
    <section class="panel" aria-label="Players">
      <div class="toolbar">
        <input
          class="search"
          type="search"
          placeholder="Search name, SteamID, EOS, role, flag… (/regex/ works)"
          value={prefs.playerQuery}
          onInput={(e) => store.setPrefs({ playerQuery: (e.target as HTMLInputElement).value })}
          aria-label="Search players"
        />
        <div class="seg" role="group" aria-label="Show">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              aria-pressed={prefs.playerView === v.id}
              onClick={() => store.setPrefs({ playerView: v.id })}
            >
              {v.label}
              <span class="count">{counts[v.id]}</span>
            </button>
          ))}
        </div>
        <select
          class="select"
          value={prefs.groupBy}
          onChange={(e) =>
            store.setPrefs({ groupBy: (e.target as HTMLSelectElement).value as GroupBy })
          }
          aria-label="Group players by"
        >
          <option value="team">By team</option>
          <option value="squad">By squad</option>
          <option value="none">No grouping</option>
        </select>
      </div>
      <div class="scroll">
        {shown === 0 ? (
          <div class="empty">
            {players.length === 0 ? 'Waiting for player data…' : 'No players match.'}
          </div>
        ) : (
          groups.map((g) => (
            <div key={g.key}>
              <div class="group-head">
                {g.team ? (
                  <span
                    class="swatch"
                    style={{ background: g.team === 1 ? 'var(--team1)' : 'var(--team2)' }}
                  />
                ) : null}
                {g.label}
                <span class="n">{g.count}</span>
              </div>
              {g.squads.map((s) => (
                <div key={s.key}>
                  {s.label ? (
                    <div class="squad-head">
                      {s.label} · {s.players.length}
                    </div>
                  ) : null}
                  {s.players.map((p) => (
                    <PlayerRow
                      key={p.bmId}
                      p={p}
                      actions={actions}
                      open={openId === p.bmId}
                      focused={focused === p.bmId}
                      onToggle={() => setOpenId(openId === p.bmId ? null : p.bmId)}
                    />
                  ))}
                </div>
              ))}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
