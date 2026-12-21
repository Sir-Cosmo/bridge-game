/** 60 simulation steps per second, whatever the screen's refresh rate. */
export const STEP_MS = 1000 / 60;

/** A frame longer than this (a background tab, a breakpoint) counts as this long, so the game never fast-forwards. */
export const MAX_FRAME_MS = 250;

/**
 * Turns real frame times into a whole number of fixed simulation steps.
 * Game logic then runs at the same speed on a 60 Hz laptop and a 144 Hz phone,
 * and behaves the same every time, which keeps it testable.
 */
export class FixedStep {
  readonly stepMs: number;
  readonly maxFrameMs: number;
  private carry = 0;

  constructor(stepMs = STEP_MS, maxFrameMs = MAX_FRAME_MS) {
    this.stepMs = stepMs;
    this.maxFrameMs = maxFrameMs;
  }

  /** How many update steps to run for a frame that took `frameMs` milliseconds. */
  advance(frameMs: number): number {
    this.carry += Math.min(Math.max(frameMs, 0), this.maxFrameMs);
    const steps = Math.floor(this.carry / this.stepMs);
    this.carry -= steps * this.stepMs;
    return steps;
  }

  /** How far the clock is between the last step and the next one, from 0 to 1, for smooth drawing. */
  get alpha(): number {
    return this.carry / this.stepMs;
  }

  reset(): void {
    this.carry = 0;
  }
}
