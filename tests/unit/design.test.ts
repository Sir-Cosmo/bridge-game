import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/levels/levels';
import {
  addMember,
  designCost,
  emptyDesign,
  removeJoint,
  removeMember,
  restoreDesign,
  setMaterial,
  type Design,
} from '../../src/sim/design';
import type { MaterialId } from '../../src/sim/materials';

const level = LEVELS[0]!; // anchors at (0, 0) and (6, 0)

function mustAdd(
  design: Design,
  from: number,
  to: { x: number; y: number } | { jointId: number },
  material: MaterialId = 'road',
) {
  const result = addMember(design, level, from, to, material);
  if (!result.ok) throw new Error(result.reason);
  return result.design;
}

describe('building', () => {
  it('starts with the anchors and nothing else', () => {
    const d = emptyDesign(level);
    expect(d.joints.map(j => [j.x, j.y, j.anchor])).toEqual([
      [0, 0, true],
      [6, 0, true],
    ]);
    expect(d.members).toEqual([]);
    expect(designCost(d)).toBe(0);
  });

  it('adds a member and a new joint, and charges for its length', () => {
    const d = mustAdd(emptyDesign(level), 0, { x: 2, y: 0 });
    expect(d.joints).toHaveLength(3);
    expect(d.members).toHaveLength(1);
    expect(designCost(d)).toBe(400); // 2 m of road at 200 per meter
  });

  it('connects to an existing joint instead of stacking a new one on it', () => {
    let d = mustAdd(emptyDesign(level), 0, { x: 2, y: 0 });
    d = mustAdd(d, 1, { x: 4, y: 0 });
    d = mustAdd(d, d.joints[2]!.id, { x: 4.05, y: 0.05 }); // close enough to the joint at (4, 0)
    expect(d.joints).toHaveLength(4);
    expect(d.members).toHaveLength(3);
  });

  it('refuses members that are too long', () => {
    const r = addMember(emptyDesign(level), level, 0, { x: 2.5, y: 0 }, 'road');
    expect(r.ok).toBe(false);
  });

  it('refuses joints inside the ground and outside the building area', () => {
    expect(addMember(emptyDesign(level), level, 0, { x: -0.4, y: -1 }, 'wood').ok).toBe(false);
    expect(addMember(emptyDesign(level), level, 0, { x: 1, y: 4.5 }, 'wood').ok).toBe(false);
  });

  it('refuses a second member between the same two joints', () => {
    let d = mustAdd(emptyDesign(level), 0, { x: 2, y: 0 });
    const id = d.joints[2]!.id;
    expect(addMember(d, level, id, { jointId: 0 }, 'wood').ok).toBe(false);
    d = mustAdd(d, id, { x: 2, y: 1.5 }, 'wood');
    expect(d.members).toHaveLength(2);
  });
});

describe('removing', () => {
  it('removes a member and the joint it leaves hanging', () => {
    const d = mustAdd(emptyDesign(level), 0, { x: 2, y: 0 });
    const after = removeMember(d, d.members[0]!.id);
    expect(after.members).toHaveLength(0);
    expect(after.joints).toHaveLength(2);
  });

  it('removes a joint with its members, but never an anchor', () => {
    let d = mustAdd(emptyDesign(level), 0, { x: 2, y: 0 });
    d = mustAdd(d, d.joints[2]!.id, { x: 4, y: 0 });
    expect(removeJoint(d, 0)).toBe(d);
    const after = removeJoint(d, d.joints[2]!.id);
    expect(after.members).toHaveLength(0);
    expect(after.joints).toHaveLength(2);
  });

  it('changes a member to a material whose maximum length allows it', () => {
    const d = mustAdd(emptyDesign(level), 0, { x: 2, y: 0 });
    const id = d.members[0]!.id;
    expect(setMaterial(d, id, 'wood').members[0]!.material).toBe('wood');
  });
});

describe('saving', () => {
  it('restores a saved design', () => {
    let d = mustAdd(emptyDesign(level), 0, { x: 2, y: 0 });
    d = mustAdd(d, d.joints[2]!.id, { x: 2, y: 1.5 }, 'wood');
    const restored = restoreDesign(level, JSON.parse(JSON.stringify(d)));
    expect(restored.members).toEqual(d.members);
    expect(restored.joints).toEqual(d.joints);
    expect(restored.nextId).toBeGreaterThan(Math.max(...d.members.map(m => m.id)));
  });

  it('ignores garbage and members of materials the level does not offer', () => {
    expect(restoreDesign(level, 'nonsense')).toEqual(emptyDesign(level));
    const steel = {
      joints: [{ id: 1000, x: 2, y: 0, anchor: false }],
      members: [{ id: 1001, a: 0, b: 1000, material: 'steel' }],
    };
    expect(restoreDesign(level, steel).members).toEqual([]);
  });
});
