import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { FeedCategory, FeedPlayerRef, UiFeedEvent } from '../model';
import { matchesQuery } from '../player-list';
import { useStore, type UiStore } from '../store';
import { Icon } from './icons';

const FEED_CATEGORIES: { id: FeedCategory; label: string; color: string }[] = [
  { id: 'teamkill', label: 'Team kills', color: 'var(--red)' },
  { id: 'admin', label: 'Admin', color: 'var(--yellow)' },
  { id: 'chat', label: 'Chat', color: 'var(--blue)' },
  { id: 'squad', label: 'Squads', color: '#c084fc' },
  { id: 'joinleave', label: 'Joins', color: '#64748b' },
  { id: 'trigger', label: 'Trigger', color: '#3a4352' },
  { id: 'system', label: 'System', color: '#2a313c' },
];

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const fullFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'medium' });

function Who({ who, store }: { who: FeedPlayerRef; store: UiStore }) {
  const focus = (): void => {
    const s = store.get();
    const match =
      (who.bmId && s.players.find((p) => p.bmId === who.bmId)) ||
      s.players.find((p) => p.name.trim() === who.name.trim());
    if (match) {
      store.set({ focusedPlayer: match.bmId });
    } else {
      store.showToast(who.name + ' is not connected');
    }
  };
  return (
    <span
      class="who"
      role="button"
      tabIndex={0}
      title="Show in player list"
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

export function FeedPanel({ store }: { store: UiStore }) {
  const feed = useStore(store, (s) => s.feed);
  const prefs = useStore(store, (s) => s.prefs);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(true);
  const [seenCount, setSeenCount] = useState(0);

  const visible = useMemo(
    () =>
      feed.filter(
        (ev) => prefs.feedShown[ev.category] && matchesQuery(searchText(ev), prefs.feedQuery),
      ),
    [feed, prefs.feedShown, prefs.feedQuery],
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
    <section class="panel" aria-label="Live feed">
      <div class="toolbar">
        <div class="feed-cats" role="group" aria-label="Feed categories">
          {FEED_CATEGORIES.map((c) => (
            <button
              key={c.id}
              class="chip-toggle"
              aria-pressed={prefs.feedShown[c.id]}
              onClick={() =>
                store.setPrefs({
                  feedShown: { ...prefs.feedShown, [c.id]: !prefs.feedShown[c.id] },
                })
              }
            >
              <span class="dot" style={{ background: c.color }} />
              {c.label}
            </button>
          ))}
        </div>
        <input
          class="search"
          type="search"
          placeholder="Filter feed… (/regex/ works)"
          value={prefs.feedQuery}
          onInput={(e) => store.setPrefs({ feedQuery: (e.target as HTMLInputElement).value })}
          aria-label="Filter feed"
        />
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
    </section>
  );
}
