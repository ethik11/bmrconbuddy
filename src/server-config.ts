/**
 * Single source of truth for Battlemetrics RCON matching and known-server accents.
 *
 * Both the userscript `@match` header (built in vite.config.ts) and the runtime SPA
 * route check (app/routing.ts) derive from MATCH_PATTERNS / MATCHED_SERVER_PATH_RE.
 * Known Northern Lights ids live here so identity chrome stays in sync with matching.
 *
 * This module MUST stay free of DOM / GM (`$`) imports: vite.config.ts imports it at
 * build time, where those globals do not exist.
 */

/** The GitHub Pages install / update page (docs/index.html). */
const INSTALL_PAGE_MATCH = 'https://ethik11.github.io/bmrconbuddy/*';

/** `@match` patterns for the generated userscript banner. */
export const MATCH_PATTERNS: string[] = [
  // All of RCON, not just server and player pages: BattleMetrics switches pages
  // without reloading, so an admin who opens RCON's own dashboard first and then
  // clicks into a server never had the script start there. The route watcher
  // (app/routing.ts) only acts on server and player pages.
  'https://www.battlemetrics.com/rcon',
  'https://www.battlemetrics.com/rcon/*',
  // The install page: the script only tells it which version is installed.
  INSTALL_PAGE_MATCH,
];

/**
 * Matches any numeric server-dashboard path (`/rcon/servers/123`). Does not match
 * `/rcon/servers` with no id.
 */
export const MATCHED_SERVER_PATH_RE = /\/rcon\/servers\/(\d+)/;

/** Accent used when the dashboard id is not in {@link KNOWN_SERVERS}. */
export const DEFAULT_SERVER_ACCENT = '#64748b';

export interface KnownServerIdentity {
  label: string;
  accent: string;
}

/**
 * Named identity chrome for community servers we care about at a glance.
 *
 * 40375266 is the live "Northern Lights #1" listing. The old NL #1 id (34935347)
 * was removed from Battlemetrics, and NL #2 has been shut down, so neither is
 * listed. A future server gets its own entry (e.g. gold `#fbbf24` was NL #2's).
 */
export const KNOWN_SERVERS: Readonly<Record<string, KnownServerIdentity>> = {
  '40375266': { label: 'NL #1', accent: '#2dd4bf' },
};

export interface ServerIdentityLook {
  /** Named pill text; `null` means bar-only (unknown server). */
  label: string | null;
  accent: string;
}

/** Extract the numeric Battlemetrics server id from a pathname, if present. */
export function parseServerIdFromPath(path: string): string | null {
  const m = path.match(MATCHED_SERVER_PATH_RE);
  return m ? m[1] : null;
}

/** Resolve the left-bar accent and optional named pill for a server id. */
export function lookupServerIdentity(serverId: string): ServerIdentityLook {
  const known = KNOWN_SERVERS[serverId];
  if (known) return { label: known.label, accent: known.accent };
  return { label: null, accent: DEFAULT_SERVER_ACCENT };
}
