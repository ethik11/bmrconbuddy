import { EOS_ID_RE, PROFILE_TAB_LABEL_RE, STEAM_ID64_RE } from '../constants';
import { normalizeWs } from '../dom/parsing';

/**
 * DOM locators/scrapers for the player profile page: page heading, sub-nav tabs,
 * the Identifiers table (SteamID64 / EOS / name), Current & Past bans (crime+time),
 * and note crime+time. Used by the CBL header chip, Copy Player Info, and Note Menu.
 */

/** Profile activity-log root (`#RCONPlayerPage` or `main`). */
export function findProfileActivityLogRoot(): ParentNode {
  return document.querySelector('#RCONPlayerPage') || document.querySelector('main') || document;
}

/** Battlemetrics player-profile title; emotion class may change — fall back to main/article h1. */
export function findProfilePageH1(): HTMLHeadingElement | null {
  return (
    document.querySelector<HTMLHeadingElement>('h1.css-8uhtka') ||
    document.querySelector<HTMLHeadingElement>('main h1') ||
    document.querySelector<HTMLHeadingElement>('article h1') ||
    document.querySelector<HTMLHeadingElement>('h1')
  );
}

/** When an identifiers row was last seen (ms), or -Infinity when it doesn't say. */
function lastSeenMs(row: Element): number {
  const time = row.querySelector('td[data-title="Last Seen"] time[datetime]');
  const ms = Date.parse(time?.getAttribute('datetime') || '');
  return Number.isFinite(ms) ? ms : -Infinity;
}

/**
 * The most recently seen identifier of a type (Overview + Identifiers tab).
 * The table lists every name seen in the last 7 days, in whatever order the admin
 * last sorted it (Battlemetrics remembers that per account), so the first row can
 * be an old one. `current` settles a tie, or rows that carry no time.
 */
function latestIdentifierCell(typeRe: RegExp, current = ''): HTMLTableCellElement | null {
  let best: HTMLTableCellElement | null = null;
  let bestAt = -Infinity;
  const typeCells = document.querySelectorAll('td[data-title="Type"]');
  for (let i = 0; i < typeCells.length; i++) {
    const typeText = normalizeWs(typeCells[i].textContent || '');
    if (!typeRe.test(typeText)) continue;
    const row = typeCells[i].closest('tr');
    const idCell = row?.querySelector<HTMLTableCellElement>('td[data-title="Identifier"]');
    if (!row || !idCell) continue;
    const at = lastSeenMs(row);
    const tieWon = at === bestAt && !!current && identifierTextFromCell(idCell) === current;
    if (!best || at > bestAt || tieWon) {
      best = idCell;
      bestAt = at;
    }
  }
  return best;
}

function identifierTextFromCell(cell: Element | null): string {
  if (!cell) return '';
  const titled = cell.querySelector('[title]');
  if (titled && titled.getAttribute('title')) {
    const fromTitle = normalizeWs(titled.getAttribute('title') || '');
    if (fromTitle) return fromTitle;
  }
  return normalizeWs(cell.textContent || '');
}

/** Identifiers pane uses table cells or `span.css-q39y9k` with SteamID64 in `title`. */
export function extractSteamId64FromProfileIdentifiers(): string | null {
  const fromTable = identifierTextFromCell(latestIdentifierCell(/steam/i));
  const tableMatch = fromTable.match(STEAM_ID64_RE);
  if (tableMatch) return tableMatch[0];

  const spans = document.querySelectorAll('span.css-q39y9k[title]');
  for (let i = 0; i < spans.length; i++) {
    const title = normalizeWs(spans[i].getAttribute('title') || '');
    const m = title.match(STEAM_ID64_RE);
    if (m) return m[0];
  }
  for (let j = 0; j < spans.length; j++) {
    const raw = normalizeWs(spans[j].textContent || '');
    const m = raw.match(STEAM_ID64_RE);
    if (m) return m[0];
  }
  return null;
}

export function extractEosIdFromProfile(): string {
  const fromTable = identifierTextFromCell(latestIdentifierCell(/eos/i));
  const tableMatch = fromTable.match(EOS_ID_RE);
  if (tableMatch) return tableMatch[0];

  const table = document.querySelector('td[data-title="Type"]');
  const scope = table ? table.closest('table, section, main') || document : document;
  const nodes = scope.querySelectorAll('span[title], div[title], span.css-q39y9k');
  for (let i = 0; i < nodes.length; i++) {
    const raw = normalizeWs(nodes[i].getAttribute('title') || nodes[i].textContent || '');
    const m = raw.match(EOS_ID_RE);
    if (m) return m[0];
  }
  return '';
}

/** The name they were last seen with, whatever the identifiers table is sorted by. */
export function extractProfilePlayerName(): string {
  const h1 = findProfilePageH1();
  // The title attribute is the bare name; the text can include our CBL chip.
  const title = h1 ? normalizeWs(h1.getAttribute('title') || h1.textContent || '') : '';
  return identifierTextFromCell(latestIdentifierCell(/^name$/i, title)) || title;
}

const BAN_EXPIRES_TITLES = ['Expires', 'Expiry', 'Expiration'];
const PERM_EXPIRES_RE = /^(perm|permanent|never)$/i;
const CURRENT_PAST_BANS_RE = /current\s*&\s*past\s*bans/i;
const BAN_LIST_LINE_RE = / - .+ \| Expires:/i;

function normalizeBanExpires(raw: string): string {
  const t = normalizeWs(raw);
  if (!t || PERM_EXPIRES_RE.test(t)) return 'Perm';
  return t;
}

/**
 * Overview "Current & Past bans" line:
 * `09/04/2026 2:38 AM - Rule 1: Offensive Language / Hate Speech | Expires: Perm | Appeal at …`
 * Crime is the Rule text after ` - ` and before `| Expires`. Time is the Expires value.
 */
function parseDashExpiresLine(
  raw: string,
  normalizeTime: boolean,
): { crime: string; time: string } {
  const text = normalizeWs(raw);
  if (!text) return { crime: '', time: '' };
  let crime = '';
  let time = '';
  const dashParts = text.split(' - ');
  if (dashParts.length > 1) {
    crime = dashParts.slice(1).join(' - ').split(' | Expires')[0].trim();
  }
  const m = text.match(/\| Expires:\s*([^|]+)/i);
  if (m) time = m[1].trim();
  if (normalizeTime && time) time = normalizeBanExpires(time);
  return { crime, time };
}

function firstBanListLineIn(scope: ParentNode): string {
  const nodes = scope.querySelectorAll('li a, li, a, span');
  for (let i = 0; i < nodes.length; i++) {
    const raw = normalizeWs(nodes[i].textContent || '');
    if (BAN_LIST_LINE_RE.test(raw)) return raw;
  }
  return '';
}

function findCurrentPastBansHeading(): Element | null {
  const nodes = document.querySelectorAll(
    'h1, h2, h3, h4, h5, h6, button, [role="button"], summary, legend, a, span, strong, b, div',
  );
  let fallback: Element | null = null;
  for (let i = 0; i < nodes.length; i++) {
    const text = normalizeWs(nodes[i].textContent || '');
    if (!CURRENT_PAST_BANS_RE.test(text)) continue;
    if (text.length <= 48) return nodes[i];
    if (!fallback && text.length <= 240) fallback = nodes[i];
  }
  return fallback;
}

function extractFromBanList(): { crime: string; time: string } {
  const heading = findCurrentPastBansHeading();
  const scopes: ParentNode[] = [];
  if (heading) {
    if (heading.nextElementSibling) scopes.push(heading.nextElementSibling);
    if (heading.parentElement) scopes.push(heading.parentElement);
  }
  for (let s = 0; s < scopes.length; s++) {
    const raw = firstBanListLineIn(scopes[s]);
    if (!raw) continue;
    const parsed = parseDashExpiresLine(raw, true);
    if (parsed.crime || parsed.time) return parsed;
  }
  return { crime: '', time: '' };
}

function profileBanExpiresCell(row: Element): HTMLTableCellElement | null {
  for (let i = 0; i < BAN_EXPIRES_TITLES.length; i++) {
    const cell = row.querySelector<HTMLTableCellElement>(
      'td[data-title="' + BAN_EXPIRES_TITLES[i] + '"]',
    );
    if (cell) return cell;
  }
  return null;
}

function extractFromBanTable(): { crime: string; time: string } {
  const reasonCell = document.querySelector<HTMLTableCellElement>('td[data-title="Reason"]');
  if (!reasonCell) return { crime: '', time: '' };
  const row = reasonCell.closest('tr');
  if (!row) return { crime: '', time: '' };

  const crime = identifierTextFromCell(reasonCell);
  const rawTime = identifierTextFromCell(profileBanExpiresCell(row));
  if (!crime && !rawTime) return { crime: '', time: '' };
  return { crime, time: normalizeBanExpires(rawTime) };
}

/**
 * Crime / expiry from the first (most recent) ban on the profile Overview.
 * Prefers the "Current & Past bans" list; falls back to a Reason/Expires table.
 */
export function extractProfileBanCrimeTime(): { crime: string; time: string } {
  const fromList = extractFromBanList();
  if (fromList.crime || fromList.time) return fromList;
  return extractFromBanTable();
}

/** Crime / expiry from active player notes (Desktop toolkit parity). */
export function extractProfileNoteCrimeTime(): { crime: string; time: string } {
  const span =
    document.querySelector('.collapse.in ul li a span') ||
    document.querySelector('.collapse.show ul li a span') ||
    document.querySelector('[class*="collapse"] ul li a span');
  const raw = span ? normalizeWs(span.textContent || '') : '';
  return parseDashExpiresLine(raw, false);
}

/** Player profile sub-nav tabs (Overview, Identifiers, …). */
function profileSubnavTabLinks(): HTMLAnchorElement[] {
  const idMatch = location.pathname.match(/\/rcon\/players\/(\d+)/);
  if (!idMatch) return [];
  const playerId = idMatch[1];
  const links = document.querySelectorAll<HTMLAnchorElement>(
    'a[href*="/rcon/players/' + playerId + '"]',
  );
  const out: HTMLAnchorElement[] = [];
  for (let i = 0; i < links.length; i++) {
    const label = normalizeWs(links[i].textContent || '');
    if (!PROFILE_TAB_LABEL_RE.test(label)) continue;
    out.push(links[i]);
  }
  return out;
}

/** Copy button only on Overview (not Identifiers / Flags / Activity / …). */
export function isProfileOverviewTab(): boolean {
  if (!/\/rcon\/players\/\d+/.test(location.pathname)) return false;

  const sub = location.pathname.match(/\/rcon\/players\/\d+\/([^/?#]+)/i);
  if (sub && sub[1].toLowerCase() !== 'overview') return false;

  const tabs = profileSubnavTabLinks();
  for (let i = 0; i < tabs.length; i++) {
    if (tabs[i].getAttribute('aria-current') === 'page') {
      return /^overview$/i.test(normalizeWs(tabs[i].textContent || ''));
    }
  }

  return !sub;
}

/** Mount directly under the player name heading (Overview layout). */
export function findProfileCopyAnchorH1(): HTMLHeadingElement | null {
  const h1 = findProfilePageH1();
  if (!h1 || !h1.parentElement) return null;
  if (!normalizeWs(h1.textContent || '')) return null;
  return h1;
}
