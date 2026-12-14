/**
 * On the GitHub Pages install / update page, the script only tells the page
 * which version is installed, so it can say "Update available" or "You're up
 * to date". Nothing else runs there: no network tap, no UI, no storage.
 */

export const INSTALLED_VERSION_ATTR = 'data-bmr-con-buddy';

export function isInstallPage(loc: Pick<Location, 'hostname' | 'pathname'>): boolean {
  return loc.hostname === 'ethik11.github.io' && /^\/bmrconbuddy(\/|$)/.test(loc.pathname);
}

export function reportInstalledVersion(doc: Document, version: string): void {
  doc.documentElement.setAttribute(INSTALLED_VERSION_ATTR, version);
}
