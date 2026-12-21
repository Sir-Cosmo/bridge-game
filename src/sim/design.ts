import type { LevelDef } from '../levels/types';
import { MATERIALS, type MaterialId } from './materials';
import { dist, distToSegment, pointInPolygon, type Vec2 } from './vec';

/**
 * The bridge as the player built it: joints and the members between them.
 * Plain data, so it can be copied for undo and saved as JSON.
 * Anchors are joints too (ids 0…n-1, in the level's order); the player can't move or delete them.
 */
export interface DesignJoint {
  id: number;
  x: number;
  y: number;
  anchor: boolean;
}

export interface DesignMember {
  id: number;
  a: number;
  b: number;
  material: MaterialId;
}

export interface Design {
  joints: DesignJoint[];
  members: DesignMember[];
  nextId: number;
}

/** Shortest member worth building, in meters. */
export const MIN_LENGTH = 0.25;
/** Two joints closer than this are the same joint. */
export const JOINT_MERGE = 0.15;

export function emptyDesign(level: LevelDef): Design {
  return {
    joints: level.anchors.map((p, id) => ({ id, x: p.x, y: p.y, anchor: true })),
    members: [],
    nextId: Math.max(1000, level.anchors.length),
  };
}

export function getJoint(design: Design, id: number): DesignJoint | undefined {
  return design.joints.find(j => j.id === id);
}

export function memberLength(design: Design, m: DesignMember): number {
  const a = getJoint(design, m.a);
  const b = getJoint(design, m.b);
  return a && b ? dist(a, b) : 0;
}

export function memberCost(material: MaterialId, length: number): number {
  return Math.round(MATERIALS[material].costPerMeter * length);
}

export function designCost(design: Design): number {
  return design.members.reduce((sum, m) => sum + memberCost(m.material, memberLength(design, m)), 0);
}

export function findJointNear(design: Design, p: Vec2, radius: number): DesignJoint | undefined {
  let best: DesignJoint | undefined;
  let bestD = radius;
  for (const j of design.joints) {
    const d = dist(j, p);
    if (d <= bestD) {
      best = j;
      bestD = d;
    }
  }
  return best;
}

/** Why a new joint can't go at p, or null when it can. */
export function jointProblem(level: LevelDef, p: Vec2): string | null {
  const { build } = level;
  if (p.x < build.minX || p.x > build.maxX || p.y < build.minY || p.y > build.maxY) return 'Outside the building area';
  if (insideGround(level, p)) return 'Joints cannot go inside the ground';
  return null;
}

/** Is p buried in the ground? A point on the surface (within a few cm) is not. */
export function insideGround(level: LevelDef, p: Vec2): boolean {
  return level.terrain.some(
    poly =>
      pointInPolygon(p, poly) && poly.every((a, i) => distToSegment(p, a, poly[(i + 1) % poly.length]!) > SURFACE),
  );
}

/** How close to the ground's edge a point counts as on the surface, in meters. */
const SURFACE = 0.05;

export type BuildTarget = { jointId: number } | Vec2;

export type BuildResult = { ok: true; design: Design; memberId: number } | { ok: false; reason: string };

/** Adds a member from an existing joint to another joint or to a new joint at a point. */
export function addMember(
  design: Design,
  level: LevelDef,
  fromId: number,
  target: BuildTarget,
  material: MaterialId,
): BuildResult {
  const from = getJoint(design, fromId);
  if (!from) return { ok: false, reason: 'No joint to build from' };

  let to: DesignJoint | undefined;
  let point: Vec2;
  if ('jointId' in target) {
    to = getJoint(design, target.jointId);
    if (!to) return { ok: false, reason: 'No joint there' };
    point = to;
  } else {
    to = findJointNear(design, target, JOINT_MERGE);
    point = target;
  }

  const end: Vec2 = to ?? point;
  const length = dist(from, end);
  if (to?.id === from.id || length < MIN_LENGTH) return { ok: false, reason: 'Too short' };
  if (length > MATERIALS[material].maxLength + 1e-6)
    return { ok: false, reason: `${MATERIALS[material].name} is at most ${MATERIALS[material].maxLength} m long` };

  if (to) {
    const toId = to.id;
    const duplicate = design.members.some(m => (m.a === fromId && m.b === toId) || (m.a === toId && m.b === fromId));
    if (duplicate) return { ok: false, reason: 'These joints are already connected' };
  } else {
    const problem = jointProblem(level, end);
    if (problem) return { ok: false, reason: problem };
  }

  let nextId = design.nextId;
  const joints = design.joints.slice();
  let toId: number;
  if (to) {
    toId = to.id;
  } else {
    toId = nextId++;
    joints.push({ id: toId, x: round(end.x), y: round(end.y), anchor: false });
  }
  const memberId = nextId++;
  const members = [...design.members, { id: memberId, a: fromId, b: toId, material }];
  return { ok: true, design: { joints, members, nextId }, memberId };
}

/** Removes a member, and any joint that it leaves unconnected. */
export function removeMember(design: Design, memberId: number): Design {
  const members = design.members.filter(m => m.id !== memberId);
  return pruneJoints({ ...design, members });
}

/** Removes a joint and every member attached to it. Anchors stay. */
export function removeJoint(design: Design, jointId: number): Design {
  const joint = getJoint(design, jointId);
  if (!joint || joint.anchor) return design;
  const members = design.members.filter(m => m.a !== jointId && m.b !== jointId);
  return pruneJoints({ ...design, members });
}

/** Changes the material of a member, if the new material allows its length. */
export function setMaterial(design: Design, memberId: number, material: MaterialId): Design {
  const member = design.members.find(m => m.id === memberId);
  if (!member || memberLength(design, member) > MATERIALS[material].maxLength + 1e-6) return design;
  return { ...design, members: design.members.map(m => (m.id === memberId ? { ...m, material } : m)) };
}

function pruneJoints(design: Design): Design {
  const used = new Set<number>();
  for (const m of design.members) {
    used.add(m.a);
    used.add(m.b);
  }
  return { ...design, joints: design.joints.filter(j => j.anchor || used.has(j.id)) };
}

/** Reads a saved design back, keeping only what still fits the level (anchors come from the level). */
export function restoreDesign(level: LevelDef, saved: unknown): Design {
  const fresh = emptyDesign(level);
  if (!saved || typeof saved !== 'object') return fresh;
  const s = saved as Partial<Design>;
  if (!Array.isArray(s.joints) || !Array.isArray(s.members)) return fresh;

  const joints = [...fresh.joints];
  const ids = new Set(joints.map(j => j.id));
  for (const j of s.joints) {
    if (!j || j.anchor || typeof j.id !== 'number' || ids.has(j.id)) continue;
    if (!Number.isFinite(j.x) || !Number.isFinite(j.y) || jointProblem(level, j)) continue;
    joints.push({ id: j.id, x: j.x, y: j.y, anchor: false });
    ids.add(j.id);
  }
  const members: DesignMember[] = [];
  for (const m of s.members) {
    if (!m || !ids.has(m.a) || !ids.has(m.b) || !(m.material in MATERIALS) || !level.materials.includes(m.material))
      continue;
    members.push({ id: m.id, a: m.a, b: m.b, material: m.material });
  }
  const design = pruneJoints({ joints, members, nextId: fresh.nextId });
  const maxId = Math.max(fresh.nextId - 1, ...design.joints.map(j => j.id), ...design.members.map(m => m.id));
  return { ...design, nextId: maxId + 1 };
}

/** A member as plain coordinates: from (x1, y1) to (x2, y2). */
export type Segment = [x1: number, y1: number, x2: number, y2: number, material: MaterialId];

/**
 * Builds a design from line segments the way a player would: each segment starts at an anchor or at
 * the end of an earlier one (either end may come first). Throws when the editor would refuse a segment.
 */
export function designFromSegments(level: LevelDef, segments: Segment[]): Design {
  let design = emptyDesign(level);
  for (const [x1, y1, x2, y2, material] of segments) {
    let from = findJointNear(design, { x: x1, y: y1 }, 0.01);
    let to: Vec2 = { x: x2, y: y2 };
    if (!from) {
      from = findJointNear(design, { x: x2, y: y2 }, 0.01);
      to = { x: x1, y: y1 };
    }
    if (!from) throw new Error(`No joint at (${x1}, ${y1}) or (${x2}, ${y2}) to build from`);
    const result = addMember(design, level, from.id, to, material);
    if (!result.ok) throw new Error(`Cannot build (${x1}, ${y1})–(${x2}, ${y2}) ${material}: ${result.reason}`);
    design = result.design;
  }
  return design;
}

function round(v: number): number {
  return Math.round(v * 1000) / 1000;
}
