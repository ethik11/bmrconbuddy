/**
 * Northern Lights' ban format, as on Battlemetrics' ban page (the organization's
 * reason presets). A ban's reason is `<rule> | Expires: <length> | <appeal>`: the
 * same text the presets make, which Copy Player Info and the Discord post read.
 */

/** The rules a ban can be for, in the order of Battlemetrics' preset list. */
export const BAN_RULES: readonly string[] = [
  'Rule 0: Community Health Ban',
  'Rule 1: Offensive Language / Hate Speech',
  'Rule 2: Ghosting',
  'Rule 3: Griefing / Trolling / Asset Wasting',
  'Rule 3: Harassment',
  'Rule 4: Cheating',
  'Rule 5: Multiboxing',
  'Rule 6: Unauthorized Advertising / Tag Use',
  'Rule 7: Illegal Activities',
  'Rule 8: Teamkilling',
  'Rule 9: Squad Leading Requirements',
  'Rule 10: Main Camping',
  'Rule 11: First Come First Serve',
  'Rule 12: Crewmen Requirements',
  'Rule 13: MBT Crewmen Requirements',
  'Rule 14: Pilot Restrictions',
  'Rule 15: Seeding Rules',
];

const APPEAL = 'Appeal at discord.gg/northernlightsgaming';

/** "Perm" for a permanent ban (as the presets write it), else the length's name. */
export function banTimeText(label: string | null): string {
  return label ?? 'Perm';
}

/** The reason Battlemetrics stores and shows the player: `<rule> | Expires: <time> | <appeal>`. */
export function banReasonText(crime: string, time: string): string {
  return crime.trim() + ' | Expires: ' + time + ' | ' + APPEAL;
}

/** A Community Ban List ban list ("… - CBL"), as opposed to a "Non CBL" one. */
export function isCblList(name: string): boolean {
  return /\bCBL\b/i.test(name) && !/\bnon[\s-]*CBL\b/i.test(name);
}

/** Ban lists Mod Tools leaves out: the old "GC" list isn't used any more. */
export function hiddenBanList(name: string): boolean {
  return /\bGC$/i.test(name.trim());
}
