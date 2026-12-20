import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { BAN_RULES, hiddenBanList, isCblList } from '../../admin/ban-reasons';
import {
  BAN_DURATIONS,
  BAN_UNITS,
  CBL_NEEDS_EVIDENCE,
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
import { Icon } from './icons';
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

/** What's filled in, kept per player while the page is open. */
interface AdminDraft {
  kind: AdminActionKind;
  text: string;
  rule: string;
  note: string;
  duration: number | null;
  custom: boolean;
  customN: string;
  customUnit: string;
  /** Ban list and options; '' / null until the admin picks (then the list's defaults apply). */
  listId: string;
  ids: BanIdentifierType[] | null;
  orgWide: boolean;
  autoAdd: boolean | null;
}

/**
 * Drafts by bmId. The panel is redrawn from scratch when its row moves (a squad
 * change, a disconnect), so what was typed lives here, not in the panel.
 */
const drafts = new Map<string, AdminDraft>();

/**
 * The last answer per player. A ban or kick moves the player (to Disconnected),
 * which redraws the panel, so the answer can't live in the panel that sent it:
 * whichever copy is open shows it, and a success clears the form there, so a
 * filled-in form can't be sent twice by mistake.
 */
interface Outcome {
  n: number;
  result: AdminResult;
  post: string | null;
}
const outcomes = new Map<string, Outcome>();
const outcomeListeners = new Set<() => void>();
let outcomeCount = 0;

function blankDraft(kind: AdminActionKind): AdminDraft {
  // Permanent first, like Battlemetrics' ban page (an empty "Banned until").
  return {
    kind,
    text: '',
    rule: '',
    note: '',
    duration: null,
    custom: false,
    customN: '',
    customUnit: 'day',
    listId: '',
    ids: null,
    orgWide: true,
    autoAdd: null,
  };
}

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
  const [start] = useState(() => {
    const d = drafts.get(p.bmId) ?? blankDraft(gone ? 'ban' : 'warn');
    return gone && d.kind !== 'ban' ? { ...d, kind: 'ban' as const } : d;
  });
  const [kind, setKind] = useState<AdminActionKind>(start.kind);
  const [text, setText] = useState(start.text);
  const [rule, setRule] = useState(start.rule);
  const [note, setNote] = useState(start.note);
  const [duration, setDuration] = useState<number | null>(start.duration);
  const [custom, setCustom] = useState(start.custom);
  const [customN, setCustomN] = useState(start.customN);
  const [customUnit, setCustomUnit] = useState(start.customUnit);
  const [lists, setLists] = useState<BanListOption[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [listId, setListId] = useState(start.listId);
  const [ids, setIds] = useState<BanIdentifierType[]>(start.ids ?? ['steamID', 'eosID']);
  const [orgWide, setOrgWide] = useState(start.orgWide);
  const [autoAdd, setAutoAdd] = useState(start.autoAdd ?? false);
  // Whether the options are still the list's defaults (a redrawn panel keeps the admin's picks).
  const picked = useRef(start.ids != null);
  useEffect(() => {
    drafts.set(p.bmId, {
      kind,
      text,
      rule,
      note,
      duration,
      custom,
      customN,
      customUnit,
      listId,
      ids: picked.current ? ids : null,
      orgWide,
      autoAdd: picked.current ? autoAdd : null,
    });
  }, [
    p.bmId,
    kind,
    text,
    rule,
    note,
    duration,
    custom,
    customN,
    customUnit,
    listId,
    ids,
    orgWide,
    autoAdd,
  ]);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<AdminResult | null>(
    () => outcomes.get(p.bmId)?.result ?? null,
  );
  const [post, setPost] = useState<string | null>(() => outcomes.get(p.bmId)?.post ?? null);
  const applied = useRef(outcomes.get(p.bmId)?.n ?? 0);
  useEffect(() => {
    const take = (): void => {
      const o = outcomes.get(p.bmId);
      if (!o || o.n <= applied.current) return;
      applied.current = o.n;
      setSending(false);
      setResult(o.result);
      setPost(o.post);
      if (!o.result.ok) return; // what they filled in stays, to try again
      setText('');
      setRule('');
      setNote('');
    };
    outcomeListeners.add(take);
    take();
    return () => {
      outcomeListeners.delete(take);
    };
  }, [p.bmId]);

  // Ban lists are loaded the first time Ban is picked.
  useEffect(() => {
    if (!tokenSet || kind !== 'ban' || lists || listError) return;
    let live = true;
    actions.banLists().then(
      (all) => {
        if (!live) return;
        const got = all.filter((l) => !hiddenBanList(l.name));
        setLists(got);
        // A redrawn panel keeps the list (and any options) the admin already picked.
        const kept = start.listId ? got.find((l) => l.id === start.listId) : undefined;
        if (kept && picked.current) setListId(kept.id);
        else {
          const pick = kept ?? firstList(got);
          if (pick) chooseList(pick);
        }
        if (!got.length) setListError('Your token has no ban lists to add to.');
      },
      (e: unknown) => live && setListError((e as Error).message || "Couldn't load ban lists."),
    );
    return () => {
      live = false;
    };
  }, [tokenSet, kind, lists, listError]);

  function chooseList(l: BanListOption): void {
    picked.current = false;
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
  // A CBL list without evidence needs no words: the note is right there.
  const shownProblem = problem === CBL_NEEDS_EVIDENCE ? null : problem;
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
  // or move on, and the result shows in whichever copy of the panel is open (see
  // `outcomes`) and as a toast. The same action on the same player can't go twice
  // while the first is on its way.
  function send(): void {
    const sent = request;
    setConfirming(false);
    setResult(null);
    setPost(null);
    setSending(true);
    outcomes.delete(sent.target.bmId);
    void actions.runAdminAction(sent).then((r) => {
      if (r.ok) drafts.delete(sent.target.bmId);
      outcomes.set(sent.target.bmId, {
        n: ++outcomeCount,
        result: r,
        post: r.ok && sent.kind === 'ban' ? banPostText(sent) : null,
      });
      outcomeListeners.forEach((fn) => fn());
    });
  }

  const stop = (e: Event): void => e.stopPropagation();
  if (!tokenSet) {
    return (
      <div class="admin-panel" onClick={stop}>
        <p class="admin-empty">
          Mod Tools needs your own BattleMetrics API token. Setup takes about a minute and is only
          needed once.{' '}
          <a href={actions.profileUrl(p.bmId)} target="_blank" rel="noopener noreferrer">
            Open their BattleMetrics profile instead
          </a>
        </p>
        <TokenBox store={store} actions={actions} />
      </div>
    );
  }

  const toggleId = (t: BanIdentifierType): void => {
    picked.current = true;
    setIds(ids.includes(t) ? ids.filter((x) => x !== t) : [...ids, t]);
  };
  // A field: its label line (which may carry a short note on the right), then the control.
  const field = (label: string, control: ComponentChildren, note?: ComponentChildren) => (
    <div class="admin-field">
      <div class="admin-field-head">
        <span class="admin-label">{label}</span>
        {note ?? null}
      </div>
      {control}
    </div>
  );
  const typed = (placeholder: string, label: string) => (
    <input
      class="admin-input admin-text"
      type="text"
      maxLength={200}
      value={text}
      placeholder={placeholder}
      aria-label={label}
      onInput={(e) => {
        setText((e.target as HTMLInputElement).value);
        edited();
      }}
    />
  );
  // "Other" swaps the rule list for a text box in the same spot, with a way back.
  const ruleControl =
    rule === OTHER ? (
      <div class="admin-swap">
        {typed('What they did (shown to the player)', 'Reason')}
        <button
          type="button"
          class="icon-btn"
          title="Back to the rule list"
          aria-label="Back to the rule list"
          onClick={() => {
            setRule('');
            setText('');
            edited();
          }}
        >
          <Icon name="close" />
        </button>
      </div>
    ) : (
      <select
        class="admin-input admin-rule"
        aria-label="Rule"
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
          Other (type a reason)
        </option>
      </select>
    );
  // "Custom…" swaps the length list for a number and unit in the same spot.
  const lengthControl = custom ? (
    <div class="admin-swap">
      <input
        class="admin-input admin-custom-n"
        type="number"
        min="1"
        step="1"
        value={customN}
        placeholder="How many"
        aria-label="How many"
        onInput={(e) => {
          setCustomN((e.target as HTMLInputElement).value);
          edited();
        }}
      />
      <select
        class="admin-input admin-custom-unit"
        aria-label="Unit"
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
      <button
        type="button"
        class="icon-btn"
        title="Back to the set lengths"
        aria-label="Back to the set lengths"
        onClick={() => {
          setCustom(false);
          edited();
        }}
      >
        <Icon name="close" />
      </button>
    </div>
  ) : (
    <select
      class="admin-input admin-length"
      aria-label="Length"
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
  );
  const listNote = listError ? (
    <span class="admin-field-note admin-field-note--err" title={listError}>
      {listError}{' '}
      <button type="button" class="link-btn" onClick={() => setListError(null)}>
        Retry
      </button>
    </span>
  ) : cbl ? (
    <span class="admin-field-note admin-field-note--caution admin-cbl">
      CBL bans must follow the{' '}
      <a href={CBL_GUIDELINES} target="_blank" rel="noopener noreferrer">
        CBL guidelines
      </a>
    </span>
  ) : null;
  const reasonText = ban.crime.trim() && lengthSet ? banReason(ban) : '';

  // One status line under the buttons, always there: sending, then the result, else
  // what's still missing. Long text is cut to one line; the full text is its tooltip.
  const hint = shownProblem && (kind === 'ban' || text || rule) ? shownProblem : '';
  const status = busy
    ? { tone: 'busy', text: 'Sending… The result will show as a notification.' }
    : result
      ? { tone: result.ok ? 'ok' : 'err', text: result.message }
      : { tone: 'hint', text: hint };

  return (
    <div class="admin-panel" onClick={stop}>
      <div class="seg admin-kinds" role="group" aria-label="Action">
        {KINDS.map((k) => (
          <button
            key={k.id}
            aria-pressed={kind === k.id}
            disabled={gone && k.id !== 'ban'}
            title={gone && k.id !== 'ban' ? "They're not on the server" : undefined}
            onClick={() => pickKind(k.id)}
          >
            {k.label}
          </button>
        ))}
      </div>

      {kind === 'warn'
        ? field('Warning message', typed('The warning they see on screen', 'Warning message'))
        : null}
      {kind === 'kick' ? field('Kick reason', ruleControl) : null}

      {kind === 'ban' ? (
        <>
          {field(
            'Ban list',
            <select
              class={'admin-input admin-list' + (cbl ? ' admin-input--caution' : '')}
              aria-label="Ban list"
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
            </select>,
            listNote,
          )}
          <div class="admin-row">
            {field('Rule broken', ruleControl)}
            {field('Length', lengthControl)}
          </div>
          <p class="admin-preview" title={reasonText || 'Filled in from the rule and length'}>
            <span class="admin-label">Ban reason</span>
            <span class={reasonText ? '' : 'muted'}>
              {reasonText || 'Filled in from the rule and length'}
            </span>
          </p>
          <div class="admin-checks">
            <label title={p.steamId64 ?? 'No SteamID64 known'}>
              <input
                type="checkbox"
                checked={ids.includes('steamID') && !!p.steamId64}
                disabled={!p.steamId64}
                onChange={() => toggleId('steamID')}
              />
              SteamID64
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
            <label title="BattleMetrics adds any new IDs this player uses to the ban">
              <input
                type="checkbox"
                checked={autoAdd}
                onChange={() => {
                  picked.current = true;
                  setAutoAdd(!autoAdd);
                }}
              />
              Auto-add new IDs
            </label>
          </div>
          {field(
            'Ban note',
            <textarea
              class="admin-input admin-note"
              rows={7}
              value={noteText}
              aria-label="Ban note"
              onInput={(e) => {
                setNote((e.target as HTMLTextAreaElement).value);
                edited();
              }}
            />,
            <button
              type="button"
              class="link-btn admin-copy"
              onClick={() => actions.copy(noteText.trimEnd(), 'ban note')}
            >
              Copy
            </button>,
          )}
          <p class="admin-hint-line">
            Add any extra details after "Evidence/Note:". The note is saved on their BattleMetrics
            profile.
          </p>
        </>
      ) : null}

      <div class="admin-go">
        {confirming ? (
          <button class="btn admin-cancel" onClick={() => setConfirming(false)}>
            Cancel
          </button>
        ) : (
          <button
            class="btn btn--action"
            disabled={!!problem || busy}
            title={shownProblem ?? undefined}
            onClick={() => {
              setResult(null);
              setPost(null);
              setConfirming(true);
            }}
          >
            <span>
              {verb} {p.name}…
            </span>
          </button>
        )}
        <button
          class={
            'btn admin-confirm' +
            (kind === 'warn' ? '' : ' admin-confirm--danger') +
            (confirming ? '' : ' is-hidden')
          }
          disabled={!confirming || busy}
          aria-hidden={!confirming}
          tabIndex={confirming ? 0 : -1}
          onClick={send}
        >
          <span>{'Confirm: ' + verb.toLowerCase() + ' ' + p.name}</span>
        </button>
      </div>
      <p class={'status status--' + status.tone} role="status" title={status.text || undefined}>
        {busy ? <span class="spinner" aria-hidden="true" /> : null}
        <span class="status-text">{status.text || '\u00a0'}</span>
        {post && !busy ? (
          <button
            type="button"
            class="link-btn admin-post"
            title={post}
            onClick={() => actions.copy(post, 'Discord post')}
          >
            Copy Discord post
          </button>
        ) : null}
      </p>
    </div>
  );
}
