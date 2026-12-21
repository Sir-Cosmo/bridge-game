import { vec, type Vec2 } from '../sim/vec';
import type { LevelDef } from './types';

/** How deep the ground polygons reach; far below anything visible. */
const DEEP = -30;
/** How far the banks reach to the sides. */
const FAR = 60;

/** The bank the vehicles start on: flat top at `top`, a straight cliff to `top - 3`, then rough rock. */
function leftBank(edge: number, top: number): Vec2[] {
  return [
    vec(edge - FAR, top),
    vec(edge, top),
    vec(edge, top - 3),
    vec(edge + 0.6, top - 4.5),
    vec(edge + 1.4, DEEP),
    vec(edge - FAR, DEEP),
  ];
}

function rightBank(edge: number, top: number): Vec2[] {
  return [
    vec(edge, top),
    vec(edge + FAR, top),
    vec(edge + FAR, DEEP),
    vec(edge - 1.4, DEEP),
    vec(edge - 0.6, top - 4.5),
    vec(edge, top - 3),
  ];
}

/** A rock in the river with a flat top from x0 to x1. */
function pillar(x0: number, x1: number, top: number): Vec2[] {
  return [
    vec(x0, top),
    vec(x1, top),
    vec(x1 + 0.4, top - 1.5),
    vec(x1 + 1.2, DEEP),
    vec(x0 - 1.2, DEEP),
    vec(x0 - 0.4, top - 1.5),
  ];
}

/** The river bed, for looks: a shallow U between the banks. */
function bed(x0: number, x1: number, y: number): Vec2[] {
  return [
    vec(x0 - 2, y + 1.5),
    vec(x0 + 2, y),
    vec(x1 - 2, y),
    vec(x1 + 2, y + 1.5),
    vec(x1 + 2, DEEP),
    vec(x0 - 2, DEEP),
  ];
}

export const LEVELS: LevelDef[] = [
  {
    id: 'first-crossing',
    name: 'First Crossing',
    hint: 'Drag from a red anchor to build. Road carries the car, but sags on its own: hold it up with wood. Triangles are strong.',
    budget: 4500,
    materials: ['road', 'wood'],
    terrain: [leftBank(0, 0), rightBank(6, 0), bed(0, 6, -5)],
    water: -2.5,
    anchors: [vec(0, 0), vec(6, 0)],
    build: { minX: -0.5, maxX: 6.5, minY: -2.5, maxY: 4 },
    vehicles: [{ type: 'car', x: -8, delay: 0.5 }],
    finishX: 10,
    view: { minX: -9, maxX: 14, minY: -4.5, maxY: 5 },
    timeLimit: 25,
  },
  {
    id: 'over-the-river',
    name: 'Over the River',
    hint: 'A longer span sags more. The anchors low on the cliffs can carry supports from below.',
    budget: 7500,
    materials: ['road', 'wood'],
    terrain: [leftBank(0, 0), rightBank(10, 0), bed(0, 10, -6)],
    water: -4,
    anchors: [vec(0, 0), vec(10, 0), vec(0, -2.5), vec(10, -2.5)],
    build: { minX: -0.5, maxX: 10.5, minY: -4, maxY: 4 },
    vehicles: [{ type: 'car', x: -8, delay: 0.5 }],
    finishX: 14,
    view: { minX: -9, maxX: 18, minY: -6, maxY: 5 },
    timeLimit: 25,
  },
  {
    id: 'stepping-stone',
    name: 'Stepping Stone',
    hint: 'Steel is strong and reaches 4 m. The rock in the middle is solid ground: use it.',
    budget: 13000,
    materials: ['road', 'wood', 'steel'],
    terrain: [leftBank(0, 0), rightBank(16, 0), pillar(7, 9, -2), bed(0, 16, -7)],
    water: -4,
    anchors: [vec(0, 0), vec(16, 0), vec(0, -2.5), vec(16, -2.5), vec(7, -2), vec(9, -2)],
    build: { minX: -0.5, maxX: 16.5, minY: -4, maxY: 5 },
    vehicles: [{ type: 'car', x: -8, delay: 0.5 }],
    finishX: 20,
    view: { minX: -9, maxX: 24, minY: -6, maxY: 6 },
    timeLimit: 30,
  },
  {
    id: 'heavy-load',
    name: 'Heavy Load',
    hint: 'A four-tonne truck. Ordinary road will snap under it: try reinforced road and a steel truss.',
    budget: 19500,
    materials: ['road', 'reinforced', 'wood', 'steel'],
    terrain: [leftBank(0, 0), rightBank(12, 0), bed(0, 12, -7)],
    water: -4.5,
    anchors: [vec(0, 0), vec(12, 0), vec(0, -3), vec(12, -3)],
    build: { minX: -0.5, maxX: 12.5, minY: -4.5, maxY: 5 },
    vehicles: [{ type: 'truck', x: -10, delay: 0.5 }],
    finishX: 16,
    view: { minX: -11, maxX: 21, minY: -6.5, maxY: 6 },
    timeLimit: 35,
  },
  {
    id: 'hanging-on',
    name: 'Hanging On',
    hint: 'Too far for a truss alone. Ropes only pull, so hang the road from the tall pylons.',
    budget: 13000,
    materials: ['road', 'wood', 'steel', 'rope'],
    terrain: [leftBank(0, 0), rightBank(18, 0), bed(0, 18, -8)],
    water: -5,
    anchors: [vec(0, 0), vec(18, 0), vec(-1, 7), vec(19, 7)],
    build: { minX: -1.5, maxX: 19.5, minY: -5, maxY: 8 },
    vehicles: [
      { type: 'car', x: -8, delay: 0.5 },
      { type: 'van', x: -14, delay: 1.5 },
    ],
    finishX: 22,
    view: { minX: -15, maxX: 27, minY: -7, maxY: 10 },
    timeLimit: 40,
  },
  {
    id: 'up-the-hill',
    name: 'Up the Hill',
    hint: 'The far bank is higher. Keep the road gentle: a steep ramp is hard to climb.',
    budget: 10500,
    materials: ['road', 'wood', 'steel'],
    terrain: [leftBank(0, 0), rightBank(12, 2.5), bed(0, 12, -7)],
    water: -4,
    anchors: [vec(0, 0), vec(12, 2.5), vec(0, -2.5), vec(12, -0.5)],
    build: { minX: -0.5, maxX: 12.5, minY: -4, maxY: 6 },
    vehicles: [
      { type: 'car', x: -8, delay: 0.5 },
      { type: 'van', x: -14, delay: 1.5 },
    ],
    finishX: 16,
    view: { minX: -15, maxX: 20, minY: -6, maxY: 8 },
    timeLimit: 35,
  },
  {
    id: 'rush-hour',
    name: 'Rush Hour',
    hint: 'Three vehicles at once, the truck last. The bridge must carry them all together.',
    budget: 25000,
    materials: ['road', 'reinforced', 'wood', 'steel', 'rope'],
    terrain: [leftBank(0, 0), rightBank(14, 0), bed(0, 14, -7)],
    water: -4.5,
    anchors: [vec(0, 0), vec(14, 0), vec(0, -3), vec(14, -3)],
    build: { minX: -0.5, maxX: 14.5, minY: -4.5, maxY: 6 },
    vehicles: [
      { type: 'car', x: -7, delay: 0.5 },
      { type: 'van', x: -12, delay: 1.2 },
      { type: 'truck', x: -19, delay: 2 },
    ],
    finishX: 18,
    view: { minX: -20, maxX: 23, minY: -6.5, maxY: 7 },
    timeLimit: 45,
  },
  {
    id: 'the-long-span',
    name: 'The Long Span',
    hint: 'The big one: 28 m, a car and a truck. The rock halfway across is your friend.',
    budget: 50000,
    materials: ['road', 'reinforced', 'wood', 'steel', 'rope'],
    terrain: [leftBank(0, 0), rightBank(28, 0), pillar(13, 15, -3), bed(0, 28, -9)],
    water: -5,
    anchors: [vec(0, 0), vec(28, 0), vec(0, -3), vec(28, -3), vec(13, -3), vec(15, -3), vec(-1, 7), vec(29, 7)],
    build: { minX: -1.5, maxX: 29.5, minY: -5, maxY: 8 },
    vehicles: [
      { type: 'car', x: -8, delay: 0.5 },
      { type: 'truck', x: -16, delay: 1 },
    ],
    finishX: 32,
    view: { minX: -17, maxX: 37, minY: -7, maxY: 10 },
    timeLimit: 55,
  },
];

export function levelIndex(id: string): number {
  return LEVELS.findIndex(l => l.id === id);
}
