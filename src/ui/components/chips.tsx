import { cblChipColors, displayFlagName, isNewPlayer, type UiPlayer } from '../model';
import { Icon } from './icons';

/** CBL score chip, coloured green (low) → red (high) like the original chips. */
function CblChip({ p }: { p: UiPlayer }) {
  const c = p.cbl;
  if (c.kind === 'loading') return p.steamId64 ? <span class="chip chip--muted">CBL …</span> : null;
  if (c.kind !== 'ok') return null;
  const label = c.reputationPoints != null ? 'CBL ' + c.reputationPoints : 'CBL';
  const detail = [
    c.reputationPoints != null ? 'Reputation points ' + c.reputationPoints : null,
    c.riskRating ? 'Risk ' + c.riskRating : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const colors = cblChipColors(c.severity);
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

export function PlayerChips({ p, now }: { p: UiPlayer; now: number }) {
  return (
    <>
      {isNewPlayer(p, now) ? (
        <span class="chip chip--new" title="Joined in the last minute">
          NEW
        </span>
      ) : null}
      {p.isAdmin ? <span class="chip chip--admin">Admin</span> : null}
      {p.squadLeader ? <span class="chip chip--sl">SL</span> : null}
      <CblChip p={p} />
      {p.vacBans > 0 ? (
        <span class="chip chip--red" title={p.vacBans + ' VAC ban(s)'}>
          VAC{p.vacBans > 1 ? ' ×' + p.vacBans : ''}
        </span>
      ) : null}
      {p.gameBans > 0 ? (
        <span class="chip chip--orange" title={p.gameBans + ' game ban(s)'}>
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
          <Icon name="star" /> First Time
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
