import { evidenceNoteText, type EvidenceEntry } from '../../evidence/model';
import { archivePhSubmitUrl } from '../../evidence/archive-ph';
import { steamProfileUrl } from '../../evidence/wayback';
import type { UiActions } from '../actions';
import { Icon } from './icons';

const timeFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Row chip: the player's Steam-profile archive is queued, in progress, saved, or failed. */
export function EvidenceChip({ e }: { e: EvidenceEntry | undefined }) {
  if (!e) return null;
  if (e.status === 'queued' || e.status === 'archiving') {
    return (
      <span
        class="chip chip--muted"
        title={'Archiving their Steam profile (' + e.reasons.join(', ') + ')'}
      >
        {e.status === 'queued' ? 'Archive queued' : 'Archiving…'}
      </span>
    );
  }
  if (e.status === 'failed') {
    return (
      <span class="chip chip--orange" title={'Steam profile archive failed: ' + (e.error ?? '')}>
        Archive failed
      </span>
    );
  }
  return (
    <span
      class="chip chip--evidence"
      title={'Steam profile archived (' + e.reasons.join(', ') + ') — details below'}
    >
      <Icon name="shield" /> Archived
    </span>
  );
}

/** Player details: link to the snapshot and the note text, or the manual fallback. */
export function EvidenceDetail({ e, actions }: { e: EvidenceEntry; actions: UiActions }) {
  const stop = (ev: Event): void => ev.stopPropagation();
  const why = e.reasons.length ? <span class="reasons">{e.reasons.join(' · ')} </span> : null;
  if (e.status === 'queued' || e.status === 'archiving') {
    return (
      <>
        {why}
        <span class="muted">
          {e.status === 'queued' ? 'Queued — archiving shortly…' : 'Archiving…'}
        </span>
      </>
    );
  }
  if (e.status === 'failed') {
    return (
      <>
        {why}
        <span class="reasons">Archive failed{e.error ? ': ' + e.error : ''}</span>
        <a
          class="btn btn--sm"
          href={archivePhSubmitUrl(steamProfileUrl(e.steamId64))}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(ev) => {
            ev.stopPropagation();
            actions.watchManualArchive(e.steamId64);
          }}
          title="Opens archive.ph with their profile filled in. Finish it there (it may ask for a captcha); the link is picked up here automatically."
        >
          <Icon name="external" /> Archive on archive.ph
        </a>
      </>
    );
  }
  return (
    <>
      {why}
      <a
        class="btn btn--sm"
        href={e.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={stop}
        title={
          (e.source === 'archive.ph' ? 'archive.ph' : 'Wayback Machine') +
          ' snapshot of their Steam profile'
        }
      >
        <Icon name="external" /> {e.source === 'archive.ph' ? 'archive.ph' : 'Wayback'} snapshot
        {e.capturedAt ? ' · ' + timeFmt.format(new Date(e.capturedAt)) : ''}
      </a>
      <button
        class="btn btn--sm"
        onClick={(ev) => {
          ev.stopPropagation();
          actions.copy(evidenceNoteText(e), 'note line');
        }}
        title="Copy a line for their BattleMetrics note (the player page also offers it)"
      >
        <Icon name="copy" /> Copy note line
      </button>
    </>
  );
}
