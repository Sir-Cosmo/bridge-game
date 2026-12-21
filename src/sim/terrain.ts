import type { Vec2 } from './vec';

/** Height of the highest ground surface at x, or -Infinity where there is no ground. */
export function groundY(terrain: readonly (readonly Vec2[])[], x: number): number {
  let best = -Infinity;
  for (const poly of terrain) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!;
      const b = poly[(i + 1) % poly.length]!;
      if ((a.x <= x && x <= b.x) || (b.x <= x && x <= a.x)) {
        const y = a.x === b.x ? Math.max(a.y, b.y) : a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
        if (y > best) best = y;
      }
    }
  }
  return best;
}

/** Twice the signed area: positive when the polygon runs counter-clockwise (y up). */
export function signedArea(poly: readonly Vec2[]): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum;
}

/** The edges of a polygon whose outside faces up: where grass grows and wheels roll. */
export function topEdges(poly: readonly Vec2[]): [Vec2, Vec2][] {
  const ccw = signedArea(poly) > 0;
  const out: [Vec2, Vec2][] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len === 0) continue;
    // outward normal: right of the direction of travel for counter-clockwise polygons
    const ny = (ccw ? -dx : dx) / len;
    if (ny > 0.5) out.push([a, b]);
  }
  return out;
}
