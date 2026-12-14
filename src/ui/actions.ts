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
  /** Switch between Remastered, Scoreboard and Battlemetrics' Classic page. */
  setView(view: DashboardView): void;
  /** Remember the Scoreboard panel widths (px) after the admin drags a divider; null resets. */
  saveScoreboardColumns(cols: number[] | null): void;
  /**
   * Open the warn / kick / ban window: Battlemetrics' own player page in a
   * compact popup, where the admin picks and confirms the action.
   */
  openActions(bmId: string): void;
}
