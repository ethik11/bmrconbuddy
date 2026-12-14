import type { DashboardView } from './store';

/**
 * Side effects the UI can ask for. The userscript wires these to GM clipboard /
 * Battlemetrics navigation; the playground wires them to harmless stand-ins.
 *
 * Nothing here performs an admin action. The warn / kick / ban window shows
 * Battlemetrics' own player page; the admin picks and confirms any action there,
 * in Battlemetrics' UI.
 */
export interface UiActions {
  copy(text: string, label: string): void;
  profileUrl(bmId: string): string;
  cblUrl(steamId64: string): string;
  steamUrl(steamId64: string): string;
  banSearchUrl(steamId64: string): string;
  /** The admin opened archive.ph for this player: watch for their snapshot. */
  watchManualArchive(steamId64: string): void;
  /** Show Battlemetrics' original dashboard (our top bar stays) or ours. */
  setView(view: DashboardView): void;
  openSettings(): void;
  /**
   * Open the warn / kick / ban window: Battlemetrics' own player page in a
   * compact popup, where the admin picks and confirms the action.
   */
  openActions(bmId: string): void;
}
