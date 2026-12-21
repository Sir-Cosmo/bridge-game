/** Keys whose browser default (scrolling, mostly) the game switches off. */
const GAME_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

export interface Pointer {
  /** Position in CSS pixels from the canvas's top-left corner. */
  x: number;
  y: number;
  down: boolean;
}

/**
 * Keyboard and pointer (mouse, touch, pen) state for the game loop.
 *
 * Keys are named by `KeyboardEvent.code`, the key's position, so WASD stays WASD
 * on a Swiss QWERTZ or a French AZERTY keyboard.
 */
export class Input {
  readonly pointer: Pointer = { x: 0, y: 0, down: false };
  private readonly held = new Set<string>();
  private readonly pressed = new Set<string>();
  private tapped = false;

  constructor(target: HTMLElement) {
    window.addEventListener('keydown', e => {
      if (!e.repeat) this.pressed.add(e.code);
      this.held.add(e.code);
      // leave Space and arrows alone while a button has focus, so keyboard users can press it
      const onControl = e.target instanceof HTMLElement && e.target.closest('button, input, select, textarea, a');
      if (GAME_KEYS.has(e.code) && !onControl) e.preventDefault();
    });
    window.addEventListener('keyup', e => this.held.delete(e.code));
    // a key released while the window is in the background would otherwise stay held forever
    window.addEventListener('blur', () => {
      this.held.clear();
      this.pointer.down = false;
    });

    const place = (e: PointerEvent) => {
      const box = target.getBoundingClientRect();
      this.pointer.x = e.clientX - box.left;
      this.pointer.y = e.clientY - box.top;
    };
    target.addEventListener('pointerdown', e => {
      place(e);
      this.pointer.down = true;
      this.tapped = true;
      capture(target, e.pointerId);
    });
    target.addEventListener('pointermove', place);
    const release = () => {
      this.pointer.down = false;
    };
    target.addEventListener('pointerup', release);
    target.addEventListener('pointercancel', release);
  }

  /** Is any of these keys held down right now? */
  isDown(...codes: string[]): boolean {
    return codes.some(code => this.held.has(code));
  }

  /** Was any of these keys pressed since the last update step? */
  wasPressed(...codes: string[]): boolean {
    return codes.some(code => this.pressed.has(code));
  }

  /** Was the canvas clicked or tapped since the last update step? */
  wasTapped(): boolean {
    return this.tapped;
  }

  /** Called by the game after every update step. */
  endStep(): void {
    this.pressed.clear();
    this.tapped = false;
  }
}

/** Keeps pointer events coming to `el` while the button is held, even off its edge. Harmless if refused. */
export function capture(el: Element, pointerId: number): void {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // the pointer is already gone, or was never a real one
  }
}
