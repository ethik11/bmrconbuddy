import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { UiActions } from '../actions';
import { formatPlayTime, formatRole, playerAttention, type UiPlayer } from '../model';
import { filterPlayers, groupPlayers, squadOptions, viewCounts } from '../player-list';
import { useStore, type GroupBy, type PlayerView, type TeamFilter, type UiStore } from '../store';
import { PlayerChips } from './chips';
import { Icon } from './icons';

/** "4m ago" for the disconnected group. */
function agoText(iso: string, now: number): string {
  const m = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  return m < 1 ? 'just now' : m + 'm ago';
}

function PlayerRow({
  p,
  actions,
  open,
  focused,
  now,
  onToggle,
  onActions,
}: {
  p: UiPlayer;
  actions: UiActions;
  open: boolean;
  focused: boolean;
  now: number;
  onToggle: () => void;
  onActions: () => void;
}) {
  const att = p.leftAt ? null : playerAttention(p);
  const role = formatRole(p.role);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focused && ref.current) ref.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [focused]);

  const cls = [
    'player',
    p.leftAt ? 'player--left' : att ? 'player--' + att.level : p.isAdmin ? 'player--admin' : '',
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
        <span class={'p-name' + (p.isAdmin ? ' p-name--admin' : '')} title={p.name}>
          {p.name}
        </span>
        <PlayerChips p={p} now={now} />
      </div>
      <div class="p-sub">
        {p.leftAt ? (
          <span title={'Disconnected ' + new Date(p.leftAt).toLocaleTimeString()}>
            Left {agoText(p.leftAt, now)}
          </span>
        ) : (
          <span title="Play time this session">{formatPlayTime(p.playTimeSec)}</span>
        )}
        {role ? <span title={p.role ?? undefined}>{role}</span> : null}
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
        <button class="icon-btn icon-btn--action" title="Warn / kick / ban" onClick={onActions}>
          <Icon name="shield" />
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
            {p.leftAt
              ? 'Disconnected'
              : (p.team ? 'Team ' + p.team : '—') +
                ' · ' +
                (p.squad ? 'Squad ' + p.squad : 'No squad') +
                (p.squadLeader ? ' (leader)' : '')}
          </dd>
          {p.role ? (
            <>
              <dt>Kit</dt>
              <dd>
                {role} <span class="mono muted">{p.role}</span>
              </dd>
            </>
          ) : null}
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
                href={actions.banSearchUrl(p.steamId64)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon name="external" /> BanSearch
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
            <button class="btn btn--action" onClick={onActions}>
              <Icon name="shield" /> Warn / kick / ban
            </button>
          </div>
        </dl>
      ) : null}
    </div>
  );
}

const VIEWS: { id: PlayerView; label: string; title: string }[] = [
  { id: 'all', label: 'All', title: 'Everyone connected' },
  { id: 'attention', label: 'Attention', title: 'Problem flags, bans or CBL history' },
  { id: 'admins', label: 'Admins', title: 'Admins online' },
  {
    id: 'disconnected',
    label: 'Disconnected',
    title: 'Players who left in the last 30 minutes',
  },
];

/** Re-render every few seconds so "NEW" chips and "left 3m ago" stay current. */
function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function PlayerPanel({ store, actions }: { store: UiStore; actions: UiActions }) {
  const players = useStore(store, (s) => s.players);
  const prefs = useStore(store, (s) => s.prefs);
  const focused = useStore(store, (s) => s.focusedPlayer);
  const [openId, setOpenId] = useState<string | null>(null);
  const now = useNow(5_000);

  const counts = useMemo(() => viewCounts(players), [players]);
  const squads = useMemo(
    () => squadOptions(players, prefs.teamFilter),
    [players, prefs.teamFilter],
  );
  const where = { team: prefs.teamFilter, squad: prefs.squadFilter };
  const groups = useMemo(
    () =>
      groupPlayers(
        filterPlayers(players, prefs.playerView, prefs.playerQuery, where),
        prefs.groupBy,
      ),
    [
      players,
      prefs.playerView,
      prefs.playerQuery,
      prefs.groupBy,
      prefs.teamFilter,
      prefs.squadFilter,
    ],
  );
  const filtering = prefs.teamFilter !== 0 || prefs.squadFilter != null;
  const leftView = prefs.playerView === 'disconnected';
  const shown = groups.reduce((n, g) => n + g.count, 0);

  return (
    <section class="panel" aria-label="Players">
      <div class="toolbar">
        <input
          class="search"
          type="search"
          placeholder="Search name, SteamID, EOS, kit, flag…"
          value={prefs.playerQuery}
          onInput={(e) => store.setPrefs({ playerQuery: (e.target as HTMLInputElement).value })}
          aria-label="Search players"
        />
        <div class="seg" role="group" aria-label="Show">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              class={'seg--' + v.id}
              title={v.title}
              aria-pressed={prefs.playerView === v.id}
              onClick={() => store.setPrefs({ playerView: v.id })}
            >
              {v.label}
              <span class="count">{counts[v.id]}</span>
            </button>
          ))}
        </div>
      </div>
      <div class="toolbar toolbar--sub">
        <label class="ctl ctl--group">
          <span>Group by</span>
          <select
            class="select"
            value={prefs.groupBy}
            onChange={(e) =>
              store.setPrefs({ groupBy: (e.target as HTMLSelectElement).value as GroupBy })
            }
          >
            <option value="team">Team</option>
            <option value="squad">Squad</option>
            <option value="none">No Grouping</option>
          </select>
        </label>
        <span class="ctl-sep" />
        <div class={'ctl ctl--filter' + (filtering ? ' ctl--active' : '')}>
          <span>Filter by</span>
          <select
            class={'select' + (prefs.teamFilter ? ' select--team' + prefs.teamFilter : '')}
            value={String(prefs.teamFilter)}
            disabled={leftView}
            onChange={(e) =>
              store.setPrefs({
                teamFilter: Number((e.target as HTMLSelectElement).value) as TeamFilter,
                squadFilter: null,
              })
            }
            aria-label="Filter by team"
          >
            <option value="0">All Teams</option>
            <option value="1">Team 1</option>
            <option value="2">Team 2</option>
          </select>
          <select
            class="select"
            value={prefs.squadFilter == null ? '' : String(prefs.squadFilter)}
            disabled={leftView}
            onChange={(e) => {
              const v = (e.target as HTMLSelectElement).value;
              store.setPrefs({ squadFilter: v === '' ? null : Number(v) });
            }}
            aria-label="Filter by squad"
          >
            <option value="">All Squads</option>
            {squads.map((o) => (
              <option key={o.squad} value={String(o.squad)}>
                {(o.squad === 0 ? 'No Squad' : 'Squad ' + o.squad) + ' (' + o.count + ')'}
              </option>
            ))}
            {prefs.squadFilter != null && !squads.some((o) => o.squad === prefs.squadFilter) ? (
              <option value={String(prefs.squadFilter)}>
                {prefs.squadFilter === 0 ? 'No Squad' : 'Squad ' + prefs.squadFilter} (0)
              </option>
            ) : null}
          </select>
          {filtering ? (
            <button
              class="icon-btn"
              title="Clear team / squad filter"
              onClick={() => store.setPrefs({ teamFilter: 0, squadFilter: null })}
            >
              <Icon name="close" />
            </button>
          ) : null}
        </div>
      </div>
      <div class="scroll">
        {shown === 0 ? (
          <div class="empty">
            {players.length === 0 ? 'Waiting for player data…' : 'No players match.'}
          </div>
        ) : (
          groups.map((g) => (
            <div
              key={g.key}
              class={
                'group' +
                (g.disconnected
                  ? ' group--left'
                  : g.team
                    ? ' group--team' + g.team
                    : ' group--none')
              }
            >
              <div class="group-head">
                <span class="swatch" />
                {g.label}
                <span class="n">{g.count}</span>
              </div>
              {g.squads.map((s) => (
                <div key={s.key}>
                  {s.label ? (
                    <div class="squad-head">
                      {g.team ? <span class="sq-team">T{g.team}</span> : null}
                      <span class="sq-name">{s.label}</span>
                      <span class="n">{s.players.length}</span>
                    </div>
                  ) : null}
                  {s.players.map((p) => (
                    <PlayerRow
                      key={p.bmId}
                      p={p}
                      actions={actions}
                      open={openId === p.bmId}
                      focused={focused === p.bmId}
                      now={now}
                      onToggle={() => setOpenId(openId === p.bmId ? null : p.bmId)}
                      onActions={() => actions.openActions(p.bmId)}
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
