import { useEffect, useRef, useState } from 'preact/hooks';
import { BAN_RULES, hiddenBanList, isCblList } from '../../admin/ban-reasons';
import {
  BAN_DURATIONS,
  BAN_UNITS,
  banLengthText,
  banPostText,
  banReason,
  fillBanNote,
  requestProblem,
  type AdminActionKind,
  type AdminRequest,
  type AdminResult,
  type BanIdentifierType,
  type BanListOption,
  type BanRequest,
} from '../../admin/requests';
import type { UiActions } from '../actions';
import type { UiPlayer } from '../model';
import { useStore, type UiStore } from '../store';
import { TokenBox } from './TokenBox';

const KINDS: { id: AdminActionKind; label: string }[] = [
  { id: 'warn', label: 'Warn' },
  { id: 'kick', label: 'Kick' },
  { id: 'ban', label: 'Ban' },
];

/** What a Community Ban List ban has to meet. */
const CBL_GUIDELINES = 'https://communitybanlist.com/faq';

/** The rule picker's "type your own reason" choice. */
const OTHER = 'other';

/** The last ban list used, so the next ban starts on it (this page only). */
let lastBanListId = '';

function ownIds(defaults: string[] | null): BanIdentifierType[] {
  const ids = (defaults ?? []).filter(
    (x): x is BanIdentifierType => x === 'steamID' || x === 'eosID',
  );
  return ids.length ? ids : ['steamID', 'eosID'];
}

/** First pick: the list used last, else a non-CBL one (a CBL ban should be a choice). */
function firstList(lists: BanListOption[]): BanListOption | undefined {
  return (
    lists.find((l) => l.id === lastBanListId) ?? lists.find((l) => !isCblList(l.name)) ?? lists[0]
  );
}

/**
 * Mod Tools: warn / kick / ban inside a player's details. Every action needs a
 * second "Confirm" click, and is sent by Battlemetrics with the admin's own API
 * token. A ban uses the org's ban format and leaves the Discord post ready to copy.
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
  const sendingHere = useStore(store, (s) => s.adminSending);
  const gone = !!p.leftAt;
  const [kind, setKind] = useState<AdminActionKind>(gone ? 'ban' : 'warn');
  const [text, setText] = useState('');
  const [rule, setRule] = useState('');
  const [note, setNote] = useState('');
  // Permanent first, like Battlemetrics' ban page (an empty "Banned until").
  const [duration, setDuration] = useState<number | null>(null);
  const [custom, setCustom] = useState(false);
  const [customN, setCustomN] = useState('');
  const [customUnit, setCustomUnit] = useState('day');
  const [lists, setLists] = useState<BanListOption[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [listId, setListId] = useState('');
  const [ids, setIds] = useState<BanIdentifierType[]>(['steamID', 'eosID']);
  const [orgWide, setOrgWide] = useState(true);
  const [autoAdd, setAutoAdd] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<AdminResult | null>(null);
  const [post, setPost] = useState<string | null>(null);

  // Ban lists are loaded the first time Ban is picked.
  useEffect(() => {
    if (!tokenSet || kind !== 'ban' || lists || listError) return;
    let live = true;
    actions.banLists().then(
      (all) => {
        if (!live) return;
        const got = all.filter((l) => !hiddenBanList(l.name));
        setLists(got);
        const pick = firstList(got);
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

  const list = lists?.find((l) => l.id === listId);
  const cbl = !!list && isCblList(list.name);
  const target = {
    bmId: p.bmId,
    name: p.name,
    steamId64: p.steamId64,
    eosId: p.eosId,
    sessionId: p.sessionId,
  };
  const unit = BAN_UNITS.find((u) => u.id === customUnit) ?? BAN_UNITS[1];
  const durationMs = custom
    ? Number(customN) > 0
      ? Math.round(Number(customN) * unit.ms)
      : 0
    : duration;
  const lengthSet = durationMs == null || durationMs > 0;
  const crime = rule === OTHER ? text : rule;
  const time = lengthSet ? banLengthText(durationMs) : '';
  // The note is the Copy Player Info block, its Crime and Time lines always
  // matching the picks: what's shown is exactly what's sent.
  const noteText = fillBanNote(note, target, crime, time);
  const ban: BanRequest = {
    kind: 'ban',
    target,
    crime,
    note: noteText,
    durationMs,
    banListId: listId,
    identifiers: ids,
    orgWide,
    autoAddEnabled: autoAdd,
    cbl,
  };
  const request: AdminRequest =
    kind === 'warn'
      ? { kind, target, message: text }
      : kind === 'kick'
        ? { kind, target, reason: ban.crime }
        : ban;
  const problem = requestProblem(request);
  const verb = kind === 'warn' ? 'Warn' : kind === 'kick' ? 'Kick' : 'Ban';
  const busy = sending || sendingHere.includes(p.bmId + ':' + kind);
  const edited = (): void => setConfirming(false);

  function pickKind(k: AdminActionKind): void {
    setKind(k);
    // The rule carries over between Kick and Ban; a typed warning doesn't.
    if (k === 'warn' || kind === 'warn') {
      setText('');
      setRule('');
    }
    setConfirming(false);
    setResult(null);
  }

  // Sending never holds the panel: Confirm frees it at once, the admin can close it
  // or move on, and the result shows here (if still open) and as a toast. The same
  // action on the same player can't go twice while the first is on its way.
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  function send(): void {
    const sent = request;
    setConfirming(false);
    setResult(null);
    setPost(null);
    setSending(true);
    void actions.runAdminAction(sent).then((r) => {
      if (!mounted.current) return;
      setSending(false);
      setResult(r);
      if (!r.ok) return; // what they filled in stays, to try again
      setPost(sent.kind === 'ban' ? banPostText(sent) : null);
      setText('');
      setRule('');
      setNote('');
    });
  }

  const stop = (e: Event): void => e.stopPropagation();
  if (!tokenSet) {
    return (
      <div class="admin-panel" onClick={stop}>
        <p class="admin-empty">
          Mod Tools needs your own Battlemetrics token. It takes a minute, once.{' '}
          <a href={actions.profileUrl(p.bmId)} target="_blank" rel="noopener noreferrer">
            Open on Battlemetrics instead
          </a>
        </p>
        <TokenBox store={store} actions={actions} />
      </div>
    );
  }

  const toggleId = (t: BanIdentifierType): void =>
    setIds(ids.includes(t) ? ids.filter((x) => x !== t) : [...ids, t]);
  const textField = (label: string, placeholder: string) => (
    <label class="admin-field">
      <span>{label}</span>
      <input
        class="admin-input"
        type="text"
        maxLength={200}
        value={text}
        placeholder={placeholder}
        onInput={(e) => {
          setText((e.target as HTMLInputElement).value);
          edited();
        }}
      />
    </label>
  );

  // One rule list for kicks and bans; the pick becomes the reason.
  const ruleSelect = (
    <select
      class="admin-input admin-rule"
      onChange={(e) => {
        setRule((e.target as HTMLSelectElement).value);
        edited();
      }}
    >
      <option value="" selected={!rule}>
        Pick the rule…
      </option>
      {BAN_RULES.map((r) => (
        <option key={r} value={r} selected={r === rule}>
          {r}
        </option>
      ))}
      <option value={OTHER} selected={rule === OTHER}>
        Other (type it)
      </option>
    </select>
  );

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

      {kind === 'warn' ? textField('Message', 'The warning they see on screen') : null}
      {kind === 'kick' ? (
        <>
          <label class="admin-field">
            <span>Rule broken</span>
            {ruleSelect}
          </label>
          {rule === OTHER ? textField('Reason', 'What they did (shown to the player)') : null}
          {ban.crime.trim() ? (
            <p class="admin-preview">
              <span>Kick reason, filled in for you</span> {ban.crime.trim()}
            </p>
          ) : null}
        </>
      ) : null}

      {kind === 'ban' ? (
        <>
          <label class="admin-field">
            <span>Ban list</span>
            <select
              class="admin-input admin-list"
              disabled={!lists?.length}
              onChange={(e) => {
                const l = lists?.find((x) => x.id === (e.target as HTMLSelectElement).value);
                if (l) chooseList(l);
                edited();
              }}
            >
              {!lists ? <option value="">{listError ? 'Not available' : 'Loading…'}</option> : null}
              {lists?.map((l) => (
                <option key={l.id} value={l.id} selected={l.id === listId}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          {listError ? <p class="admin-result admin-result--err">{listError}</p> : null}
          {cbl ? (
            <p class="admin-cbl">
              CBL bans must follow the{' '}
              <a href={CBL_GUIDELINES} target="_blank" rel="noopener noreferrer">
                CBL guidelines
              </a>
              .
            </p>
          ) : null}
          <div class="admin-row">
            <label class="admin-field">
              <span>Rule broken</span>
              {ruleSelect}
            </label>
            <label class="admin-field">
              <span>Length</span>
              <select
                class="admin-input admin-length"
                onChange={(e) => {
                  const v = (e.target as HTMLSelectElement).value;
                  setCustom(v === 'custom');
                  if (v !== 'custom') setDuration(v === 'perm' ? null : Number(v));
                  edited();
                }}
              >
                {[...BAN_DURATIONS].reverse().map((d) => (
                  <option
                    key={d.label}
                    value={d.ms == null ? 'perm' : String(d.ms)}
                    selected={!custom && d.ms === duration}
                  >
                    {d.label}
                  </option>
                ))}
                <option value="custom" selected={custom}>
                  Custom…
                </option>
              </select>
            </label>
          </div>
          {custom ? (
            <div class="admin-field">
              <span>Custom length</span>
              <div class="admin-custom">
                <input
                  class="admin-input admin-custom-n"
                  type="number"
                  min="1"
                  step="1"
                  value={customN}
                  placeholder="How many"
                  onInput={(e) => {
                    setCustomN((e.target as HTMLInputElement).value);
                    edited();
                  }}
                />
                <select
                  class="admin-input admin-custom-unit"
                  onChange={(e) => {
                    setCustomUnit((e.target as HTMLSelectElement).value);
                    edited();
                  }}
                >
                  {BAN_UNITS.map((u) => (
                    <option key={u.id} value={u.id} selected={u.id === customUnit}>
                      {u.many}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : null}
          {rule === OTHER ? textField('Reason', 'What they did (shown to the player)') : null}
          {ban.crime.trim() && lengthSet ? (
            <p class="admin-preview">
              <span>Ban reason, filled in for you</span> {banReason(ban)}
            </p>
          ) : null}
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
          </div>
          <div class="admin-field">
            <div class="admin-note-head">
              <span>Ban note{cbl ? ' (evidence required)' : ''}</span>
              <button
                type="button"
                class="btn btn--sm admin-copy"
                onClick={() => actions.copy(noteText.trimEnd(), 'Ban info')}
              >
                Copy
              </button>
            </div>
            <textarea
              class="admin-input admin-note"
              rows={7}
              value={noteText}
              aria-label="Ban note"
              onInput={(e) => {
                setNote((e.target as HTMLTextAreaElement).value);
                edited();
              }}
            />
            <p class="admin-note-hint">
              Add any extra details after &ldquo;Evidence/Note:&rdquo;. Saved on their Battlemetrics
              profile.
            </p>
          </div>
        </>
      ) : null}

      <div class="admin-go">
        {confirming ? (
          <>
            <button
              class={'btn admin-confirm' + (kind === 'warn' ? '' : ' admin-confirm--danger')}
              disabled={busy}
              onClick={send}
            >
              {'Confirm: ' + verb.toLowerCase() + ' ' + p.name}
            </button>
            <button class="btn" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button
            class="btn btn--action"
            disabled={!!problem || busy}
            title={problem ?? undefined}
            onClick={() => {
              setResult(null);
              setPost(null);
              setConfirming(true);
            }}
          >
            {verb} {p.name}…
          </button>
        )}
        {busy ? (
          <span class="admin-hint" role="status">
            Sending… carry on, the result pops up when Battlemetrics answers.
          </span>
        ) : result ? (
          <span
            class={'admin-result ' + (result.ok ? 'admin-result--ok' : 'admin-result--err')}
            role="status"
          >
            {result.message}
          </span>
        ) : problem && (kind === 'ban' || text || rule) ? (
          <span class="admin-hint">{problem}</span>
        ) : null}
      </div>

      {post ? (
        <div class="admin-post">
          <div class="admin-post-head">
            <span>For Discord</span>
            <button class="btn btn--sm" onClick={() => actions.copy(post, 'Ban info')}>
              Copy
            </button>
          </div>
          <pre>{post}</pre>
        </div>
      ) : null}
    </div>
  );
}
