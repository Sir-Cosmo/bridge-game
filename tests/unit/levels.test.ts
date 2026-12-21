import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/levels/levels';
import { designCost, jointProblem } from '../../src/sim/design';
import { runHeadless } from '../../src/sim/simulation';
import { build } from './helpers';
import { SOLUTIONS } from './solutions';

describe.each(LEVELS.map((level, i) => ({ level, n: i + 1 })))('level $n: $level.name', ({ level }) => {
  const solution = SOLUTIONS[level.id];

  it('has a reference solution', () => {
    expect(solution).toBeDefined();
  });

  it('can be solved under budget', () => {
    const design = build(level, solution!.pass);
    expect(designCost(design)).toBeLessThanOrEqual(level.budget);
    const sim = runHeadless(level, design);
    expect(sim.failReason).toBe('');
    expect(sim.status).toBe('passed');
    expect(sim.brokenCount).toBe(0);
  });

  it('is not solved by a cheap shortcut', () => {
    const sim = runHeadless(level, build(level, solution!.fail));
    expect(sim.status).toBe('failed');
  });

  it('has anchors on solid ground or in the air, never buried', () => {
    for (const a of level.anchors) {
      const problem = jointProblem({ ...level, build: { minX: -1e9, maxX: 1e9, minY: -1e9, maxY: 1e9 } }, a);
      expect(problem, `anchor (${a.x}, ${a.y})`).toBeNull();
    }
  });

  it('only uses materials the level offers', () => {
    for (const seg of solution!.pass) expect(level.materials).toContain(seg[4]);
  });
});

it('every level has a unique id', () => {
  expect(new Set(LEVELS.map(l => l.id)).size).toBe(LEVELS.length);
});
