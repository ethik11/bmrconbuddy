import { afterEach, describe, expect, it } from 'vitest';
import { blankPlayer } from '../../src/data/live';
import type { UiActions } from '../../src/ui/actions';
import { scoreboardTemplate } from '../../src/ui/components/ScoreboardView';
import { kitKind, kitName, type UiPlayer } from '../../src/ui/model';
import { mountDashboard } from '../../src/ui/mount';
import { scoreboardTeams } from '../../src/ui/player-list';
import { UiStore } from '../../src/ui/store';

function p(bmId: string, name: string, over: Partial<UiPlayer> = {}): UiPlayer {
  return { ...blankPlayer(bmId, name), team: 1, squad: 1, role: 'USA_Rifleman_01', ...over };
}

describe('kitKind / kitName', () => {
  it.each([
    ['USA_SL_01', 'lead'],
    ['RGF_SLCrewman_01', 'lead'],
    ['USA_SLPilot', 'lead'],
    ['BAF_FTL_02', 'lead'],
    ['USA_Medic_01', 'medic'],
    ['USA_LAT_01', 'at'],
    ['RGF_HAT_02', 'at'],
    ['USA_Crewman_01', 'crew'],
    ['USA_Pilot_01', 'pilot'],
    ['USA_CombatEngineer_01', 'engineer'],
    ['USA_AR_01', 'mg'],
    ['RGF_MG_01', 'mg'],
    ['USA_GL_01', 'grenadier'],
    ['USA_Marksman_01', 'marksman'],
    ['USA_Rifleman_01', 'rifle'],
    ['Something_Odd', 'rifle'],
  ])('%s is %s', (role, kind) => {
    expect(kitKind(role)).toBe(kind);
  });

  it('the squad leader counts as lead whatever kit they picked', () => {
    expect(kitKind('USA_Medic_01', true)).toBe('lead');
    expect(kitKind(null)).toBe('rifle');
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

describe('scoreboardTemplate', () => {
  it('uses saved widths as proportions with a minimum per pane', () => {
    expect(scoreboardTemplate([400, 600, 300])).toBe(
      'minmax(260px, 400fr) 7px minmax(260px, 600fr) 7px minmax(260px, 300fr)',
    );
    expect(scoreboardTemplate(null)).toContain('minmax(300px, 380px)');
  });
});

describe('Scoreboard view', () => {
  let unmount: (() => void) | null = null;
  afterEach(() => {
    unmount?.();
    unmount = null;
    document.body.innerHTML = '';
  });

  const saved: (number[] | null)[] = [];
  const actions: UiActions = {
    copy: () => undefined,
    profileUrl: (bmId) => '/rcon/players/' + bmId,
    cblUrl: (id) => 'cbl:' + id,
    steamUrl: (id) => 'steam:' + id,
    banSearchUrl: (id) => 'bansearch:' + id,
    watchManualArchive: () => undefined,
    setView: () => undefined,
    saveScoreboardColumns: (cols) => saved.push(cols),
    openActions: () => undefined,
  };

  function mount(store: UiStore): ShadowRoot {
    const host = document.createElement('div');
    document.body.appendChild(host);
    unmount = mountDashboard(host, store, actions);
    return host.shadowRoot!;
  }

  it('shows both teams, squads, role and vehicle, and the flagged count', () => {
    const store = new UiStore({ view: 'scoreboard', map: 'Narva RAAS v1', queue: 3 });
    store.upsertPlayers([
      p('a', 'Alder', { squadLeader: true, role: 'USA_SL_01' }),
      p('b', 'Moss', { vehicle: 'USA_M1A2 (Gunner)', vacBans: 2 }),
      p('c', 'Other', { team: 2, role: 'RGF_Medic_01' }),
    ]);
    const root = mount(store);

    expect(root.querySelector('.match')!.textContent).toContain('Narva RAAS v1');
    expect(root.querySelector('.match')!.textContent).toContain('queue 3');
    const team1 = root.querySelector('.sb-team--1')!;
    expect(team1.querySelector('.sb-faction')!.textContent).toBe('USA');
    expect(team1.querySelector('.sb-flagged')!.textContent).toContain('1 flagged');
    expect(team1.querySelector('.sb-squad')!.textContent).toContain('Squad 1');
    const rows = [...team1.querySelectorAll('.sb-row')];
    expect(rows.map((r) => r.querySelector('.sb-name')!.textContent)).toEqual(['Alder', 'Moss']);
    expect(rows[0].querySelector('.sb-kit--lead')).not.toBeNull();
    expect(rows[0].querySelector('.sb-role')!.textContent).toBe('Squad Leader');
    expect(rows[1].querySelector('.sb-role')!.textContent).toBe('M1A2 · Gunner');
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

  it('double-clicking a divider resets the saved widths', () => {
    const store = new UiStore({ view: 'scoreboard', scoreboardColumns: [500, 700, 300] });
    const root = mount(store);
    const body = root.querySelector('.sb-body') as HTMLElement;
    expect(body.style.gridTemplateColumns).toContain('500fr');
    root.querySelector('.sb-split')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(saved).toContainEqual(null);
  });
});
