/**
 * Colour-blind modes (dashboard Settings) and the CBL chip colour scale, shared by
 * the dashboard chips and the Classic view's chips. Pure: no DOM, no storage.
 */

/** Off, or tuned colours for red-weak, green-weak or blue-weak vision. */
export type ColorBlindMode = 'off' | 'protanopia' | 'deuteranopia' | 'tritanopia';

const MODES: readonly ColorBlindMode[] = ['off', 'protanopia', 'deuteranopia', 'tritanopia'];

/**
 * A saved mode, or 'off'. `true` is the single on/off switch of an early test build,
 * which used the red–green colours: green-weak is the closest match.
 */
export function colorBlindModeFrom(v: unknown): ColorBlindMode {
  if (v === true) return 'deuteranopia';
  return MODES.includes(v as ColorBlindMode) ? (v as ColorBlindMode) : 'off';
}

type Rgb = [number, number, number];

/**
 * Low → high CBL ends for each mode: each type's own "good" and "bad" colours (the
 * dashboard palettes in `ui/styles.ts`), checked to keep getting further apart under
 * that type's simulated vision as severity rises.
 */
const SCALES: Record<Exclude<ColorBlindMode, 'off'>, [Rgb, Rgb]> = {
  protanopia: [
    [90, 168, 255],
    [255, 160, 31],
  ],
  deuteranopia: [
    [71, 180, 255],
    [255, 106, 42],
  ],
  tritanopia: [
    [63, 224, 138],
    [255, 61, 104],
  ],
};

/**
 * CBL chip colours. Normal vision: the original green → red scale (severity 0 is
 * green, 1 is red). A colour-blind mode: its own low → high pair, with dark text.
 */
export function cblChipColors(
  severity: number,
  mode: ColorBlindMode = 'off',
): { background: string; color: string } {
  const sev = Math.max(0, Math.min(1, severity));
  if (mode !== 'off') {
    const [lo, hi] = SCALES[mode];
    const mix = (t: number): string =>
      'rgb(' + lo.map((l, i) => Math.round(l + (hi[i] - l) * t)).join(',') + ')';
    return {
      background: 'linear-gradient(135deg, ' + mix(sev) + ', ' + mix(Math.min(1, sev + 0.12)) + ')',
      color: '#0f172a',
    };
  }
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
