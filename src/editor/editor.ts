import type { LevelDef, Rect } from '../levels/types';
import type { Camera } from '../render/camera';
import type { EditorOverlay } from '../render/world-renderer';
import {
  addMember,
  emptyDesign,
  findJointNear,
  getJoint,
  JOINT_MERGE,
  memberCost,
  removeJoint,
  removeMember,
  type BuildTarget,
  type Design,
  type DesignJoint,
} from '../sim/design';
import { MATERIALS, type MaterialId } from '../sim/materials';
import { capture } from '../engine/input';
import { dist, distToSegment, type Vec2 } from '../sim/vec';

export type Tool = 'build' | 'erase';

/** New joints snap to this grid (meters) unless Shift is held. */
export const GRID = 0.5;
const PICK_PX = { mouse: 14, touch: 26 };
const MEMBER_PICK_PX = { mouse: 8, touch: 16 };
const UNDO_LIMIT = 200;
/** A press that moves less than this (px) is a click, not a drag. */
const CLICK_SLOP = 5;

export interface EditorEvents {
  /** The design changed (built, erased, undone…). */
  change(design: Design): void;
  built(): void;
  erased(): void;
  /** Something the player tried could not be done, and why. */
  refused(reason: string): void;
}

interface Drag {
  pointerId: number;
  from: number;
  target: BuildTarget | null;
  startX: number;
  startY: number;
  moved: boolean;
}

interface Pan {
  pointerId: number;
  x: number;
  y: number;
  travelled: number;
}

/**
 * Turns pointer input on the canvas into building, erasing, panning and zooming.
 * In 'view' mode (while a test runs) it only pans and zooms.
 */
export class Editor {
  design: Design;
  material: MaterialId;
  tool: Tool = 'build';
  mode: 'build' | 'view' = 'build';
  readonly overlay: EditorOverlay = { hoverJoint: null, hoverMember: null, erasing: false, preview: null };

  private readonly level: LevelDef;
  private readonly camera: Camera;
  private readonly canvas: HTMLCanvasElement;
  private readonly events: EditorEvents;
  private readonly bounds: Rect;
  private undoStack: Design[] = [];
  private redoStack: Design[] = [];
  private drag: Drag | null = null;
  private pan: Pan | null = null;
  private readonly pointers = new Map<number, Vec2>();
  private pinch: { dist: number; x: number; y: number } | null = null;
  private readonly cleanup: (() => void)[] = [];

  constructor(level: LevelDef, design: Design, camera: Camera, canvas: HTMLCanvasElement, events: EditorEvents) {
    this.level = level;
    this.design = design;
    this.camera = camera;
    this.canvas = canvas;
    this.events = events;
    this.material = level.materials[0]!;
    const v = level.view;
    this.bounds = { minX: v.minX - 6, maxX: v.maxX + 6, minY: v.minY - 4, maxY: v.maxY + 4 };

    this.listen(canvas, 'pointerdown', e => this.onDown(e as PointerEvent));
    this.listen(canvas, 'pointermove', e => this.onMove(e as PointerEvent));
    this.listen(canvas, 'pointerup', e => this.onUp(e as PointerEvent, false));
    this.listen(canvas, 'pointercancel', e => this.onUp(e as PointerEvent, true));
    this.listen(canvas, 'pointerleave', () => {
      if (!this.drag) this.clearHover();
    });
    this.listen(canvas, 'wheel', e => this.onWheel(e as WheelEvent), { passive: false });
    this.listen(canvas, 'contextmenu', e => e.preventDefault());
  }

  destroy(): void {
    for (const off of this.cleanup) off();
    this.cleanup.length = 0;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  get busy(): boolean {
    return this.drag !== null;
  }

  undo(): void {
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.redoStack.push(this.design);
    this.design = prev;
    this.events.change(this.design);
  }

  redo(): void {
    const next = this.redoStack.pop();
    if (!next) return;
    this.undoStack.push(this.design);
    this.design = next;
    this.events.change(this.design);
  }

  clear(): void {
    if (this.design.members.length === 0) return;
    this.apply(emptyDesign(this.level));
  }

  setMode(mode: 'build' | 'view'): void {
    this.mode = mode;
    this.cancelDrag();
    this.clearHover();
  }

  /** Deletes whatever joint or member is under the pointer, if any (keyboard Delete). */
  eraseHovered(): void {
    if (this.overlay.hoverJoint !== null) {
      const next = removeJoint(this.design, this.overlay.hoverJoint);
      if (next !== this.design) this.commitErase(next);
    } else if (this.overlay.hoverMember !== null) {
      this.commitErase(removeMember(this.design, this.overlay.hoverMember));
    }
  }

  // ── pointer handling ─────────────────────────────────────────────────────

  private onDown(e: PointerEvent): void {
    const pos = this.local(e);
    this.pointers.set(e.pointerId, pos);
    capture(this.canvas, e.pointerId);

    if (this.pointers.size === 2) {
      // second finger: pinch and two-finger pan, and forget any half-built member
      this.cancelDrag();
      this.pan = null;
      const [a, b] = [...this.pointers.values()] as [Vec2, Vec2];
      this.pinch = { dist: dist(a, b), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      return;
    }
    if (this.pointers.size > 2) return;

    const touch = e.pointerType === 'touch';
    if (this.mode === 'build') {
      const erase = e.button === 2 || (e.button === 0 && this.tool === 'erase');
      if (erase) {
        if (this.eraseAt(pos, touch)) return;
      } else if (e.button === 0) {
        const joint = this.pickJoint(pos, touch);
        if (joint) {
          this.drag = {
            pointerId: e.pointerId,
            from: joint.id,
            target: null,
            startX: pos.x,
            startY: pos.y,
            moved: false,
          };
          this.updateDrag(pos, e.shiftKey, touch);
          return;
        }
      }
    }
    this.pan = { pointerId: e.pointerId, x: pos.x, y: pos.y, travelled: 0 };
  }

  private onMove(e: PointerEvent): void {
    const pos = this.local(e);
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, pos);
    const touch = e.pointerType === 'touch';

    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()] as [Vec2, Vec2];
      const d = dist(a, b);
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      if (this.pinch.dist > 0) this.camera.zoomAt(cx, cy, d / this.pinch.dist);
      this.camera.panBy(cx - this.pinch.x, cy - this.pinch.y);
      this.camera.clampTo(this.bounds);
      this.pinch = { dist: d, x: cx, y: cy };
      return;
    }

    if (this.drag && e.pointerId === this.drag.pointerId) {
      if (Math.hypot(pos.x - this.drag.startX, pos.y - this.drag.startY) > CLICK_SLOP) this.drag.moved = true;
      this.updateDrag(pos, e.shiftKey, touch);
      return;
    }

    if (this.pan && e.pointerId === this.pan.pointerId) {
      const dx = pos.x - this.pan.x;
      const dy = pos.y - this.pan.y;
      this.pan.travelled += Math.hypot(dx, dy);
      this.camera.panBy(dx, dy);
      this.camera.clampTo(this.bounds);
      this.pan.x = pos.x;
      this.pan.y = pos.y;
      return;
    }

    if (this.mode === 'build' && !touch) this.updateHover(pos, (e.buttons & 2) !== 0);
  }

  private onUp(e: PointerEvent, cancelled: boolean): void {
    this.pointers.delete(e.pointerId);
    if (this.pinch && this.pointers.size < 2) {
      this.pinch = null;
      this.pan = null;
    }
    if (this.drag && e.pointerId === this.drag.pointerId) {
      if (!cancelled) this.commitDrag();
      this.cancelDrag();
    }
    if (this.pan && e.pointerId === this.pan.pointerId) this.pan = null;
    if (this.mode === 'build' && e.pointerType !== 'touch') this.updateHover(this.local(e), false);
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault();
    const pos = this.local(e);
    // trackpads send small, frequent deltas; mouse wheels large ones
    const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    this.camera.zoomAt(pos.x, pos.y, Math.exp(-delta * 0.0015));
    this.camera.clampTo(this.bounds);
  }

  // ── building ─────────────────────────────────────────────────────────────

  private updateDrag(pos: Vec2, free: boolean, touch: boolean): void {
    const drag = this.drag;
    if (!drag) return;
    const from = getJoint(this.design, drag.from);
    if (!from) return;
    const mat = MATERIALS[this.material];
    const raw = this.camera.toWorld(pos.x, pos.y);

    let target: BuildTarget;
    let to: Vec2;
    const near = this.pickJoint(pos, touch, from.id);
    if (near && dist(from, near) <= mat.maxLength + 1e-6) {
      target = { jointId: near.id };
      to = near;
    } else {
      let p = free ? raw : snap(raw);
      if (dist(from, p) > mat.maxLength) {
        // too far: stop at the material's reach, on the grid if a grid point is in reach
        const d = dist(from, raw) || 1;
        p = { x: from.x + ((raw.x - from.x) / d) * mat.maxLength, y: from.y + ((raw.y - from.y) / d) * mat.maxLength };
        const g = snap(p);
        if (!free && dist(from, g) <= mat.maxLength) p = g;
      }
      p = { x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000 };
      const existing = findJointNear(this.design, p, JOINT_MERGE);
      target = existing && existing.id !== from.id ? { jointId: existing.id } : p;
      to = existing ?? p;
    }

    drag.target = target;
    const result = addMember(this.design, this.level, from.id, target, this.material);
    const length = dist(from, to);
    this.overlay.preview = {
      from,
      to,
      material: this.material,
      valid: result.ok,
      reason: result.ok ? '' : result.reason,
      length,
      cost: memberCost(this.material, length),
    };
    this.overlay.hoverJoint = 'jointId' in target ? target.jointId : null;
    this.overlay.hoverMember = null;
  }

  private commitDrag(): void {
    const drag = this.drag;
    if (!drag || !drag.target) return;
    const preview = this.overlay.preview;
    if (!drag.moved && (!preview || preview.length < 0.3)) return; // a click on a joint, not a build
    const result = addMember(this.design, this.level, drag.from, drag.target, this.material);
    if (result.ok) {
      this.apply(result.design);
      this.events.built();
    } else if (drag.moved && result.reason !== 'Too short') {
      this.events.refused(result.reason);
    }
  }

  private cancelDrag(): void {
    this.drag = null;
    this.overlay.preview = null;
  }

  private eraseAt(pos: Vec2, touch: boolean): boolean {
    const joint = this.pickJoint(pos, touch);
    if (joint && !joint.anchor) {
      this.commitErase(removeJoint(this.design, joint.id));
      return true;
    }
    const member = this.pickMember(pos, touch);
    if (member !== null) {
      this.commitErase(removeMember(this.design, member));
      return true;
    }
    return false;
  }

  private commitErase(next: Design): void {
    this.apply(next);
    this.events.erased();
    this.clearHover();
  }

  private apply(next: Design): void {
    this.undoStack.push(this.design);
    if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
    this.redoStack = [];
    this.design = next;
    this.events.change(next);
  }

  // ── picking ──────────────────────────────────────────────────────────────

  private updateHover(pos: Vec2, rightButton: boolean): void {
    const joint = this.pickJoint(pos, false);
    const erasing = this.tool === 'erase' || rightButton;
    this.overlay.erasing = erasing;
    // in build mode only joints you can build from light up; when erasing, anchors can't be erased
    this.overlay.hoverJoint = joint && !(erasing && joint.anchor) ? joint.id : null;
    this.overlay.hoverMember = this.overlay.hoverJoint === null ? this.pickMember(pos, false) : null;
    this.canvas.style.cursor =
      this.overlay.hoverJoint !== null || (erasing && this.overlay.hoverMember !== null) ? 'pointer' : 'default';
  }

  private clearHover(): void {
    this.overlay.hoverJoint = null;
    this.overlay.hoverMember = null;
    this.canvas.style.cursor = 'default';
  }

  private pickJoint(pos: Vec2, touch: boolean, exclude?: number): DesignJoint | undefined {
    const radius = touch ? PICK_PX.touch : PICK_PX.mouse;
    let best: DesignJoint | undefined;
    let bestD = radius;
    for (const j of this.design.joints) {
      if (j.id === exclude) continue;
      const s = this.camera.toScreen(j.x, j.y);
      const d = Math.hypot(s.x - pos.x, s.y - pos.y);
      if (d <= bestD) {
        best = j;
        bestD = d;
      }
    }
    return best;
  }

  private pickMember(pos: Vec2, touch: boolean): number | null {
    let best: number | null = null;
    let bestD = touch ? MEMBER_PICK_PX.touch : MEMBER_PICK_PX.mouse;
    for (const m of this.design.members) {
      const a = getJoint(this.design, m.a);
      const b = getJoint(this.design, m.b);
      if (!a || !b) continue;
      const sa = this.camera.toScreen(a.x, a.y);
      const sb = this.camera.toScreen(b.x, b.y);
      const extra = (MATERIALS[m.material].width * this.camera.zoom) / 2;
      const d = distToSegment(pos, sa, sb) - extra;
      if (d <= bestD) {
        best = m.id;
        bestD = d;
      }
    }
    return best;
  }

  private local(e: MouseEvent): Vec2 {
    const box = this.canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }

  private listen(target: EventTarget, type: string, fn: (e: Event) => void, options?: AddEventListenerOptions): void {
    target.addEventListener(type, fn, options);
    this.cleanup.push(() => target.removeEventListener(type, fn, options));
  }
}

function snap(p: Vec2): Vec2 {
  return { x: Math.round(p.x / GRID) * GRID, y: Math.round(p.y / GRID) * GRID };
}
