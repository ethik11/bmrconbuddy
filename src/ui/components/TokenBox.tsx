import { useState } from 'preact/hooks';
import { BM_TOKEN_SETUP, type AdminResult } from '../../admin/requests';
import type { UiActions } from '../actions';
import { useStore, type UiStore } from '../store';

/**
 * The admin's own Battlemetrics API token, for Mod Tools (warn / kick / ban), in
 * Settings and inside Mod Tools until one is saved. Setting up takes a minute: the
 * link opens Battlemetrics with exactly the right permissions ticked. A saved token
 * is never shown again; a new one can replace it, or it can be removed.
 */
export function TokenBox({ store, actions }: { store: UiStore; actions: UiActions }) {
  const tokenSet = useStore(store, (s) => s.apiTokenSet);
  const problem = useStore(store, (s) => s.apiTokenProblem);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<AdminResult | null>(null);
  const save = async (token: string | null): Promise<void> => {
    setBusy(true);
    const r = await actions.saveApiToken(token);
    setBusy(false);
    setStatus(r);
    if (r.ok) setDraft('');
  };
  const setup = (text: string) => (
    <a class="token-setup" href={BM_TOKEN_SETUP} target="_blank" rel="noopener noreferrer">
      {text}
    </a>
  );
  return (
    <div class="token-box">
      {tokenSet ? (
        <p class={'token-state' + (problem ? ' token-state--bad' : '')}>
          {problem
            ? 'Saved, but Battlemetrics didn’t accept it: ' + problem
            : 'Saved: Mod Tools work from a player’s details.'}
          <button class="link-btn" disabled={busy} onClick={() => void save(null)}>
            Remove
          </button>
        </p>
      ) : (
        <ol class="token-steps">
          <li>{setup('Get your token')}: Battlemetrics opens with the right boxes ticked.</li>
          <li>Name it (e.g. RCON Buddy), press Create Token and copy it.</li>
          <li>Paste it here and press Save.</li>
        </ol>
      )}
      <div class="token-row">
        <input
          class="search token-input"
          type="password"
          autoComplete="off"
          spellcheck={false}
          placeholder={tokenSet ? 'Paste a new token to replace it' : 'Paste your token'}
          aria-label="Battlemetrics API token"
          value={draft}
          onInput={(e) => setDraft((e.target as HTMLInputElement).value)}
        />
        <button
          class="btn btn--sm"
          disabled={!draft.trim() || busy}
          onClick={() => void save(draft)}
        >
          {busy ? 'Checking…' : 'Save'}
        </button>
      </div>
      {status ? (
        <p class={'admin-result ' + (status.ok ? 'admin-result--ok' : 'admin-result--err')}>
          {status.message}
        </p>
      ) : null}
      <p class="more-hint">
        {tokenSet ? <>{setup('Make a new one')}. </> : null}
        It stays in this browser only, and actions are logged under your name.
      </p>
    </div>
  );
}
