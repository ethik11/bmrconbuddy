import { useEffect, useState } from 'preact/hooks';
import {
  BAN_DURATIONS,
  requestProblem,
  type AdminActionKind,
  type AdminRequest,
  type AdminResult,
  type BanIdentifierType,
  type BanListOption,
} from '../../admin/requests';
import type { UiActions } from '../actions';
import type { UiPlayer } from '../model';
import { useStore, type UiStore } from '../store';

const KINDS: { id: AdminActionKind; label: string }[] = [
  { id: 'warn', label: 'Warn' },
  { id: 'kick', label: 'Kick' },
  { id: 'ban', label: 'Ban' },
];

/** The last ban list used, so the next ban starts on it (this page only). */
let lastBanListId = '';

function ownIds(defaults: string[] | null): BanIdentifierType[] {
  const ids = (defaults ?? []).filter(
    (x): x is BanIdentifierType => x === 'steamID' || x === 'eosID',
  );
  return ids.length ? ids : ['steamID', 'eosID'];
}

/**
 * Warn / kick / ban inside a player's details. Every action needs a second
 * "Confirm" click, and is sent by Battlemetrics with the admin's own API token.
 */
export function AdminPanel({
  p,
  store,
  actions,
}: {
  p: UiPlayer;
  store: UiStore;
  actions: UiActions;
}) {
  const tokenSet = useStore(store, (s) => s.apiTokenSet);
  const gone = !!p.leftAt;
  const [kind, setKind] = useState<AdminActionKind>(gone ? 'ban' : 'warn');
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [duration, setDuration] = useState<number | null>(BAN_DURATIONS[2].ms);
  const [lists, setLists] = useState<BanListOption[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [listId, setListId] = useState('');
  const [ids, setIds] = useState<BanIdentifierType[]>(['steamID', 'eosID']);
  const [orgWide, setOrgWide] = useState(true);
  const [autoAdd, setAutoAdd] = useState(false);
  const [kickNow, setKickNow] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<AdminResult | null>(null);

  // Ban lists are loaded the first time Ban is picked.
  useEffect(() => {
    if (!tokenSet || kind !== 'ban' || lists || listError) return;
    let live = true;
    actions.banLists().then(
      (got) => {
        if (!live) return;
        setLists(got);
        const pick = got.find((l) => l.id === lastBanListId) ?? got[0];
        if (pick) chooseList(pick);
        if (!got.length) setListError('Your token has no ban lists to add to.');
      },
      (e: unknown) => live && setListError((e as Error).message || "Couldn't load ban lists"),
    );
    return () => {
      live = false;
    };
  }, [tokenSet, kind, lists, listError]);

  function chooseList(l: BanListOption): void {
    setListId(l.id);
    lastBanListId = l.id;
    setIds(ownIds(l.defaultIdentifiers));
    if (l.defaultAutoAdd != null) setAutoAdd(l.defaultAutoAdd);
  }

  const target = { bmId: p.bmId, name: p.name, steamId64: p.steamId64, eosId: p.eosId };
  const request: AdminRequest =
    kind === 'warn'
      ? { kind, target, message: text }
      : kind === 'kick'
        ? { kind, target, reason: text }
        : {
            kind,
            target,
            reason: text,
            note,
            durationMs: duration,
            banListId: listId,
            identifiers: ids,
            orgWide,
            autoAddEnabled: autoAdd,
            kickNow: kickNow && !gone,
          };
  const problem = requestProblem(request);
  const verb = kind === 'warn' ? 'Warn' : kind === 'kick' ? 'Kick' : 'Ban';

  function pickKind(k: AdminActionKind): void {
    setKind(k);
    setConfirming(false);
    setResult(null);
  }

  async function send(): Promise<void> {
    setSending(true);
    const r = await actions.runAdminAction(request);
    setSending(false);
    setConfirming(false);
    setResult(r);
    if (r.ok) {
      setText('');
      setNote('');
    }
  }

  const stop = (e: Event): void => e.stopPropagation();
  if (!tokenSet) {
    return (
      <div class="admin-panel" onClick={stop}>
        <p class="admin-empty">
          To warn, kick and ban from here, add your Battlemetrics API token in Settings (the gear,
          top right).{' '}
          <a href={actions.profileUrl(p.bmId)} target="_blank" rel="noopener noreferrer">
            Open on Battlemetrics instead
          </a>
        </p>
      </div>
    );
  }

  const toggleId = (t: BanIdentifierType): void =>
    setIds(ids.includes(t) ? ids.filter((x) => x !== t) : [...ids, t]);

  return (
    <div class="admin-panel" onClick={stop}>
      <div class="seg admin-kinds" role="group" aria-label="Action">
        {KINDS.map((k) => (
          <button
            key={k.id}
            aria-pressed={kind === k.id}
            disabled={gone && k.id !== 'ban'}
            title={gone && k.id !== 'ban' ? "They've left the server" : undefined}
            onClick={() => pickKind(k.id)}
          >
            {k.label}
          </button>
        ))}
      </div>

      <label class="admin-field">
        <span>{kind === 'warn' ? 'Message' : 'Reason'}</span>
        <input
          class="admin-input"
          type="text"
          maxLength={200}
          value={text}
          placeholder={kind === 'warn' ? 'The warning they see on screen' : 'Shown to the player'}
          onInput={(e) => {
            setText((e.target as HTMLInputElement).value);
            setConfirming(false);
          }}
        />
      </label>

      {kind === 'ban' ? (
        <>
          <div class="admin-row">
            <label class="admin-field">
              <span>Length</span>
              <select
                class="admin-input"
                value={duration == null ? 'perm' : String(duration)}
                onChange={(e) => {
                  const v = (e.target as HTMLSelectElement).value;
                  setDuration(v === 'perm' ? null : Number(v));
                  setConfirming(false);
                }}
              >
                {BAN_DURATIONS.map((d) => (
                  <option key={d.label} value={d.ms == null ? 'perm' : String(d.ms)}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
            <label class="admin-field">
              <span>Ban list</span>
              <select
                class="admin-input"
                disabled={!lists?.length}
                onChange={(e) => {
                  const l = lists?.find((x) => x.id === (e.target as HTMLSelectElement).value);
                  if (l) chooseList(l);
                  setConfirming(false);
                }}
              >
                {!lists ? (
                  <option value="">{listError ? 'Not available' : 'Loading…'}</option>
                ) : null}
                {lists?.map((l) => (
                  <option key={l.id} value={l.id} selected={l.id === listId}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {listError ? <p class="admin-result admin-result--err">{listError}</p> : null}
          <div class="admin-checks">
            <label title={p.steamId64 ?? 'No SteamID known'}>
              <input
                type="checkbox"
                checked={ids.includes('steamID') && !!p.steamId64}
                disabled={!p.steamId64}
                onChange={() => toggleId('steamID')}
              />
              SteamID
            </label>
            <label title={p.eosId ?? 'No EOS ID known'}>
              <input
                type="checkbox"
                checked={ids.includes('eosID') && !!p.eosId}
                disabled={!p.eosId}
                onChange={() => toggleId('eosID')}
              />
              EOS ID
            </label>
            <label title="The ban applies on every server in your organization">
              <input type="checkbox" checked={orgWide} onChange={() => setOrgWide(!orgWide)} />
              Whole organization
            </label>
            <label title="Battlemetrics adds new IDs this player shows up with to the ban">
              <input type="checkbox" checked={autoAdd} onChange={() => setAutoAdd(!autoAdd)} />
              Auto-add new IDs
            </label>
            <label
              title={gone ? "They've left the server" : 'Kick them off the server now as well'}
            >
              <input
                type="checkbox"
                checked={kickNow && !gone}
                disabled={gone}
                onChange={() => setKickNow(!kickNow)}
              />
              Kick now
            </label>
          </div>
          <label class="admin-field">
            <span>Note</span>
            <textarea
              class="admin-input admin-note"
              rows={2}
              value={note}
              placeholder="Only admins see this (evidence links, what happened)"
              onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)}
            />
          </label>
        </>
      ) : null}

      <div class="admin-go">
        {confirming ? (
          <>
            <button
              class={'btn admin-confirm' + (kind === 'warn' ? '' : ' admin-confirm--danger')}
              disabled={sending}
              onClick={() => void send()}
            >
              {sending ? 'Sending…' : 'Confirm: ' + verb.toLowerCase() + ' ' + p.name}
            </button>
            <button class="btn" disabled={sending} onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button
            class="btn btn--action"
            disabled={!!problem}
            title={problem ?? undefined}
            onClick={() => {
              setResult(null);
              setConfirming(true);
            }}
          >
            {verb} {p.name}…
          </button>
        )}
        {result ? (
          <span
            class={'admin-result ' + (result.ok ? 'admin-result--ok' : 'admin-result--err')}
            role="status"
          >
            {result.message}
          </span>
        ) : problem && text ? (
          <span class="admin-hint">{problem}</span>
        ) : null}
      </div>
    </div>
  );
}
