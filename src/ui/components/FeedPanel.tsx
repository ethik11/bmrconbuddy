import { createContext } from 'preact';
import { useContext, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { UiActions } from '../actions';
import {
  isAdminMessage,
  type ChatChannel,
  type FeedCategory,
  type FeedPlayerRef,
  type UiFeedEvent,
} from '../model';
import { matchesQuery } from '../player-list';
import { useStore, type UiStore } from '../store';
import { Icon, type IconName } from './icons';

/** Category toggles shown as icon buttons, most important first. System lines are in Filters. */
const FEED_CATEGORIES: {
  id: FeedCategory;
  label: string;
  icon: IconName;
  color: string;
  title: string;
}[] = [
  {
    id: 'teamkill',
    label: 'Team kills',
    icon: 'crosshair',
    color: 'var(--red)',
    title: 'Team kills',
  },
  {
    id: 'admin',
    label: 'Admin',
    icon: 'shield',
    color: 'var(--yellow)',
    title: 'Admin actions: warns, kicks, bans, admin camera',
  },
  { id: 'chat', label: 'Chat', icon: 'chat', color: 'var(--blue)', title: 'Player chat' },
  { id: 'squad', label: 'Squads', icon: 'users', color: '#c084fc', title: 'Squads created' },
  {
    id: 'joinleave',
    label: 'Joins & leaves',
    icon: 'swap',
    color: '#94a3b8',
    title: 'Players joining and leaving',
  },
  {
    id: 'trigger',
    label: 'Triggers',
    icon: 'bolt',
    color: '#64748b',
    title: 'Automatic trigger / bot lines',
  },
];

const CHANNELS: { id: ChatChannel; label: string }[] = [
  { id: 'all', label: 'All chat' },
  { id: 'team', label: 'Team chat' },
  { id: 'squad', label: 'Squad chat' },
  { id: 'admin', label: 'Admin chat' },
];

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const fullFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'medium' });

/** Lets feed names open profiles without threading actions through every line. */
const ActionsContext = createContext<UiActions | null>(null);

/**
 * A player name in the feed. Connected: jump to them in the player list.
 * Disconnected (or never seen): open their Battlemetrics profile in a new tab.
 */
function Who({ who, store }: { who: FeedPlayerRef; store: UiStore }) {
  const actions = useContext(ActionsContext);
  const focus = (): void => {
    const s = store.get();
    const match =
      (who.bmId && s.players.find((p) => p.bmId === who.bmId)) ||
      s.players.find((p) => p.name.trim() === who.name.trim());
    if (match && !match.leftAt) {
      store.set({ focusedPlayer: match.bmId });
      return;
    }
    const bmId = who.bmId || match?.bmId;
    if (bmId && actions) {
      window.open(actions.profileUrl(bmId), '_blank', 'noopener');
    } else {
      store.showToast(who.name + ' is not connected');
    }
  };
  const cls =
    'who' + (who.team ? ' who--team' + who.team : '') + (who.isAdmin ? ' who--admin' : '');
  return (
    <span
      class={cls}
      role="button"
      tabIndex={0}
      title="Show in player list (opens their Battlemetrics profile if they left)"
      onClick={focus}
      onKeyDown={(e) => e.key === 'Enter' && focus()}
    >
      {who.name || 'Unknown'}
    </span>
  );
}

function stripLead(text: string, name: string): string {
  const t = text.trimStart();
  const n = name.trim();
  return n && t.indexOf(n) === 0 ? t.slice(n.length) : ' ' + t;
}

function EventBody({ ev, store }: { ev: UiFeedEvent; store: UiStore }) {
  switch (ev.category) {
    case 'chat':
      return (
        <>
          <span class={'tag tag--' + (ev.channel || 'all')}>{ev.channel || 'all'}</span>
          {ev.player ? <Who who={ev.player} store={store} /> : null}: {ev.text}
        </>
      );
    case 'teamkill':
      return (
        <>
          <span class="tag tag--tk">TK</span>
          {ev.player ? <Who who={ev.player} store={store} /> : 'Someone'} team killed{' '}
          {ev.target ? <Who who={ev.target} store={store} /> : 'someone'}
        </>
      );
    case 'joinleave':
      return (
        <>
          {ev.player ? <Who who={ev.player} store={store} /> : null}
          {ev.joined ? ' joined' : ' left'}
        </>
      );
    default:
      if (ev.player && ev.player.name) {
        const i = ev.text.indexOf(ev.player.name);
        if (i !== -1) {
          return (
            <>
              {ev.text.slice(0, i)}
              <Who who={ev.player} store={store} />
              {ev.text.slice(i + ev.player.name.length)}
            </>
          );
        }
        return (
          <>
            <Who who={ev.player} store={store} />
            {stripLead(ev.text, ev.player.name)}
          </>
        );
      }
      return <>{ev.text}</>;
  }
}

function searchText(ev: UiFeedEvent): string {
  return [ev.text, ev.player?.name, ev.target?.name].filter(Boolean).join(' ').toLowerCase();
}

/** Category toggles plus a "More" menu for the less-used options. */
/**
 * Feed filters in the search row: one icon button per category (click toggles,
 * double-click shows only that one) and a Filters menu with everything — the
 * same categories with counts, system messages, chat channels and display.
 */
function FeedFilterBar({
  store,
  counts,
}: {
  store: UiStore;
  counts: Partial<Record<FeedCategory, number>>;
}) {
  const prefs = useStore(store, (s) => s.prefs);
  const [open, setOpen] = useState(false);
  const shown = prefs.feedShown;
  const hidden =
    FEED_CATEGORIES.filter((c) => !shown[c.id]).length +
    CHANNELS.filter((c) => !prefs.chatChannels[c.id]).length;
  const allOn = hidden === 0;

  const toggle = (id: FeedCategory): void =>
    store.setPrefs({ feedShown: { ...shown, [id]: !shown[id] } });
  /** Show only this category (or everything again if it already is the only one). */
  const solo = (id: FeedCategory): void => {
    const only = FEED_CATEGORIES.every((c) => shown[c.id] === (c.id === id));
    const next = { ...shown };
    for (const c of FEED_CATEGORIES) next[c.id] = only ? true : c.id === id;
    store.setPrefs({ feedShown: next });
  };
  const showAll = (): void => {
    const next = { ...shown };
    for (const c of FEED_CATEGORIES) next[c.id] = true;
    const channels = { ...prefs.chatChannels };
    for (const c of CHANNELS) channels[c.id] = true;
    store.setPrefs({ feedShown: next, chatChannels: channels });
  };

  return (
    <>
      <div class="cat-icons" role="group" aria-label="Feed categories">
        {FEED_CATEGORIES.map((c) => (
          <button
            key={c.id}
            class="cat-icon"
            style={{ '--cat': c.color }}
            aria-pressed={shown[c.id]}
            aria-label={c.label}
            title={c.title + ' — click to show/hide, double-click to show only these'}
            onClick={() => toggle(c.id)}
            onDblClick={() => solo(c.id)}
          >
            <Icon name={c.icon} />
          </button>
        ))}
      </div>
      <div class="more">
        <button
          class={'btn btn--sm filters-btn' + (allOn ? '' : ' btn--custom')}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          title="All feed filters"
        >
          <Icon name="filter" /> Filters
          {hidden ? <span class="badge-hidden">{hidden} hidden</span> : null}
          <Icon name="chevron" />
        </button>
        {open ? (
          <>
            <div class="more-scrim" onClick={() => setOpen(false)} />
            <div class="more-menu filters-menu" role="menu">
              <div class="more-title">
                Show
                {!allOn ? (
                  <button class="link-btn" onClick={showAll}>
                    Show all
                  </button>
                ) : null}
              </div>
              {FEED_CATEGORIES.map((c) => (
                <label key={c.id} class="more-item">
                  <input type="checkbox" checked={shown[c.id]} onChange={() => toggle(c.id)} />
                  <span class="cat-dot" style={{ '--cat': c.color }} />
                  {c.label}
                  <span class="count">{counts[c.id] ?? 0}</span>
                </label>
              ))}
              <label class="more-item">
                <input type="checkbox" checked={shown.system} onChange={() => toggle('system')} />
                <span class="cat-dot" style={{ '--cat': 'var(--muted)' }} />
                System messages
                <span class="count">{counts.system ?? 0}</span>
              </label>
              <div class="more-title">Chat channels</div>
              <div class="chan-row">
                {CHANNELS.map((c) => (
                  <button
                    key={c.id}
                    class="chan"
                    aria-pressed={prefs.chatChannels[c.id]}
                    title={c.label}
                    onClick={() =>
                      store.setPrefs({
                        chatChannels: { ...prefs.chatChannels, [c.id]: !prefs.chatChannels[c.id] },
                      })
                    }
                  >
                    {c.label.replace(/ chat$/, '')}
                  </button>
                ))}
              </div>
              <div class="more-title">Display</div>
              <label class="more-item">
                <input
                  type="checkbox"
                  checked={prefs.dimTrigger}
                  onChange={() => store.setPrefs({ dimTrigger: !prefs.dimTrigger })}
                />
                Dim trigger lines
              </label>
            </div>
          </>
        ) : null}
      </div>
    </>
  );
}

export function FeedPanel({ store, actions }: { store: UiStore; actions: UiActions }) {
  const feed = useStore(store, (s) => s.feed);
  const prefs = useStore(store, (s) => s.prefs);
  const consoleHeight = useStore(store, (s) => s.consoleHeight);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(true);
  const [seenCount, setSeenCount] = useState(0);

  const visible = useMemo(
    () =>
      feed.filter(
        (ev) =>
          prefs.feedShown[ev.category] &&
          (ev.category !== 'chat' || !ev.channel || prefs.chatChannels[ev.channel]) &&
          matchesQuery(searchText(ev), prefs.feedQuery),
      ),
    [feed, prefs.feedShown, prefs.chatChannels, prefs.feedQuery],
  );

  // Follow the newest line unless the admin scrolled up to read. Our own scrollTop
  // writes also fire `scroll`; `autoScrolling` lets onScroll ignore those so only a
  // real user scroll can unpin.
  const autoScrolling = useRef(false);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (pinned) {
      const bottom = el.scrollHeight - el.clientHeight;
      // Only flag when the write actually moves (no move → no scroll event to swallow).
      if (Math.abs(el.scrollTop - bottom) > 1) {
        autoScrolling.current = true;
        el.scrollTop = bottom;
      }
      setSeenCount(visible.length);
    }
  }, [visible, pinned]);

  const onScroll = (): void => {
    const el = scrollRef.current;
    if (!el) return;
    if (autoScrolling.current) {
      autoScrolling.current = false;
      return;
    }
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
    if (atBottom !== pinned) setPinned(atBottom);
  };

  const counts = useMemo(() => {
    const out: Partial<Record<FeedCategory, number>> = {};
    for (const ev of feed) out[ev.category] = (out[ev.category] ?? 0) + 1;
    return out;
  }, [feed]);

  const unseen = pinned ? 0 : Math.max(0, visible.length - seenCount);

  return (
    <ActionsContext.Provider value={actions}>
      <section class="panel" aria-label="Live feed">
        <div class="toolbar feed-toolbar">
          <input
            class="search"
            type="search"
            placeholder="Filter feed…"
            value={prefs.feedQuery}
            onInput={(e) => store.setPrefs({ feedQuery: (e.target as HTMLInputElement).value })}
            aria-label="Filter feed"
          />
          <FeedFilterBar store={store} counts={counts} />
        </div>
        <div class="feed-wrap">
          <div class="scroll" ref={scrollRef} onScroll={onScroll} role="log" aria-live="off">
            {visible.length === 0 ? (
              <div class="empty">
                {feed.length ? 'Nothing matches these filters.' : 'Waiting for activity…'}
              </div>
            ) : (
              visible.map((ev) => {
                const d = new Date(ev.at);
                return (
                  <div
                    key={ev.id}
                    class={
                      'ev ev--' +
                      ev.category +
                      (isAdminMessage(ev) ? ' ev--adminmsg' : '') +
                      (ev.category === 'trigger' && prefs.dimTrigger ? ' dim' : '')
                    }
                  >
                    <time dateTime={ev.at} title={fullFmt.format(d)}>
                      {timeFmt.format(d)}
                    </time>
                    <span class="bar" />
                    <span class="msg">
                      <EventBody ev={ev} store={store} />
                    </span>
                  </div>
                );
              })
            )}
          </div>
          {!pinned ? (
            <button
              class="new-pill"
              onClick={() => {
                setPinned(true);
              }}
            >
              <Icon name="down" /> {unseen > 0 ? unseen + ' new' : 'Latest'}
            </button>
          ) : null}
        </div>
        {consoleHeight > 0 ? (
          // Battlemetrics' console is pinned over this slot by the page integration.
          <div class="console-slot" style={{ height: consoleHeight + 'px' }} aria-hidden="true" />
        ) : null}
      </section>
    </ActionsContext.Provider>
  );
}
