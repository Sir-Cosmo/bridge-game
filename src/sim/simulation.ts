import type { LevelDef } from '../levels/types';
import type { Design } from './design';
import { MATERIALS, type Material } from './materials';
import { groundY } from './terrain';
import { closestOnSegment, pointInPolygon, type Vec2 } from './vec';
import { VEHICLES, type VehicleSpec } from './vehicles';

/**
 * The physics of a bridge test: extended position-based dynamics (XPBD).
 *
 * Joints and wheels are point masses; members are distance constraints with a compliance
 * (1 / stiffness), so a stiff steel beam and a stretchy rope are solved the same way.
 * Each step is split into many small substeps, which keeps stiff structures stable.
 * The force in a member comes straight out of the solver (λ / h²), so stress and breaking are cheap.
 */

export const GRAVITY = -9.81;
const SUBSTEPS = 32;
/** Every joint weighs at least this much (kg): the bolts and plates. */
const JOINT_MASS = 4;
/**
 * How quickly a member's measured force follows the solver (per second). Members break on this smoothed
 * force, so a sustained overload snaps them but a jolt lasting a few milliseconds does not.
 */
const FORCE_FILTER = 12;
/** Tyres give a little (1 / stiffness, m/N), which spreads out the jolt when a wheel lands on the road. */
const TYRE_COMPLIANCE = 1 / 3e5;
const AIR_DAMPING = 0.4;
/** Damps vibration along each member (per second), the way real joints and timber soak it up. */
const MEMBER_DAMPING = 40;
const WATER_DAMPING = 2.5;
/** Things this far under the water stop moving: nobody can see them any more. */
const SEA_FLOOR = 25;

export interface Particle {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  /** inverse mass; 0 for anchors and things that stopped */
  w: number;
  mass: number;
  wet: boolean;
}

export interface SimMember {
  a: number;
  b: number;
  rest: number;
  material: Material;
  compliance: number;
  /** smoothed force in newtons; positive pulls (tension), negative pushes (compression) */
  force: number;
  /** |force| / strength; the member breaks above 1 */
  stress: number;
  /** a half of a broken member: hangs on, never breaks again */
  debris: boolean;
  /** the design member this came from */
  designId: number;
}

interface Link {
  a: number;
  b: number;
  rest: number;
  compliance: number;
}

export type VehicleState = 'waiting' | 'driving' | 'arrived' | 'fallen' | 'crashed';

export interface SimVehicle {
  spec: VehicleSpec;
  /** particle indices: rear wheel, front wheel, rear of body, front of body */
  parts: [number, number, number, number];
  state: VehicleState;
  delay: number;
  /** wheel rotation in radians, for drawing */
  wheelAngle: number;
  upsideDownFor: number;
  /** too close behind another vehicle: waits instead of driving into it */
  blocked: boolean;
}

/** Vehicles keep this much room (m) to the one in front. */
const FOLLOW_GAP = 1.2;
/** Vehicles that got across drive on this far past the flag, then park. */
const PARK_AFTER = 25;

interface Contact {
  vehicle: SimVehicle;
  nx: number;
  ny: number;
  /** velocity of the surface under the wheel */
  svx: number;
  svy: number;
  /** member index, or -1 for the ground */
  member: number;
  t: number;
}

export type SimEvent =
  { type: 'break'; x: number; y: number; material: Material } | { type: 'splash'; x: number; y: number; size: number };

export type SimStatus = 'running' | 'passed' | 'failed';

interface Edge {
  a: Vec2;
  b: Vec2;
}

export class Simulation {
  readonly level: LevelDef;
  readonly particles: Particle[] = [];
  readonly members: SimMember[] = [];
  readonly vehicles: SimVehicle[] = [];
  /** Things the renderer and sound may want to show; drain it with `takeEvents()`. */
  private events: SimEvent[] = [];
  private readonly links: Link[] = [];
  private readonly edges: Edge[] = [];
  private contacts: Contact[] = [];
  time = 0;
  status: SimStatus = 'running';
  failReason = '';
  /** When the run was decided, in simulation seconds. */
  decidedAt = 0;
  /** Highest stress any member reached, 0…1+. */
  peakStress = 0;
  brokenCount = 0;
  /** The first `jointCount` particles are the design's joints, in its order. */
  readonly jointCount: number;

  constructor(level: LevelDef, design: Design) {
    this.level = level;
    for (const poly of level.terrain) {
      for (let i = 0; i < poly.length; i++) this.edges.push({ a: poly[i]!, b: poly[(i + 1) % poly.length]! });
    }

    const index = new Map<number, number>();
    for (const j of design.joints) {
      index.set(j.id, this.addParticle(j.x, j.y, j.anchor ? 0 : JOINT_MASS));
    }
    this.jointCount = this.particles.length;
    for (const m of design.members) {
      const a = index.get(m.a);
      const b = index.get(m.b);
      if (a === undefined || b === undefined) continue;
      const pa = this.particles[a]!;
      const pb = this.particles[b]!;
      const rest = Math.hypot(pb.x - pa.x, pb.y - pa.y);
      const material = MATERIALS[m.material];
      this.addMass(a, (material.massPerMeter * rest) / 2);
      this.addMass(b, (material.massPerMeter * rest) / 2);
      this.members.push({
        a,
        b,
        rest,
        material,
        compliance: rest / material.stiffness,
        force: 0,
        stress: 0,
        debris: false,
        designId: m.id,
      });
    }

    for (const spawn of level.vehicles) this.addVehicle(VEHICLES[spawn.type], spawn.x, spawn.delay);
  }

  /** Advances the world by dt seconds (normally 1/60). */
  step(dt: number): void {
    const h = dt / SUBSTEPS;
    for (let i = 0; i < SUBSTEPS; i++) this.substep(h);
    this.time += dt;
    this.updateVehicles(dt);
  }

  takeEvents(): SimEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** Surface height of the ground at x (the highest ground there), or -Infinity over open water. */
  groundY(x: number): number {
    return groundY(this.level.terrain, x);
  }

  private addParticle(x: number, y: number, mass: number): number {
    this.particles.push({ x, y, px: x, py: y, vx: 0, vy: 0, w: mass > 0 ? 1 / mass : 0, mass, wet: false });
    return this.particles.length - 1;
  }

  private addMass(i: number, mass: number): void {
    const p = this.particles[i]!;
    if (p.w === 0) return; // anchors stay fixed
    p.mass += mass;
    p.w = 1 / p.mass;
  }

  private addVehicle(spec: VehicleSpec, x: number, delay: number): void {
    const r = spec.wheelRadius;
    const rearY = this.groundY(x) + r;
    const frontY = this.groundY(x + spec.wheelbase) + r;
    const wheelMass = spec.mass * 0.2;
    const bodyMass = spec.mass * 0.3;
    const rw = this.addParticle(x, rearY, wheelMass);
    const fw = this.addParticle(x + spec.wheelbase, frontY, wheelMass);
    const rb = this.addParticle(x, rearY + spec.bodyLift, bodyMass);
    const fb = this.addParticle(x + spec.wheelbase, frontY + spec.bodyLift, bodyMass);
    const link = (a: number, b: number, compliance: number) => {
      const pa = this.particles[a]!;
      const pb = this.particles[b]!;
      this.links.push({ a, b, rest: Math.hypot(pb.x - pa.x, pb.y - pa.y), compliance });
    };
    const stiff = 1e-8;
    const spring = 2e-6; // a little suspension
    link(rw, fw, stiff);
    link(rb, fb, stiff);
    link(rw, rb, spring);
    link(fw, fb, spring);
    link(rw, fb, stiff);
    link(fw, rb, stiff);
    this.vehicles.push({
      spec,
      parts: [rw, fw, rb, fb],
      state: 'waiting',
      delay,
      wheelAngle: 0,
      upsideDownFor: 0,
      blocked: false,
    });
  }

  private substep(h: number): void {
    const { particles, level } = this;
    const h2 = h * h;

    for (const p of particles) {
      if (p.w === 0) continue;
      const wet = p.y < level.water;
      if (wet && !p.wet) {
        const speed = Math.hypot(p.vx, p.vy);
        if (speed > 1.5)
          this.events.push({
            type: 'splash',
            x: p.x,
            y: level.water,
            size: Math.min(speed / 6, 1) * Math.min(p.mass / 300, 4),
          });
      }
      p.wet = wet;
      // in the water: things float down slowly instead of falling
      p.vy += GRAVITY * (wet ? 0.3 : 1) * h;
      const damping = 1 - (wet ? WATER_DAMPING : AIR_DAMPING) * h;
      p.vx *= damping;
      p.vy *= damping;
      p.px = p.x;
      p.py = p.y;
      p.x += p.vx * h;
      p.y += p.vy * h;
    }

    // members
    const filter = Math.min(1, FORCE_FILTER * h);
    for (let i = 0; i < this.members.length; i++) {
      const m = this.members[i]!;
      const pa = particles[m.a]!;
      const pb = particles[m.b]!;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const len = Math.hypot(dx, dy);
      let force = 0;
      const C = len - m.rest;
      if (len > 1e-9 && !(m.material.tensionOnly && C < 0)) {
        const W = pa.w + pb.w;
        const alpha = m.compliance / h2;
        if (W + alpha > 0) {
          const dl = -C / (W + alpha);
          const nx = dx / len;
          const ny = dy / len;
          pa.x -= pa.w * dl * nx;
          pa.y -= pa.w * dl * ny;
          pb.x += pb.w * dl * nx;
          pb.y += pb.w * dl * ny;
          force = -dl / h2;
        }
      }
      m.force += (force - m.force) * filter;
      if (!m.debris) {
        m.stress = (m.material.tensionOnly ? Math.max(m.force, 0) : Math.abs(m.force)) / m.material.strength;
        if (m.stress > this.peakStress) this.peakStress = m.stress;
      }
    }

    // vehicle bodies
    for (const l of this.links) {
      const pa = particles[l.a]!;
      const pb = particles[l.b]!;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-9) continue;
      const W = pa.w + pb.w;
      if (W === 0) continue;
      const dl = -(len - l.rest) / (W + l.compliance / h2);
      pa.x -= (pa.w * dl * dx) / len;
      pa.y -= (pa.w * dl * dy) / len;
      pb.x += (pb.w * dl * dx) / len;
      pb.y += (pb.w * dl * dy) / len;
    }

    this.contacts = [];
    for (const v of this.vehicles) {
      this.collideWheel(v, v.parts[0], h);
      this.collideWheel(v, v.parts[1], h);
    }

    for (const p of particles) {
      if (p.w === 0) continue;
      p.vx = (p.x - p.px) / h;
      p.vy = (p.y - p.py) / h;
      if (p.y < level.water - SEA_FLOOR) {
        p.w = 0;
        p.vx = p.vy = 0;
      }
    }

    this.dampMembers(h);
    this.drive(h);
    this.breakOverloaded();
  }

  /** Takes out part of the speed at which each member's two ends move towards or away from each other. */
  private dampMembers(h: number): void {
    const k = Math.min(1, MEMBER_DAMPING * h);
    for (const m of this.members) {
      const pa = this.particles[m.a]!;
      const pb = this.particles[m.b]!;
      const W = pa.w + pb.w;
      if (W === 0) continue;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-9) continue;
      const nx = dx / len;
      const ny = dy / len;
      const vrel = (pb.vx - pa.vx) * nx + (pb.vy - pa.vy) * ny;
      if (m.material.tensionOnly && len < m.rest) continue;
      const j = (k * vrel) / W;
      pa.vx += pa.w * j * nx;
      pa.vy += pa.w * j * ny;
      pb.vx -= pb.w * j * nx;
      pb.vy -= pb.w * j * ny;
    }
  }

  private collideWheel(vehicle: SimVehicle, wi: number, h: number): void {
    const wheel = this.particles[wi]!;
    const r = vehicle.spec.wheelRadius;

    // the ground
    for (const poly of this.level.terrain) {
      if (pointInPolygon(wheel, poly)) this.pushOutOf(poly, wheel, vehicle, r);
    }
    for (const { a, b } of this.edges) {
      const c = closestOnSegment(wheel, a, b);
      const dx = wheel.x - c.x;
      const dy = wheel.y - c.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r * r || d2 < 1e-12) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      wheel.x += nx * (r - d);
      wheel.y += ny * (r - d);
      this.contacts.push({ vehicle, nx, ny, svx: 0, svy: 0, member: -1, t: 0 });
    }

    // road members
    for (let i = 0; i < this.members.length; i++) {
      const m = this.members[i]!;
      if (!m.material.drivable) continue;
      const pa = this.particles[m.a]!;
      const pb = this.particles[m.b]!;
      // the line between the joints is the road's top surface (the drawing hangs the deck below it)
      const reach = r;
      if (
        wheel.x < Math.min(pa.x, pb.x) - reach ||
        wheel.x > Math.max(pa.x, pb.x) + reach ||
        wheel.y < Math.min(pa.y, pb.y) - reach ||
        wheel.y > Math.max(pa.y, pb.y) + reach
      )
        continue;
      const c = closestOnSegment(wheel, pa, pb);
      let dx = wheel.x - c.x;
      let dy = wheel.y - c.y;
      let d = Math.hypot(dx, dy);
      if (d >= reach) continue;
      if (d < 1e-9) {
        // dead centre on the road line: push up, off the road
        const sx = pb.x - pa.x;
        const sy = pb.y - pa.y;
        const sl = Math.hypot(sx, sy) || 1;
        dx = -sy / sl;
        dy = sx / sl;
        if (dy < 0) {
          dx = -dx;
          dy = -dy;
        }
        d = 0;
      } else {
        dx /= d;
        dy /= d;
      }
      const s = c.t;
      const wa = pa.w * (1 - s) * (1 - s);
      const wb = pb.w * s * s;
      const W = wheel.w + wa + wb;
      if (W === 0) continue;
      const dl = (reach - d) / (W + TYRE_COMPLIANCE / (h * h));
      wheel.x += wheel.w * dl * dx;
      wheel.y += wheel.w * dl * dy;
      pa.x -= pa.w * (1 - s) * dl * dx;
      pa.y -= pa.w * (1 - s) * dl * dy;
      pb.x -= pb.w * s * dl * dx;
      pb.y -= pb.w * s * dl * dy;
      this.contacts.push({
        vehicle,
        nx: dx,
        ny: dy,
        svx: ((pa.x - pa.px) * (1 - s) + (pb.x - pb.px) * s) / h,
        svy: ((pa.y - pa.py) * (1 - s) + (pb.y - pb.py) * s) / h,
        member: i,
        t: s,
      });
    }
  }

  /** A wheel that ended up inside the ground goes back out through the nearest edge. */
  private pushOutOf(poly: Vec2[], wheel: Particle, vehicle: SimVehicle, r: number): void {
    let best: { x: number; y: number } | null = null;
    let bestD = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const c = closestOnSegment(wheel, poly[i]!, poly[(i + 1) % poly.length]!);
      const d = Math.hypot(wheel.x - c.x, wheel.y - c.y);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    if (!best || bestD < 1e-9) return;
    const nx = (best.x - wheel.x) / bestD;
    const ny = (best.y - wheel.y) / bestD;
    wheel.x = best.x + nx * r;
    wheel.y = best.y + ny * r;
    this.contacts.push({ vehicle, nx, ny, svx: 0, svy: 0, member: -1, t: 0 });
  }

  /** Tyre grip: pushes each vehicle along the surface towards its cruising speed, and the road back. */
  private drive(h: number): void {
    for (const v of this.vehicles) {
      const mine = this.contacts.filter(c => c.vehicle === v && c.ny > 0.3);
      if (mine.length === 0) continue;
      let nx = 0;
      let ny = 0;
      let svx = 0;
      let svy = 0;
      for (const c of mine) {
        nx += c.nx;
        ny += c.ny;
        svx += c.svx;
        svy += c.svy;
      }
      const nl = Math.hypot(nx, ny);
      nx /= nl;
      ny /= nl;
      svx /= mine.length;
      svy /= mine.length;
      const tx = ny;
      const ty = -nx;

      let vx = 0;
      let vy = 0;
      for (const i of v.parts) {
        const p = this.particles[i]!;
        vx += p.vx * p.mass;
        vy += p.vy * p.mass;
      }
      vx /= v.spec.mass;
      vy /= v.spec.mass;
      const along = (vx - svx) * tx + (vy - svy) * ty;
      const rolling =
        v.state === 'driving' ||
        (v.state === 'arrived' && this.particles[v.parts[0]]!.x < this.level.finishX + PARK_AFTER);
      const target = rolling && !v.blocked ? v.spec.speed : 0;
      const maxDv = v.spec.grip * h;
      const dv = Math.min(Math.max(target - along, -maxDv), maxDv);
      for (const i of v.parts) {
        const p = this.particles[i]!;
        p.vx += tx * dv;
        p.vy += ty * dv;
      }
      v.wheelAngle -= (along * h) / v.spec.wheelRadius;

      // the road feels the tyres pushing back
      const impulse = (v.spec.mass * dv) / mine.length;
      for (const c of mine) {
        if (c.member < 0) continue;
        const m = this.members[c.member]!;
        const pa = this.particles[m.a]!;
        const pb = this.particles[m.b]!;
        pa.vx -= pa.w * (1 - c.t) * impulse * tx;
        pa.vy -= pa.w * (1 - c.t) * impulse * ty;
        pb.vx -= pb.w * c.t * impulse * tx;
        pb.vy -= pb.w * c.t * impulse * ty;
      }
    }
  }

  /** A member pushed or pulled past its strength snaps in the middle; both halves keep hanging on. */
  private breakOverloaded(): void {
    const count = this.members.length;
    for (let i = 0; i < count; i++) {
      const m = this.members[i]!;
      if (m.debris || m.stress <= 1) continue;
      const pa = this.particles[m.a]!;
      const pb = this.particles[m.b]!;
      const mx = (pa.x + pb.x) / 2;
      const my = (pa.y + pb.y) / 2;
      const pieceMass = (m.material.massPerMeter * m.rest) / 4;
      const ma = this.addParticle(mx, my, pieceMass);
      const mb = this.addParticle(mx, my, pieceMass);
      for (const [end, mid] of [
        [m.a, ma],
        [m.b, mb],
      ] as const) {
        const pe = this.particles[end]!;
        const pm = this.particles[mid]!;
        pm.vx = (pe.vx + (pa.vx + pb.vx) / 2) / 2;
        pm.vy = (pe.vy + (pa.vy + pb.vy) / 2) / 2;
        pm.px = pm.x - pm.vx * 0.001;
        pm.py = pm.y - pm.vy * 0.001;
      }
      // the first half replaces the member in place; the second is added at the end
      const half = m.rest / 2;
      const brokenMaterial = m.material;
      this.members[i] = {
        ...m,
        b: ma,
        rest: half,
        compliance: half / brokenMaterial.stiffness,
        debris: true,
        stress: 0,
      };
      this.members.push({
        ...m,
        a: mb,
        b: m.b,
        rest: half,
        compliance: half / brokenMaterial.stiffness,
        debris: true,
        stress: 0,
      });
      this.brokenCount++;
      this.events.push({ type: 'break', x: mx, y: my, material: brokenMaterial });
    }
  }

  private updateVehicles(dt: number): void {
    const { level } = this;
    for (const v of this.vehicles) {
      const [rw, fw, rb, fb] = v.parts.map(i => this.particles[i]!) as [Particle, Particle, Particle, Particle];
      if (v.state === 'waiting' && this.time >= v.delay) v.state = 'driving';
      if (v.state === 'driving' && Math.min(rw.x, fw.x) >= level.finishX) v.state = 'arrived';
      if (v.state === 'fallen' || v.state === 'crashed') continue;

      if ((rb.y + fb.y) / 2 < level.water) {
        v.state = 'fallen';
      } else {
        const upY = (rb.y + fb.y - rw.y - fw.y) / 2;
        v.upsideDownFor = upY < 0 ? v.upsideDownFor + dt : 0;
        if (v.upsideDownFor > 1) v.state = 'crashed';
      }
    }

    for (const v of this.vehicles) {
      const front = Math.max(this.particles[v.parts[1]]!.x, this.particles[v.parts[3]]!.x) + v.spec.wheelRadius;
      v.blocked = this.vehicles.some(u => {
        if (u === v || u.state === 'fallen' || u.state === 'crashed') return false;
        const rear = Math.min(this.particles[u.parts[0]]!.x, this.particles[u.parts[2]]!.x) - u.spec.wheelRadius;
        return rear > front - 0.5 && rear - front < FOLLOW_GAP;
      });
    }

    if (this.status !== 'running') return;
    const lost = this.vehicles.find(v => v.state === 'fallen' || v.state === 'crashed');
    if (lost) {
      this.decide(
        'failed',
        lost.state === 'fallen'
          ? `The ${lost.spec.name.toLowerCase()} fell into the river.`
          : `The ${lost.spec.name.toLowerCase()} flipped over.`,
      );
    } else if (this.vehicles.every(v => v.state === 'arrived')) {
      this.decide('passed', '');
    } else if (this.time > level.timeLimit) {
      this.decide('failed', 'The vehicles did not make it across in time.');
    }
  }

  private decide(status: SimStatus, reason: string): void {
    this.status = status;
    this.failReason = reason;
    this.decidedAt = this.time;
  }
}

/** Runs a test to the end without drawing anything (tests, level checks). */
export function runHeadless(level: LevelDef, design: Design, maxSeconds = level.timeLimit + 1): Simulation {
  const sim = new Simulation(level, design);
  const dt = 1 / 60;
  while (sim.status === 'running' && sim.time < maxSeconds) sim.step(dt);
  return sim;
}
