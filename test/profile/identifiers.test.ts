import { describe, it, expect, beforeEach } from 'vitest';
import {
  extractSteamId64FromProfileIdentifiers,
  extractEosIdFromProfile,
  extractProfilePlayerName,
  extractProfileBanCrimeTime,
  extractProfileNoteCrimeTime,
} from '../../src/profile/identifiers';

const STEAM = '76561190000000001';
const EOS = '0123456789abcdef0123456789abcdef';

beforeEach(() => {
  document.body.innerHTML = `
    <table><tbody>
      <tr><td data-title="Type">Steam ID</td>
          <td data-title="Identifier"><span title="${STEAM}">hidden</span></td></tr>
      <tr><td data-title="Type">EOS ID</td>
          <td data-title="Identifier">${EOS}</td></tr>
      <tr><td data-title="Type">Name</td>
          <td data-title="Identifier">CoolPlayer</td></tr>
    </tbody></table>
    <div class="collapse in"><ul><li><a><span>2026 - Teamkilling | Expires: never</span></a></li></ul></div>`;
});

describe('profile identifier scrapers', () => {
  it('extracts the SteamID64 from the identifiers table', () => {
    expect(extractSteamId64FromProfileIdentifiers()).toBe(STEAM);
  });

  it('extracts the EOS id', () => {
    expect(extractEosIdFromProfile()).toBe(EOS);
  });

  it('extracts the player name', () => {
    expect(extractProfilePlayerName()).toBe('CoolPlayer');
  });

  it('parses crime and expiry from the active note', () => {
    expect(extractProfileNoteCrimeTime()).toEqual({ crime: 'Teamkilling', time: 'never' });
  });

  it('returns empty crime/time when no note is present', () => {
    document.body.innerHTML = '';
    expect(extractProfileNoteCrimeTime()).toEqual({ crime: '', time: '' });
  });
});

describe('a player with several names or ids', () => {
  const row = (type: string, id: string, at: string | null): string =>
    `<tr><td data-title="Identifier"><div title="${id}">${id}</div></td>
      <td data-title="Type"><div>${type}</div></td>
      <td data-title="Last Seen">${at ? `<time datetime="${at}">x</time><br><time datetime="${at}">y</time>` : ''}</td></tr>`;
  const show = (rows: string[], title = ''): void => {
    document.body.innerHTML =
      (title ? `<main><h1 title="${title}">${title}<span>CBL 3</span></h1></main>` : '') +
      `<table><tbody>${rows.join('')}</tbody></table>`;
  };
  const OLD = '2026-12-24T10:02:11.000Z';
  const NEW = '2026-12-24T11:17:40.000Z';

  it('copies the newest name whichever way the table is sorted', () => {
    const rows = [
      row('Name', 'new name', NEW),
      row('Steam ID', STEAM, NEW),
      row('Name', 'old name', OLD),
    ];
    show(rows);
    expect(extractProfilePlayerName()).toBe('new name');
    show(rows.slice().reverse());
    expect(extractProfilePlayerName()).toBe('new name');
  });

  it('copies the newest Steam and EOS id too', () => {
    const steam2 = '76561190000000002';
    const eos2 = 'fedcba9876543210fedcba9876543210';
    show([
      row('Steam ID', STEAM, OLD),
      row('EOS ID — Squad', EOS, OLD),
      row('EOS ID — Squad', eos2, NEW),
      row('Steam ID', steam2, NEW),
    ]);
    expect(extractSteamId64FromProfileIdentifiers()).toBe(steam2);
    expect(extractEosIdFromProfile()).toBe(eos2);
  });

  it("goes by the page's title on a tie, or when no times are shown", () => {
    show([row('Name', 'old name', NEW), row('Name', 'new name', NEW)], 'new name');
    expect(extractProfilePlayerName()).toBe('new name');
    show([row('Name', 'old name', null), row('Name', 'new name', null)], 'new name');
    expect(extractProfilePlayerName()).toBe('new name');
  });

  it("falls back to the page's title, without the CBL chip in it", () => {
    show([], 'new name');
    expect(extractProfilePlayerName()).toBe('new name');
  });
});

describe('extractProfileBanCrimeTime', () => {
  it('reads crime and time from the Current & Past bans list', () => {
    document.body.innerHTML = `
      <aside>
        <div>Player Bola Tinubu was kicked (Rule 1: Offensive Language / Hate Speech | Expires: Perm | Appeal at discord.gg/x) by Trigger</div>
      </aside>
      <section>
        <h3>Current &amp; Past bans</h3>
        <ul>
          <li>
            <a>09/04/2026 2:38 AM - Rule 1: Offensive Language / Hate Speech | Expires: Perm | Appeal at discord.gg/northernlightsgaming</a>
          </li>
          <li>
            <a>01/01/2025 1:00 AM - Older ban | Expires: 2025-01-01 | Appeal at nowhere</a>
          </li>
        </ul>
      </section>`;
    expect(extractProfileBanCrimeTime()).toEqual({
      crime: 'Rule 1: Offensive Language / Hate Speech',
      time: 'Perm',
    });
  });

  it('reads the first list line when the heading is a collapse toggle', () => {
    document.body.innerHTML = `
      <div>
        <button type="button">Current &amp; Past bans</button>
        <div class="collapse in">
          <ul>
            <li>
              <a>
                <span>09/04/2026 2:38 AM - Rule 1: Offensive Language / Hate Speech | Expires: Perm | Appeal at discord.gg/northernlightsgaming</span>
              </a>
            </li>
          </ul>
        </div>
      </div>`;
    expect(extractProfileBanCrimeTime()).toEqual({
      crime: 'Rule 1: Offensive Language / Hate Speech',
      time: 'Perm',
    });
  });

  it('reads crime and time from the first (most recent) ban row', () => {
    document.body.innerHTML = `
      <table><tbody>
        <tr>
          <td data-title="Reason">Rule 1: Offensive Language / Hate Speech</td>
          <td data-title="Expires">Perm</td>
        </tr>
        <tr>
          <td data-title="Reason">Older ban</td>
          <td data-title="Expires">2025-01-01</td>
        </tr>
      </tbody></table>`;
    expect(extractProfileBanCrimeTime()).toEqual({
      crime: 'Rule 1: Offensive Language / Hate Speech',
      time: 'Perm',
    });
  });

  it('normalizes Permanent, Never, and empty expiry to Perm', () => {
    document.body.innerHTML = `
      <table><tbody>
        <tr>
          <td data-title="Reason">Teamkilling</td>
          <td data-title="Expires">Permanent</td>
        </tr>
      </tbody></table>`;
    expect(extractProfileBanCrimeTime()).toEqual({ crime: 'Teamkilling', time: 'Perm' });

    document.body.innerHTML = `
      <table><tbody>
        <tr>
          <td data-title="Reason">Teamkilling</td>
          <td data-title="Expiry">Never</td>
        </tr>
      </tbody></table>`;
    expect(extractProfileBanCrimeTime()).toEqual({ crime: 'Teamkilling', time: 'Perm' });

    document.body.innerHTML = `
      <table><tbody>
        <tr>
          <td data-title="Reason">Teamkilling</td>
          <td data-title="Expiration"></td>
        </tr>
      </tbody></table>`;
    expect(extractProfileBanCrimeTime()).toEqual({ crime: 'Teamkilling', time: 'Perm' });
  });

  it('keeps a timed expiry as displayed', () => {
    document.body.innerHTML = `
      <table><tbody>
        <tr>
          <td data-title="Reason">Seeding Rules</td>
          <td data-title="Expires">in 3 days</td>
        </tr>
      </tbody></table>`;
    expect(extractProfileBanCrimeTime()).toEqual({ crime: 'Seeding Rules', time: 'in 3 days' });
  });

  it('prefers a title attribute when the reason cell text is truncated', () => {
    document.body.innerHTML = `
      <table><tbody>
        <tr>
          <td data-title="Reason"><span title="Rule 1: Offensive Language / Hate Speech">Rule 1…</span></td>
          <td data-title="Expires">Perm</td>
        </tr>
      </tbody></table>`;
    expect(extractProfileBanCrimeTime()).toEqual({
      crime: 'Rule 1: Offensive Language / Hate Speech',
      time: 'Perm',
    });
  });

  it('returns empty crime/time when no ban row is present', () => {
    document.body.innerHTML = '';
    expect(extractProfileBanCrimeTime()).toEqual({ crime: '', time: '' });
  });
});
