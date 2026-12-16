import { Fragment } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { EvidenceEntry } from '../../evidence/model';
import type { UiActions } from '../actions';
import {
  formatPlayTime,
  formatVehicle,
  isRiskyJoin,
  joinFlashDelayMs,
  kitKind,
  kitName,
  vehicleKind,
  playerAttention,
  rowTimingStyle,
  teamkillBlinkDelayMs,
  type UiPlayer,
} from '../model';
import { scoreboardTeams, type ScoreboardTeam } from '../player-list';
import { useStore, type UiStore } from '../store';
import { CompactChips } from './chips';
import { ScrollLine } from './ScrollLine';
import { FeedPanel } from './FeedPanel';
import { Icon } from './icons';
import { KIT_ICONS } from '../kit-icons';
import { VEHICLE_ICONS } from '../vehicle-icons';
import { UI_ZOOM } from '../styles';
import { PlayerDetail } from './PlayerPanel';

/** Narrowest a team table or the feed may be dragged to. */
const MIN_PANE_PX = 260;
/** How far one arrow-key press moves the feed divider. */
const KEY_STEP_PX = 24;
/**
 * The feed's starting width, before anyone drags the divider. It is never
 * narrower than its whole toolbar (search, the six category icons and Filters)
 * on one line, so nothing stacks for a new install; on wide screens it grows to
 * give the search box room, but stays under 38% so the team tables keep theirs.
 */
const DEFAULT_FEED_MIN_PX = 470;
const DEFAULT_FEED_MAX_PX = 615;
/**
 * On a narrow window the feed gives way (down to this) rather than being cut
 * off at the edge: it shrinks once the team tables would drop under
 * `ROOMY_PANE_PX` each. Wider windows are unaffected.
 */
const NARROW_FEED_MIN_PX = 280;
const ROOMY_PANE_PX = 340;
/** What is left for the feed once both team tables have their roomy width. */
const SPARE = '100% - ' + (2 * ROOMY_PANE_PX + 7) + 'px';

/** Squad's map icon for a vehicle (white), picked from its name. */
function VehicleIcon({ name, title, cls }: { name: string; title?: string; cls: string }) {
  const kind = vehicleKind(name) ?? 'jeep';
  return (
    <span
      class={'vicon vicon--' + kind + ' ' + cls}
      style={{ '--vehicle-icon': 'url(' + VEHICLE_ICONS[kind] + ')' }}
      title={title}
      role="img"
      aria-label={title ?? name}
    />
  );
}

/**
 * A player's flag chips on one line. When they don't all fit, the line slides
 * slowly to the end and back so every flag can be read (it pauses on hover).
 */
function FlagStrip({ p }: { p: UiPlayer }) {
  return (
    <ScrollLine cls="sb-flags">
      <CompactChips p={p} />
    </ScrollLine>
  );
}

function ScoreRow({
  p,
  store,
  open,
  focused,
  evidence,
  actions,
  onToggle,
  teamkillAt,
}: {
  p: UiPlayer;
  store: UiStore;
  open: boolean;
  /** This player is being jumped to: scroll here once their details are open. */
  focused: boolean;
  evidence: EvidenceEntry | undefined;
  /** When this player last team-killed (ISO), if they have. */
  teamkillAt: string | null;
  actions: UiActions;
  onToggle: () => void;
}) {
  const att = playerAttention(p);
  const kind = kitKind(p.role, p.squadLeader);
  const vehicle = formatVehicle(p.vehicle);
  const kit = kitName(p.role);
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
    'sb-row',
    tkDelay != null ? 'row--tk-blink' : '',
    att ? 'sb-row--' + att.level : '',
    p.isAdmin ? 'sb-row--admin' : '',
    open ? 'sb-row--open' : '',
    flashDelay != null ? 'player--flash' + (isRiskyJoin(p) ? ' player--flash-red' : '') : '',
  ].join(' ');
  const why = att ? att.reasons.join(' · ') : undefined;

  return (
    <>
      <div
        ref={ref}
        class={cls}
        style={rowTimingStyle(flashDelay, tkDelay)}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        title={why}
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggle();
          }
        }}
      >
        <span
          class={'sb-kit sb-kit--' + kind}
          style={{ '--kit-icon': 'url(' + KIT_ICONS[kind] + ')' }}
          title={kit ?? undefined}
          aria-label={kit ?? undefined}
          role="img"
        />
        <span class="sb-name" title={p.name}>
          <ScrollLine cls="sb-name-text">{p.name}</ScrollLine>
          {vehicle ? (
            <VehicleIcon name={vehicle.name} title={'In ' + vehicle.name} cls="sb-in-vehicle" />
          ) : null}
        </span>
        {/* Kit first, then vehicle and seat when in one: "Rifleman · M1A2 · Gunner". */}
        <ScrollLine
          cls="sb-role"
          title={[kit, vehicle?.name, vehicle?.seat].filter(Boolean).join(' · ') || undefined}
        >
          <span>
            {kit ?? '—'}
            {vehicle ? <span class="sb-veh-name"> · {vehicle.name}</span> : null}
            {vehicle?.seat ? <span class="sb-seat"> · {vehicle.seat}</span> : null}
          </span>
        </ScrollLine>
        <FlagStrip p={p} />
        <span class={'sb-time' + (flashDelay != null ? ' sb-time--new' : '')}>
          {flashDelay != null ? 'New' : formatPlayTime(p.playTimeSec)}
        </span>
      </div>
      {open ? (
        <div class="sb-detail">
          <PlayerDetail p={p} store={store} actions={actions} evidence={evidence} />
        </div>
      ) : null}
    </>
  );
}

function TeamTable({
  t,
  store,
  openId,
  focused,
  evidence,
  actions,
  onToggle,
  searching,
  teamkills,
  flaggedOnly,
  onFlaggedOnly,
}: {
  t: ScoreboardTeam;
  store: UiStore;
  /** Show only this team's flagged players. */
  flaggedOnly: boolean;
  onFlaggedOnly: () => void;
  teamkills: Record<string, string>;
  openId: string | null;
  focused: string | null;
  evidence: Record<string, EvidenceEntry>;
  actions: UiActions;
  onToggle: (bmId: string) => void;
  searching: boolean;
}) {
  // Only while someone needs attention: at 0 the whole team shows again.
  const only = flaggedOnly && t.flagged.length > 0;
  const squads = only
    ? t.squads
        .map((sq) => ({ ...sq, players: sq.players.filter((p) => playerAttention(p)) }))
        .filter((sq) => sq.players.length > 0)
    : t.squads;
  return (
    <section class={'sb-pane sb-team sb-team--' + t.team} aria-label={'Team ' + t.team}>
      <div class="sb-team-head">
        <span class="sb-faction">{t.faction ?? 'Team ' + t.team}</span>
        <span class="sb-meta">
          Team {t.team} · {t.squadCount} {t.squadCount === 1 ? 'squad' : 'squads'}
        </span>
        {/* Always there (dimmed at 0), so the header never shifts. */}
        <button
          class="sb-flagged"
          aria-pressed={only}
          disabled={!t.flagged.length}
          title={
            !t.flagged.length
              ? 'Nobody on this team needs attention'
              : (only
                  ? 'Showing only players who need attention. Click to show everyone'
                  : 'Show only players who need attention') +
                ': ' +
                t.flagged.map((p) => p.name).join(', ')
          }
          onClick={onFlaggedOnly}
        >
          <Icon name="shield" />
          Attention {t.flagged.length}
        </button>
        <span class="sb-count">{t.count}</span>
      </div>
      <div class="sb-scroll">
        <div class="sb-cols">
          <span />
          <span>Player</span>
          <span>Kit / vehicle</span>
          <span class="sb-r">Flags</span>
          <span class="sb-r">Time</span>
        </div>
        {squads.length === 0 ? (
          <div class="empty">
            {searching || only ? 'No players match.' : 'No players on this team.'}
          </div>
        ) : (
          squads.map((sq) => (
            <Fragment key={sq.key}>
              <div class={'sb-squad' + (sq.squad === 0 ? ' sb-squad--none' : '')}>
                {sq.squad ? <span class="sb-no">{sq.squad}</span> : null}
                <span class="sb-sqname">{sq.squad ? 'Squad ' + sq.squad : 'No squad'}</span>
                {sq.name ? (
                  <ScrollLine cls="sb-sqlabel" title={'Squad name: ' + sq.name}>
                    {sq.name}
                  </ScrollLine>
                ) : null}
                {sq.vehicle ? (
                  <span class="sb-veh">
                    <VehicleIcon name={sq.vehicle} cls="sb-vicon" />
                    {sq.vehicle}
                  </span>
                ) : null}
                <span class="sb-n">{sq.players.length}</span>
              </div>
              {sq.players.map((p) => (
                <ScoreRow
                  key={p.bmId}
                  p={p}
                  store={store}
                  open={openId === p.bmId}
                  focused={focused === p.bmId}
                  evidence={p.steamId64 ? evidence[p.steamId64] : undefined}
                  actions={actions}
                  onToggle={() => onToggle(p.bmId)}
                  teamkillAt={teamkills[p.bmId] ?? null}
                />
              ))}
            </Fragment>
          ))
        )}
      </div>
    </section>
  );
}

/**
 * Grid template for the three panes. Saved widths act as proportions, so the
 * layout keeps its shape when the window is resized.
 */
export function scoreboardTemplate(feedWidth: number | null): string {
  const team = 'minmax(' + MIN_PANE_PX + 'px, 1fr)';
  // The teams always split the rest evenly and never go below their minimum;
  // the feed gives way first when the window is narrow.
  const feed = feedWidth
    ? 'minmax(' + MIN_PANE_PX + 'px, ' + Math.round(feedWidth) + 'px)'
    : 'minmax(clamp(' +
      NARROW_FEED_MIN_PX +
      'px, ' +
      SPARE +
      ', ' +
      DEFAULT_FEED_MIN_PX +
      'px), min(' +
      DEFAULT_FEED_MAX_PX +
      'px, 38%, max(' +
      NARROW_FEED_MIN_PX +
      'px, ' +
      SPARE +
      ')))';
  return team + ' ' + team + ' 7px ' + feed;
}

/**
 * Scoreboard view: both teams side by side as squad-by-squad tables, then the
 * live feed. The divider before the feed can be dragged (double-click resets).
 */
export function ScoreboardView({ store, actions }: { store: UiStore; actions: UiActions }) {
  const players = useStore(store, (s) => s.players);
  const query = useStore(store, (s) => s.prefs.playerQuery);
  const evidence = useStore(store, (s) => s.evidence);
  const focused = useStore(store, (s) => s.focusedPlayer);
  const teamkills = useStore(store, (s) => s.teamkills);
  const saved = useStore(store, (s) => s.scoreboardFeedWidth);
  const [openId, setOpenId] = useState<string | null>(null);
  /** Teams showing only their flagged players. */
  const [flaggedOnly, setFlaggedOnly] = useState<Record<number, boolean>>({});
  // A jump from the feed opens that player's details (and shows everyone again,
  // so the player can't be hidden by "flagged only").
  useEffect(() => {
    if (!focused) return;
    setOpenId(focused);
    setFlaggedOnly({});
  }, [focused]);
  /** Feed width while the divider is being dragged (px), before it is saved. */
  const [dragging, setDragging] = useState<number | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  const squadNames = useStore(store, (s) => s.squadNames);
  const teams = useMemo(
    () => scoreboardTeams(players, query, squadNames),
    [players, query, squadNames],
  );

  /** The feed's width now and the widest it may get, in the dashboard's own px. */
  const feedBounds = (): { start: number; max: number } | null => {
    const body = bodyRef.current;
    const feed = feedRef.current;
    if (!body || !feed) return null;
    // Screen pixels → the dashboard's own (scaled) CSS pixels.
    return {
      start: feed.getBoundingClientRect().width / UI_ZOOM,
      max: Math.max(
        MIN_PANE_PX,
        body.getBoundingClientRect().width / UI_ZOOM - 7 - 2 * MIN_PANE_PX,
      ),
    };
  };

  /** Arrow keys move the divider a step; Enter resets it (like a double-click). */
  const onSplitKey = (e: KeyboardEvent): void => {
    if (e.key === 'Enter') {
      e.preventDefault();
      actions.saveScoreboardFeedWidth(null);
      return;
    }
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const b = feedBounds();
    if (!b) return;
    e.preventDefault();
    // The divider sits left of the feed: moving it left makes the feed wider.
    const step = e.key === 'ArrowLeft' ? KEY_STEP_PX : -KEY_STEP_PX;
    const next = Math.round(Math.min(b.max, Math.max(MIN_PANE_PX, b.start + step)));
    actions.saveScoreboardFeedWidth(next);
  };

  const startDrag = (e: PointerEvent): void => {
    const b = feedBounds();
    if (!b) return;
    e.preventDefault();
    const { start, max } = b;
    const x0 = e.clientX;
    let latest = start;
    const move = (ev: PointerEvent): void => {
      latest = Math.min(max, Math.max(MIN_PANE_PX, start - (ev.clientX - x0) / UI_ZOOM));
      setDragging(latest);
    };
    const up = (): void => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setDragging(null);
      if (latest !== start) actions.saveScoreboardFeedWidth(Math.round(latest));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const table = (t: ScoreboardTeam) => (
    <TeamTable
      t={t}
      store={store}
      openId={openId}
      focused={focused}
      evidence={evidence}
      actions={actions}
      onToggle={(id) => setOpenId(openId === id ? null : id)}
      searching={query.trim() !== ''}
      teamkills={teamkills}
      flaggedOnly={!!flaggedOnly[t.team]}
      onFlaggedOnly={() => setFlaggedOnly({ ...flaggedOnly, [t.team]: !flaggedOnly[t.team] })}
    />
  );

  return (
    <div
      ref={bodyRef}
      class={'sb-body' + (dragging != null ? ' sb-body--dragging' : '')}
      style={{ gridTemplateColumns: scoreboardTemplate(dragging ?? saved) }}
    >
      {table(teams[0])}
      {table(teams[1])}
      <div
        class={'sb-split' + (dragging != null ? ' sb-split--drag' : '')}
        role="separator"
        aria-orientation="vertical"
        aria-label="Feed width"
        tabIndex={0}
        title="Drag to resize the feed. Double-click to reset (arrow keys and Enter work too)."
        onPointerDown={startDrag}
        onKeyDown={onSplitKey}
        onDblClick={() => actions.saveScoreboardFeedWidth(null)}
      />
      <div ref={feedRef} class="sb-pane sb-feed">
        <FeedPanel store={store} actions={actions} />
      </div>
    </div>
  );
}
