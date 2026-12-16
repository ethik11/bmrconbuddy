import { useState } from 'preact/hooks';
import { BM_TOKEN_SETUP, type AdminResult } from '../../admin/requests';
import type { UiActions } from '../actions';
import { useStore, type UiStore } from '../store';

/**
 * The admin's own BattleMetrics API token, for Mod Tools (warn / kick / ban), in
 * Settings and inside Mod Tools until one is saved. Setting up takes a minute: the
 * link opens BattleMetrics with exactly the right permissions ticked. A saved token
 * is never shown again; a new one can replace it, or it can be removed.
 *
 * Nothing above the input moves while it's open (the steps keep the state they
 * opened with), and every message goes in the one status line under it.
 */
export function TokenBox({ store, actions }: { store: UiStore; actions: UiActions }) {
  const tokenSet = useStore(store, (s) => s.apiTokenSet);
  const problem = useStore(store, (s) => s.apiTokenProblem);
  const [stepsOpen] = useState(!tokenSet);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AdminResult | null>(null);
  const save = async (token: string | null): Promise<void> => {
    setBusy(true);
    const r = await actions.saveApiToken(token);
    setBusy(false);
    setResult(r);
    if (r.ok) setDraft('');
  };
  const setup = (text: string) => (
    <a class="token-setup" href={BM_TOKEN_SETUP} target="_blank" rel="noopener noreferrer">
      {text}
    </a>
  );
  // Already in Settings, so "Check it in Settings" would send them where they are.
  const bad = problem
    ? "This token doesn't work: " + problem.replace(/ Check it in Settings\.$/, '')
    : '';
  const status = busy
    ? { tone: 'busy', text: 'Checking with BattleMetrics…' }
    : result && !(result.ok && bad)
      ? { tone: result.ok ? 'ok' : 'err', text: result.message }
      : tokenSet
        ? bad
          ? { tone: 'err', text: bad }
          : { tone: 'ok', text: 'Token saved.' }
        : { tone: 'hint', text: 'No token saved yet.' };
  return (
    <div class="token-box">
      <details class="token-more" open={stepsOpen}>
        <summary>
          {tokenSet ? 'How to make a new token' : 'How to get a token (about a minute)'}
        </summary>
        <ol class="token-steps">
          <li>{setup('Get your token')}: BattleMetrics opens with the right permissions ticked.</li>
          <li>Name it (e.g. RCON Buddy), click Create Token and copy it.</li>
          <li>Paste it below and click Save.</li>
        </ol>
      </details>
      <div class="token-row">
        <input
          class="search token-input"
          type="password"
          autoComplete="off"
          spellcheck={false}
          placeholder={tokenSet ? 'Paste a new token to replace it' : 'Paste your token'}
          aria-label="BattleMetrics API token"
          value={draft}
          onInput={(e) => setDraft((e.target as HTMLInputElement).value)}
        />
        <button
          class="btn token-save"
          disabled={!draft.trim() || busy}
          onClick={() => void save(draft)}
        >
          Save
        </button>
      </div>
      <p class={'status status--' + status.tone} role="status" title={status.text}>
        {busy ? <span class="spinner" aria-hidden="true" /> : null}
        <span class="status-text">{status.text}</span>
        {tokenSet && !busy ? (
          <button class="link-btn token-remove" onClick={() => void save(null)}>
            Remove
          </button>
        ) : null}
      </p>
      <p class="more-hint more-hint--flush">
        Your token stays in this browser only, and your actions are logged under your BattleMetrics
        name.
      </p>
    </div>
  );
}
