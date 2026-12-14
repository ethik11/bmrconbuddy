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
import { Icon } from './icons';

/** Main category toggles, most important first. System lines live under "More". */
const FEED_CATEGORIES: { id: FeedCategory; label: string; color: string; title: string }[] = [
  { id: 'teamkill', label: 'Team Kills', color: 'var(--red)', title: 'Team kills' },
  {
    id: 'admin',
    label: 'Admin',
    color: 'var(--yellow)',
    title: 'Warns, kicks, bans, admin camera',
  },
  { id: 'chat', label: 'Chat', color: 'var(--blue)', title: 'Player chat (channels under More)' },
  { id: 'squad', label: 'Squads', color: '#c084fc', title: 'Squads created' },
  { id: 'joinleave', label: 'Joins', color: '#94a3b8', title: 'Players joining and leaving' },
  { id: 'trigger', label: 'Triggers', color: '#64748b', title: 'Automatic trigger / bot lines' },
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
function FeedFilterBar({ store }: { store: UiStore }) {
  const prefs = useStore(store, (s) => s.prefs);
  const [moreOpen, setMoreOpen] = useState(false);
  const shown = prefs.feedShown;
  const channelsAll = CHANNELS.every((c) => prefs.chatChannels[c.id]);
  const moreCustom = shown.system || !prefs.dimTrigger || !channelsAll;
  const allOn = FEED_CATEGORIES.every((c) => shown[c.id]);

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
    store.setPrefs({ feedShown: next });
  };

  return (
    <div class="toolbar toolbar--sub feed-filters">
      <span class="ctl-label">Show</span>
      <div class="cat-seg" role="group" aria-label="Feed categories">
        {FEED_CATEGORIES.map((c) => (
          <button
            key={c.id}
            class="cat"
            style={{ '--cat': c.color }}
            aria-pressed={shown[c.id]}
            title={c.title + ' — click to toggle, double-click to show only this'}
            onClick={() => toggle(c.id)}
            onDblClick={() => solo(c.id)}
          >
            {c.label}
          </button>
        ))}
      </div>
      {!allOn ? (
        <button class="link-btn" onClick={showAll} title="Show every category">
          Show all
        </button>
      ) : null}
      <span class="spacer" />
      <div class="more">
        <button
          class={'btn btn--sm' + (moreCustom ? ' btn--custom' : '')}
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(!moreOpen)}
        >
          More <Icon name="down" />
        </button>
        {moreOpen ? (
          <>
            <div class="more-scrim" onClick={() => setMoreOpen(false)} />
            <div class="more-menu" role="menu">
              <div class="more-title">Chat channels</div>
              {CHANNELS.map((c) => (
                <label key={c.id} class="more-item">
                  <input
                    type="checkbox"
                    checked={prefs.chatChannels[c.id]}
                    onChange={() =>
                      store.setPrefs({
                        chatChannels: { ...prefs.chatChannels, [c.id]: !prefs.chatChannels[c.id] },
                      })
                    }
                  />
                  <span class={'tag tag--' + c.id}>{c.id}</span> {c.label}
                </label>
              ))}
              <div class="more-title">Other lines</div>
              <label class="more-item">
                <input
                  type="checkbox"
                  checked={prefs.dimTrigger}
                  onChange={() => store.setPrefs({ dimTrigger: !prefs.dimTrigger })}
                />
                Dim trigger lines
              </label>
              <label class="more-item">
                <input type="checkbox" checked={shown.system} onChange={() => toggle('system')} />
                System messages
              </label>
            </div>
          </>
        ) : null}
      </div>
    </div>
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

  const unseen = pinned ? 0 : Math.max(0, visible.length - seenCount);

  return (
    <ActionsContext.Provider value={actions}>
      <section class="panel" aria-label="Live feed">
        <div class="toolbar">
          <input
            class="search"
            type="search"
            placeholder="Filter feed…"
            value={prefs.feedQuery}
            onInput={(e) => store.setPrefs({ feedQuery: (e.target as HTMLInputElement).value })}
            aria-label="Filter feed"
          />
        </div>
        <FeedFilterBar store={store} />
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
