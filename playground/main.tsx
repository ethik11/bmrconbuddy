import { doneMessage } from '../src/admin/requests';
import { classifyActivityPage } from '../src/data/activity';
import type { BmActivityMessage } from '../src/data/activity';
import type { UiActions } from '../src/ui/actions';
import { stampFeedEvent, type UiPlayer } from '../src/ui/model';
import { mountDashboard } from '../src/ui/mount';
import { UI_ZOOM } from '../src/ui/styles';
import { UiStore } from '../src/ui/store';
import { sampleActivity, samplePlayers, sampleSquadCreations } from './fixtures';

/**
 * Local design playground: renders the replacement dashboard with made-up data and
 * a fake live feed. Nothing here talks to Battlemetrics. Run with `pnpm playground`.
 */

const params = new URLSearchParams(location.search);
const players = samplePlayers();
// ?settled: nobody just joined and no recent team kill, so a recording starts calm.
const settled = params.has('settled');
if (settled) {
  for (const p of players) {
    if (p.joinedAt && Date.now() - Date.parse(p.joinedAt) < 90_000) {
      p.joinedAt = new Date(Date.now() - 5 * 60_000).toISOString();
      p.playTimeSec = 300;
    }
  }
}
const store = new UiStore({
  serverName: 'Sample server',
  serverLabel: 'NL #1',
  serverAccent: '#2dd4bf',
  playerCount: players.length,
  maxPlayers: 98,
  map: 'Narva RAAS v1',
  queue: 3,
  // Open with #scoreboard (or #classic) to start in that view.
  view:
    location.hash === '#scoreboard'
      ? 'scoreboard'
      : location.hash === '#classic'
        ? 'classic'
        : 'new',
  players,
});

// Backfill ~10 minutes of history, then keep it ticking.
const start = Date.now() - (settled ? 12 : 10) * 60_000;
const backlog = [];
backlog.push(...sampleSquadCreations(players, new Date(start)));
for (let t = 0; t < 120; t++) backlog.push(...sampleActivity(players, new Date(start + t * 5_000)));
store.addFeed(classifyActivityPage(backlog).map((e) => stampFeedEvent(e, players)));
setTimeout(() => store.set({ connection: 'live' }), 600);
// ?quiet stops the random feed, so a recording shows only what it triggers.
if (!params.has('quiet')) {
  setInterval(
    () =>
      store.addFeed(
        classifyActivityPage(sampleActivity(players, new Date())).map((e) =>
          stampFeedEvent(e, players),
        ),
      ),
    2_500,
  );
}

// ---- Recording helpers (playground only; all made-up data) -----------------
// From the console or a recording script: pg.join('Newcomer'), pg.join('Trouble',
// { risky: true }), pg.teamkill('Kettle', 'Mossy'), pg.chat('Kettle', 'hello').
let pgSeq = 0;
const pgLine = (
  messageType: string,
  message: string,
  extra: Partial<BmActivityMessage['attributes']>,
  playerId?: string,
): void => {
  const m: BmActivityMessage = {
    type: 'activityMessage',
    id: 'pg-' + ++pgSeq,
    attributes: {
      messageType,
      timestamp: new Date().toISOString(),
      message,
      source: 'server',
      ...extra,
    },
    relationships: playerId ? { players: { data: [{ type: 'player', id: playerId }] } } : {},
  };
  const now = store.get().players;
  store.addFeed(classifyActivityPage([m]).map((e) => stampFeedEvent(e, now)));
};
const pgFind = (name: string): UiPlayer | undefined =>
  store.get().players.find((p) => p.name === name);
const pg = {
  store,
  /** A player joins (green flash); `risky` gives them a VAC ban and a CBL record (red flash). */
  join(name: string, opts: { risky?: boolean; team?: 1 | 2; squad?: number } = {}): void {
    const id = String(990000 + ++pgSeq);
    const team = opts.team ?? 1;
    const p: UiPlayer = {
      ...players[0],
      bmId: id,
      name,
      eosId: null,
      squadLeader: false,
      vehicle: null,
      playTimeSec: 0,
      leftAt: null,
      firstTime: false,
      flags: [],
      isAdmin: false,
      hasNote: false,
      gameBans: 0,
      steamId64: '7656119' + String(9000000000 + pgSeq),
      team,
      squad: opts.squad ?? 1,
      role: (team === 1 ? 'USA' : 'RGF') + '_Rifleman_01',
      joinedAt: new Date().toISOString(),
      cbl: opts.risky
        ? { kind: 'ok', reputationPoints: 6, riskRating: '6', severity: 0.7 }
        : { kind: 'none' },
      vacBans: opts.risky ? 1 : 0,
    };
    store.upsertPlayers([p]);
    store.set({ playerCount: store.get().players.filter((x) => !x.leftAt).length });
    pgLine('event:addPlayer', name + ' joined the server.', { data: { name } }, id);
  },
  teamkill(killer: string, victim: string): void {
    const k = pgFind(killer);
    const v = pgFind(victim);
    if (!k || !v) return;
    pgLine('squad:teamKill', killer + ' team killed ' + victim, {
      source: 'player',
      data: {
        killerName: killer,
        victimName: victim,
        killerPlayerId: Number(k.bmId),
        victimPlayerId: Number(v.bmId),
      },
    });
  },
  chat(name: string, message: string, channel = 'ChatAll'): void {
    const p = pgFind(name);
    if (!p) return;
    pgLine(
      'playerMessage',
      name + ': ' + message,
      { source: 'player', data: { playerName: name, message, channel } },
      p.bmId,
    );
  },
};
(window as unknown as { pg: typeof pg }).pg = pg;

// ?clean hides the page-chrome placeholder so the dashboard fills the window.
if (params.has('clean')) document.body.classList.add('clean');

// ?cursor draws a pointer that follows the mouse (headless recordings have none).
if (params.has('cursor')) {
  const c = document.createElement('div');
  c.className = 'pg-cursor';
  // ?cursor=2 draws it twice the size (for recordings on a large screen).
  const size = 22 * (Number(params.get('cursor')) || 1);
  c.style.width = c.style.height = size + 'px';
  document.body.appendChild(c);
  const at = (e: MouseEvent): void => {
    c.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)';
  };
  window.addEventListener('mousemove', at, true);
  window.addEventListener('pointermove', at, true);
  window.addEventListener(
    'mousedown',
    () => {
      c.classList.remove('pg-cursor--click');
      void c.offsetWidth;
      c.classList.add('pg-cursor--click');
    },
    true,
  );
}

const actions: UiActions = {
  copy(text, label) {
    void navigator.clipboard?.writeText(text).catch(() => undefined);
    store.showToast('Copied ' + label + ': ' + text);
  },
  profileUrl: (bmId) => '#profile-' + bmId,
  cblUrl: (id) => 'https://communitybanlist.com/search/' + id,
  steamUrl: (id) => 'https://steamcommunity.com/profiles/' + id,
  banSearchUrl: (id) => 'https://bansearch.com/?steamid=' + id,
  watchManualArchive: (id) => store.showToast('Watching for an archive.ph snapshot of ' + id),
  setView(view) {
    store.set({ view });
    document.getElementById('host')!.classList.toggle('bar-only', view === 'classic');
  },
  saveScoreboardFeedWidth(px) {
    store.set({ scoreboardFeedWidth: px });
  },
  // Stand-ins for Battlemetrics' API: nothing is sent anywhere.
  async saveApiToken(token) {
    await new Promise((r) => setTimeout(r, 300));
    // Type "bad" to see a token Battlemetrics refuses.
    const refused = token?.trim() === 'bad';
    store.set({
      apiTokenSet: !!token?.trim(),
      apiTokenProblem: refused ? 'Battlemetrics refused your API token. Make a new one.' : null,
    });
    if (refused)
      return { ok: false, message: 'Battlemetrics refused your API token. Make a new one.' };
    return token?.trim()
      ? { ok: true, message: 'Token saved. It works for this server.' }
      : { ok: true, message: 'Token removed' };
  },
  async banLists() {
    await new Promise((r) => setTimeout(r, 300));
    return [
      {
        id: 'bl-1',
        name: 'Sample Org - CBL',
        defaultIdentifiers: ['steamID', 'eosID'],
        defaultAutoAdd: false,
      },
      {
        id: 'bl-2',
        name: 'Sample Org - Non CBL',
        defaultIdentifiers: ['steamID', 'eosID'],
        defaultAutoAdd: false,
      },
      // Mod Tools hides the old GC list.
      { id: 'bl-3', name: 'Sample Org GC', defaultIdentifiers: ['steamID'], defaultAutoAdd: false },
    ];
  },
  // Like the real one: a few seconds for Battlemetrics, the result as a toast.
  async runAdminAction(req) {
    const key = req.target.bmId + ':' + req.kind;
    store.set({ adminSending: [...store.get().adminSending, key] });
    await new Promise((r) => setTimeout(r, 2500));
    store.set({ adminSending: store.get().adminSending.filter((k) => k !== key) });
    const r = { ok: true, message: '(Playground, nothing sent) ' + doneMessage(req) };
    store.showToast(r.message, 'ok');
    return r;
  },
};

mountDashboard(document.getElementById('host')!, store, actions);

// Size preview: ?scale=1.1 draws the whole dashboard 10% larger.
const scale = Number(params.get('scale'));
if (scale > 0) {
  const host = document.getElementById('host')!;
  host.style.zoom = String(scale);
  // A variable, not an inline height: Classic (bar only) must still collapse.
  host.style.setProperty(
    '--pg-h',
    'calc((100vh - ' + (params.has('clean') ? 16 : 140) + 'px) / ' + scale + ')',
  );
}

// Stand-in for Battlemetrics' console form, pinned over the feed's console slot
// the same way the userscript pins the real one.
store.set({ consoleHeight: Math.ceil(46 / UI_ZOOM) });
const fakeConsole = document.createElement('form');
fakeConsole.className = 'fake-console';
fakeConsole.innerHTML =
  '<input placeholder="Nickname" /><input placeholder="Message or command (stand-in)" /><button type="button">Send</button>';
document.body.appendChild(fakeConsole);
const pinConsole = (): void => {
  const slot = document.getElementById('host')!.shadowRoot?.querySelector('.console-slot');
  const r = slot?.getBoundingClientRect();
  fakeConsole.style.display = r && r.width ? 'flex' : 'none';
  if (r)
    Object.assign(fakeConsole.style, {
      left: r.left + 'px',
      top: r.top + 'px',
      width: r.width + 'px',
    });
  requestAnimationFrame(pinConsole);
};
pinConsole();

// Sample profile archives (made-up): archived, archiving, queued, failed.
{
  const [a, b, c, d] = [players[19], players[27], players[36], players[3]];
  type Status = 'done' | 'archiving' | 'queued' | 'failed';
  const entry = (p: (typeof players)[number], status: Status, reasons: string[]) => ({
    steamId64: p.steamId64!,
    bmId: p.bmId,
    name: p.name,
    at: new Date().toISOString(),
    reasons,
    status,
    ...(status === 'done'
      ? {
          url: 'https://archive.ph/AbC12',
          source: 'archive.ph' as const,
          capturedAt: new Date().toISOString(),
        }
      : {}),
    ...(status === 'failed' ? { error: 'No Wayback snapshot appeared' } : {}),
  });
  store.set({
    evidence: {
      [a.steamId64!]: entry(a, 'done', ['2 VAC bans', '1 game ban']),
      [b.steamId64!]: entry(b, 'archiving', ['Banned']),
      [c.steamId64!]: entry(c, 'failed', ['CBL 5']),
      [d.steamId64!]: entry(d, 'queued', ['CBL 14']),
    },
  });
}

// Screenshot helper: open with #filters to show the feed Filters menu open.
if (location.hash === '#filters') {
  setTimeout(() => {
    const r = document.getElementById('host')!.shadowRoot!;
    r.querySelectorAll<HTMLButtonElement>('.cat-icon')[5]?.click();
    r.querySelector<HTMLButtonElement>('.filters-btn')?.click();
  }, 800);
}

// Screenshot scenes for the install site's "What's new" (made-up data only):
// ?scene=requests (the !admin menu open), ?scene=ban (Mod Tools filling in a ban),
// ?scene=colorblind (a color-blind palette).
const scene = params.get('scene');
if (scene) {
  const r = (): ShadowRoot => document.getElementById('host')!.shadowRoot!;
  const wait = (ms: number): Promise<void> => new Promise((res) => setTimeout(res, ms));
  void (async () => {
    await wait(700);
    if (scene === 'requests') {
      store.set({ callsSeenAt: new Date(Date.now() - 60_000).toISOString() });
      pg.chat('Kettle', '!admin heli pilot keeps crashing on purpose at main');
      await wait(50);
      pg.chat('Mossy', '!admin squad 4 is locked with 2 people');
      await wait(50);
      pg.chat('Paperclip', '!admin');
      await wait(100);
      store.set({ toast: null });
      r().querySelector<HTMLButtonElement>('.calls-btn')?.click();
    }
    if (scene === 'ban') {
      store.set({ apiTokenSet: true });
      const p = players.find((x) => x.steamId64 && x.eosId && !x.leftAt && x.team === 1)!;
      store.set({ adminPanelFor: p.bmId });
      store.focusPlayer(p);
      await wait(300);
      const panel = r().querySelector('.admin-panel')!;
      panel.querySelectorAll<HTMLButtonElement>('.admin-kinds button')[2].click();
      await wait(600);
      const rule = panel.querySelector<HTMLSelectElement>('.admin-rule')!;
      rule.value = rule.options[2].value;
      rule.dispatchEvent(new Event('change', { bubbles: true }));
      const len = panel.querySelector<HTMLSelectElement>('.admin-length')!;
      len.value = len.options[3].value;
      len.dispatchEvent(new Event('change', { bubbles: true }));
      await wait(100);
      panel.scrollIntoView({ block: 'center' });
    }
    if (scene === 'colorblind') store.setPrefs({ colorBlind: 'deuteranopia' });
  })();
}
