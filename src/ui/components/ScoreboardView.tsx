import { Fragment } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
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
import { FeedPanel } from './FeedPanel';
import { Icon } from './icons';
import { KIT_ICONS } from '../kit-icons';
import { VEHICLE_ICONS } from '../vehicle-icons';
import { UI_ZOOM } from '../styles';
import { PlayerDetail } from './PlayerPanel';

/** Narrowest a team table or the feed may be dragged to. */
const MIN_PANE_PX = 260;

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

/** Scroll speed for a flag list too long for its cell, in pixels per second. */
const FLAG_SCROLL_PX_PER_SEC = 25;

/**
 * A player's flag chips on one line. When they don't all fit, the line slides
 * slowly to the end and back so every flag can be read (it pauses on hover).
 */
function FlagStrip({ p }: { p: UiPlayer }) {
  const box = useRef<HTMLSpanElement>(null);
  const track = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);

  useLayoutEffect(() => {
    const measure = (): void => {
      if (!box.current || !track.current) return;
      const over = Math.max(0, Math.ceil(track.current.scrollWidth - box.current.clientWidth));
      setShift((prev) => (prev === over ? prev : over));
    };
    measure();
    if (typeof ResizeObserver === 'undefined' || !box.current) return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(box.current);
    return () => ro.disconnect();
  });

  const style =
    shift > 0
      ? {
          '--sb-shift': -shift + 'px',
          '--sb-scroll-time': Math.max(4, Math.round(shift / FLAG_SCROLL_PX_PER_SEC) + 3) + 's',
        }
      : undefined;
  return (
    <span ref={box} class={'sb-flags' + (shift > 0 ? ' sb-flags--scroll' : '')} style={style}>
      <span ref={track} class="sb-flags-track">
        <CompactChips p={p} />
      </span>
    </span>
  );
}

function ScoreRow({
  p,
  open,
  focused,
  evidence,
  actions,
  onToggle,
  teamkillAt,
}: {
  p: UiPlayer;
  open: boolean;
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
    if (focused && ref.current) ref.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [focused]);

  const cls = [
    'sb-row',
    tkDelay != null ? 'row--tk-blink' : '',
    att ? 'sb-row--' + att.level : '',
    p.isAdmin ? 'sb-row--admin' : '',
    open ? 'sb-row--open' : '',
    focused ? 'sb-row--focused' : '',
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
          <span class="sb-name-text">{p.name}</span>
          {vehicle ? (
            <VehicleIcon name={vehicle.name} title={'In ' + vehicle.name} cls="sb-in-vehicle" />
          ) : null}
        </span>
        {/* Kit first, then vehicle and seat when in one: "Rifleman · M1A2 · Gunner". */}
        <span
          class="sb-role"
          title={[kit, vehicle?.name, vehicle?.seat].filter(Boolean).join(' · ') || undefined}
        >
          {kit ?? '—'}
          {vehicle ? <span class="sb-veh-name"> · {vehicle.name}</span> : null}
          {vehicle?.seat ? <span class="sb-seat"> · {vehicle.seat}</span> : null}
        </span>
        <FlagStrip p={p} />
        <span class={'sb-time' + (flashDelay != null ? ' sb-time--new' : '')}>
          {flashDelay != null ? 'new' : formatPlayTime(p.playTimeSec)}
        </span>
      </div>
      {open ? (
        <div class="sb-detail">
          <PlayerDetail
            p={p}
            actions={actions}
            evidence={evidence}
            onActions={() => actions.openActions(p.bmId)}
          />
        </div>
      ) : null}
    </>
  );
}

function TeamTable({
  t,
  openId,
  focused,
  evidence,
  actions,
  onToggle,
  searching,
  teamkills,
}: {
  t: ScoreboardTeam;
  teamkills: Record<string, string>;
  openId: string | null;
  focused: string | null;
  evidence: Record<string, EvidenceEntry>;
  actions: UiActions;
  onToggle: (bmId: string) => void;
  searching: boolean;
}) {
  return (
    <section class={'sb-pane sb-team sb-team--' + t.team} aria-label={'Team ' + t.team}>
      <div class="sb-team-head">
        <span class="sb-faction">{t.faction ?? 'Team ' + t.team}</span>
        <span class="sb-meta">
          Team {t.team} · {t.squadCount} {t.squadCount === 1 ? 'squad' : 'squads'}
        </span>
        {t.flagged.length ? (
          <span class="sb-flagged" title={t.flagged.map((p) => p.name).join(', ')}>
            <Icon name="shield" />
            {t.flagged.length} flagged
          </span>
        ) : null}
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
        {t.squads.length === 0 ? (
          <div class="empty">{searching ? 'No players match.' : 'No players on this team.'}</div>
        ) : (
          t.squads.map((sq) => (
            <Fragment key={sq.key}>
              <div class={'sb-squad' + (sq.squad === 0 ? ' sb-squad--none' : '')}>
                {sq.squad ? <span class="sb-no">{sq.squad}</span> : null}
                <span class="sb-sqname">{sq.squad ? 'Squad ' + sq.squad : 'No squad'}</span>
                {sq.name ? (
                  <span class="sb-sqlabel" title={'Squad name: ' + sq.name}>
                    {sq.name}
                  </span>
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
    : 'minmax(300px, 380px)';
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
  /** Feed width while the divider is being dragged (px), before it is saved. */
  const [dragging, setDragging] = useState<number | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  const squadNames = useStore(store, (s) => s.squadNames);
  const teams = useMemo(
    () => scoreboardTeams(players, query, squadNames),
    [players, query, squadNames],
  );

  const startDrag = (e: PointerEvent): void => {
    const body = bodyRef.current;
    const feed = feedRef.current;
    if (!body || !feed) return;
    e.preventDefault();
    // Screen pixels → the dashboard's own (scaled) CSS pixels.
    const start = feed.getBoundingClientRect().width / UI_ZOOM;
    const max = Math.max(
      MIN_PANE_PX,
      body.getBoundingClientRect().width / UI_ZOOM - 7 - 2 * MIN_PANE_PX,
    );
    const x0 = e.clientX;
    let latest = start;
    const move = (ev: PointerEvent): void => {
      latest = Math.min(max, Math.max(MIN_PANE_PX, start - (ev.clientX - x0) / UI_ZOOM));
      setDragging(latest);
    };
    const up = (): void => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setDragging(null);
      if (latest !== start) actions.saveScoreboardFeedWidth(Math.round(latest));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const table = (t: ScoreboardTeam) => (
    <TeamTable
      t={t}
      openId={openId}
      focused={focused}
      evidence={evidence}
      actions={actions}
      onToggle={(id) => setOpenId(openId === id ? null : id)}
      searching={query.trim() !== ''}
      teamkills={teamkills}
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
        title="Drag to resize the feed · double-click to reset"
        onPointerDown={startDrag}
        onDblClick={() => actions.saveScoreboardFeedWidth(null)}
      />
      <div ref={feedRef} class="sb-pane sb-feed">
        <FeedPanel store={store} actions={actions} />
      </div>
    </div>
  );
}
