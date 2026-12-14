import { describe, it, expect, afterEach } from 'vitest';
import { ADMIN_TAG_NAME_CLASS, ADMIN_TAG_NAME_MARK_ATTR } from '../../src/constants';
import {
  AdminTagNameStyler,
  isAdminBadgeTitle,
  badgeTitlesIncludeAdminTag,
  scopeHasAdminTag,
} from '../../src/players/admin-tag';

describe('isAdminBadgeTitle', () => {
  it('is true for admin flags', () => {
    expect(isAdminBadgeTitle('NL Squad Admin')).toBe(true);
    expect(isAdminBadgeTitle('ADMIN')).toBe(true);
    expect(isAdminBadgeTitle('admin')).toBe(true);
  });

  it('is false for "Regular Player" even when it contains "admin" elsewhere', () => {
    expect(isAdminBadgeTitle('Regular Player')).toBe(false);
    expect(isAdminBadgeTitle('Admin - Regular Player')).toBe(false);
  });

  it('is false for non-admin / empty titles', () => {
    expect(isAdminBadgeTitle('Moderator')).toBe(false);
    expect(isAdminBadgeTitle('')).toBe(false);
    expect(isAdminBadgeTitle(null)).toBe(false);
  });
});

describe('badgeTitlesIncludeAdminTag', () => {
  it('detects any admin title in the list', () => {
    expect(badgeTitlesIncludeAdminTag(['Sus', 'NL Squad Admin'])).toBe(true);
    expect(badgeTitlesIncludeAdminTag(['Sus', 'VIP'])).toBe(false);
    expect(badgeTitlesIncludeAdminTag([])).toBe(false);
  });
});

describe('scopeHasAdminTag (jsdom)', () => {
  it('finds an admin flag via span[title]', () => {
    document.body.innerHTML = '<div id="s"><span title="NL Squad Admin"></span></div>';
    expect(scopeHasAdminTag(document.getElementById('s'))).toBe(true);
  });

  it('finds an admin flag via a div.name badge', () => {
    document.body.innerHTML =
      '<div id="s"><div class="name"><svg title="Squad Admin"></svg></div></div>';
    expect(scopeHasAdminTag(document.getElementById('s'))).toBe(true);
  });

  it('is false when only non-admin flags are present', () => {
    document.body.innerHTML = '<div id="s"><span title="Sus"></span></div>';
    expect(scopeHasAdminTag(document.getElementById('s'))).toBe(false);
  });

  it('ignores past names in the Identifiers table (e.g. "AdminSlayer")', () => {
    document.body.innerHTML =
      '<div id="s"><table><tr><td data-title="Identifier">' +
      '<span title="AdminSlayer">AdminSlayer</span></td></tr></table></div>';
    expect(scopeHasAdminTag(document.getElementById('s'))).toBe(false);
  });
});

describe('AdminTagNameStyler.applyToProfileHeader (jsdom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    window.history.pushState({}, '', '/');
  });

  it('colors a plain-text profile h1 (current Battlemetrics markup) for an admin', () => {
    window.history.pushState({}, '', '/rcon/players/65198');
    document.body.innerHTML =
      '<main><h1 title=" Brot"> Brot</h1><svg title="NL Squad Admin"></svg></main>';
    AdminTagNameStyler.applyToProfileHeader();
    const h1 = document.querySelector('h1')!;
    expect(h1.classList.contains(ADMIN_TAG_NAME_CLASS)).toBe(true);
    expect(h1.getAttribute(ADMIN_TAG_NAME_MARK_ATTR)).toBe('1');
  });

  it('leaves a non-admin plain-text h1 alone', () => {
    window.history.pushState({}, '', '/rcon/players/65198');
    document.body.innerHTML = '<main><h1 title=" Brot"> Brot</h1></main>';
    AdminTagNameStyler.applyToProfileHeader();
    const h1 = document.querySelector('h1')!;
    expect(h1.classList.contains(ADMIN_TAG_NAME_CLASS)).toBe(false);
    expect(h1.style.color).toBe('');
  });

  it('still colors the player link inside a legacy h1', () => {
    window.history.pushState({}, '', '/rcon/players/65198');
    document.body.innerHTML =
      '<main><h1><a href="/rcon/players/65198">Brot</a></h1>' +
      '<span title="NL Squad Admin"></span></main>';
    AdminTagNameStyler.applyToProfileHeader();
    expect(document.querySelector('h1 a')!.classList.contains(ADMIN_TAG_NAME_CLASS)).toBe(true);
    expect(document.querySelector('h1')!.classList.contains(ADMIN_TAG_NAME_CLASS)).toBe(false);
  });
});
