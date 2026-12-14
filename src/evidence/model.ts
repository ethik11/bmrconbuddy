import { steamProfileUrl } from './wayback';

/**
 * Evidence record: an archived Steam profile for a player who was banned, or
 * who was on the server with a CBL record of 3+, a VAC ban or a game ban.
 */

type EvidenceStatus = 'queued' | 'archiving' | 'done' | 'failed';

export interface EvidenceEntry {
  steamId64: string;
  bmId: string | null;
  name: string;
  /** ISO time archiving was triggered. */
  at: string;
  /** Why they were archived, e.g. "Banned", "CBL 4.5", "1 VAC ban". */
  reasons: string[];
  status: EvidenceStatus;
  /** Snapshot URL once done. */
  url?: string;
  /** Which archive holds it (entries from before 1.9.0.914 are Wayback). */
  source?: 'archive.ph' | 'wayback';
  /** ISO snapshot time once done. */
  capturedAt?: string;
  error?: string;
}

/** Text for the Battlemetrics player note. */
export function evidenceNoteText(e: EvidenceEntry): string {
  const when = e.capturedAt ? new Date(e.capturedAt).toUTCString() : '';
  return (
    'Steam profile archived' +
    (e.reasons.length ? ' (' + e.reasons.join(', ') + ')' : '') +
    ': ' +
    (e.url || steamProfileUrl(e.steamId64)) +
    (when ? ' — captured ' + when : '')
  );
}
