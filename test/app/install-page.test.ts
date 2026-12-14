import { describe, expect, it } from 'vitest';
import {
  INSTALLED_VERSION_ATTR,
  isInstallPage,
  reportInstalledVersion,
} from '../../src/app/install-page';

describe('install page', () => {
  it('recognises only the GitHub Pages install site', () => {
    expect(isInstallPage({ hostname: 'ethik11.github.io', pathname: '/bmrconbuddy/' })).toBe(true);
    expect(isInstallPage({ hostname: 'ethik11.github.io', pathname: '/bmrconbuddy' })).toBe(true);
    expect(isInstallPage({ hostname: 'ethik11.github.io', pathname: '/other/' })).toBe(false);
    expect(isInstallPage({ hostname: 'www.battlemetrics.com', pathname: '/bmrconbuddy/' })).toBe(
      false,
    );
  });

  it('reports only the installed version', () => {
    reportInstalledVersion(document, '1.10.0');
    expect(document.documentElement.getAttribute(INSTALLED_VERSION_ATTR)).toBe('1.10.0');
  });
});
