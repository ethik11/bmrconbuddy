import { afterEach, describe, expect, it } from 'vitest';
import { blankPlayer } from '../../src/data/live';
import type { AdminRequest, AdminResult } from '../../src/admin/requests';
import type { UiActions } from '../../src/ui/actions';
import { scoreboardTemplate } from '../../src/ui/components/ScoreboardView';
import {
  kitKind,
  kitName,
  teamkillBlinkDelayMs,
  vehicleKind,
  type UiFeedEvent,
  type UiPlayer,
} from '../../src/ui/model';
import { KIT_ICONS } from '../../src/ui/kit-icons';
import { VEHICLE_ICONS } from '../../src/ui/vehicle-icons';
import { mountDashboard } from '../../src/ui/mount';
import { filterPlayers, scoreboardTeams } from '../../src/ui/player-list';
import { UiStore } from '../../src/ui/store';

function p(bmId: string, name: string, over: Partial<UiPlayer> = {}): UiPlayer {
  return { ...blankPlayer(bmId, name), team: 1, squad: 1, role: 'USA_Rifleman_01', ...over };
}

describe('kitKind / kitName', () => {
  it.each([
    ['USA_SL_01', 'lead'],
    ['RGF_SLCrewman_01', 'leadcrew'],
    ['USA_SLPilot', 'leadpilot'],
    ['BAF_FTL_02', 'lead'],
    ['USA_Medic_01', 'medic'],
    ['USA_Crewman_01', 'crew'],
    ['USA_Pilot_01', 'pilot'],
    ['USA_Rifleman_01', 'rifle'],
    ['INS_Raider_01', 'raider'],
    ['INS_Ambusher_01', 'ambusher'],
    ['USA_AR_01', 'ar'],
    ['USA_AutomaticRifleman_01', 'ar'],
    ['USA_GL_01', 'grenadier'],
    ['USA_LAT_01', 'lat'],
    ['RGF_HAT_02', 'hat'],
    ['USA_Marksman_01', 'marksman'],
    ['USA_DMR_01', 'marksman'],
    ['IMF_Scout_01', 'scout'],
    ['INS_Infiltrator_01', 'infiltrator'],
    ['USA_Sniper_01', 'sniper'],
    ['RGF_MG_01', 'mg'],
    ['USA_MachineGunner_01', 'mg'],
    ['USA_CombatEngineer_01', 'engineer'],
    ['INS_Sapper_01', 'sapper'],
    ['INS_Saboteur_01', 'saboteur'],
    ['USA_Recruit', 'recruit'],
    ['USA_Unarmed', 'unarmed'],
    ['Something_Odd', 'rifle'],
  ])('%s is %s', (role, kind) => {
    expect(kitKind(role)).toBe(kind);
  });

  it('the squad leader counts as lead whatever kit they picked, crew and pilot leads aside', () => {
    expect(kitKind('USA_Medic_01', true)).toBe('lead');
    expect(kitKind('USA_SLCrewman_01', true)).toBe('leadcrew');
    expect(kitKind(null)).toBe('rifle');
  });

  it('every kit has an icon', () => {
    for (const [kind, url] of Object.entries(KIT_ICONS)) {
      expect(url, kind).toMatch(/^data:image\/png;base64,/);
    }
    expect(Object.keys(KIT_ICONS)).toHaveLength(23);
  });

  it('kitName drops the faction and variant number', () => {
    expect(kitName('USA_Rifleman_01')).toBe('Rifleman');
    expect(kitName('PLA_SL_06')).toBe('Squad Leader');
    expect(kitName(null)).toBeNull();
  });
});

describe('scoreboardTeams', () => {
  const roster = [
    p('a', 'Zed', { squad: 2 }),
    p('b', 'Alder', { squad: 2, squadLeader: true, vehicle: 'USA_M1A2 (Commander)' }),
    p('c', 'Moss', { squad: 2, vehicle: 'USA_M1A2 (Gunner)' }),
    p('d', 'Basalt', { squad: 1 }),
    p('e', 'Loner', { squad: null }),
    p('f', 'Flagged', { squad: 1, vacBans: 1 }),
    p('g', 'Other side', { team: 2, squad: 1, role: 'RGF_Medic_01' }),
    p('h', 'Gone', { leftAt: '2026-12-13T20:00:00Z', team: null }),
  ];

  it('groups each team by squad, no squad last, leader first', () => {
    const [t1, t2] = scoreboardTeams(roster);
    expect(t1.team).toBe(1);
    expect(t1.faction).toBe('USA');
    expect(t1.count).toBe(6);
    expect(t1.squadCount).toBe(2);
    expect(t1.squads.map((s) => s.squad)).toEqual([1, 2, 0]);
    expect(t1.squads[1].players.map((x) => x.name)).toEqual(['Alder', 'Moss', 'Zed']);
    expect(t1.squads[1].vehicle).toBe('M1A2');
    expect(t1.squads[2].vehicle).toBeNull();
    expect(t1.flagged.map((x) => x.name)).toEqual(['Flagged']);
    expect(t2.faction).toBe('RGF');
    expect(t2.count).toBe(1);
  });

  it('leaves out players who left', () => {
    const names = scoreboardTeams(roster).flatMap((t) =>
      t.squads.flatMap((s) => s.players.map((x) => x.name)),
    );
    expect(names).not.toContain('Gone');
  });

  it('search narrows rows and drops empty squads but keeps team totals', () => {
    const [t1] = scoreboardTeams(roster, 'moss');
    expect(t1.count).toBe(6);
    expect(t1.squads.map((s) => s.squad)).toEqual([2]);
    expect(t1.squads[0].players.map((x) => x.name)).toEqual(['Moss']);
  });
});

describe('search by team, squad and squad name', () => {
  const players = [
    p('a', 'Alder', { team: 1, squad: 3 }),
    p('b', 'Birch', { team: 2, squad: 3, role: 'RGF_Rifleman_01' }),
    p('c', 'Cobalt', { team: 2, squad: 7, role: 'RGF_Medic_01' }),
    p('d', 'Dune', { team: null, squad: null, leftAt: '2026-12-13T20:00:00Z' }),
  ];
  const names = { '2:3': { name: 'ARMOR', at: '2026-12-13T19:00:00Z' } };
  const found = (q: string) =>
    filterPlayers(players, 'all', q, undefined, names)
      .map((x) => x.name)
      .sort();

  it('finds players by team, squad number, squad name and faction', () => {
    expect(found('team 2')).toEqual(['Birch', 'Cobalt']);
    expect(found('squad 3')).toEqual(['Alder', 'Birch']);
    expect(found('armor')).toEqual(['Birch']);
    expect(found('rgf')).toEqual(['Birch', 'Cobalt']);
    // Players who left have no team or squad to match.
    expect(found('dune')).toEqual(['Dune']);
  });

  it('works in the Scoreboard search too', () => {
    const [t1, t2] = scoreboardTeams(players, 'armor', names);
    expect(t1.squads).toHaveLength(0);
    expect(t2.squads.map((s) => s.players.map((x) => x.name))).toEqual([['Birch']]);
  });
});

describe('scoreboardTemplate', () => {
  it('teams split evenly; the saved width only sizes the feed', () => {
    expect(scoreboardTemplate(450)).toBe(
      'minmax(260px, 1fr) minmax(260px, 1fr) 7px minmax(260px, 450px)',
    );
    expect(scoreboardTemplate(null)).toBe(
      // 470px wide, shrinking to 280px only once the teams would drop under 340px each.
      'minmax(260px, 1fr) minmax(260px, 1fr) 7px minmax(clamp(280px, 100% - 687px, 470px), min(615px, 38%, max(280px, 100% - 687px)))',
    );
  });
});

describe('Scoreboard view', () => {
  let unmount: (() => void) | null = null;
  afterEach(() => {
    unmount?.();
    unmount = null;
    document.body.innerHTML = '';
  });

  const saved: (number | null)[] = [];
  const actions: UiActions = {
    copy: () => undefined,
    profileUrl: (bmId) => '/rcon/players/' + bmId,
    cblUrl: (id) => 'cbl:' + id,
    steamUrl: (id) => 'steam:' + id,
    banSearchUrl: (id) => 'bansearch:' + id,
    watchManualArchive: () => undefined,
    setView: () => undefined,
    saveScoreboardFeedWidth: (px) => saved.push(px),
    saveApiToken: () => Promise.resolve({ ok: true, message: '' }),
    banLists: () => Promise.resolve([]),
    runAdminAction: () => Promise.resolve({ ok: true, message: '' }),
  };

  function mount(store: UiStore): ShadowRoot {
    const host = document.createElement('div');
    document.body.appendChild(host);
    unmount = mountDashboard(host, store, actions);
    return host.shadowRoot!;
  }

  it('the settings menu turns off flashing and picks a colour-blind mode', async () => {
    const store = new UiStore({ view: 'scoreboard' });
    store.upsertPlayers([p('a', 'Alder', { joinedAt: new Date().toISOString() })]);
    const root = mount(store);
    const app = root.querySelector('.app')!;
    const wrap = root.querySelector('.app-wrap')!;
    expect(app.classList.contains('app--calm')).toBe(false);
    root.querySelector<HTMLButtonElement>('.settings-btn')!.click();
    await new Promise((r) => setTimeout(r, 0));
    root.querySelector<HTMLInputElement>('.settings-menu input[type=checkbox]')!.click();
    const pick = root.querySelector<HTMLSelectElement>('.settings-menu .cb-pick select')!;
    expect([...pick.options].map((o) => o.value)).toEqual([
      'off',
      'protanopia',
      'deuteranopia',
      'tritanopia',
    ]);
    pick.value = 'tritanopia';
    pick.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 0));
    expect(store.get().prefs.noFlash).toBe(true);
    expect(store.get().prefs.colorBlind).toBe('tritanopia');
    expect(app.classList.contains('app--calm')).toBe(true);
    // The palette sits on the outer wrapper, so the toast is recoloured too.
    expect(wrap.classList.contains('cb--tritanopia')).toBe(true);
  });

  it("the flagged pill shows only that team's flagged players; click again for everyone", async () => {
    const store = new UiStore({ view: 'scoreboard' });
    store.upsertPlayers([
      p('a', 'Alder'),
      p('b', 'Moss', { vacBans: 2 }),
      p('c', 'Other', { team: 2 }),
    ]);
    const root = mount(store);
    const names = (team: number): (string | null)[] =>
      [...root.querySelectorAll('.sb-team--' + team + ' .sb-name')].map((n) => n.textContent);
    const pill = root.querySelector<HTMLButtonElement>('.sb-team--1 button.sb-flagged')!;
    const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 20));

    pill.click();
    await tick();
    expect(pill.getAttribute('aria-pressed')).toBe('true');
    expect(names(1)).toEqual(['Moss']);
    // The other team is untouched.
    expect(names(2)).toEqual(['Other']);

    pill.click();
    await tick();
    expect(names(1)).toEqual(['Alder', 'Moss']);
  });

  it('shows both teams, squads, role and vehicle, and the flagged count', () => {
    const store = new UiStore({ view: 'scoreboard', map: 'Narva RAAS v1', queue: 3 });
    store.upsertPlayers([
      p('a', 'Alder', { squadLeader: true, role: 'USA_SL_01' }),
      p('b', 'Moss', { vehicle: 'USA_M1A2 (Gunner)', vacBans: 2 }),
      p('c', 'Other', { team: 2, role: 'RGF_Medic_01' }),
    ]);
    const root = mount(store);

    expect(root.querySelector('.match')!.textContent).toContain('Narva RAAS v1');
    expect(root.querySelector('.match')!.textContent).toContain('3 in queue');
    const team1 = root.querySelector('.sb-team--1')!;
    expect(team1.querySelector('.sb-faction')!.textContent).toBe('USA');
    expect(team1.querySelector('.sb-flagged')!.textContent).toContain('Attention 1');
    expect(team1.querySelector('.sb-squad')!.textContent).toContain('Squad 1');
    const rows = [...team1.querySelectorAll('.sb-row')];
    expect(rows.map((r) => r.querySelector('.sb-name')!.textContent)).toEqual(['Alder', 'Moss']);
    const icon = rows[0].querySelector('.sb-kit--lead') as HTMLElement;
    expect(icon.style.getPropertyValue('--kit-icon')).toContain(KIT_ICONS.lead);
    expect(icon.getAttribute('aria-label')).toBe('Squad Leader');
    expect(rows[0].querySelector('.sb-role')!.textContent).toBe('Squad Leader');
    // Kit first, then vehicle and seat; the vehicle icon sits by the name only when in one.
    expect(rows[1].querySelector('.sb-role')!.textContent).toBe('Rifleman · M1A2 · Gunner');
    expect(rows[1].querySelector('.sb-name .sb-in-vehicle')).not.toBeNull();
    expect(rows[0].querySelector('.sb-name .sb-in-vehicle')).toBeNull();
    expect(rows[1].classList.contains('sb-row--high')).toBe(true);
    expect(rows[1].querySelector('.sb-flags')!.textContent).toContain('VAC×2');
    expect(root.querySelector('.sb-team--2 .sb-kit--medic')).not.toBeNull();
  });

  it('opens details on click, and the top-bar search filters rows', async () => {
    const store = new UiStore({ view: 'scoreboard' });
    store.upsertPlayers([
      p('a', 'Alder', { vacBans: 1, flags: [{ name: 'Regular Player', color: '#22c55e' }] }),
      p('b', 'Moss'),
    ]);
    const root = mount(store);
    const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

    (root.querySelector('.sb-row') as HTMLElement).click();
    await flush();
    expect(root.querySelector('.sb-detail .p-detail')).not.toBeNull();
    // Flags in the details keep their chips and colours.
    const chips = root.querySelector('.sb-detail .p-chips')!;
    expect(chips.querySelector('.chip--red')!.textContent).toContain('VAC');
    const dot = chips.querySelector('.flag-dot') as HTMLElement;
    expect(dot.style.background).toBe('rgb(34, 197, 94)');

    const search = root.querySelector('.header-search') as HTMLInputElement;
    search.value = 'moss';
    search.dispatchEvent(new Event('input'));
    await flush();
    expect([...root.querySelectorAll('.sb-row .sb-name')].map((n) => n.textContent)).toEqual([
      'Moss',
    ]);
  });

  it('flags, names and kit lines that do not fit slide along their cell', async () => {
    // jsdom has no layout: pretend the chips are 300px wide in a 100px cell.
    const sw = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth');
    const cw = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth');
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
      configurable: true,
      get(this: HTMLElement) {
        return this.classList.contains('sl-track') ? 300 : 0;
      },
    });
    Object.defineProperty(Element.prototype, 'clientWidth', {
      configurable: true,
      get(this: Element) {
        return this.classList.contains('sl') ? 100 : 0;
      },
    });
    try {
      const store = new UiStore({ view: 'scoreboard' });
      store.upsertPlayers([p('a', 'Alder', { vacBans: 1, gameBans: 2, hasNote: true })]);
      const root = mount(store);
      await new Promise((r) => setTimeout(r, 0));
      const flags = root.querySelector('.sb-flags') as HTMLElement;
      expect(flags.classList.contains('sl--scroll')).toBe(true);
      expect(flags.style.getPropertyValue('--sl-shift')).toBe('-200px');
      // The same one-line scroller carries the name and the kit line: nothing wraps or cuts off.
      for (const sel of ['.sb-name-text', '.sb-role']) {
        expect(root.querySelector(sel)!.classList.contains('sl--scroll')).toBe(true);
      }
      // The feed is left alone: its lines wrap as before.
      expect(root.querySelector('.sb-feed .sl')).toBeNull();
    } finally {
      if (sw) Object.defineProperty(HTMLElement.prototype, 'scrollWidth', sw);
      if (cw) Object.defineProperty(Element.prototype, 'clientWidth', cw);
    }
  });

  it('double-clicking the divider resets the feed width', () => {
    const store = new UiStore({ view: 'scoreboard', scoreboardFeedWidth: 500 });
    const root = mount(store);
    const body = root.querySelector('.sb-body') as HTMLElement;
    expect(body.style.gridTemplateColumns).toContain('500px');
    // Only one divider: between the teams and the feed.
    expect(root.querySelectorAll('.sb-split')).toHaveLength(1);
    root.querySelector('.sb-split')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(saved).toContainEqual(null);
  });

  it('the divider works from the keyboard: arrows resize the feed, Enter resets', () => {
    const store = new UiStore({ view: 'scoreboard' });
    const root = mount(store);
    const split = root.querySelector('.sb-split') as HTMLElement;
    expect(split.tabIndex).toBe(0);
    const rect = (width: number) => () => ({ width }) as DOMRect;
    // On screen everything is 6% larger than the dashboard's own pixels.
    (root.querySelector('.sb-body') as HTMLElement).getBoundingClientRect = rect(1600 * 1.06);
    (root.querySelector('.sb-feed') as HTMLElement).getBoundingClientRect = rect(500 * 1.06);
    const press = (key: string) =>
      split.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

    press('ArrowLeft');
    expect(saved.at(-1)).toBe(524);
    press('ArrowRight');
    expect(saved.at(-1)).toBe(476);
    press('Enter');
    expect(saved.at(-1)).toBe(null);
  });
});

describe('team-kill blink', () => {
  let unmount: (() => void) | null = null;
  afterEach(() => {
    unmount?.();
    unmount = null;
    document.body.innerHTML = '';
  });

  const tk = (id: string, killer: string, at: string): UiFeedEvent => ({
    id,
    at,
    category: 'teamkill',
    text: 'team killed',
    player: { bmId: killer, name: killer },
    target: { bmId: 'v', name: 'Victim' },
    channel: null,
    joined: null,
  });

  it('times the blink from the kill, for 15 seconds', () => {
    const now = Date.parse('2026-12-13T20:00:15Z');
    expect(teamkillBlinkDelayMs('2026-12-13T20:00:01Z', now)).toBe(-14_000);
    expect(teamkillBlinkDelayMs('2026-12-13T20:00:17Z', now)).toBe(-0);
    expect(teamkillBlinkDelayMs('2026-12-13T20:00:00Z', now)).toBeNull();
    expect(teamkillBlinkDelayMs(null, now)).toBeNull();
  });

  it('the store keeps each killer’s latest team kill, and only changes on a team kill', () => {
    const store = new UiStore();
    const before = store.get().teamkills;
    store.addFeed([
      {
        id: 'c',
        at: '2026-12-13T20:00:00Z',
        category: 'chat',
        text: 'hi',
        player: { bmId: 'a', name: 'a' },
        target: null,
        channel: 'all',
        joined: null,
      },
    ]);
    expect(store.get().teamkills).toBe(before);
    store.addFeed([tk('1', 'a', '2026-12-13T20:00:05Z'), tk('2', 'a', '2026-12-13T20:00:01Z')]);
    expect(store.get().teamkills).toEqual({ a: '2026-12-13T20:00:05Z' });
  });

  it.each(['scoreboard', 'new'] as const)(
    'the killer’s row blinks in the %s view',
    async (view) => {
      const store = new UiStore({ view });
      store.upsertPlayers([p('a', 'Killer'), p('b', 'Bystander')]);
      const host = document.createElement('div');
      document.body.appendChild(host);
      unmount = mountDashboard(host, store, {
        copy: () => undefined,
        profileUrl: (bmId) => '/rcon/players/' + bmId,
        cblUrl: (id) => 'cbl:' + id,
        steamUrl: (id) => 'steam:' + id,
        banSearchUrl: (id) => 'bansearch:' + id,
        watchManualArchive: () => undefined,
        setView: () => undefined,
        saveScoreboardFeedWidth: () => undefined,
        saveApiToken: () => Promise.resolve({ ok: true, message: '' }),
        banLists: () => Promise.resolve([]),
        runAdminAction: () => Promise.resolve({ ok: true, message: '' }),
      });
      store.addFeed([tk('1', 'a', new Date(Date.now() - 2_000).toISOString())]);
      await new Promise((r) => setTimeout(r, 0));
      const root = host.shadowRoot!;
      const blinking = [...root.querySelectorAll<HTMLElement>('.row--tk-blink')];
      expect(blinking).toHaveLength(1);
      expect(blinking[0].textContent).toContain('Killer');
      expect(parseInt(blinking[0].style.getPropertyValue('--tk-delay'), 10)).toBeLessThan(-1_000);
    },
  );
});

describe('vehicleKind', () => {
  it.each([
    ['M1A2', 'tank'],
    ['T-72B3', 'tank'],
    ['Challenger 2', 'tank'],
    ['M2A3', 'trackedifv'],
    ['BMP-2', 'trackedifv'],
    ['FV432', 'trackedapc'],
    ['MT-LB', 'trackedapc'],
    ['BTR-82A', 'ifv'],
    ['LAV 6', 'ifv'],
    ['BTR-80', 'apc'],
    ['M1126 M2', 'apc'],
    ['Ural ZU-23', 'truckantiair'],
    ['Ural LOG', 'trucklogistics'],
    ['HX60 Transport', 'trucktransport'],
    ['MATV LOG', 'jeeplogistics'],
    ['MATV', 'jeep'],
    ['M1151 M2', 'jeepturret'],
    ['Technical UB-32', 'jeepartillery'],
    ['UAZ Transport', 'jeeptransport'],
    ['UH-60M', 'transporthelo'],
    ['Mi-8', 'transporthelo'],
    ['AH-64', 'attackhelo'],
    ['RHIB', 'boat'],
    ['Dirtbike', 'motorcycle'],
    ['FPV Drone', 'drone'],
    ['Something New', 'jeep'],
  ])('%s is %s', (name, kind) => {
    expect(vehicleKind(name)).toBe(kind);
  });

  it('every vehicle type has an icon', () => {
    expect(Object.keys(VEHICLE_ICONS)).toHaveLength(24);
    expect(vehicleKind(null)).toBeNull();
  });
});

describe('squad names', () => {
  const created = (
    id: string,
    at: string,
    team: 1 | 2,
    squad: number,
    name: string,
  ): UiFeedEvent => ({
    id,
    at,
    category: 'squad',
    text: 'created squad',
    player: { bmId: 'x' + id, name: 'Leader', team },
    target: null,
    channel: null,
    joined: null,
    squad: { id: squad, name },
  });

  it('keeps the newest name per team and squad number', () => {
    const store = new UiStore();
    store.addFeed([
      created('1', '2026-12-13T20:00:00Z', 1, 2, 'INF'),
      created('2', '2026-12-13T20:05:00Z', 1, 2, 'ARMOR'),
      created('3', '2026-12-13T20:01:00Z', 2, 2, 'HELI'),
    ]);
    expect(store.get().squadNames['1:2'].name).toBe('ARMOR');
    expect(store.get().squadNames['2:2'].name).toBe('HELI');
  });

  it('shows on the Scoreboard squad bar', async () => {
    const store = new UiStore({ view: 'scoreboard' });
    store.upsertPlayers([p('a', 'Alder', { squad: 2 })]);
    store.addFeed([created('1', '2026-12-13T20:00:00Z', 1, 2, 'MECH INF')]);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const unmount = mountDashboard(host, store, {
      copy: () => undefined,
      profileUrl: (bmId) => '/rcon/players/' + bmId,
      cblUrl: (id) => 'cbl:' + id,
      steamUrl: (id) => 'steam:' + id,
      banSearchUrl: (id) => 'bansearch:' + id,
      watchManualArchive: () => undefined,
      setView: () => undefined,
      saveScoreboardFeedWidth: () => undefined,
      saveApiToken: () => Promise.resolve({ ok: true, message: '' }),
      banLists: () => Promise.resolve([]),
      runAdminAction: () => Promise.resolve({ ok: true, message: '' }),
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(host.shadowRoot!.querySelector('.sb-squad .sb-sqlabel')!.textContent).toBe('MECH INF');
    expect(scoreboardTeams(store.get().players, '', store.get().squadNames)[0].squads[0].name).toBe(
      'MECH INF',
    );
    unmount();
    host.remove();
  });
});

describe('Mod Tools in the player details', () => {
  let unmount: (() => void) | null = null;
  afterEach(() => {
    unmount?.();
    unmount = null;
  });

  function setup(tokenSet: boolean, answer?: () => Promise<AdminResult>) {
    const sent: AdminRequest[] = [];
    const copied: string[] = [];
    const actions: UiActions = {
      copy: (text) => copied.push(text),
      profileUrl: (bmId) => '/rcon/players/' + bmId,
      cblUrl: (id) => 'cbl:' + id,
      steamUrl: (id) => 'steam:' + id,
      banSearchUrl: (id) => 'bansearch:' + id,
      watchManualArchive: () => undefined,
      setView: () => undefined,
      saveScoreboardFeedWidth: () => undefined,
      saveApiToken: () => Promise.resolve({ ok: true, message: '' }),
      banLists: () =>
        Promise.resolve([
          { id: 'cbl', name: 'Org - CBL', defaultIdentifiers: ['steamID'], defaultAutoAdd: true },
          {
            id: 'non',
            name: 'Org - Non CBL',
            defaultIdentifiers: ['steamID'],
            defaultAutoAdd: true,
          },
          { id: 'gc', name: 'Org GC', defaultIdentifiers: null, defaultAutoAdd: null },
        ]),
      runAdminAction: (req) => {
        sent.push(req);
        return answer ? answer() : Promise.resolve({ ok: true, message: 'Done it' });
      },
    };
    const store = new UiStore({ view: 'scoreboard', apiTokenSet: tokenSet });
    store.upsertPlayers([
      p('a', 'Alder', {
        steamId64: '76561198000000001',
        eosId: '0002' + 'a'.repeat(28),
        sessionId: 'sess-a',
      }),
    ]);
    const host = document.createElement('div');
    document.body.appendChild(host);
    unmount = mountDashboard(host, store, actions);
    const root = host.shadowRoot!;
    (root.querySelector('.sb-row') as HTMLElement).click();
    return { root, sent, store, copied };
  }
  const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
  const type = (el: HTMLInputElement, v: string): void => {
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };

  it('a token that failed its check stays flagged in Settings', async () => {
    const { root, store } = setup(true);
    store.set({ apiTokenProblem: 'You are not allowed to do that.' });
    root.querySelector<HTMLButtonElement>('.settings-btn')!.click();
    await tick();
    const state = root.querySelector('.token-box .status')!;
    expect(state.classList.contains('status--err')).toBe(true);
    expect(state.textContent).toContain("This token doesn't work: You are not allowed to do that.");
    store.set({ apiTokenProblem: null });
    await tick();
    expect(root.querySelector('.token-box .status')!.textContent).toContain('Token saved.');
    expect(root.querySelector('.token-box .token-remove')).not.toBeNull();
  });

  it('team swap sits left of Mod Tools and asks once before it sends', async () => {
    const { root, sent } = setup(true);
    await tick();
    const btns = [...root.querySelectorAll<HTMLButtonElement>('.p-detail .btn')];
    const swap = root.querySelector<HTMLButtonElement>('.p-detail .btn--swap')!;
    expect(btns.indexOf(swap)).toBe(
      btns.indexOf(root.querySelector('.p-detail .btn--action')!) - 1,
    );
    expect(swap.querySelector('.swap-label > :not(.is-hidden)')!.textContent).toBe('Team swap');
    swap.click();
    await tick();
    expect(swap.querySelector('.swap-label > :not(.is-hidden)')!.textContent).toBe('Confirm');
    expect(sent).toEqual([]);
    swap.click();
    await tick();
    expect(sent).toEqual([
      {
        kind: 'teamswap',
        target: expect.objectContaining({ bmId: 'a', sessionId: 'sess-a' }),
      },
    ]);
  });

  it('team swap without a token opens Mod Tools to set one up', async () => {
    const { root, sent } = setup(false);
    await tick();
    root.querySelector<HTMLButtonElement>('.p-detail .btn--swap')!.click();
    await tick();
    expect(root.querySelector('.admin-panel .token-input')).not.toBeNull();
    expect(sent).toEqual([]);
  });

  it('without a token, sets one up right there, permissions pre-ticked', async () => {
    const { root } = setup(false);
    await tick();
    root.querySelector<HTMLButtonElement>('.p-detail .btn--action')!.click();
    await tick();
    expect(root.querySelector('.admin-empty')!.textContent).toContain('Mod Tools');
    expect(root.querySelector('.admin-empty a')!.getAttribute('href')).toBe('/rcon/players/a');
    const link = root.querySelector<HTMLAnchorElement>('.admin-panel a.token-setup')!;
    expect(decodeURIComponent(link.href)).toBe(
      'https://www.battlemetrics.com/developers/token?scopes=ban:create ban-list:read rcon:read rcon:command',
    );
    expect(root.querySelector('.admin-panel .token-input')).not.toBeNull();
  });

  it('warns only after Confirm', async () => {
    const { root, sent } = setup(true);
    await tick();
    root.querySelector<HTMLButtonElement>('.p-detail .btn--action')!.click();
    await tick();
    type(root.querySelector<HTMLInputElement>('.admin-panel input.admin-input')!, 'Follow your SL');
    await tick();
    root.querySelector<HTMLButtonElement>('.admin-go .btn--action')!.click();
    await tick();
    expect(sent).toHaveLength(0);
    root.querySelector<HTMLButtonElement>('.admin-confirm')!.click();
    await tick();
    await tick();
    expect(sent).toEqual([
      {
        kind: 'warn',
        target: {
          bmId: 'a',
          name: 'Alder',
          steamId64: '76561198000000001',
          eosId: '0002' + 'a'.repeat(28),
          sessionId: 'sess-a',
        },
        message: 'Follow your SL',
      },
    ]);
    expect(root.querySelector('.admin-panel .status--ok')!.textContent).toBe('Done it');
  });

  it("never holds the panel while Battlemetrics answers, and can't send twice", async () => {
    let answer: (r: AdminResult) => void = () => undefined;
    const { root, sent, store } = setup(
      true,
      () => new Promise<AdminResult>((resolve) => (answer = resolve)),
    );
    await tick();
    root.querySelector<HTMLButtonElement>('.p-detail .btn--action')!.click();
    await tick();
    type(root.querySelector<HTMLInputElement>('.admin-panel input.admin-input')!, 'Follow your SL');
    await tick();
    root.querySelector<HTMLButtonElement>('.admin-go .btn--action')!.click();
    await tick();
    root.querySelector<HTMLButtonElement>('.admin-confirm')!.click();
    await tick();
    // Freed at once: Confirm put away, a note that it's on its way, no second send.
    expect(root.querySelector('.admin-confirm')!.classList.contains('is-hidden')).toBe(true);
    expect(root.querySelector<HTMLButtonElement>('.admin-confirm')!.disabled).toBe(true);
    expect(root.querySelector('.admin-panel .status')!.textContent).toContain('Sending…');
    expect(root.querySelector<HTMLButtonElement>('.admin-go .btn--action')!.disabled).toBe(true);
    // Other tools stay usable meanwhile.
    root.querySelectorAll<HTMLButtonElement>('.admin-kinds button')[1].click();
    await tick();
    expect(root.querySelector('.admin-rule')).not.toBeNull();
    root.querySelectorAll<HTMLButtonElement>('.admin-kinds button')[0].click();
    await tick();
    // Still blocked after closing and reopening, while the app says it's on its way.
    store.set({ adminSending: ['a:warn'] });
    answer({ ok: true, message: 'Warned Alder' });
    await tick();
    await tick();
    expect(root.querySelector<HTMLButtonElement>('.admin-go .btn--action')!.disabled).toBe(true);
    store.set({ adminSending: [] });
    await tick();
    expect(root.querySelector('.admin-panel .status--ok')!.textContent).toBe('Warned Alder');
    expect(sent).toHaveLength(1);
  });

  it('an answer that lands after the player moved still shows, and clears the form', async () => {
    let answer: (r: AdminResult) => void = () => undefined;
    const { root, store } = setup(
      true,
      () => new Promise<AdminResult>((resolve) => (answer = resolve)),
    );
    await tick();
    root.querySelector<HTMLButtonElement>('.p-detail .btn--action')!.click();
    await tick();
    type(root.querySelector<HTMLInputElement>('.admin-panel input.admin-input')!, 'Follow your SL');
    await tick();
    root.querySelector<HTMLButtonElement>('.admin-go .btn--action')!.click();
    await tick();
    root.querySelector<HTMLButtonElement>('.admin-confirm')!.click();
    await tick();
    const before = root.querySelector('.admin-panel');
    // They change team and squad meanwhile: their row (and the panel) is drawn anew.
    store.upsertPlayers([{ ...store.get().players[0], team: 2, squad: 5 }]);
    await tick();
    expect(root.querySelector('.admin-panel')).not.toBe(before);
    answer({ ok: true, message: 'Warned Alder' });
    for (let i = 0; i < 4; i++) await tick();
    expect(root.querySelector('.admin-panel .status--ok')!.textContent).toBe('Warned Alder');
    expect(root.querySelector<HTMLInputElement>('.admin-panel input.admin-input')!.value).toBe('');
  });

  it('kicks with a rule from the same list as bans', async () => {
    const { root, sent } = setup(true);
    await tick();
    root.querySelector<HTMLButtonElement>('.p-detail .btn--action')!.click();
    await tick();
    root.querySelectorAll<HTMLButtonElement>('.admin-kinds button')[1].click();
    await tick();
    expect(root.querySelector<HTMLButtonElement>('.admin-go .btn--action')!.disabled).toBe(true);
    const rulePick = root.querySelector<HTMLSelectElement>('.admin-rule')!;
    expect(root.querySelector('.admin-panel .admin-field .admin-label')!.textContent).toBe(
      'Kick reason',
    );
    rulePick.value = 'Rule 1: Offensive Language / Hate Speech';
    rulePick.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    // Just the picker: no reason line under it.
    expect(root.querySelector('.admin-preview')).toBeNull();
    root.querySelector<HTMLButtonElement>('.admin-go .btn--action')!.click();
    await tick();
    root.querySelector<HTMLButtonElement>('.admin-confirm')!.click();
    await tick();
    await tick();
    expect(sent[0]).toMatchObject({
      kind: 'kick',
      reason: 'Rule 1: Offensive Language / Hate Speech',
    });
  });

  it('bans in the ban format and leaves the Discord post ready to copy', async () => {
    const { root, sent, copied } = setup(true);
    await tick();
    const toggle = root.querySelector<HTMLButtonElement>('.p-detail .btn--action')!;
    expect(toggle.textContent).toContain('Mod Tools');
    toggle.click();
    await tick();
    root.querySelectorAll<HTMLButtonElement>('.admin-kinds button')[2].click();
    // Ban lists load in an effect (after paint): wait for them to arrive.
    for (let i = 0; i < 50 && !root.querySelector('.admin-panel option[value="non"]'); i++) {
      await new Promise((r) => setTimeout(r, 20));
    }
    const listPick = root.querySelector<HTMLSelectElement>('.admin-list')!;
    // The old GC list is left out, and a non-CBL list comes first.
    expect([...listPick.options].map((o) => o.value)).toEqual(['cbl', 'non']);
    expect(listPick.value).toBe('non');
    expect(root.textContent).not.toContain('Kick now');
    const checks = [...root.querySelectorAll<HTMLInputElement>('.admin-checks input')];
    // The list bans by SteamID only and auto-adds new IDs.
    expect(checks.map((c) => c.checked)).toEqual([true, false, true, true]);

    const rulePick = root.querySelector<HTMLSelectElement>('.admin-rule')!;
    rulePick.value = 'Rule 1: Offensive Language / Hate Speech';
    rulePick.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    expect(root.querySelector('.admin-preview')!.textContent).toContain(
      'Rule 1: Offensive Language / Hate Speech | Expires: Perm | Appeal at discord.gg/northernlightsgaming',
    );

    // A CBL ban can't go without evidence.
    listPick.value = 'cbl';
    listPick.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    expect(root.querySelector('.admin-cbl')).not.toBeNull();
    // Blocked without evidence, without saying so.
    expect(root.querySelector<HTMLButtonElement>('.admin-go .btn--action')!.disabled).toBe(true);
    expect(root.querySelector('.admin-panel')!.textContent).not.toContain('evidence required');
    expect(root.querySelector('.admin-panel')!.textContent).not.toContain('CBL bans need evidence');
    // The note is the Copy Player Info block, Crime and Time filled from the picks.
    const note = root.querySelector<HTMLTextAreaElement>('.admin-note')!;
    expect(note.value).toBe(
      [
        'Name: Alder',
        'Steam64: 76561198000000001',
        'EOS: 0002' + 'a'.repeat(28),
        'Crime: Rule 1: Offensive Language / Hate Speech',
        'Time: Perm',
        'Evidence/Note: ',
      ].join('\n'),
    );
    note.value += 'clip in evidence';
    note.dispatchEvent(new Event('input', { bubbles: true }));
    await tick();

    // A custom length goes into the reason and the note's Time line.
    const length = root.querySelector<HTMLSelectElement>('.admin-length')!;
    length.value = 'custom';
    length.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    expect(root.querySelector<HTMLButtonElement>('.admin-go .btn--action')!.disabled).toBe(true);
    type(root.querySelector<HTMLInputElement>('.admin-custom-n')!, '5');
    await tick();
    await tick();
    expect(root.querySelector('.admin-preview')!.textContent).toContain('Expires: 5 days');
    expect(root.querySelector<HTMLTextAreaElement>('.admin-note')!.value).toContain(
      'Time: 5 days\nEvidence/Note: clip in evidence',
    );
    root.querySelector<HTMLButtonElement>('.admin-copy')!.click();
    expect(copied[0]).toContain('Crime: Rule 1: Offensive Language / Hate Speech\nTime: 5 days');
    copied.length = 0;

    root.querySelector<HTMLButtonElement>('.admin-go .btn--action')!.click();
    await tick();
    root.querySelector<HTMLButtonElement>('.admin-confirm')!.click();
    await tick();
    await tick();
    expect(sent[0]).toMatchObject({
      kind: 'ban',
      crime: 'Rule 1: Offensive Language / Hate Speech',
      banListId: 'cbl',
      cbl: true,
      identifiers: ['steamID'],
      durationMs: 5 * 86_400_000,
      orgWide: true,
      autoAddEnabled: true,
    });
    // The Discord post is one click away in the status line, not dropped into the panel.
    const postBtn = root.querySelector<HTMLButtonElement>('.admin-panel .status .admin-post')!;
    const post = postBtn.title;
    expect(post).toBe(
      [
        'Name: Alder',
        'Steam64: 76561198000000001',
        'EOS: 0002' + 'a'.repeat(28),
        'Crime: Rule 1: Offensive Language / Hate Speech',
        'Time: 5 days',
        'Evidence/Note: clip in evidence',
      ].join('\n'),
    );
    expect((sent[0] as { note: string }).note).toBe(post);
    postBtn.click();
    expect(copied).toEqual([post]);
  });
});
