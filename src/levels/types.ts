import type { MaterialId } from '../sim/materials';
import type { Vec2 } from '../sim/vec';
import type { VehicleType } from '../sim/vehicles';

export interface Rect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface VehicleSpawn {
  type: VehicleType;
  /** x of the rear wheel at the start */
  x: number;
  /** seconds after the start before it drives off */
  delay: number;
}

/**
 * One level. World units are meters, y points up, the river's surface is `water`.
 * Vehicles always drive from left to right and must reach `finishX`.
 */
export interface LevelDef {
  id: string;
  name: string;
  /** One or two sentences shown when the level opens. */
  hint: string;
  budget: number;
  materials: MaterialId[];
  /** Solid ground: closed polygons, in any winding order. */
  terrain: Vec2[][];
  water: number;
  /** Fixed joints the bridge can hang from. */
  anchors: Vec2[];
  /** Joints may only be placed inside this box. */
  build: Rect;
  vehicles: VehicleSpawn[];
  finishX: number;
  /** What the camera shows when the level opens. */
  view: Rect;
  /** Seconds before an unfinished run counts as failed. */
  timeLimit: number;
}
