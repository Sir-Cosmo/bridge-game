import type { LevelDef } from '../../src/levels/types';
import { designFromSegments, type Design, type Segment } from '../../src/sim/design';
import type { MaterialId } from '../../src/sim/materials';

/** A member as a test writes it: from (x1, y1) to (x2, y2). */
export type Seg = Segment;

/** Builds a design the way a player would; throws when the editor would refuse a segment. */
export function build(level: LevelDef, segs: Seg[]): Design {
  return designFromSegments(level, segs);
}

/** A straight road from (x0, y0) to (x1, y1) in pieces of at most `step` meters. */
export function road(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  pieces: number,
  material: MaterialId = 'road',
): Seg[] {
  const segs: Seg[] = [];
  for (let i = 0; i < pieces; i++) {
    const a = i / pieces;
    const b = (i + 1) / pieces;
    segs.push([x0 + (x1 - x0) * a, y0 + (y1 - y0) * a, x0 + (x1 - x0) * b, y0 + (y1 - y0) * b, material]);
  }
  return segs;
}

/**
 * A Warren truss along a straight, possibly sloping deck from (x0, y0) to (x1, y1) cut into `pieces` panels;
 * the top joints sit `height` meters straight above (below, if negative) the middle of each panel.
 */
export function warrenAlong(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  pieces: number,
  height: number,
  material: MaterialId,
): Seg[] {
  const segs: Seg[] = [];
  const top: [number, number][] = [];
  const at = (f: number): [number, number] => [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f];
  for (let i = 0; i < pieces; i++) {
    const [xa, ya] = at(i / pieces);
    const [xb, yb] = at((i + 1) / pieces);
    const [mx, my] = at((i + 0.5) / pieces);
    segs.push([xa, ya, mx, my + height, material], [mx, my + height, xb, yb, material]);
    top.push([mx, my + height]);
  }
  for (let i = 0; i + 1 < top.length; i++)
    segs.push([top[i]![0], top[i]![1], top[i + 1]![0], top[i + 1]![1], material]);
  return segs;
}

/**
 * A Warren truss over (or under, with negative height) a straight deck from x0 to x1 at deck height y,
 * with deck joints every `panel` meters. Returns the diagonals and the top chord.
 */
export function warren(x0: number, x1: number, y: number, panel: number, height: number, material: MaterialId): Seg[] {
  const segs: Seg[] = [];
  const n = Math.round((x1 - x0) / panel);
  const top: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const xa = x0 + i * panel;
    const xb = xa + panel;
    const tx = (xa + xb) / 2;
    const ty = y + height;
    segs.push([xa, y, tx, ty, material], [tx, ty, xb, y, material]);
    top.push([tx, ty]);
  }
  for (let i = 0; i + 1 < top.length; i++) {
    segs.push([top[i]![0], top[i]![1], top[i + 1]![0], top[i + 1]![1], material]);
  }
  return segs;
}
