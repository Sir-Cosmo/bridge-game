import { COLORS } from '../config';
import { FixedStep } from './fixed-step';
import { Input } from './input';
import type { Scene } from './scene';

/** Owns the canvas, the loop, input and the current scene. */
export class Game {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly input: Input;
  /** Size of the playing area in CSS pixels. */
  width = 0;
  height = 0;
  /** Seconds of game time since start (stops while the tab is hidden). */
  time = 0;

  private scene: Scene | null = null;
  private readonly clock = new FixedStep();
  private lastFrame = 0;
  private frameId = 0;

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot draw on a 2D canvas.');
    this.canvas = canvas;
    this.ctx = ctx;
    this.input = new Input(canvas);

    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      // don't let the time spent in a background tab pile up into one huge step
      this.lastFrame = performance.now();
      this.clock.reset();
    });
    this.resize();
  }

  get currentScene(): Scene | null {
    return this.scene;
  }

  start(first: Scene): void {
    this.setScene(first);
    this.lastFrame = performance.now();
    this.frameId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    cancelAnimationFrame(this.frameId);
  }

  setScene(next: Scene): void {
    this.scene?.exit?.(this);
    this.scene = next;
    this.canvas.dataset.scene = next.name;
    next.enter?.(this);
  }

  private readonly frame = (now: number): void => {
    const steps = this.clock.advance(now - this.lastFrame);
    this.lastFrame = now;
    const dt = this.clock.stepMs / 1000;
    for (let i = 0; i < steps; i++) {
      this.scene?.update(dt, this);
      this.input.endStep();
      this.time += dt;
    }
    this.draw();
    this.frameId = requestAnimationFrame(this.frame);
  };

  private draw(): void {
    const { ctx } = this;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, this.width, this.height);
    this.scene?.draw(ctx, this);
  }

  /** Match the canvas's pixel buffer to its size on screen, so it stays sharp on high-DPI screens. */
  private resize(): void {
    const dpr = window.devicePixelRatio || 1;
    const box = this.canvas.getBoundingClientRect();
    this.width = box.width;
    this.height = box.height;
    this.canvas.width = Math.round(box.width * dpr);
    this.canvas.height = Math.round(box.height * dpr);
    this.scene?.resize?.(this);
  }

  /** Device pixels per CSS pixel. */
  get dpr(): number {
    return window.devicePixelRatio || 1;
  }
}
