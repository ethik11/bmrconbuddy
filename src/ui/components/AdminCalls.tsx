import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { REQUEST_STALE_MS, type AdminCall } from '../admin-calls';
import type { UiActions } from '../actions';
import type { UiPlayer } from '../model';
import { useStore, type UiState, type UiStore } from '../store';
import { setTabBadge } from '../tab-badge';
import { Icon } from './icons';

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

function findPlayer(players: UiPlayer[], c: AdminCall): UiPlayer | undefined {
  return (
    (c.player.bmId ? players.find((p) => p.bmId === c.player.bmId) : undefined) ??
    players.find((p) => p.name.trim() === c.player.name.trim())
  );
}

/**
 * Why a request no longer needs anyone, or null while it's waiting. Solved by
 * itself when an admin acts on the player (warn, kick…), when they leave, or
 * once it's old; otherwise when the admin dismisses it.
 */
function settled(
  s: Pick<UiState, 'players' | 'callsDone'>,
  c: AdminCall,
  now: number,
): string | null {
  if (c.answer) return 'Handled: ' + c.answer;
  if (s.callsDone.includes(c.id)) return 'Dismissed';
  const p = findPlayer(s.players, c);
  if (p?.leftAt) return 'Left the server';
  if (now - Date.parse(c.at) > REQUEST_STALE_MS) return 'No new !admin in 30 minutes';
  return null;
}

/** A re-render each minute, so requests age out without anything else happening. */
function useMinute(): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/**
 * The !admin button in the top bar: a visual notifier for players asking for an
 * admin in chat. It shows how many are waiting, pulses and pops a notification
 * when a new one comes in, and puts the count in the browser tab's title.
 */
export function AdminCallsMenu({ store, actions }: { store: UiStore; actions: UiActions }) {
  const now = useMinute();
  // Worked out at render, not in a store selector: a selector keeps the `now` of
  // the first render, so requests would never age out.
  const adminCalls = useStore(store, (s) => s.adminCalls);
  const players = useStore(store, (s) => s.players);
  const callsDone = useStore(store, (s) => s.callsDone);
  // Ids of the requests still waiting, as one string so effects run only when they change.
  const waitingKey = useMemo(
    () =>
      adminCalls
        .filter((c) => !settled({ players, callsDone }, c, now))
        .map((c) => c.id + '@' + c.at)
        .join(','),
    [adminCalls, players, callsDone, now],
  );
  const seenAt = useStore(store, (s) => s.callsSeenAt);
  const quiet = useStore(store, (s) => s.prefs.quietCalls);
  const [open, setOpen] = useState(false);
  // What was new when the menu opened stays marked while it's open.
  const [openedAt, setOpenedAt] = useState(seenAt);
  const waiting = waitingKey ? waitingKey.split(',').map((k) => k.slice(k.indexOf('@') + 1)) : [];
  const unread = open || quiet ? 0 : waiting.filter((at) => at > seenAt).length;

  // One notification per new request (or repeat), whatever the admin is looking at.
  const alerted = useRef(seenAt);
  useLayoutEffect(() => {
    const s = store.get();
    const fresh = s.adminCalls.filter((c) => c.at > alerted.current && !settled(s, c, now));
    if (!fresh.length) return;
    alerted.current = fresh[0].at;
    if (store.get().prefs.quietCalls) return;
    const c = fresh[0];
    store.showToast(
      '!admin from ' + (c.player.name || 'Unknown player') + (c.message ? ': ' + c.message : ''),
      'call',
    );
  }, [waitingKey]);

  useLayoutEffect(() => setTabBadge(quiet ? 0 : waiting.length), [quiet, waiting.length]);
  useEffect(() => () => setTabBadge(0), []);

  const toggle = (): void => {
    if (!open) {
      setOpenedAt(seenAt);
      const newest = store.get().adminCalls[0]?.at;
      if (newest && newest > seenAt) store.set({ callsSeenAt: newest });
    }
    setOpen(!open);
  };
  return (
    <div class="more calls">
      <button
        class={
          'btn calls-btn' +
          (waiting.length && !quiet ? ' calls-btn--waiting' : '') +
          (unread ? ' calls-btn--new' : '')
        }
        aria-expanded={open}
        title={
          waiting.length
            ? waiting.length +
              (waiting.length === 1 ? ' player is' : ' players are') +
              ' asking for an admin'
            : 'Players asking for an admin (!admin in chat)'
        }
        onClick={toggle}
      >
        <Icon name="bell" />
        <span>!admin</span>
        <span class="calls-n">{waiting.length}</span>
      </button>
      {open ? (
        <>
          <div class="more-scrim" onClick={() => setOpen(false)} />
          <CallsList
            store={store}
            actions={actions}
            seenAt={openedAt}
            now={now}
            close={() => setOpen(false)}
          />
        </>
      ) : null}
    </div>
  );
}

function CallsList({
  store,
  actions,
  seenAt,
  now,
  close,
}: {
  store: UiStore;
  actions: UiActions;
  seenAt: string;
  now: number;
  close: () => void;
}) {
  const s = useStore(store, (st) => st);
  const admins = s.players.filter((p) => p.isAdmin && !p.leftAt);
  const rows = s.adminCalls.map((c) => ({ c, why: settled(s, c, now) }));
  const waiting = rows.filter((r) => !r.why);

  const show = (p: UiPlayer): void => {
    if (s.view === 'classic') actions.setView('new');
    store.focusPlayer(p);
    close();
  };
  const dismiss = (ids: string[]): void => store.set({ callsDone: [...s.callsDone, ...ids] });
  const undo = (id: string): void => store.set({ callsDone: s.callsDone.filter((x) => x !== id) });

  return (
    <div class="more-menu calls-menu" role="dialog" aria-label="!admin requests">
      <div class="more-title calls-title">
        <span>!admin requests</span>
        {waiting.length > 1 ? (
          <button class="link-btn" onClick={() => dismiss(waiting.map((r) => r.c.id))}>
            Dismiss all
          </button>
        ) : null}
      </div>
      <p class="calls-admins">
        {admins.length ? (
          <>
            <span class="muted">Admins in game ({admins.length}):</span>{' '}
            {admins.map((a, i) => (
              <span key={a.bmId}>
                {i ? ', ' : ''}
                <button class="link-btn calls-admin" onClick={() => show(a)}>
                  {a.name}
                </button>
              </span>
            ))}
          </>
        ) : (
          <span class="muted">No admins in game right now.</span>
        )}
      </p>
      {rows.length === 0 ? (
        <p class="calls-empty">
          No requests yet. Players ask for an admin by typing !admin in chat.
        </p>
      ) : (
        <ul class="calls-list">
          {rows.map(({ c, why }) => {
            const p = findPlayer(s.players, c);
            const here = !!p && !p.leftAt;
            return (
              <li
                key={c.id}
                class={'call' + (why ? ' call--done' : c.at > seenAt ? ' call--new' : '')}
              >
                <div class="call-head">
                  <time dateTime={c.at}>{timeFmt.format(new Date(c.at))}</time>
                  <span class={'call-who' + (p?.team ? ' who--team' + p.team : '')}>
                    {c.player.name || 'Unknown player'}
                  </span>
                  {c.count > 1 ? (
                    <span class="chip chip--xs" title={'Asked ' + c.count + ' times'}>
                      ×{c.count}
                    </span>
                  ) : null}
                  <span class="call-where muted">
                    {!here
                      ? 'Not on the server'
                      : (p.team ? 'Team ' + p.team : '') +
                        (p.squad ? ' · Squad ' + p.squad : ' · No squad')}
                  </span>
                </div>
                <p class={'call-msg' + (c.message ? '' : ' muted')}>
                  {c.message || 'No details given'}
                </p>
                <div class="call-actions">
                  {why ? (
                    <span class="call-why" title={why}>
                      <Icon name="check" />
                      {why}
                    </span>
                  ) : null}
                  <button
                    class="btn btn--sm"
                    disabled={!here}
                    title={here ? 'Show their details' : "They're not on the server"}
                    onClick={() => p && show(p)}
                  >
                    Show
                  </button>
                  {!why ? (
                    <button class="btn btn--sm call-dismiss" onClick={() => dismiss([c.id])}>
                      Dismiss
                    </button>
                  ) : why === 'Dismissed' ? (
                    <button class="link-btn" onClick={() => undo(c.id)}>
                      Undo
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
