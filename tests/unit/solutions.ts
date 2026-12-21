import type { Seg } from './helpers';
import { road, warren, warrenAlong } from './helpers';

/** Swaps the material of every segment from index `from` on (for mixed trusses). */
const withMaterial = (segs: Seg[], material: Seg[4], from = 0): Seg[] =>
  segs.map((s, i) => (i >= from ? ([s[0], s[1], s[2], s[3], material] as Seg) : s));

const slopedBottom = warrenAlong(0, 0, 12, 2.5, 7, -1.4, 'wood');
const firstBottom = slopedBottom[0]!;
const lastBottom = slopedBottom[13]!;

/**
 * For every level: a bridge a player could build that passes under budget, and a cheap one
 * that must fail. The level tests run both, so a change to the physics or a level that makes a
 * level impossible, or trivial, shows up at once.
 */
export const SOLUTIONS: Record<string, { pass: Seg[]; fail: Seg[] }> = {
  'first-crossing': {
    pass: [...road(0, 0, 6, 0, 3), ...warren(0, 6, 0, 2, 1.5, 'wood')],
    fail: road(0, 0, 6, 0, 3),
  },
  'over-the-river': {
    pass: [
      ...road(0, 0, 10, 0, 5),
      ...warren(0, 10, 0, 2, -1.5, 'wood'),
      [0, -2.5, 1, -1.5, 'wood'],
      [10, -2.5, 9, -1.5, 'wood'],
    ],
    fail: road(0, 0, 10, 0, 5),
  },
  'stepping-stone': {
    pass: [
      ...road(0, 0, 16, 0, 8),
      ...warren(0, 6, 0, 2, 1.5, 'wood'),
      ...warren(10, 16, 0, 2, 1.5, 'wood'),
      [7, -2, 6, 0, 'steel'],
      [7, -2, 8, 0, 'steel'],
      [9, -2, 8, 0, 'steel'],
      [9, -2, 10, 0, 'steel'],
    ],
    fail: [...road(0, 0, 16, 0, 8), ...warren(0, 16, 0, 2, 1.5, 'wood')],
  },
  'heavy-load': {
    pass: [
      ...road(0, 0, 12, 0, 6),
      ...warren(0, 12, 0, 2, -1.5, 'steel'),
      [0, -3, 1, -1.5, 'steel'],
      [12, -3, 11, -1.5, 'steel'],
    ],
    fail: [...road(0, 0, 12, 0, 6), ...warren(0, 12, 0, 2, 1.5, 'wood')],
  },
  'hanging-on': {
    pass: [
      ...road(0, 0, 18, 0, 9),
      [-1, 7, 2, 0, 'rope'],
      [-1, 7, 4, 0, 'rope'],
      [-1, 7, 6, 0, 'rope'],
      [19, 7, 16, 0, 'rope'],
      [19, 7, 14, 0, 'rope'],
      [19, 7, 12, 0, 'rope'],
      ...warren(6, 12, 0, 2, -1.5, 'wood'),
    ],
    fail: [...road(0, 0, 18, 0, 9), ...warren(0, 18, 0, 2, 1.5, 'wood')],
  },
  'up-the-hill': {
    pass: [
      ...road(0, 0, 12, 2.5, 7),
      ...slopedBottom,
      [0, -2.5, firstBottom[2], firstBottom[3], 'steel'],
      [12, -0.5, lastBottom[0], lastBottom[1], 'steel'],
    ],
    fail: [...road(0, 0, 12, 2.5, 7), ...warrenAlong(0, 0, 12, 2.5, 7, 1.4, 'wood')],
  },
  'rush-hour': {
    pass: [
      ...road(0, 0, 14, 0, 7, 'reinforced'),
      ...warren(0, 14, 0, 2, -1.5, 'steel'),
      [0, -3, 1, -1.5, 'steel'],
      [14, -3, 13, -1.5, 'steel'],
    ],
    fail: [...road(0, 0, 14, 0, 7, 'reinforced'), ...warren(0, 14, 0, 2, 1.5, 'wood')],
  },
  'the-long-span': {
    pass: [
      ...road(0, 0, 28, 0, 14, 'reinforced'),
      ...warren(0, 14, 0, 2, -1.5, 'steel'),
      ...warren(14, 28, 0, 2, -1.5, 'steel'),
      [0, -3, 1, -1.5, 'steel'],
      [13, -3, 13, -1.5, 'steel'],
      [15, -3, 15, -1.5, 'steel'],
      [28, -3, 27, -1.5, 'steel'],
    ],
    fail: [...road(0, 0, 28, 0, 14, 'reinforced'), ...withMaterial(warren(0, 28, 0, 2, 1.5, 'wood'), 'wood')],
  },
};
