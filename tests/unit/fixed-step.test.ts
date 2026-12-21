import { describe, expect, it } from 'vitest';
import { FixedStep, MAX_FRAME_MS, STEP_MS } from '../../src/engine/fixed-step';

describe('FixedStep', () => {
  it('runs one step per frame on a 60 Hz screen', () => {
    const clock = new FixedStep();
    const steps = Array.from({ length: 60 }, () => clock.advance(STEP_MS));
    expect(steps.reduce((a, b) => a + b, 0)).toBe(60);
  });

  it('runs the same number of steps per second on a 144 Hz screen', () => {
    const clock = new FixedStep();
    let total = 0;
    for (let i = 0; i < 144; i++) total += clock.advance(1000 / 144);
    expect(total).toBeGreaterThanOrEqual(59);
    expect(total).toBeLessThanOrEqual(60);
  });

  it('carries leftover time into the next frame', () => {
    const clock = new FixedStep(10);
    expect(clock.advance(15)).toBe(1);
    expect(clock.alpha).toBeCloseTo(0.5);
    expect(clock.advance(5)).toBe(1);
    expect(clock.alpha).toBeCloseTo(0);
  });

  it('caps a very long frame instead of fast-forwarding', () => {
    const clock = new FixedStep();
    expect(clock.advance(10_000)).toBe(Math.floor(MAX_FRAME_MS / STEP_MS));
  });

  it('ignores negative frame times', () => {
    const clock = new FixedStep();
    expect(clock.advance(-50)).toBe(0);
    expect(clock.alpha).toBe(0);
  });

  it('forgets leftover time on reset', () => {
    const clock = new FixedStep(10);
    clock.advance(9);
    clock.reset();
    expect(clock.advance(5)).toBe(0);
  });
});
