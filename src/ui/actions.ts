import type { UiPlayer } from './model';

/**
 * Side effects the UI can ask for. The userscript wires these to GM clipboard /
 * Battlemetrics navigation; the playground wires them to harmless stand-ins.
 *
 * Nothing here performs an admin action. `openCommands` only opens the player's
 * Battlemetrics page, where the admin picks and confirms any action in
 * Battlemetrics' own UI.
 */
export interface UiActions {
  copy(text: string, label: string): void;
  profileUrl(bmId: string): string;
  cblUrl(steamId64: string): string;
  steamUrl(steamId64: string): string;
  openCommands(player: UiPlayer): void;
  /** Show Battlemetrics' original dashboard (and hide ours) until toggled back. */
  toggleClassic(): void;
  openSettings(): void;
}
