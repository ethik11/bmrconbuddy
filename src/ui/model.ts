/**
 * View model for the replacement dashboard UI. Everything the UI renders comes
 * from these plain objects, so the components never touch Battlemetrics' DOM or
 * network shapes directly (adapters in `src/data/` translate into these).
 */

type TeamId = 1 | 2;

export interface PlayerFlag {
  name: string;
  /** CSS color Battlemetrics assigns to the flag (falls back to muted gray). */
  color: string | null;
}

export type CblState =
  | { kind: 'loading' }
  | { kind: 'none' } // not on the CBL, or no reputation data
  | { kind: 'error' }
  | {
      kind: 'ok';
      reputationPoints: number | null;
      riskRating: string | null;
      /** 0 (clean) .. 1 (worst), from cbl/severity. */
      severity: number;
    };

export interface UiPlayer {
  /** Battlemetrics player id (profile at /rcon/players/:bmId). */
  bmId: string;
  name: string;
  steamId64: string | null;
  eosId: string | null;
  team: TeamId | null;
  squad: number | null;
  squadLeader: boolean;
  role: string | null;
  /** Squad vehicle and seat as Battlemetrics sends it, e.g. "BAF_HX60-LOG (Driver)"; null on foot. */
  vehicle: string | null;
  /** Seconds connected this session. */
  playTimeSec: number;
  /** When this session started (ISO); drives the 60 s join flash and Newest sort. */
  joinedAt: string | null;
  /** Set when the player disconnected; they stay greyed out for a while. */
  leftAt: string | null;
  firstTime: boolean;
  flags: PlayerFlag[];
  isAdmin: boolean;
  hasNote: boolean;
  vacBans: number;
  gameBans: number;
  cbl: CblState;
}

export type FeedCategory =
  'teamkill' | 'admin' | 'chat' | 'squad' | 'joinleave' | 'trigger' | 'system';

export type ChatChannel = 'all' | 'team' | 'squad' | 'admin';

export interface FeedPlayerRef {
  bmId: string | null;
  name: string;
  /** Team at the time of the event (stamped from the roster), for name colour. */
  team?: TeamId | null;
  /** Was an admin at the time of the event. */
  isAdmin?: boolean;
}

/**
 * Copy team / admin from the roster onto a feed event's player refs, so names
 * keep the colour they had when the line arrived.
 */
export function stampFeedEvent(ev: UiFeedEvent, players: UiPlayer[]): UiFeedEvent {
  if (!ev.player && !ev.target) return ev;
  const look = (ref: FeedPlayerRef | null): FeedPlayerRef | null => {
    if (!ref) return ref;
    const p =
      (ref.bmId && players.find((x) => x.bmId === ref.bmId)) ||
      (ref.name ? players.find((x) => x.name.trim() === ref.name.trim()) : undefined);
    return p ? { ...ref, team: p.team, isAdmin: p.isAdmin } : ref;
  };
  return { ...ev, player: look(ev.player), target: look(ev.target) };
}

/** Admin chat channel, or chat from a player who is an admin. */
export function isAdminMessage(ev: UiFeedEvent): boolean {
  return ev.category === 'chat' && (ev.channel === 'admin' || !!ev.player?.isAdmin);
}

export interface UiFeedEvent {
  id: string;
  /** ISO timestamp. */
  at: string;
  category: FeedCategory;
  /** Plain message text (already stripped of the actor's name for chat). */
  text: string;
  /** Who the event is about / who spoke. */
  player: FeedPlayerRef | null;
  /** Second party (team-kill victim). */
  target: FeedPlayerRef | null;
  channel: ChatChannel | null;
  /** Joined vs left, for joinleave. */
  joined: boolean | null;
  /** The squad a "created squad" line is about: its number and the name given. */
  squad?: { id: number; name: string } | null;
}

type AttentionLevel = 'high' | 'medium';

export interface Attention {
  level: AttentionLevel;
  reasons: string[];
}

/** CBL severity at or above this counts as "needs attention". */
const CBL_ATTENTION_HIGH = 0.6;
const CBL_ATTENTION_MEDIUM = 0.25;

function flagNamed(p: UiPlayer, name: string): boolean {
  const want = name.toLowerCase();
  return p.flags.some((f) => f.name.trim().toLowerCase() === want);
}

/**
 * Why (if at all) an admin should look at this player. High: problem flags,
 * game-detected cheating history, or a bad CBL record. Medium: softer signals.
 * Admins are never flagged.
 */
export function playerAttention(p: UiPlayer): Attention | null {
  if (p.isAdmin) return null;
  const high: string[] = [];
  const medium: string[] = [];

  if (flagNamed(p, 'Problem Player')) high.push('Problem Player flag');
  if (p.cbl.kind === 'ok' && p.cbl.severity >= CBL_ATTENTION_HIGH) high.push('High CBL risk');
  if (p.vacBans > 0) high.push(p.vacBans === 1 ? 'VAC ban' : p.vacBans + ' VAC bans');

  if (flagNamed(p, 'Sus')) medium.push('Sus flag');
  if (
    p.cbl.kind === 'ok' &&
    p.cbl.severity >= CBL_ATTENTION_MEDIUM &&
    p.cbl.severity < CBL_ATTENTION_HIGH
  ) {
    medium.push('CBL history');
  }
  if (p.gameBans > 0) medium.push(p.gameBans === 1 ? 'Game ban' : p.gameBans + ' game bans');
  if (p.hasNote) medium.push('Has a note');

  if (high.length) return { level: 'high', reasons: high.concat(medium) };
  if (medium.length) return { level: 'medium', reasons: medium };
  return null;
}

/** Lowercased haystack for the player search box. */
export function playerSearchText(p: UiPlayer): string {
  return [
    p.name,
    p.steamId64,
    p.eosId,
    p.role,
    formatRole(p.role),
    formatVehicle(p.vehicle)?.name,
    p.flags.map((f) => f.name + ' ' + displayFlagName(f.name)).join(' '),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

/** "1:05" (h:mm) or "0:07" — matches Battlemetrics' play-time column. */
export function formatPlayTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h + ':' + String(m).padStart(2, '0');
}

/** How long a disconnected player stays in the list (greyed out). */
export const DISCONNECTED_KEEP_MS = 30 * 60_000;

/** How long a newly joined player's whole row flashes. */
const JOIN_FLASH_MS = 60_000;

/**
 * CSS animation delay that lines a row's join flash up with the real join time
 * (negative = already partway through), or null when the flash is over.
 */
export function joinFlashDelayMs(p: UiPlayer, now: number): number | null {
  if (p.leftAt || !p.joinedAt) return null;
  const elapsed = Math.max(0, now - Date.parse(p.joinedAt));
  return Number.isFinite(elapsed) && elapsed < JOIN_FLASH_MS ? -elapsed : null;
}

/** How long a player's row blinks after they team-kill (twice a second: 30 blinks of 0.5 s). */
const TEAMKILL_BLINK_MS = 15_000;

/**
 * CSS animation delay that lines a row's team-kill blink up with the kill
 * (negative = already partway through), or null when there is nothing to blink.
 */
export function teamkillBlinkDelayMs(at: string | null, now: number): number | null {
  if (!at) return null;
  const elapsed = now - Date.parse(at);
  if (!Number.isFinite(elapsed) || elapsed >= TEAMKILL_BLINK_MS) return null;
  // A feed clock a little ahead of ours: start from the beginning.
  return -Math.max(0, elapsed);
}

/** Inline style carrying a row's join-flash and team-kill-blink timings. */
export function rowTimingStyle(
  flashDelay: number | null,
  teamkillDelay: number | null,
): Record<string, string> | undefined {
  if (flashDelay == null && teamkillDelay == null) return undefined;
  const style: Record<string, string> = {};
  if (flashDelay != null) style['--flash-delay'] = flashDelay + 'ms';
  if (teamkillDelay != null) style['--tk-delay'] = teamkillDelay + 'ms';
  return style;
}

/** CBL reputation points at or above this make a join flash red. */
const RISKY_JOIN_CBL_POINTS = 3;

/**
 * A join worth a second look: CBL reputation of 3+ or any Steam ban. Its join
 * flash is red instead of green. The CBL result can arrive a moment after the
 * join; the flash turns red then, keeping its timing.
 */
export function isRiskyJoin(p: UiPlayer): boolean {
  return riskReasons(p).length > 0;
}

/**
 * Why a player is risky: CBL record of 3+, VAC bans, game bans. Also decides
 * whose Steam profile is archived as evidence.
 */
export function riskReasons(p: UiPlayer): string[] {
  const out: string[] = [];
  const pts = p.cbl.kind === 'ok' ? p.cbl.reputationPoints : null;
  if (pts != null && pts >= RISKY_JOIN_CBL_POINTS) out.push('CBL ' + Math.round(pts * 10) / 10);
  if (p.vacBans > 0) out.push(p.vacBans + (p.vacBans === 1 ? ' VAC ban' : ' VAC bans'));
  if (p.gameBans > 0) out.push(p.gameBans + (p.gameBans === 1 ? ' game ban' : ' game bans'));
  return out;
}

/** Short display names for long flag names. */
const FLAG_ALIASES: Record<string, string> = {
  'nl community': 'NL',
};

export function displayFlagName(name: string): string {
  return FLAG_ALIASES[name.trim().toLowerCase()] ?? name;
}

/** Squad kit id fragments → readable words. */
const ROLE_WORDS: Record<string, string> = {
  sl: 'Squad Leader',
  slcrewman: 'Crew Leader',
  slpilot: 'Pilot Leader',
  ftl: 'Fireteam Leader',
  tl: 'Team Leader',
  lat: 'Light AT',
  hat: 'Heavy AT',
  at: 'AT',
  ar: 'Automatic Rifleman',
  mg: 'Machine Gunner',
  hmg: 'Heavy MG',
  gl: 'Grenadier',
  dmr: 'Marksman',
};

/**
 * `PLA_SL_06` → `PLA · Squad Leader`, `USA_Rifleman_01` → `USA · Rifleman`.
 * Trailing variant numbers are dropped, known abbreviations expanded, CamelCase
 * split; anything unknown just loses its underscores.
 */
export function formatRole(role: string | null): string | null {
  const r = roleParts(role);
  if (!r) return null;
  return r.faction ? r.faction + ' · ' + r.kit : r.kit;
}

function roleParts(role: string | null): { faction: string | null; kit: string } | null {
  if (!role) return null;
  const parts = role.split(/[_\s]+/).filter(Boolean);
  while (parts.length > 1 && /^\d+$/.test(parts[parts.length - 1])) parts.pop();
  if (!parts.length) return { faction: null, kit: role };
  let faction: string | null = null;
  if (parts.length > 1 && /^[A-Z]{2,5}$/.test(parts[0])) faction = parts.shift()!;
  const words = parts.map(
    (w) => ROLE_WORDS[w.toLowerCase()] ?? w.replace(/([a-z])([A-Z])/g, '$1 $2'),
  );
  return { faction, kit: words.join(' ') };
}

/** "BAF_HX60-LOG (Driver)" → { name: "HX60-LOG", seat: "Driver" }; null on foot. */
export function formatVehicle(raw: string | null): { name: string; seat: string | null } | null {
  if (!raw || !raw.trim()) return null;
  const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(raw.trim());
  const parts = (m ? m[1] : raw).trim().split('_').filter(Boolean);
  if (parts.length > 1 && /^[A-Z]{2,5}$/.test(parts[0])) parts.shift();
  const name = parts.join(' ');
  if (!name) return null;
  return { name, seat: m && m[2].trim() ? m[2].trim() : null };
}

/** Just the kit words: `USA_Rifleman_01` → "Rifleman", `PLA_SL_06` → "Squad Leader". */
export function kitName(role: string | null): string | null {
  return roleParts(role)?.kit ?? null;
}

/** Broad kit families, for the Scoreboard's role icons and colours. */
/** Squad's kit roles, one per kit icon (see `kit-icons.ts`). */
export type KitKind =
  | 'lead'
  | 'leadcrew'
  | 'leadpilot'
  | 'medic'
  | 'crew'
  | 'pilot'
  | 'rifle'
  | 'raider'
  | 'ambusher'
  | 'ar'
  | 'grenadier'
  | 'lat'
  | 'hat'
  | 'marksman'
  | 'scout'
  | 'infiltrator'
  | 'sniper'
  | 'mg'
  | 'engineer'
  | 'sapper'
  | 'saboteur'
  | 'recruit'
  | 'unarmed';

/**
 * `USA_SL_01` → lead, `RGF_SLCrewman_01` → leadcrew, `BAF_LAT_02` → lat, … The
 * squad leader counts as a leader whatever kit they picked (crew and pilot leads
 * keep their own icon). Unknown kits are riflemen.
 */
export function kitKind(role: string | null, squadLeader = false): KitKind {
  const r = (role ?? '').toLowerCase();
  const words = r.split(/[_\s-]+/);
  const has = (...w: string[]): boolean => w.some((x) => words.includes(x));
  const any = (...w: string[]): boolean => w.some((x) => r.includes(x));
  if (has('slcrewman') || (any('crew') && any('lead'))) return 'leadcrew';
  if (has('slpilot') || (any('pilot') && any('lead'))) return 'leadpilot';
  if (squadLeader || has('sl', 'ftl', 'tl') || any('leader')) return 'lead';
  if (any('medic', 'corpsman')) return 'medic';
  if (any('pilot')) return 'pilot';
  if (any('crew')) return 'crew';
  if (has('hat') || any('heavyat', 'heavyanti')) return 'hat';
  if (has('lat', 'at') || any('lightat', 'antitank', 'anti-tank', 'lightanti')) return 'lat';
  if (any('sapper')) return 'sapper';
  if (any('saboteur')) return 'saboteur';
  if (any('engineer')) return 'engineer';
  if (has('mg', 'hmg') || any('machinegun')) return 'mg';
  if (has('ar') || any('autorifle', 'automaticrifle')) return 'ar';
  if (has('gl') || any('grenadier')) return 'grenadier';
  if (any('sniper')) return 'sniper';
  if (has('dmr') || any('marksman')) return 'marksman';
  if (any('infiltrator')) return 'infiltrator';
  if (any('scout')) return 'scout';
  if (any('raider')) return 'raider';
  if (any('ambusher')) return 'ambusher';
  if (any('recruit')) return 'recruit';
  if (any('unarmed')) return 'unarmed';
  return 'rifle';
}

/** Squad's vehicle types, one per vehicle icon (see `vehicle-icons.ts`). */
export type VehicleKind =
  | 'tank'
  | 'trackedifv'
  | 'trackedapc'
  | 'trackedjeep'
  | 'ifv'
  | 'apc'
  | 'antiair'
  | 'truckantiair'
  | 'trucklogistics'
  | 'trucktransport'
  | 'jeep'
  | 'jeeplogistics'
  | 'jeeptransport'
  | 'jeepturret'
  | 'jeepartillery'
  | 'attackhelo'
  | 'transporthelo'
  | 'jeta10'
  | 'jetsu25'
  | 'jettornado'
  | 'uav'
  | 'drone'
  | 'boat'
  | 'motorcycle';

const TRUCKS =
  /URAL|KAMAZ|KRAZ|HX6|HX5|M939|MTVR|LMTV|FMTV|M108|HEMTT|SX2190|SHAANXI|ZIL|GAZ66|UNIMOG|TRUCK/;

/**
 * Which icon a vehicle gets, from its name alone (Battlemetrics gives no type):
 * `BTR-82A` → ifv, `M1A2` → tank, `MATV LOG` → jeeplogistics, `Ural ZU-23` →
 * truckantiair. Names are matched without spaces or dashes. Anything unknown is a
 * jeep, with its logistics / transport / gun variant when the name says so.
 */
export function vehicleKind(name: string | null): VehicleKind | null {
  if (!name || !name.trim()) return null;
  const up = name.toUpperCase();
  const words = up.split(/[^A-Z0-9]+/).filter(Boolean);
  const k = words.join('');
  const has = (re: RegExp): boolean => re.test(k);
  const word = (...w: string[]): boolean => w.some((x) => words.includes(x));
  const logi = word('LOG', 'LOGI', 'LOGISTICS', 'SUPPLY') || has(/LOGISTIC/);

  if (has(/FPV|QUADCOPTER|HANDHELD|MAVIC/) || word('DRONE')) return 'drone';
  if (has(/UAV|ORLAN|SHAHED|SCANEAGLE|RAVEN/)) return 'uav';
  if (has(/A10/)) return 'jeta10';
  if (has(/TORNADO/)) return 'jettornado';
  if (has(/SU25|SU2|SU3|MIG|F16|F35|F18|J10|J20|GRIPEN|HARRIER|JET/)) return 'jetsu25';
  if (has(/AH64|APACHE|AH1|COBRA|MI24|MI35|HIND|Z10|Z19|TIGER|KA52|MI28|AH6/)) return 'attackhelo';
  if (
    has(
      /UH60|BLACKHAWK|UH1|HUEY|CH146|MI8|MI17|MI171|Z8|Z9|Z20|SA330|MRH90|MH60|CH47|LOACH|MH6|HELI|MERLIN|WILDCAT|NH90/,
    ) ||
    word('PUMA', 'LYNX')
  ) {
    return 'transporthelo';
  }
  if (has(/BOAT|RHIB|RAFT|CB90|LCAC/)) return 'boat';
  if (has(/MOTO|DIRTBIKE|MOTORBIKE/) || word('BIKE', 'QUAD', 'ATV')) return 'motorcycle';
  if (has(/ZU23|ZSU|SHILKA|TUNGUSKA|PANTSIR|GEPARD|PGZ|SPAAG/) || word('AA')) {
    return has(TRUCKS) ? 'truckantiair' : 'antiair';
  }
  if (
    has(
      /M1A1|M1A2|ABRAMS|CHALLENGER|LEOPARD|LEO2|2A6|2A4|T72|T62|T90|T80|T64|ZTZ|TYPE99|TYPE96|ZTQ|MERKAVA|TANK/,
    )
  ) {
    return 'tank';
  }
  if (has(/BV206|BVS10|VIKING|SCIMITAR|FV107|FV101|SCORPION/)) return 'trackedjeep';
  if (
    has(
      /M2A3|M2A2|M3A3|BRADLEY|WARRIOR|FV510|FV520|BMP|BMD|ZBD|CV90|MARDER|ASCOD|ULAN|PIZARRO|AJAX|DARDO/,
    )
  ) {
    return 'trackedifv';
  }
  if (has(/M113|FV432|MTLB|ZSD|TYPE89|BTRD|AMPV|BULLDOG|SPARTAN|FV103/)) return 'trackedapc';
  if (has(/BTR82|LAV25|LAV6|ASLAV|ZBL|BOXER|PATRIA|AMV|M1296|VBCI|FRECCIA|IFV/)) return 'ifv';
  if (has(/BTR|M1126|STRYKER|LAVIII|LAV3|ZSL|WZ551|TYPE92|BRDM|BUSHMASTER|PIRANHA|FUCHS|TAPV|APC/))
    return 'apc';
  if (has(TRUCKS)) return logi ? 'trucklogistics' : 'trucktransport';
  if (logi) return 'jeeplogistics';
  if (has(/ROCKET|UB32|S5|SPG9|MORTAR|BM21|GRAD|ARTY|HELLCANNON|107MM/)) return 'jeepartillery';
  if (
    has(/KORD|DSHK|NSV|CROWS|GPMG|M240|PKM|MK19|TOW|KORNET|50CAL|CAL50|TURRET|QJZ|W85/) ||
    word('M2', 'MG', 'HMG', 'RWS', 'GMG')
  ) {
    return 'jeepturret';
  }
  if (word('TRANS', 'TRANSPORT')) return 'jeeptransport';
  return 'jeep';
}

/** The row's second line: "USA - Rifleman - HX60-LOG" (vehicle only when in one). */
export function kitLine(p: Pick<UiPlayer, 'role' | 'vehicle'>): string | null {
  const r = roleParts(p.role);
  const v = formatVehicle(p.vehicle);
  const out = [r?.faction, r?.kit, v?.name].filter(Boolean).join(' - ');
  return out || null;
}

/**
 * CBL chip colours on the same green → red scale as the original chips
 * (`cbl/chip.ts`): severity 0 is green, 1 is red.
 */
export function cblChipColors(
  severity: number,
  colorBlind = false,
): { background: string; color: string } {
  const sev = Math.max(0, Math.min(1, severity));
  if (colorBlind) return colorBlindCblColors(sev);
  const hue = Math.round(118 * (1 - sev));
  const sat = 60 + Math.round(22 * sev);
  const lig = 47 - Math.round(12 * sev);
  const hue2 = Math.max(0, hue - 14);
  return {
    background:
      'linear-gradient(135deg, hsl(' +
      hue +
      ',' +
      sat +
      '%,' +
      (lig + 8) +
      '%), hsl(' +
      hue2 +
      ',' +
      sat +
      '%,' +
      lig +
      '%))',
    color: sev > 0.5 ? '#f8fafc' : '#0f172a',
  };
}

/** Sky blue (low) → grey → orange (high): the Okabe–Ito pair that reads under red–green colour blindness. */
const CB_LOW: [number, number, number] = [86, 180, 233];
const CB_HIGH: [number, number, number] = [230, 120, 20];

function colorBlindCblColors(sev: number): { background: string; color: string } {
  const mix = (t: number): string => {
    const c = CB_LOW.map((lo, i) => Math.round(lo + (CB_HIGH[i] - lo) * t));
    return 'rgb(' + c.join(',') + ')';
  };
  return {
    background: 'linear-gradient(135deg, ' + mix(sev) + ', ' + mix(Math.min(1, sev + 0.12)) + ')',
    color: '#0f172a',
  };
}
