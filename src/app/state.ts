import { colorBlindModeFrom, type ColorBlindMode } from '../cbl/colors';
import { DEFAULT_RULES } from '../constants';
import { storageGet, storageSet } from '../platform/storage';
import {
  applyThemeCssVars,
  DEFAULT_THEME,
  mergeTheme,
  type ThemeSettings,
} from '../settings/defaults';
import type { HighlightRule } from '../types';
import type { SteamBanLookup } from '../steam/ban-lookup';

/**
 * App-level shared state, kept at the leaf tier (constants, storage, theme
 * defaults) so that feed/highlight/cbl/profile modules can read it without
 * importing the lifecycle orchestrator in app/routing — which is what breaks
 * the apparent highlight ↔ routing and feed ↔ main import cycles.
 */

let themeChangeHandler: (() => void) | null = null;

// --- Settings providers (read live from storage on each call) ---------------

/** The dashboard's saved choices (Settings, filters), written whole by app/new-dashboard. */
export const DASHBOARD_PREFS_KEY = 'dashboardPrefs';

/** The dashboard's colour-blind mode, so the Classic view's CBL chips follow it too. */
export function getColorBlindMode(): ColorBlindMode {
  const prefs = storageGet<unknown>(DASHBOARD_PREFS_KEY, null);
  return colorBlindModeFrom(
    prefs && typeof prefs === 'object' ? (prefs as { colorBlind?: unknown }).colorBlind : undefined,
  );
}

export function getHighlightRules(): HighlightRule[] {
  const r = storageGet<HighlightRule[]>('highlightRules', DEFAULT_RULES);
  return Array.isArray(r) ? r : DEFAULT_RULES;
}

export function getPlayerFilter(): string {
  return String(storageGet('playerFilter', '') || '');
}

export function getFeedFilter(): string {
  return String(storageGet('feedFilter', '') || '');
}

export function getColorRowsByBmFlags(): boolean {
  return storageGet<boolean>('colorRowsByBmFlags', true) !== false;
}

export function setColorRowsByBmFlags(enabled: boolean): void {
  storageSet('colorRowsByBmFlags', enabled !== false);
  if (themeChangeHandler) themeChangeHandler();
}

export function getThemeSettings(): ThemeSettings {
  return mergeTheme(storageGet<Partial<ThemeSettings>>('theme', {}));
}

export function setThemeSettings(partial: Partial<ThemeSettings>): ThemeSettings {
  const next = mergeTheme({ ...getThemeSettings(), ...partial });
  storageSet('theme', next);
  applyThemeCssVars(next);
  if (themeChangeHandler) themeChangeHandler();
  return next;
}

export function resetThemeSettings(): ThemeSettings {
  storageSet('theme', {});
  applyThemeCssVars(DEFAULT_THEME);
  if (themeChangeHandler) themeChangeHandler();
  return { ...DEFAULT_THEME };
}

/** Called after theme / flag-tint settings change so live rows can re-paint. */
export function setThemeChangeHandler(handler: (() => void) | null): void {
  themeChangeHandler = handler;
}

// --- Shared Steam ban lookup singleton --------------------------------------
// Constructed/torn down by app/routing over the dashboard lifecycle; read by
// highlight/rules. Stored here (not in routing) so highlight/rules never has to
// import routing. Returns the live instance so getSnapshot()'s enqueue still fires.

let steamBanLookupInstance: SteamBanLookup | null = null;

export function getSteamBanLookup(): SteamBanLookup | null {
  return steamBanLookupInstance;
}

export function setSteamBanLookup(instance: SteamBanLookup | null): void {
  steamBanLookupInstance = instance;
}
