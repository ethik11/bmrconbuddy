import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { EvidenceEntry } from '../../evidence/model';
import type { UiActions } from '../actions';
import {
  formatPlayTime,
  formatRole,
  formatVehicle,
  kitLine,
  isRiskyJoin,
  joinFlashDelayMs,
  playerAttention,
  rowTimingStyle,
  teamkillBlinkDelayMs,
  type UiPlayer,
} from '../model';
import { filterPlayers, groupPlayers, squadOptions, teamFaction, viewCounts } from '../player-list';
import { useStore, type SortBy, type PlayerView, type TeamFilter, type UiStore } from '../store';
import { AdminPanel } from './AdminPanel';
import { EvidenceChip, EvidenceDetail } from './evidence';
import { PlayerChips } from './chips';
import { ScrollLine } from './ScrollLine';
import { Icon } from './icons';

/** "4m ago" for the disconnected group. */
function agoText(iso: string, now: number): string {
  const m = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  return m < 1 ? 'just now' : m + 'm ago';
}

/** Anything `PlayerChips` would show for this player. */
function hasChips(p: UiPlayer): boolean {
  return (
    p.isAdmin ||
    p.squadLeader ||
    p.cbl.kind === 'ok' ||
    p.vacBans > 0 ||
    p.gameBans > 0 ||
    p.hasNote ||
    p.firstTime ||
    p.flags.some((f) => !/admin/i.test(f.name))
  );
}

/**
 * The expanded details under a player (IDs, kit, vehicle, flags, archive, links).
 * Shared by the Remastered list and the Scoreboard.
 */
export function PlayerDetail({
  p,
  store,
  actions,
  evidence,
}: {
  p: UiPlayer;
  store: UiStore;
  actions: UiActions;
  evidence: EvidenceEntry | undefined;
}) {
  const panelOpen = useStore(store, (s) => s.adminPanelFor === p.bmId);
  const role = formatRole(p.role);
  const vehicle = formatVehicle(p.vehicle);
  const stop = (e: Event): void => e.stopPropagation();
  return (
    <dl class="p-detail" onClick={stop}>
      <dt>SteamID64</dt>
      <dd>
        <span class="mono">{p.steamId64 ?? '—'}</span>
        <button
          class="icon-btn"
          title={p.steamId64 ? 'Copy SteamID64' : 'No SteamID64 known'}
          disabled={!p.steamId64}
          onClick={() => p.steamId64 && actions.copy(p.steamId64, 'SteamID64')}
        >
          <Icon name="copy" />
        </button>
      </dd>
      <dt>EOS ID</dt>
      <dd>
        <span class="mono">{p.eosId ?? '—'}</span>
        <button
          class="icon-btn"
          title={p.eosId ? 'Copy EOS ID' : 'No EOS ID known'}
          disabled={!p.eosId}
          onClick={() => p.eosId && actions.copy(p.eosId, 'EOS ID')}
        >
          <Icon name="copy" />
        </button>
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
      {/* Every row is always there ("—" when empty), so live changes (spawning,
          getting in a vehicle) never move Mod Tools below. */}
      <dt>Kit</dt>
      <dd>
        {p.role ? (
          <>
            {role} <span class="mono muted">{p.role}</span>
          </>
        ) : (
          '—'
        )}
      </dd>
      <dt>Vehicle</dt>
      <dd>
        {vehicle ? (
          <>
            {vehicle.name}
            {vehicle.seat ? ' · ' + vehicle.seat : ''} <span class="mono muted">{p.vehicle}</span>
          </>
        ) : p.leftAt ? (
          '—'
        ) : (
          'On foot'
        )}
      </dd>
      <dt>Flags</dt>
      {/* The same coloured chips as the row, so nothing changes look when opened. */}
      <dd class="p-chips">{hasChips(p) ? <PlayerChips p={p} /> : 'None'}</dd>
      <dt>Steam archive</dt>
      <dd>{evidence ? <EvidenceDetail e={evidence} actions={actions} /> : '—'}</dd>
      <div class="links">
        <a class="btn" href={actions.profileUrl(p.bmId)}>
          <Icon name="user" /> Profile
        </a>
        <a
          class={'btn' + (p.steamId64 ? '' : ' is-disabled')}
          href={p.steamId64 ? actions.cblUrl(p.steamId64) : undefined}
          aria-disabled={!p.steamId64}
          title={p.steamId64 ? undefined : 'No SteamID64 known'}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Icon name="external" /> CBL
        </a>
        <a
          class={'btn' + (p.steamId64 ? '' : ' is-disabled')}
          href={p.steamId64 ? actions.banSearchUrl(p.steamId64) : undefined}
          aria-disabled={!p.steamId64}
          title={p.steamId64 ? undefined : 'No SteamID64 known'}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Icon name="external" /> BanSearch
        </a>
        <a
          class={'btn' + (p.steamId64 ? '' : ' is-disabled')}
          href={p.steamId64 ? actions.steamUrl(p.steamId64) : undefined}
          aria-disabled={!p.steamId64}
          title={p.steamId64 ? undefined : 'No SteamID64 known'}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Icon name="external" /> Steam
        </a>
        <TeamSwapButton p={p} store={store} actions={actions} />
        <button
          class="btn btn--action"
          aria-expanded={panelOpen}
          onClick={() => store.set({ adminPanelFor: panelOpen ? null : p.bmId })}
        >
          <Icon name="shield" /> Mod Tools
        </button>
      </div>
      {panelOpen ? <AdminPanel p={p} store={store} actions={actions} /> : null}
    </dl>
  );
}

const LABELS = [
  ['idle', 'Team swap'],
  ['armed', 'Confirm'],
  ['sending', 'Swapping…'],
] as const;

/**
 * Move the player to the other team. The first click arms it ("Confirm"),
 * the second sends; it disarms by itself after a few seconds. Without an API
 * token it opens Mod Tools, which shows the one-minute setup.
 */
function TeamSwapButton({
  p,
  store,
  actions,
}: {
  p: UiPlayer;
  store: UiStore;
  actions: UiActions;
}) {
  const tokenSet = useStore(store, (s) => s.apiTokenSet);
  const sending = useStore(store, (s) => s.adminSending.includes(p.bmId + ':teamswap'));
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  const away = !!p.leftAt || !p.sessionId;
  const other = p.team === 1 ? 2 : p.team === 2 ? 1 : null;
  const state = sending ? 'sending' : armed ? 'armed' : 'idle';
  const click = (): void => {
    if (!tokenSet) {
      store.set({ adminPanelFor: p.bmId });
      return;
    }
    if (!armed) {
      setArmed(true);
      return;
    }
    setArmed(false);
    void actions.runAdminAction({
      kind: 'teamswap',
      target: {
        bmId: p.bmId,
        name: p.name,
        steamId64: p.steamId64,
        eosId: p.eosId,
        sessionId: p.sessionId,
      },
    });
  };
  return (
    <button
      class={'btn btn--swap' + (armed ? ' btn--armed' : '')}
      disabled={away || sending}
      title={
        away
          ? "They're not on the server right now"
          : armed
            ? 'Click again to move them to ' + (other ? 'Team ' + other : 'the other team')
            : 'Move them to the other team'
      }
      onClick={click}
    >
      {sending ? <span class="spinner" aria-hidden="true" /> : <Icon name="swap" />}
      {/* All three labels share one cell, so the button never changes width. */}
      <span class="swap-label">
        {LABELS.map(([k, text]) => (
          <span key={k} class={k === state ? '' : 'is-hidden'}>
            {text}
          </span>
        ))}
      </span>
    </button>
  );
}

function PlayerRow({
  p,
  store,
  actions,
  open,
  focused,
  now,
  onToggle,
  evidence,
  teamkillAt,
}: {
  p: UiPlayer;
  store: UiStore;
  evidence: EvidenceEntry | undefined;
  /** When this player last team-killed (ISO), if they have. */
  teamkillAt: string | null;
  actions: UiActions;
  open: boolean;
  /** This player is being jumped to: scroll here once their details are open. */
  focused: boolean;
  now: number;
  onToggle: () => void;
}) {
  const att = p.leftAt ? null : playerAttention(p);
  // The row's shield: open the details with Mod Tools showing.
  const openActions = (): void => {
    store.set({ adminPanelFor: p.bmId });
    if (!open) onToggle();
  };
  const line = kitLine(p);
  // Computed once per join (not every tick) so the CSS flash keeps its timing.
  const flashDelay = useMemo(() => joinFlashDelayMs(p, Date.now()), [p.joinedAt, p.leftAt]);
  const tkDelay = useMemo(() => teamkillBlinkDelayMs(teamkillAt, Date.now()), [teamkillAt]);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focused && open && ref.current) {
      ref.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [focused, open]);

  const cls = [
    'player',
    tkDelay != null ? 'row--tk-blink' : '',
    p.leftAt ? 'player--left' : att ? 'player--' + att.level : p.isAdmin ? 'player--admin' : '',
    open ? 'player--open' : '',
    flashDelay != null ? 'player--flash' + (isRiskyJoin(p) ? ' player--flash-red' : '') : '',
  ].join(' ');

  const stop = (e: Event): void => e.stopPropagation();

  return (
    <div
      ref={ref}
      class={cls}
      style={rowTimingStyle(flashDelay, tkDelay)}
      onClick={onToggle}
      role="button"
      tabIndex={0}
      aria-expanded={open}
      onKeyDown={(e) => {
        // Keys pressed on a button or link inside the row belong to that control.
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onToggle();
        }
      }}
    >
      <div class="p-main">
        <ScrollLine cls={'p-name' + (p.isAdmin ? ' p-name--admin' : '')} title={p.name}>
          {p.name}
        </ScrollLine>
        <ScrollLine cls="p-chipline">
          <PlayerChips p={p} />
          <EvidenceChip e={evidence} />
        </ScrollLine>
      </div>
      <div class="p-sub">
        {p.leftAt ? (
          <span title={'Disconnected ' + new Date(p.leftAt).toLocaleTimeString()}>
            Left {agoText(p.leftAt, now)}
          </span>
        ) : (
          <span title="Play time this session">{formatPlayTime(p.playTimeSec)}</span>
        )}
        {line ? (
          <ScrollLine
            cls="p-line"
            title={[p.role, p.vehicle].filter(Boolean).join(' · ') || undefined}
          >
            {line}
          </ScrollLine>
        ) : null}
        {att ? <ScrollLine cls="reasons">{att.reasons.join(' · ')}</ScrollLine> : null}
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
        <a class="icon-btn" href={actions.profileUrl(p.bmId)} title="Open BattleMetrics profile">
          <Icon name="user" />
        </a>
        <button
          class="icon-btn icon-btn--action"
          title="Mod Tools: warn, kick, ban"
          onClick={openActions}
        >
          <Icon name="shield" />
        </button>
      </div>
      {open ? <PlayerDetail p={p} store={store} actions={actions} evidence={evidence} /> : null}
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

/** Re-render every few seconds so "left 3m ago" stays current. */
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
  const evidence = useStore(store, (s) => s.evidence);
  const teamkills = useStore(store, (s) => s.teamkills);
  const squadNames = useStore(store, (s) => s.squadNames);
  const [openId, setOpenId] = useState<string | null>(null);
  // A jump from the feed opens that player's details.
  useEffect(() => {
    if (focused) setOpenId(focused);
  }, [focused]);
  const now = useNow(5_000);

  const counts = useMemo(() => viewCounts(players), [players]);
  // Filter choices: each team, then the squads that exist on it.
  const scopes = useMemo(
    () =>
      ([1, 2] as const).map((team) => ({
        team,
        faction: teamFaction(players.filter((p) => !p.leftAt && p.team === team)),
        squads: squadOptions(players, team),
      })),
    [players],
  );
  const where = { team: prefs.teamFilter, squad: prefs.squadFilter };
  const groups = useMemo(
    () =>
      groupPlayers(
        filterPlayers(players, prefs.playerView, prefs.playerQuery, where, squadNames),
        prefs.sortBy,
        squadNames,
      ),
    [
      players,
      squadNames,
      prefs.playerView,
      prefs.playerQuery,
      prefs.sortBy,
      prefs.teamFilter,
      prefs.squadFilter,
    ],
  );
  const filtering = prefs.teamFilter !== 0 || prefs.squadFilter != null;
  const leftView = prefs.playerView === 'disconnected';
  const scopeValue = prefs.teamFilter + ':' + (prefs.squadFilter ?? '');
  /** Narrow to a team or squad; choosing the current one again shows everyone. */
  const setScope = (team: TeamFilter, squad: number | null): void => {
    const same = prefs.teamFilter === team && prefs.squadFilter === squad;
    store.setPrefs(
      same ? { teamFilter: 0, squadFilter: null } : { teamFilter: team, squadFilter: squad },
    );
  };
  const shown = groups.reduce((n, g) => n + g.count, 0);

  return (
    <section class="panel" aria-label="Players">
      <div class="toolbar">
        <input
          class="search"
          type="search"
          placeholder="Search name, SteamID64, kit, vehicle, squad, flag…"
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
        <label class="ctl ctl--sort">
          <span>Sort by</span>
          <select
            class="select"
            value={prefs.sortBy}
            onChange={(e) =>
              store.setPrefs({ sortBy: (e.target as HTMLSelectElement).value as SortBy })
            }
            title="Team and Squad group the list; Name and Newest show one list"
          >
            <option value="team">Team</option>
            <option value="squad">Squad</option>
            <option value="name">Name</option>
            <option value="recent">Newest</option>
          </select>
        </label>
        <label class={'ctl ctl--filter' + (filtering ? ' ctl--active' : '')}>
          <span>Filter</span>
          <select
            class={'select' + (prefs.teamFilter ? ' select--team' + prefs.teamFilter : '')}
            value={scopeValue}
            disabled={leftView}
            title="Show one team or one squad (tip: click a team or squad header)"
            onChange={(e) => {
              const [t, sq] = (e.target as HTMLSelectElement).value.split(':');
              store.setPrefs({
                teamFilter: Number(t) as TeamFilter,
                squadFilter: sq === '' ? null : Number(sq),
              });
            }}
          >
            <option value="0:">Everyone</option>
            {scopes.map((sc) => (
              <optgroup
                key={sc.team}
                label={'Team ' + sc.team + (sc.faction ? ' · ' + sc.faction : '')}
              >
                <option value={sc.team + ':'}>All of Team {sc.team}</option>
                {sc.squads.map((sq) => (
                  <option key={sq} value={sc.team + ':' + sq}>
                    {sq === 0 ? 'No squad' : 'Squad ' + sq}
                  </option>
                ))}
              </optgroup>
            ))}
            {prefs.squadFilter != null &&
            !scopes.some(
              (sc) => sc.team === prefs.teamFilter && sc.squads.includes(prefs.squadFilter!),
            ) ? (
              <option value={scopeValue}>
                Team {prefs.teamFilter} ·{' '}
                {prefs.squadFilter === 0 ? 'No squad' : 'Squad ' + prefs.squadFilter} (empty)
              </option>
            ) : null}
          </select>
        </label>
        {filtering ? (
          <button
            class="icon-btn"
            title="Show everyone"
            onClick={() => store.setPrefs({ teamFilter: 0, squadFilter: null })}
          >
            <Icon name="close" />
          </button>
        ) : null}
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
              <div
                class={'group-head' + (g.team ? ' head--click' : '')}
                title={
                  g.team ? 'Show only Team ' + g.team + ' (click again for everyone)' : undefined
                }
                onClick={g.team ? () => setScope(g.team!, null) : undefined}
              >
                <span class="swatch" />
                {g.label}
                <span class="n">{g.count}</span>
              </div>
              {g.squads.map((s) => (
                <div key={s.key}>
                  {s.label ? (
                    <div
                      class={'squad-head' + (g.team ? ' head--click' : '')}
                      title={g.team ? 'Show only this squad (click again for everyone)' : undefined}
                      onClick={
                        g.team && s.squad != null ? () => setScope(g.team!, s.squad) : undefined
                      }
                    >
                      {g.team ? <span class="sq-team">T{g.team}</span> : null}
                      <span class="sq-name">{s.label}</span>
                    </div>
                  ) : null}
                  {s.players.map((p) => (
                    <PlayerRow
                      key={p.bmId}
                      p={p}
                      store={store}
                      actions={actions}
                      open={openId === p.bmId}
                      focused={focused === p.bmId}
                      now={now}
                      onToggle={() => setOpenId(openId === p.bmId ? null : p.bmId)}
                      evidence={p.steamId64 ? evidence[p.steamId64] : undefined}
                      teamkillAt={teamkills[p.bmId] ?? null}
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
