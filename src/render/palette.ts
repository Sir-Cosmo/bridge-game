/** The game's colours: an alpine gorge in the morning, drawn on a drafting table. */
export const PALETTE = {
  skyTop: '#8fc1e3',
  skyBottom: '#e7f0f2',
  farRange: '#b9cad8',
  snow: '#f5f8fa',
  midRange: '#8fa7ae',
  forest: '#5f7f5c',
  rock: '#9a9183',
  rockDark: '#6d665b',
  strata: 'rgba(60, 52, 42, 0.18)',
  grass: '#6f9b42',
  grassDark: '#557b31',
  waterTop: 'rgba(76, 190, 186, 0.86)',
  waterDeep: 'rgba(24, 104, 116, 0.96)',
  waterLine: 'rgba(235, 252, 250, 0.75)',
  ink: '#17324d',
  inkSoft: 'rgba(23, 50, 77, 0.55)',
  paper: '#f3f6f8',
  anchor: '#eef2f4',
  anchorDot: '#d52b1e',
  pylon: '#56636c',
  tire: '#1f2327',
  hub: '#c9d1d6',
  glass: '#cfe6f2',
  danger: '#d52b1e',
} as const;

/** Stress colour: green while a member is relaxed, amber at half its strength, red at breaking point. */
export function stressColor(stress: number): string {
  const s = Math.min(Math.max(stress, 0), 1);
  // two straight runs in RGB: green (64, 168, 92) → amber (240, 180, 41) → red (213, 43, 30)
  const [a, b, t] =
    s < 0.5 ? [[64, 168, 92], [240, 180, 41], s / 0.5] : [[240, 180, 41], [213, 43, 30], (s - 0.5) / 0.5];
  const mix = (i: number) => Math.round(a[i]! + (b[i]! - a[i]!) * t);
  return `rgb(${mix(0)}, ${mix(1)}, ${mix(2)})`;
}

export const UI_FONT = "Barlow, 'Barlow Condensed', system-ui, sans-serif";
