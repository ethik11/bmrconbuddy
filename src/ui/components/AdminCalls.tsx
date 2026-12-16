import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { CALL_REPLY, type AdminCall } from '../admin-calls';
import type { UiActions } from '../actions';
import type { UiPlayer } from '../model';
import { useStore, type UiStore } from '../store';
import { setAdminDraft } from './AdminPanel';
import { Icon } from './icons';

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

let audio: AudioContext | null = null;

/** Two short soft tones. Silent where the browser has no audio or hasn't allowed it yet. */
function chime(): void {
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const t = audio.currentTime;
    [880, 1320].forEach((hz, i) => {
      const start = t + i * 0.15;
      const osc = audio!.createOscillator();
      const gain = audio!.createGain();
      osc.type = 'sine';
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
      osc.connect(gain).connect(audio!.destination);
      osc.start(start);
      osc.stop(start + 0.32);
    });
  } catch {
    // No sound: the badge and the notification still show.
  }
}

/** Calls still waiting: not answered by an admin action and not marked done. */
function waiting(calls: AdminCall[], done: string[]): AdminCall[] {
  return calls.filter((c) => !c.answer && !done.includes(c.id));
}

function findPlayer(players: UiPlayer[], c: AdminCall): UiPlayer | undefined {
  return (
    (c.player.bmId ? players.find((p) => p.bmId === c.player.bmId) : undefined) ??
    players.find((p) => p.name.trim() === c.player.name.trim())
  );
}

/**
 * The !admin button in the top bar: how many calls are waiting, a pulse and a
 * notification (and a soft sound, unless turned off) when a new one comes in.
 * Its menu lists the calls with who's asking and why, and the admins in game.
 */
export function AdminCallsMenu({ store, actions }: { store: UiStore; actions: UiActions }) {
  const calls = useStore(store, (s) => s.adminCalls);
  const done = useStore(store, (s) => s.callsDone);
  const seenAt = useStore(store, (s) => s.callsSeenAt);
  const sound = useStore(store, (s) => s.prefs.callSound);
  const [open, setOpen] = useState(false);
  // What was new when the menu opened stays marked while it's open.
  const [openedAt, setOpenedAt] = useState(seenAt);
  const live = waiting(calls, done);
  const unread = open ? 0 : live.filter((c) => c.at > seenAt).length;

  // Tell the admin once per new call (or repeat), however they're looking at the page.
  const alerted = useRef(seenAt);
  useLayoutEffect(() => {
    const fresh = live.filter((c) => c.at > alerted.current);
    if (!fresh.length) return;
    alerted.current = fresh[0].at;
    const c = fresh[0];
    store.showToast(
      '!admin from ' + (c.player.name || 'Unknown player') + (c.message ? ': ' + c.message : ''),
      'call',
    );
    if (sound) chime();
  }, [calls]);

  const toggle = (): void => {
    if (!open) {
      setOpenedAt(seenAt);
      if (calls[0] && calls[0].at > seenAt) store.set({ callsSeenAt: calls[0].at });
    }
    setOpen(!open);
  };
  return (
    <div class="more calls">
      <button
        class={
          'btn calls-btn' +
          (live.length ? ' calls-btn--waiting' : '') +
          (unread ? ' calls-btn--new' : '')
        }
        aria-expanded={open}
        title={
          live.length
            ? live.length +
              (live.length === 1 ? ' player is' : ' players are') +
              ' waiting for an admin'
            : 'Players calling an admin (!admin in chat)'
        }
        onClick={toggle}
      >
        <Icon name="bell" />
        <span>!admin</span>
        <span class="calls-n">{live.length}</span>
      </button>
      {open ? (
        <>
          <div class="more-scrim" onClick={() => setOpen(false)} />
          <CallsList
            store={store}
            actions={actions}
            seenAt={openedAt}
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
  close,
}: {
  store: UiStore;
  actions: UiActions;
  seenAt: string;
  close: () => void;
}) {
  const calls = useStore(store, (s) => s.adminCalls);
  const done = useStore(store, (s) => s.callsDone);
  const players = useStore(store, (s) => s.players);
  const view = useStore(store, (s) => s.view);
  const admins = players.filter((p) => p.isAdmin && !p.leftAt);
  const live = waiting(calls, done);

  // Show / Reply open the player's details in a view that has them.
  const goTo = (p: UiPlayer, reply: boolean): void => {
    if (view === 'classic') actions.setView('new');
    if (reply) {
      setAdminDraft(p.bmId, { kind: 'warn', text: CALL_REPLY });
      store.set({ adminPanelFor: p.bmId });
    }
    store.focusPlayer(p);
    close();
  };
  const setDone = (id: string, on: boolean): void =>
    store.set({ callsDone: on ? [...done, id] : done.filter((x) => x !== id) });

  return (
    <div class="more-menu calls-menu" role="dialog" aria-label="Admin calls">
      <div class="more-title calls-title">
        <span>!admin calls</span>
        {live.length ? (
          <button
            class="link-btn"
            onClick={() => store.set({ callsDone: [...done, ...live.map((c) => c.id)] })}
          >
            Mark all done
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
                <button class="link-btn calls-admin" onClick={() => goTo(a, false)}>
                  {a.name}
                </button>
              </span>
            ))}
          </>
        ) : (
          <span class="muted">No admins in game right now.</span>
        )}
      </p>
      {calls.length === 0 ? (
        <p class="calls-empty">No calls yet. Players call an admin by typing !admin in chat.</p>
      ) : (
        <ul class="calls-list">
          {calls.map((c) => {
            const p = findPlayer(players, c);
            const here = !!p && !p.leftAt;
            const handled = !!c.answer || done.includes(c.id);
            return (
              <li
                key={c.id}
                class={
                  'call' +
                  (handled ? ' call--done' : '') +
                  (!handled && c.at > seenAt ? ' call--new' : '')
                }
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
                {c.answer ? <p class="call-answer">Answered: {c.answer}</p> : null}
                <div class="call-actions">
                  <button
                    class="btn btn--sm"
                    disabled={!here}
                    title={here ? 'Show their details' : "They're not on the server"}
                    onClick={() => p && goTo(p, false)}
                  >
                    Show
                  </button>
                  <button
                    class="btn btn--sm btn--action"
                    disabled={!here}
                    title={
                      here
                        ? 'Open Mod Tools with a reply ready to send as a warning: "' +
                          CALL_REPLY +
                          '"'
                        : "They're not on the server"
                    }
                    onClick={() => p && goTo(p, true)}
                  >
                    Reply…
                  </button>
                  {c.answer ? null : (
                    <button class="btn btn--sm" onClick={() => setDone(c.id, !handled)}>
                      {handled ? 'Reopen' : 'Done'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
