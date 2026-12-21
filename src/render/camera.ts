import type { Rect } from '../levels/types';
import type { Vec2 } from '../sim/vec';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Maps world meters (y up) to CSS pixels on the canvas (y down). */
export class Camera {
  /** world point at the centre of the screen */
  x = 0;
  y = 0;
  /** pixels per meter */
  zoom = 40;
  width = 1;
  height = 1;
  minZoom = 8;
  maxZoom = 160;

  setViewport(width: number, height: number): void {
    this.width = Math.max(width, 1);
    this.height = Math.max(height, 1);
  }

  toScreen(wx: number, wy: number): Vec2 {
    return { x: (wx - this.x) * this.zoom + this.width / 2, y: this.height / 2 - (wy - this.y) * this.zoom };
  }

  toWorld(sx: number, sy: number): Vec2 {
    return { x: (sx - this.width / 2) / this.zoom + this.x, y: (this.height / 2 - sy) / this.zoom + this.y };
  }

  /** Shows the whole rectangle in the part of the screen the insets leave free. */
  fit(rect: Rect, insets: Insets): void {
    const w = Math.max(this.width - insets.left - insets.right, 50);
    const h = Math.max(this.height - insets.top - insets.bottom, 50);
    this.zoom = Math.min(w / (rect.maxX - rect.minX), h / (rect.maxY - rect.minY));
    this.minZoom = this.zoom * 0.5;
    this.maxZoom = Math.max(this.zoom * 4, 60);
    // centre the rectangle in the free area, not in the whole screen
    const cx = (rect.minX + rect.maxX) / 2;
    const cy = (rect.minY + rect.maxY) / 2;
    this.x = cx - (insets.left - insets.right) / 2 / this.zoom;
    this.y = cy + (insets.top - insets.bottom) / 2 / this.zoom;
  }

  /** Zooms by `factor`, keeping the world point under (sx, sy) where it is. */
  zoomAt(sx: number, sy: number, factor: number): void {
    const before = this.toWorld(sx, sy);
    this.zoom = Math.min(Math.max(this.zoom * factor, this.minZoom), this.maxZoom);
    const after = this.toWorld(sx, sy);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
  }

  /** Moves the view by a drag of (dx, dy) screen pixels. */
  panBy(dx: number, dy: number): void {
    this.x -= dx / this.zoom;
    this.y += dy / this.zoom;
  }

  /** Keeps the screen centre inside `rect`, so the level can't be dragged out of sight. */
  clampTo(rect: Rect): void {
    this.x = Math.min(Math.max(this.x, rect.minX), rect.maxX);
    this.y = Math.min(Math.max(this.y, rect.minY), rect.maxY);
  }

  /** The canvas transform that lets drawing code use world meters directly. */
  worldTransform(dpr: number): [number, number, number, number, number, number] {
    const z = this.zoom * dpr;
    return [z, 0, 0, -z, (this.width / 2 - this.x * this.zoom) * dpr, (this.height / 2 + this.y * this.zoom) * dpr];
  }
}
