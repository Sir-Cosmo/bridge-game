import type { Game } from './game';

/**
 * One screen of the game: the title screen, a level, a menu.
 * The game runs exactly one scene at a time; switch with `game.setScene(...)`.
 */
export interface Scene {
  /** Short id, shown as `data-scene` on the canvas so tests can see where the game is. */
  readonly name: string;
  /** Called once when the scene becomes the current one. */
  enter?(game: Game): void;
  /** Called once when another scene replaces this one. */
  exit?(game: Game): void;
  /** Advance the game by one fixed step. `dt` is in seconds (1/60). */
  update(dt: number, game: Game): void;
  /** Draw the current state. Coordinates are CSS pixels; the canvas is already cleared and scaled. */
  draw(ctx: CanvasRenderingContext2D, game: Game): void;
  /** Called after the window changed size (`game.width` and `game.height` are already updated). */
  resize?(game: Game): void;
}
