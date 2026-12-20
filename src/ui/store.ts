import { colorBlindModeFrom, type ColorBlindMode } from '../cbl/colors';
import type { EvidenceEntry } from '../evidence/model';
import { useLayoutEffect, useState } from 'preact/hooks';
import {
  stampFeedEvent,
  type ChatChannel,
  type FeedCategory,
  type UiFeedEvent,
  type UiPlayer,
} from './model';
import { filterPlayers, matchesQuery, playerHaystack } from './player-list';
import { withAdminCalls, type AdminCall } from './admin-calls';

/**
 * Tiny observable store for the dashboard UI. Data adapters push players and feed
 * events in; components subscribe through `useStore`. No framework state library on
 * purpose — the userscript should stay small.
 */

export type PlayerView = 'all' | 'attention' | 'admins' | 'disconnected';
/** Team filter: 0 = both teams. */
export type TeamFilter = 0 | 1 | 2;
/**
 * How the player list is arranged. Team and Squad also group (Squad nests
 * squads inside teams); Name and Newest are flat lists.
 */
export type SortBy = 'team' | 'squad' | 'name' | 'recent';
/**
 * Which dashboard shows: Remastered (`'new'`, kept as the stored value so saved
 * choices survive), Scoreboard, or Battlemetrics' own Classic page (our top bar
 * stays in all three).
 */
export type DashboardView = 'new' | 'scoreboard' | 'classic';
type ConnectionState = 'connecting' | 'live' | 'stale';

export interface UiPrefs {
  playerView: PlayerView;
  sortBy: SortBy;
  teamFilter: TeamFilter;
  /** Squad number to show; 0 = players in no squad; null = every squad. */
  squadFilter: number | null;
  playerQuery: string;
  feedQuery: string;
  /** Categories shown in the feed. */
  feedShown: Record<FeedCategory, boolean>;
  /** Show trigger/bot lines dimmed instead of normal. */
  dimTrigger: boolean;
  /** Chat channels shown when Chat is on. */
  chatChannels: Record<ChatChannel, boolean>;
  /** No flashing or blinking: joins and team kills get a steady tint that fades instead. */
  noFlash: boolean;
  /** Colour-blind mode: every dashboard colour (and the CBL scale) switches to that type's palette. */
  colorBlind: ColorBlindMode;
  /** No popup, pulse or tab-title count for !admin requests; the button still counts. */
  quietCalls: boolean;
}

export interface UiState {
  serverName: string;
  serverLabel: string | null;
  serverAccent: string;
  playerCount: number | null;
  maxPlayers: number | null;
  /** Current map / layer, from the server's match details. */
  map: string | null;
  /** Players waiting to join (public + reserved queue). */
  queue: number | null;
  /** Scoreboard feed width in px; the teams split the rest. null = default. */
  scoreboardFeedWidth: number | null;
  connection: ConnectionState;
  players: UiPlayer[];
  feed: UiFeedEvent[];
  /** Latest team kill (ISO time from the feed) by each killer's bmId. */
  teamkills: Record<string, string>;
  /** Names players gave their squads, from "created squad" lines (see `SquadNames`). */
  squadNames: SquadNames;
  prefs: UiPrefs;
  /** bmId of a player being jumped to (scroll to them, open their details); cleared a moment later. */
  focusedPlayer: string | null;
  view: DashboardView;
  /** Ban evidence (archived Steam profiles) by SteamID64. */
  evidence: Record<string, EvidenceEntry>;
  /** Height of Battlemetrics' console pinned under the feed (0 = none). */
  consoleHeight: number;
  toast: string | null;
  /** How the toast reads: a plain note, a done action (green) or a failed one (red, stays longer). */
  toastTone: ToastTone;
  /** The admin has saved a Battlemetrics API token (Mod Tools work). */
  apiTokenSet: boolean;
  /** Why the saved token failed its check when it was saved (stays until it's replaced or removed). */
  apiTokenProblem: string | null;
  /** bmId of the player whose Mod Tools panel is open. */
  adminPanelFor: string | null;
  /** Mod Tools actions waiting on Battlemetrics, as `bmId:kind` (one at a time each). */
  adminSending: string[];
  /** Players' !admin calls, newest first (see `withAdminCalls`). */
  adminCalls: AdminCall[];
  /** Calls after this (ISO) are new to the admin; the page's history from before it opened isn't. */
  callsSeenAt: string;
  /** Calls the admin marked done, by id. */
  callsDone: string[];
}

export type ToastTone = 'info' | 'ok' | 'err' | 'call';
const TOAST_MS: Record<ToastTone, number> = { info: 1_600, ok: 3_000, err: 7_000, call: 8_000 };

const FEED_LIMIT = 600;
/** How long a jump stays "in progress" (long enough for the list to redraw and scroll). */
const FOCUS_MS = 1_000;

const DEFAULT_PREFS: UiPrefs = {
  playerView: 'all',
  sortBy: 'team',
  teamFilter: 0,
  squadFilter: null,
  playerQuery: '',
  feedQuery: '',
  feedShown: {
    teamkill: true,
    admin: true,
    chat: true,
    squad: true,
    joinleave: true,
    trigger: true,
    system: false,
  },
  dimTrigger: true,
  chatChannels: { all: true, team: true, squad: true, admin: true },
  noFlash: false,
  colorBlind: 'off',
  quietCalls: false,
};

/**
 * The preferences kept between visits: feed filters, the player list's view,
 * sort and team, and the display settings. Searches and the squad filter are left out on purpose (they
 * belong to the moment and the match).
 */
type SavedPrefs = Pick<
  UiPrefs,
  | 'playerView'
  | 'sortBy'
  | 'teamFilter'
  | 'feedShown'
  | 'chatChannels'
  | 'dimTrigger'
  | 'noFlash'
  | 'colorBlind'
  | 'quietCalls'
>;

export function prefsToSave(p: UiPrefs): SavedPrefs {
  return {
    playerView: p.playerView,
    sortBy: p.sortBy,
    teamFilter: p.teamFilter,
    feedShown: p.feedShown,
    chatChannels: p.chatChannels,
    dimTrigger: p.dimTrigger,
    noFlash: p.noFlash,
    colorBlind: p.colorBlind,
    quietCalls: p.quietCalls,
  };
}

const PLAYER_VIEWS: readonly PlayerView[] = ['all', 'attention', 'admins', 'disconnected'];
const SORTS: readonly SortBy[] = ['team', 'squad', 'name', 'recent'];

/** Only the known on/off keys, each a boolean; anything else keeps its default. */
function mergeSwitches<K extends string>(
  base: Record<K, boolean>,
  raw: unknown,
): Record<K, boolean> {
  const out = { ...base };
  if (raw && typeof raw === 'object') {
    for (const k of Object.keys(base) as K[]) {
      const v = (raw as Record<string, unknown>)[k];
      if (typeof v === 'boolean') out[k] = v;
    }
  }
  return out;
}

/**
 * Saved preferences checked field by field, so an old or damaged save can't break
 * the dashboard: unknown values fall back to the defaults.
 */
export function restorePrefs(raw: unknown): UiPrefs {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_PREFS;
  return {
    ...d,
    playerView: PLAYER_VIEWS.includes(r.playerView as PlayerView)
      ? (r.playerView as PlayerView)
      : d.playerView,
    sortBy: SORTS.includes(r.sortBy as SortBy) ? (r.sortBy as SortBy) : d.sortBy,
    teamFilter: r.teamFilter === 1 || r.teamFilter === 2 ? r.teamFilter : 0,
    feedShown: mergeSwitches(d.feedShown, r.feedShown),
    chatChannels: mergeSwitches(d.chatChannels, r.chatChannels),
    dimTrigger: typeof r.dimTrigger === 'boolean' ? r.dimTrigger : d.dimTrigger,
    noFlash: typeof r.noFlash === 'boolean' ? r.noFlash : d.noFlash,
    colorBlind: colorBlindModeFrom(r.colorBlind),
    quietCalls: typeof r.quietCalls === 'boolean' ? r.quietCalls : d.quietCalls,
  };
}

/** Squad names by `"<team>:<squad number>"`, with the time the squad was created. */
export type SquadNames = Record<string, { name: string; at: string }>;

/** Squad names with these events' "created squad" lines added: the newest per team + number wins. */
function withSquadNames(names: SquadNames, events: UiFeedEvent[]): SquadNames {
  let out = names;
  for (const e of events) {
    const team = e.player?.team;
    if (!e.squad || (team !== 1 && team !== 2)) continue;
    const key = team + ':' + e.squad.id;
    const known = out[key];
    if (known && known.at >= e.at) continue;
    // A new object only when a name changes, so the lists don't redraw for nothing.
    if (out === names) out = { ...names };
    out[key] = { name: e.squad.name, at: e.at };
  }
  return out;
}

type Listener = () => void;

export class UiStore {
  private state: UiState;
  private listeners = new Set<Listener>();
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private focusTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(initial?: Partial<UiState>) {
    this.state = {
      serverName: '',
      serverLabel: null,
      serverAccent: '#64748b',
      playerCount: null,
      maxPlayers: null,
      map: null,
      queue: null,
      scoreboardFeedWidth: null,
      connection: 'connecting',
      players: [],
      feed: [],
      teamkills: {},
      squadNames: {},
      prefs: DEFAULT_PREFS,
      focusedPlayer: null,
      view: 'new',
      consoleHeight: 0,
      evidence: {},
      toast: null,
      toastTone: 'info',
      apiTokenSet: false,
      apiTokenProblem: null,
      adminPanelFor: null,
      adminSending: [],
      adminCalls: [],
      callsSeenAt: new Date().toISOString(),
      callsDone: [],
      ...initial,
    };
  }

  get(): UiState {
    return this.state;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  set(patch: Partial<UiState>): void {
    this.state = { ...this.state, ...patch };
    // One failing listener must not stop the others (the feed and roster would freeze).
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch (err) {
        console.error('[BM RCON Buddy] update failed', err);
      }
    });
  }

  setPrefs(patch: Partial<UiPrefs>): void {
    this.set({ prefs: { ...this.state.prefs, ...patch } });
  }

  /** Append feed events (deduped by id, oldest first, capped at FEED_LIMIT). */
  addFeed(events: UiFeedEvent[]): void {
    if (!events.length) return;
    const seen = new Set(this.state.feed.map((e) => e.id));
    const fresh = events.filter((e) => !seen.has(e.id));
    if (!fresh.length) return;
    const feed = this.state.feed.concat(fresh);
    feed.sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0));
    // A new object only when a team kill arrives, so rows don't redraw on every line.
    let teamkills = this.state.teamkills;
    for (const e of fresh) {
      const killer = e.category === 'teamkill' ? e.player?.bmId : null;
      if (killer && !(teamkills[killer] >= e.at)) {
        if (teamkills === this.state.teamkills) teamkills = { ...teamkills };
        teamkills[killer] = e.at;
      }
    }
    const inOrder = fresh.slice().sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0));
    this.set({
      feed: feed.length > FEED_LIMIT ? feed.slice(feed.length - FEED_LIMIT) : feed,
      teamkills,
      squadNames: withSquadNames(this.state.squadNames, fresh),
      adminCalls: withAdminCalls(this.state.adminCalls, inOrder),
    });
  }

  /**
   * Feed lines that arrived before the first roster (the page's history often
   * does) carry no team or admin mark, so their names had no colour and their
   * "created squad" lines named no squad. Stamp them now that players are known.
   */
  restampFeed(): void {
    const players = this.state.players;
    const unstamped = (ref: UiFeedEvent['player']): boolean => !!ref && ref.team === undefined;
    const restamped: UiFeedEvent[] = [];
    const feed = this.state.feed.map((ev) => {
      if (!unstamped(ev.player) && !unstamped(ev.target)) return ev;
      const next = stampFeedEvent(ev, players);
      if (next.player?.team === ev.player?.team && next.target?.team === ev.target?.team) return ev;
      restamped.push(next);
      return next;
    });
    if (!restamped.length) return;
    this.set({ feed, squadNames: withSquadNames(this.state.squadNames, restamped) });
  }

  /** Replace or merge players by bmId. */
  upsertPlayers(players: UiPlayer[], replaceAll = false): void {
    if (replaceAll) {
      this.set({ players });
      return;
    }
    const byId = new Map(this.state.players.map((p) => [p.bmId, p]));
    for (const p of players) byId.set(p.bmId, { ...byId.get(p.bmId), ...p });
    this.set({ players: [...byId.values()] });
  }

  /**
   * Jump to a connected player: scroll to their row and open their details. If
   * the search, the view (Attention / Admins / Disconnected) or the team / squad
   * filter is hiding them, only what hides them is cleared, so the jump always
   * lands. The Scoreboard has no view or team filter, so only its search counts.
   * The jump is forgotten a moment later, so nothing scrolls again on its own
   * and jumping to the same player again works.
   */
  focusPlayer(p: UiPlayer): void {
    const prefs = this.state.prefs;
    const names = this.state.squadNames;
    const patch: Partial<UiPrefs> = {};
    if (!matchesQuery(playerHaystack(p, names), prefs.playerQuery)) patch.playerQuery = '';
    if (this.state.view !== 'scoreboard') {
      const where = { team: prefs.teamFilter, squad: prefs.squadFilter };
      if (!filterPlayers([p], prefs.playerView, '').length) patch.playerView = 'all';
      if (!filterPlayers([p], 'all', '', where).length) {
        patch.teamFilter = 0;
        patch.squadFilter = null;
      }
    }
    if (this.focusTimer) clearTimeout(this.focusTimer);
    this.set({
      focusedPlayer: p.bmId,
      ...(Object.keys(patch).length ? { prefs: { ...prefs, ...patch } } : {}),
    });
    this.focusTimer = setTimeout(() => this.set({ focusedPlayer: null }), FOCUS_MS);
  }

  showToast(text: string, tone: ToastTone = 'info'): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.set({ toast: text, toastTone: tone });
    this.toastTimer = setTimeout(() => this.set({ toast: null }), TOAST_MS[tone]);
  }
}

/** Subscribe a component to a slice of the store. */
export function useStore<T>(store: UiStore, select: (s: UiState) => T): T {
  const [value, setValue] = useState(() => select(store.get()));
  // Layout effect: subscribe right after render (a passive effect waits for a
  // paint, and a click in between would be missed until the next update).
  useLayoutEffect(() => {
    const update = (): void => setValue(() => select(store.get()));
    update();
    return store.subscribe(update);
    // `select` is expected to be stable per call site, so only the store is a dep.
  }, [store]);
  return value;
}
