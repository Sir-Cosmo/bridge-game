export type MaterialId = 'road' | 'reinforced' | 'wood' | 'steel' | 'rope';

export interface Material {
  id: MaterialId;
  name: string;
  /** What the player reads in the toolbar tooltip. */
  blurb: string;
  costPerMeter: number;
  /** Longest member the player may build, in meters. */
  maxLength: number;
  /** kg per meter of member. */
  massPerMeter: number;
  /** Axial stiffness EA in newtons: the force that would stretch a member to twice its length. */
  stiffness: number;
  /** The member breaks when the force in it stays above this many newtons. */
  strength: number;
  /** Ropes only pull: they go slack instead of pushing back. */
  tensionOnly: boolean;
  /** Vehicles drive on it. */
  drivable: boolean;
  /** Drawing width in meters. */
  width: number;
  color: string;
  edge: string;
}

export const MATERIALS: Record<MaterialId, Material> = {
  road: {
    id: 'road',
    name: 'Road',
    blurb: 'Vehicles drive on it. Heavy, and weak on its own: hold it up with wood or steel.',
    costPerMeter: 200,
    maxLength: 2,
    massPerMeter: 60,
    stiffness: 4e7,
    strength: 30_000,
    tensionOnly: false,
    drivable: true,
    width: 0.3,
    color: '#4b5563',
    edge: '#1f2937',
  },
  reinforced: {
    id: 'reinforced',
    name: 'Reinforced road',
    blurb: 'Road for heavy trucks: twice as strong, heavier and dearer.',
    costPerMeter: 400,
    maxLength: 2,
    massPerMeter: 80,
    stiffness: 6e7,
    strength: 60_000,
    tensionOnly: false,
    drivable: true,
    width: 0.36,
    color: '#64748b',
    edge: '#1e293b',
  },
  wood: {
    id: 'wood',
    name: 'Wood',
    blurb: 'Cheap and light, up to 2 m. Build triangles: they do not bend.',
    costPerMeter: 150,
    maxLength: 2,
    massPerMeter: 12,
    stiffness: 2e7,
    strength: 30_000,
    tensionOnly: false,
    drivable: false,
    width: 0.18,
    color: '#c08a4e',
    edge: '#7c4a1e',
  },
  steel: {
    id: 'steel',
    name: 'Steel',
    blurb: 'Strong, up to 4 m long. Costs more than wood.',
    costPerMeter: 400,
    maxLength: 4,
    massPerMeter: 24,
    stiffness: 6e7,
    strength: 60_000,
    tensionOnly: false,
    drivable: false,
    width: 0.2,
    color: '#d1495b',
    edge: '#7f1d2d',
  },
  rope: {
    id: 'rope',
    name: 'Rope',
    blurb: 'Up to 10 m, cheap and light. Only pulls: hang the road from high anchors.',
    costPerMeter: 100,
    maxLength: 10,
    massPerMeter: 3,
    stiffness: 3e7,
    strength: 40_000,
    tensionOnly: true,
    drivable: false,
    width: 0.07,
    color: '#e9d8a6',
    edge: '#8a7b55',
  },
};

export const MATERIAL_ORDER: MaterialId[] = ['road', 'reinforced', 'wood', 'steel', 'rope'];
