import type { BmActivityMessage } from '../src/data/activity';
import type { CblState, PlayerFlag, UiPlayer } from '../src/ui/model';

/**
 * Made-up sample data for the playground. Names and ids are fictional — never real
 * players — but the shapes mirror what Battlemetrics serves.
 */

const NAMES = [
  'Bravo Six',
  'Kettle',
  'Mossy',
  'Paperclip',
  'Lt. Waffles',
  'Grimsby',
  'Tundra',
  'Oxbow',
  'Pickle Rick',
  'Ironside',
  'Sable',
  'Nomad',
  'Quill',
  'Rookie Ray',
  'Juniper',
  'Fenwick',
  'Halcyon',
  'Driftwood',
  'Marrow',
  'Gorse',
  'Vesper',
  'Cinder',
  'Bramble',
  'Thistle',
  'Wren',
  'Lark',
  'Basalt',
  'Ember',
  'Flint',
  'Glacier',
  'Hollow',
  'Indigo',
  'Jasper',
  'Kestrel',
  'Lichen',
  'Mallard',
  'Nettle',
  'Onyx',
  'Pumice',
  'Quartz',
  'Rowan',
  'Slate',
  'Tansy',
  'Umber',
  'Vole',
  'Willow',
  'Yarrow',
  'Zephyr',
  'Alder',
  'Birch',
  'Cobalt',
  'Dune',
  'Ashgrove',
  'Brindle',
  'Copperhead',
  'Dapple',
  'Eider',
  'Foxglove',
  'Gannet',
  'Heron',
  'Inkwell',
  'Jackdaw',
  'Kelpie',
  'Larkspur',
  'Merlin',
  'Nightjar',
  'Osprey',
  'Petrel',
  'Quince',
  'Redwing',
  'Sorrel',
  'Teasel',
  'Underhill',
  'Vetch',
  'Wagtail',
  'Yew',
  'Zinnia',
  'Bog Standard',
  'Captain Crumpet',
  'Doc Sprocket',
  'Sgt. Biscuit',
  'Mr Whiskers',
  'TinCanTom',
  'NoScopeNora',
  'Left Flank Larry',
  'Old Man Marsh',
  'xX_Otter_Xx',
  'Pvt. Parsnip',
  'Wobbly Bob',
  'Gravel',
  'Hazel',
  'Ivy',
  'Jet',
  'Knot',
  'Loam',
  'Moss Agate',
];

const ROLES = [
  'USA_Rifleman_01',
  'USA_Medic_01',
  'USA_LAT_01',
  'USA_SL_01',
  'USA_Marksman_01',
  'USA_Engineer_01',
  'RGF_Rifleman_02',
  'RGF_Medic_01',
  'RGF_HAT_01',
  'RGF_SL_01',
  'RGF_Crewman_01',
  'RGF_Pilot_01',
];

const FLAG = {
  admin: { name: '[NL] Squad Admin', color: '#22d3ee' },
  regular: { name: 'Regular Player', color: '#4ade80' },
  newish: { name: 'New-ish Player', color: '#ff5900' },
  community: { name: 'NL Community', color: '#a78bfa' },
  sus: { name: 'Sus', color: '#fb923c' },
  problem: { name: 'Problem Player', color: '#ef4444' },
} satisfies Record<string, PlayerFlag>;

function steam(i: number): string {
  return '765611980000' + String(10000 + i).padStart(5, '0');
}

function eos(i: number): string {
  return ('0002' + (i * 2654435761).toString(16)).padEnd(32, 'a').slice(0, 32);
}

function cbl(i: number): CblState {
  if (i === 3) return { kind: 'ok', reputationPoints: 14, riskRating: '8.1/10', severity: 0.81 };
  if (i === 11) return { kind: 'ok', reputationPoints: 5, riskRating: '3.2/10', severity: 0.32 };
  if (i === 17) return { kind: 'ok', reputationPoints: 3, riskRating: '1.4/10', severity: 0.14 };
  if (i === 24) return { kind: 'loading' };
  return { kind: 'none' };
}

export function samplePlayers(): UiPlayer[] {
  return NAMES.map((name, i) => {
    const team = (i % 2 === 0 ? 1 : 2) as 1 | 2;
    // Eight squads a team, like a full server.
    const squad = i % 7 === 6 ? null : 1 + (Math.floor(i / 2) % 8);
    const flags: PlayerFlag[] = [];
    const isAdmin = i === 4 || i === 21;
    if (isAdmin) flags.push(FLAG.admin);
    if (i % 5 === 0) flags.push(FLAG.regular);
    if (i % 6 === 1) flags.push(FLAG.newish);
    if (i % 9 === 2) flags.push(FLAG.community);
    if (i === 8) flags.push(FLAG.sus);
    if (i === 13) flags.push(FLAG.problem);
    return {
      bmId: String(900000 + i),
      name: i === 4 ? '[NL] ' + name : name,
      steamId64: steam(i),
      eosId: eos(i + 1),
      sessionId: 'sample-session-' + (i + 1),
      team: i === 45 || i === 47 ? null : team,
      squad: i === 45 || i === 47 ? null : squad,
      squadLeader: squad != null && i % 5 === 3 && i !== 45 && i !== 47,
      role: (team === 1 ? 'USA' : 'RGF') + ROLES[i % ROLES.length].replace(/^[A-Z]+/, ''),
      // Made-up vehicles for a few players.
      vehicle:
        i % 6 === 1
          ? team === 1
            ? 'USA_M1126_M2 (Driver)'
            : 'RGF_BTR-82A (Turret Operator)'
          : i % 6 === 4
            ? team === 1
              ? 'USA_MATV_LOG (Passenger)'
              : 'RGF_Ural_LOG (Driver)'
            : null,
      playTimeSec: 60 * ((i * 37) % 190),
      // A few just joined (NEW chip) and a few recently left (Disconnected group).
      joinedAt: new Date(
        Date.now() - (i % 11 === 3 ? 2_000 : 60_000 * ((i * 37) % 190)),
      ).toISOString(),
      leftAt:
        i === 45 || i === 47
          ? new Date(Date.now() - (i === 45 ? 3 : 12) * 60_000).toISOString()
          : null,
      firstTime: i % 8 === 5,
      flags,
      isAdmin,
      hasNote: i === 13 || i === 30 || i === 41,
      vacBans: i === 19 ? 2 : i === 36 ? 1 : 0,
      gameBans: i === 19 || i === 27 ? 1 : 0,
      cbl: cbl(i),
    };
  });
}

let seq = 0;
function msg(
  at: Date,
  messageType: string,
  message: string,
  extra: Partial<BmActivityMessage['attributes']> = {},
  playerId?: string,
): BmActivityMessage {
  seq++;
  return {
    type: 'activityMessage',
    id: 'sample-' + seq,
    attributes: { messageType, timestamp: at.toISOString(), message, source: 'server', ...extra },
    relationships: playerId ? { players: { data: [{ type: 'player', id: playerId }] } } : {},
  };
}

/** One "tick" of plausible server activity around `players`. */
/** Made-up "created squad" lines, one per squad, so squad names show. */
export function sampleSquadCreations(players: UiPlayer[], at: Date): BmActivityMessage[] {
  const names = [
    'INF',
    'ARMOR',
    'LOGI RUN',
    'MORTARS',
    'HELI',
    'MECH INF',
    'RECON',
    'FOB BUILDERS',
  ];
  const seen = new Set<string>();
  return players
    .filter((p) => {
      const key = p.team + ':' + p.squad;
      if (!p.squad || !p.team || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((p) =>
      msg(
        at,
        'squad:createdSquad',
        p.name + ' created Squad ' + p.squad,
        {
          source: 'player',
          data: {
            playerName: p.name,
            squadID: p.squad,
            squadName: names[(p.squad! * 3 + p.team!) % names.length],
            teamName: 'Team ' + p.team,
          },
        },
        p.bmId,
      ),
    );
}

export function sampleActivity(players: UiPlayer[], at: Date): BmActivityMessage[] {
  const pick = (): UiPlayer => players[Math.floor(Math.random() * players.length)];
  const p = pick();
  const q = pick();
  const r = Math.random();
  if (r < 0.2) {
    return [
      msg(
        at,
        'playerMessage',
        p.name + ': ' + 'gg',
        {
          source: 'player',
          data: {
            playerName: p.name,
            message: [
              'need a medic at C',
              'logi on the way',
              'sry tk',
              'nice shot',
              'who has the FOB?',
            ][seq % 5],
            channel: ['ChatAll', 'ChatTeam', 'ChatSquad', 'ChatAdmin'][seq % 4],
          },
        },
        p.bmId,
      ),
    ];
  }
  if (r < 0.3) {
    return [
      msg(at, 'squad:teamKill', p.name + ' team killed ' + q.name, {
        source: 'player',
        data: {
          killerName: p.name,
          victimName: q.name,
          killerPlayerId: Number(p.bmId),
          victimPlayerId: Number(q.bmId),
        },
      }),
      msg(
        at,
        'unknown',
        'Remote admin has warned player ' +
          p.name +
          '. Message was "Please apologise for ALL TKs in ALL chat!"',
      ),
    ];
  }
  if (r < 0.45) {
    return [
      msg(
        at,
        'adminLog:squad:warn',
        'Player ' +
          p.name +
          ' was warned (Welcome to Northern Lights! Join our discord) by Trigger.',
        {
          source: 'trigger',
          data: { metadata: { playerName: p.name, reason: 'Welcome' } },
        },
        p.bmId,
      ),
      msg(
        at,
        'unknown',
        'Remote admin has warned player ' + p.name + '. Message was "Welcome to Northern Lights!"',
      ),
    ];
  }
  if (r < 0.55) {
    return [
      msg(
        at,
        'adminLog:squad:warn',
        'Player ' + p.name + ' was warned (Stop mic spamming) by [NL] Lt. Waffles.',
        {
          source: 'user',
          data: { metadata: { playerName: p.name, reason: 'Stop mic spamming' } },
        },
        p.bmId,
      ),
    ];
  }
  if (r < 0.75) {
    return [
      msg(
        at,
        r < 0.65 ? 'event:addPlayer' : 'event:removePlayer',
        p.name + (r < 0.65 ? ' joined the server.' : ' left the server.'),
        { data: { name: p.name } },
        p.bmId,
      ),
    ];
  }
  return [
    msg(at, 'unknown', 'Could not find player 0002' + Math.random().toString(16).slice(2, 30)),
  ];
}
