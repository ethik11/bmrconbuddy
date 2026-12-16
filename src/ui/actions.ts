import type { AdminRequest, AdminResult, BanListOption } from '../admin/requests';
import type { DashboardView } from './store';

/**
 * Side effects the UI can ask for. The userscript wires these to GM clipboard /
 * Battlemetrics navigation and Battlemetrics' API; the playground wires them to
 * harmless stand-ins.
 *
 * Admin actions (warn / kick / ban) only run after the admin confirms them in
 * the player's details, and only with their own Battlemetrics API token.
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
  saveScoreboardFeedWidth(px: number | null): void;
  /** Save the admin's Battlemetrics API token (null removes it); says whether it works. */
  saveApiToken(token: string | null): Promise<AdminResult>;
  /** Ban lists the token can add bans to. */
  banLists(): Promise<BanListOption[]>;
  /** Send a confirmed warn / kick / ban. */
  runAdminAction(req: AdminRequest): Promise<AdminResult>;
}
