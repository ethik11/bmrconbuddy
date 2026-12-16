import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import { cblChipColors, type ColorBlindMode } from '../../cbl/colors';
import { displayFlagName, type UiPlayer } from '../model';

/** Colour-blind friendly chip colours (the dashboard's display setting). */
export const ColorBlindContext = createContext<ColorBlindMode>('off');
import { Icon } from './icons';

/** "1 VAC ban", "3 game bans": the chip's tooltip. */
function banCount(n: number, kind: 'VAC' | 'game'): string {
  return n + ' ' + kind + (n === 1 ? ' ban' : ' bans');
}

/** CBL score chip, coloured green (low) → red (high) like the original chips. */
function CblChip({ p }: { p: UiPlayer }) {
  const colorBlind = useContext(ColorBlindContext);
  const c = p.cbl;
  if (c.kind === 'loading') return p.steamId64 ? <span class="chip chip--muted">CBL…</span> : null;
  if (c.kind !== 'ok') return null;
  const label = c.reputationPoints != null ? 'CBL ' + c.reputationPoints : 'CBL';
  const detail = [
    c.reputationPoints != null ? 'Reputation points: ' + c.reputationPoints : null,
    c.riskRating ? 'Risk: ' + c.riskRating : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const colors = cblChipColors(c.severity, colorBlind);
  return (
    <span
      class="chip chip--cbl"
      style={{ background: colors.background, color: colors.color }}
      title={'Community Ban List · ' + detail}
    >
      {label}
    </span>
  );
}

export function PlayerChips({ p }: { p: UiPlayer }) {
  return (
    <>
      {p.isAdmin ? <span class="chip chip--admin">Admin</span> : null}
      {p.squadLeader ? <span class="chip chip--sl">SL</span> : null}
      <CblChip p={p} />
      {p.vacBans > 0 ? (
        <span class="chip chip--red" title={banCount(p.vacBans, 'VAC')}>
          VAC{p.vacBans > 1 ? '×' + p.vacBans : ''}
        </span>
      ) : null}
      {p.gameBans > 0 ? (
        <span class="chip chip--orange" title={banCount(p.gameBans, 'game')}>
          Game ban{p.gameBans > 1 ? ' ×' + p.gameBans : ''}
        </span>
      ) : null}
      {p.hasNote ? (
        <span class="chip" title="This player has a note">
          <Icon name="note" /> Note
        </span>
      ) : null}
      {p.firstTime ? (
        <span class="chip chip--first" title="First time on this server">
          <Icon name="star" /> First time
        </span>
      ) : null}
      {p.flags
        .filter((f) => !/admin/i.test(f.name))
        .map((f) => (
          <span class="chip" key={f.name} title={'Flag: ' + f.name}>
            <span class="flag-dot" style={f.color ? { background: f.color } : undefined} />
            {displayFlagName(f.name)}
          </span>
        ))}
    </>
  );
}

/**
 * The Scoreboard's flag column: the same facts as `PlayerChips`, shortened to fit
 * a one-line row (squad leader is the row's star, so it isn't repeated here).
 */
export function CompactChips({ p }: { p: UiPlayer }) {
  const colorBlind = useContext(ColorBlindContext);
  const c = p.cbl;
  const cbl =
    c.kind === 'ok' ? (
      <span
        class="chip chip--xs chip--cbl"
        style={cblChipColors(c.severity, colorBlind)}
        title={
          'Community Ban List' +
          (c.reputationPoints != null ? ' · Reputation points: ' + c.reputationPoints : '') +
          (c.riskRating ? ' · Risk: ' + c.riskRating : '')
        }
      >
        CBL{c.reputationPoints != null ? ' ' + c.reputationPoints : ''}
      </span>
    ) : null;
  return (
    <>
      {p.isAdmin ? <span class="chip chip--xs chip--admin">Admin</span> : null}
      {cbl}
      {p.vacBans > 0 ? (
        <span class="chip chip--xs chip--red" title={banCount(p.vacBans, 'VAC')}>
          VAC{p.vacBans > 1 ? '×' + p.vacBans : ''}
        </span>
      ) : null}
      {p.gameBans > 0 ? (
        <span class="chip chip--xs chip--orange" title={banCount(p.gameBans, 'game')}>
          GB{p.gameBans > 1 ? '×' + p.gameBans : ''}
        </span>
      ) : null}
      {p.hasNote ? (
        <span class="chip chip--xs" title="This player has a note">
          Note
        </span>
      ) : null}
      {p.firstTime ? (
        <span class="chip chip--xs chip--first" title="First time on this server">
          1st
        </span>
      ) : null}
      {p.flags
        .filter((f) => !/admin/i.test(f.name))
        .map((f) => (
          <span class="chip chip--xs" key={f.name} title={'Flag: ' + f.name}>
            <span class="flag-dot" style={f.color ? { background: f.color } : undefined} />
            {displayFlagName(f.name)}
          </span>
        ))}
    </>
  );
}
