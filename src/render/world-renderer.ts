import type { LevelDef } from '../levels/types';
import { getJoint, type Design } from '../sim/design';
import { MATERIALS, type Material, type MaterialId } from '../sim/materials';
import type { SimEvent, Simulation } from '../sim/simulation';
import { groundY, topEdges } from '../sim/terrain';
import type { Vec2 } from '../sim/vec';
import { VEHICLES } from '../sim/vehicles';
import type { Camera } from './camera';
import { PALETTE, stressColor, UI_FONT } from './palette';
import { drawVehicle } from './vehicles-draw';

/** What the editor wants drawn on top of the bridge while building. */
export interface EditorOverlay {
  hoverJoint: number | null;
  hoverMember: number | null;
  erasing: boolean;
  preview: {
    from: Vec2;
    to: Vec2;
    material: MaterialId;
    valid: boolean;
    reason: string;
    length: number;
    cost: number;
  } | null;
}

export interface DrawState {
  level: LevelDef;
  camera: Camera;
  /** seconds, for waves and flags */
  time: number;
  design: Design | null;
  sim: Simulation | null;
  stressView: boolean;
  editor: EditorOverlay | null;
  /** 0…1: how strongly the drafting grid shows (it fades out when a test starts) */
  grid: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: 'drop' | 'chip' | 'ring';
}

interface Ridge {
  parallax: number;
  points: Vec2[];
  color: string;
  snowLine: number | null;
}

/** Deterministic random numbers, so the scenery is the same on every visit. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ridge(
  seed: number,
  parallax: number,
  step: number,
  min: number,
  max: number,
  color: string,
  snow: number | null,
): Ridge {
  const rand = rng(seed);
  const points: Vec2[] = [];
  for (let x = -600; x <= 600; x += step * (0.6 + rand() * 0.8)) points.push({ x, y: min + rand() * (max - min) });
  return { parallax, points, color, snowLine: snow };
}

const RIDGES: Ridge[] = [
  ridge(7, 0.16, 16, 30, 95, PALETTE.farRange, 62),
  ridge(19, 0.3, 9, 10, 38, PALETTE.midRange, null),
];

export class WorldRenderer {
  private sparks: Spark[] = [];
  private trees: { x: number; y: number; h: number; shade: number }[] = [];
  private treesFor: LevelDef | null = null;

  /** Turns simulation events into splashes and splinters. */
  addEffects(events: SimEvent[]): void {
    for (const e of events) {
      if (e.type === 'splash') {
        const n = Math.round(6 + e.size * 10);
        for (let i = 0; i < n; i++) {
          const a = Math.PI * (0.15 + Math.random() * 0.7);
          const speed = 2 + Math.random() * 3 * (0.5 + e.size);
          this.sparks.push({
            x: e.x + (Math.random() - 0.5) * 0.4,
            y: e.y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            life: 0,
            max: 0.6 + Math.random() * 0.5,
            size: 0.05 + Math.random() * 0.07,
            color: Math.random() < 0.5 ? '#ffffff' : '#bfeeea',
            kind: 'drop',
          });
        }
        this.sparks.push({
          x: e.x,
          y: e.y,
          vx: 0,
          vy: 0,
          life: 0,
          max: 0.9,
          size: 0.3 + e.size * 0.6,
          color: '#ffffff',
          kind: 'ring',
        });
      } else {
        for (let i = 0; i < 9; i++) {
          const a = Math.random() * Math.PI * 2;
          const speed = 1 + Math.random() * 3;
          this.sparks.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed + 1.5,
            life: 0,
            max: 0.5 + Math.random() * 0.6,
            size: 0.06 + Math.random() * 0.08,
            color: e.material.color,
            kind: 'chip',
          });
        }
        this.sparks.push({
          x: e.x,
          y: e.y,
          vx: 0,
          vy: 0,
          life: 0,
          max: 0.35,
          size: 0.5,
          color: '#fff3c4',
          kind: 'ring',
        });
      }
    }
  }

  clearEffects(): void {
    this.sparks = [];
  }

  update(dt: number): void {
    for (const s of this.sparks) {
      s.life += dt;
      if (s.kind === 'ring') continue;
      s.vy -= 9.81 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    this.sparks = this.sparks.filter(s => s.life < s.max);
  }

  draw(ctx: CanvasRenderingContext2D, dpr: number, s: DrawState): void {
    const { camera, level } = s;
    this.ensureTrees(level);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawSky(ctx, camera);

    ctx.setTransform(...camera.worldTransform(dpr));
    this.drawTrees(ctx, camera);
    this.drawTerrain(ctx, level);
    this.drawPylons(ctx, level);
    this.drawFlag(ctx, level, s.time);
    if (s.grid > 0.01) this.drawGrid(ctx, level, s.grid);

    if (s.sim) {
      this.drawSimBridge(ctx, s.sim, s.stressView);
      this.drawSimVehicles(ctx, s.sim);
    } else if (s.design) {
      this.drawParkedVehicles(ctx, level);
      this.drawDesign(ctx, s.design, s.editor);
    }
    this.drawAnchors(ctx, level);
    this.drawWater(ctx, level, camera, s.time);
    this.drawSparks(ctx);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (s.editor?.preview) this.drawPreviewLabel(ctx, camera, s.editor.preview);
  }

  // ── scenery ──────────────────────────────────────────────────────────────

  private drawSky(ctx: CanvasRenderingContext2D, cam: Camera): void {
    const g = ctx.createLinearGradient(0, 0, 0, cam.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cam.width, cam.height);

    for (const r of RIDGES) {
      const scale = cam.zoom * r.parallax;
      // a ridge further away moves less when the camera moves, and looks smaller; its foot is at y = 0
      const sx = (x: number) => cam.width / 2 + (x - cam.x) * scale;
      const sy = (y: number) => cam.height / 2 - (y - cam.y) * scale;
      ctx.beginPath();
      ctx.moveTo(sx(r.points[0]!.x), cam.height);
      for (const p of r.points) ctx.lineTo(sx(p.x), sy(p.y));
      ctx.lineTo(sx(r.points[r.points.length - 1]!.x), cam.height);
      ctx.closePath();
      ctx.fillStyle = r.color;
      ctx.fill();

      if (r.snowLine !== null) {
        ctx.fillStyle = PALETTE.snow;
        for (let i = 1; i + 1 < r.points.length; i++) {
          const p = r.points[i]!;
          const a = r.points[i - 1]!;
          const b = r.points[i + 1]!;
          if (p.y < r.snowLine || p.y < a.y || p.y < b.y) continue;
          const f = Math.min(0.45, (p.y - r.snowLine) / (p.y - Math.min(a.y, b.y)) + 0.12);
          ctx.beginPath();
          ctx.moveTo(sx(p.x), sy(p.y));
          ctx.lineTo(sx(p.x + (a.x - p.x) * f), sy(p.y + (a.y - p.y) * f));
          ctx.lineTo(sx(p.x + (a.x - p.x) * f * 0.55), sy(p.y + (a.y - p.y) * f * 0.75));
          ctx.lineTo(sx(p.x + (b.x - p.x) * f * 0.6), sy(p.y + (b.y - p.y) * f * 0.8));
          ctx.lineTo(sx(p.x + (b.x - p.x) * f), sy(p.y + (b.y - p.y) * f));
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  private ensureTrees(level: LevelDef): void {
    if (this.treesFor === level) return;
    this.treesFor = level;
    this.trees = [];
    const rand = rng(level.id.length * 131 + level.budget);
    const left = Math.min(...level.anchors.map(a => a.x)) - 1.5;
    const right = Math.max(...level.anchors.map(a => a.x)) + 1.5;
    const place = (from: number, to: number, dir: 1 | -1) => {
      for (let x = from; dir > 0 ? x < to : x > to; x += dir * (0.9 + rand() * 2.2)) {
        if (Math.abs(x - level.finishX) < 1.2) continue;
        const y = groundY(level.terrain, x);
        if (!Number.isFinite(y)) continue;
        this.trees.push({ x, y, h: 1.6 + rand() * 2.4, shade: rand() });
      }
    };
    place(left, left - 45, -1);
    place(right, right + 45, 1);
  }

  private drawTrees(ctx: CanvasRenderingContext2D, cam: Camera): void {
    const halfW = cam.width / 2 / cam.zoom + 4;
    for (const t of this.trees) {
      if (Math.abs(t.x - cam.x) > halfW) continue;
      const w = t.h * 0.42;
      ctx.fillStyle = t.shade < 0.5 ? '#4f6f4c' : '#5c7d55';
      ctx.beginPath();
      // a larch: three stacked, slightly ragged tiers
      for (let i = 0; i < 3; i++) {
        const base = t.y + 0.35 + i * t.h * 0.24;
        const top = base + t.h * 0.5;
        const half = w * (1 - i * 0.24);
        ctx.moveTo(t.x - half, base);
        ctx.lineTo(t.x, top);
        ctx.lineTo(t.x + half, base);
      }
      ctx.fill();
      ctx.fillStyle = '#5a4634';
      ctx.fillRect(t.x - 0.05, t.y, 0.1, 0.4);
    }
  }

  private drawTerrain(ctx: CanvasRenderingContext2D, level: LevelDef): void {
    for (const poly of level.terrain) {
      ctx.beginPath();
      poly.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      const top = Math.max(...poly.map(p => p.y));
      const g = ctx.createLinearGradient(0, top, 0, top - 14);
      g.addColorStop(0, PALETTE.rock);
      g.addColorStop(1, PALETTE.rockDark);
      ctx.fillStyle = g;
      ctx.fill();

      // limestone strata, slightly tilted
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = PALETTE.strata;
      ctx.lineWidth = 0.08;
      const minX = Math.min(...poly.map(p => p.x));
      const maxX = Math.max(...poly.map(p => p.x));
      ctx.beginPath();
      for (let y = top - 0.9; y > top - 30; y -= 1.1 + ((y * 7.3) % 0.6)) {
        ctx.moveTo(minX, y);
        ctx.lineTo(maxX, y + (maxX - minX) * 0.02);
      }
      ctx.stroke();
      ctx.restore();

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const [a, b] of topEdges(poly)) {
        if (Math.max(a.y, b.y) < level.water) continue; // no grass on the river bed
        ctx.strokeStyle = PALETTE.grassDark;
        ctx.lineWidth = 0.3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - 0.05);
        ctx.lineTo(b.x, b.y - 0.05);
        ctx.stroke();
        ctx.strokeStyle = PALETTE.grass;
        ctx.lineWidth = 0.18;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y + 0.01);
        ctx.lineTo(b.x, b.y + 0.01);
        ctx.stroke();
      }
    }
  }

  /** Steel towers under anchors that hang in the air. */
  private drawPylons(ctx: CanvasRenderingContext2D, level: LevelDef): void {
    ctx.strokeStyle = PALETTE.pylon;
    ctx.lineCap = 'round';
    for (const a of level.anchors) {
      const g = groundY(level.terrain, a.x);
      if (!Number.isFinite(g) || a.y - g < 1) continue;
      const h = a.y - g;
      const legAt = (side: -1 | 1, y: number) => a.x + side * (0.15 + 0.5 * (1 - (y - g) / h));
      ctx.lineWidth = 0.12;
      ctx.beginPath();
      ctx.moveTo(legAt(-1, g), g);
      ctx.lineTo(legAt(-1, a.y), a.y);
      ctx.moveTo(legAt(1, g), g);
      ctx.lineTo(legAt(1, a.y), a.y);
      ctx.stroke();
      ctx.lineWidth = 0.05;
      ctx.beginPath();
      const steps = Math.max(2, Math.round(h / 1));
      for (let i = 0; i < steps; i++) {
        const y0 = g + (h * i) / steps;
        const y1 = g + (h * (i + 1)) / steps;
        ctx.moveTo(legAt(-1, y0), y0);
        ctx.lineTo(legAt(1, y1), y1);
        ctx.moveTo(legAt(1, y0), y0);
        ctx.lineTo(legAt(-1, y1), y1);
      }
      ctx.stroke();
    }
  }

  private drawFlag(ctx: CanvasRenderingContext2D, level: LevelDef, time: number): void {
    const x = level.finishX;
    const g = groundY(level.terrain, x);
    if (!Number.isFinite(g)) return;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.moveTo(x, g);
    ctx.lineTo(x, g + 2.6);
    ctx.stroke();
    const cols = 4;
    const rows = 3;
    const w = 1.1;
    const h = 0.7;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const wave = (u: number) => Math.sin(time * 4 - u * 4) * 0.08 * u;
        const u0 = c / cols;
        const u1 = (c + 1) / cols;
        const y0 = g + 2.6 - (r * h) / rows;
        const y1 = g + 2.6 - ((r + 1) * h) / rows;
        ctx.fillStyle = (c + r) % 2 === 0 ? PALETTE.ink : PALETTE.paper;
        ctx.beginPath();
        ctx.moveTo(x + u0 * w, y0 + wave(u0));
        ctx.lineTo(x + u1 * w, y0 + wave(u1));
        ctx.lineTo(x + u1 * w, y1 + wave(u1));
        ctx.lineTo(x + u0 * w, y1 + wave(u0));
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  private drawWater(ctx: CanvasRenderingContext2D, level: LevelDef, cam: Camera, time: number): void {
    const left = cam.toWorld(0, 0).x - 1;
    const right = cam.toWorld(cam.width, 0).x + 1;
    const bottom = Math.min(cam.toWorld(0, cam.height).y, level.water - 2) - 1;
    const y0 = level.water;
    const wave = (x: number) => Math.sin(x * 1.1 + time * 1.4) * 0.05 + Math.sin(x * 2.7 - time * 2.1) * 0.025;
    ctx.beginPath();
    ctx.moveTo(left, bottom);
    for (let x = left; x <= right; x += 0.25) ctx.lineTo(x, y0 + wave(x));
    ctx.lineTo(right, bottom);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, y0, 0, y0 - 8);
    g.addColorStop(0, PALETTE.waterTop);
    g.addColorStop(1, PALETTE.waterDeep);
    ctx.fillStyle = g;
    ctx.fill();

    ctx.strokeStyle = PALETTE.waterLine;
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    for (let x = left; x <= right; x += 0.25) {
      if (x === left) ctx.moveTo(x, y0 + wave(x));
      else ctx.lineTo(x, y0 + wave(x));
    }
    ctx.stroke();
    // glints drifting downstream
    ctx.lineWidth = 0.04;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    for (let i = 0; i < 40; i++) {
      const x = left + ((i * 3.7 + time * 0.6) % (right - left + 1));
      const y = y0 - 0.35 - ((i * 1.93) % 2.4);
      ctx.moveTo(x, y);
      ctx.lineTo(x + 0.5, y);
    }
    ctx.stroke();
  }

  private drawGrid(ctx: CanvasRenderingContext2D, level: LevelDef, alpha: number): void {
    const { minX, maxX, minY, maxY } = level.build;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(23, 73, 128, 0.07)';
    ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
    ctx.lineWidth = 0.02;
    ctx.strokeStyle = 'rgba(23, 50, 77, 0.13)';
    ctx.beginPath();
    for (let x = Math.ceil(minX * 2) / 2; x <= maxX; x += 0.5) {
      ctx.moveTo(x, minY);
      ctx.lineTo(x, maxY);
    }
    for (let y = Math.ceil(minY * 2) / 2; y <= maxY; y += 0.5) {
      ctx.moveTo(minX, y);
      ctx.lineTo(maxX, y);
    }
    ctx.stroke();
    ctx.lineWidth = 0.03;
    ctx.strokeStyle = 'rgba(23, 50, 77, 0.24)';
    ctx.beginPath();
    for (let x = Math.ceil(minX); x <= maxX; x += 2) {
      ctx.moveTo(x, minY);
      ctx.lineTo(x, maxY);
    }
    for (let y = Math.ceil(minY); y <= maxY; y += 2) {
      ctx.moveTo(minX, y);
      ctx.lineTo(maxX, y);
    }
    ctx.stroke();
    ctx.setLineDash([0.3, 0.2]);
    ctx.lineWidth = 0.05;
    ctx.strokeStyle = 'rgba(23, 50, 77, 0.5)';
    ctx.strokeRect(minX, minY, maxX - minX, maxY - minY);
    ctx.restore();
  }

  private drawAnchors(ctx: CanvasRenderingContext2D, level: LevelDef): void {
    for (const a of level.anchors) {
      ctx.fillStyle = PALETTE.anchor;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 0.05;
      ctx.beginPath();
      ctx.roundRect(a.x - 0.22, a.y - 0.22, 0.44, 0.44, 0.06);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.anchorDot;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ── the bridge ───────────────────────────────────────────────────────────

  private drawDesign(ctx: CanvasRenderingContext2D, design: Design, editor: EditorOverlay | null): void {
    const order: MaterialId[] = ['rope', 'wood', 'steel', 'road', 'reinforced'];
    for (const id of order) {
      for (const m of design.members) {
        if (m.material !== id) continue;
        const a = getJoint(design, m.a);
        const b = getJoint(design, m.b);
        if (!a || !b) continue;
        const doomed = editor?.erasing && editor.hoverMember === m.id;
        drawMember(ctx, a, b, MATERIALS[id], doomed ? PALETTE.danger : null, 1);
      }
    }

    const p = editor?.preview;
    if (p) {
      const mat = MATERIALS[p.material];
      ctx.save();
      // the reach of this material, as a faint circle round the start joint
      ctx.setLineDash([0.15, 0.15]);
      ctx.lineWidth = 0.03;
      ctx.strokeStyle = PALETTE.inkSoft;
      ctx.beginPath();
      ctx.arc(p.from.x, p.from.y, mat.maxLength, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      if (p.length > 0.01) drawMember(ctx, p.from, p.to, mat, p.valid ? null : PALETTE.danger, 0.6);
    }

    for (const j of design.joints) {
      if (j.anchor) continue;
      const hot = editor?.hoverJoint === j.id;
      drawJoint(ctx, j.x, j.y, hot ? (editor?.erasing ? PALETTE.danger : PALETTE.ink) : null);
    }
    if (editor && editor.hoverJoint !== null) {
      const j = getJoint(design, editor.hoverJoint);
      if (j?.anchor) {
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 0.06;
        ctx.beginPath();
        ctx.arc(j.x, j.y, 0.38, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (p) drawJoint(ctx, p.to.x, p.to.y, p.valid ? PALETTE.ink : PALETTE.danger);
  }

  private drawSimBridge(ctx: CanvasRenderingContext2D, sim: Simulation, stressView: boolean): void {
    const order: MaterialId[] = ['rope', 'wood', 'steel', 'road', 'reinforced'];
    for (const id of order) {
      for (const m of sim.members) {
        if (m.material.id !== id) continue;
        const a = sim.particles[m.a]!;
        const b = sim.particles[m.b]!;
        const tint = m.debris ? null : stressView ? stressColor(m.stress) : null;
        drawMember(ctx, a, b, m.material, tint, m.debris ? 0.75 : 1);
      }
    }
    for (let i = 0; i < sim.jointCount; i++) {
      const p = sim.particles[i]!;
      if (p.w === 0 && p.mass === 0) continue; // anchors are drawn separately
      drawJoint(ctx, p.x, p.y, null);
    }
  }

  private drawSimVehicles(ctx: CanvasRenderingContext2D, sim: Simulation): void {
    for (const v of sim.vehicles) {
      const [rw, fw, rb, fb] = v.parts.map(i => sim.particles[i]!);
      drawVehicle(ctx, {
        spec: v.spec,
        rear: rw!,
        front: fw!,
        rearBody: rb!,
        frontBody: fb!,
        wheelAngle: v.wheelAngle,
      });
    }
  }

  /** While building, the traffic waits at the start so you know what is coming. */
  private drawParkedVehicles(ctx: CanvasRenderingContext2D, level: LevelDef): void {
    for (const spawn of level.vehicles) {
      const spec = VEHICLES[spawn.type];
      const r = spec.wheelRadius;
      const rear = { x: spawn.x, y: groundY(level.terrain, spawn.x) + r };
      const front = { x: spawn.x + spec.wheelbase, y: groundY(level.terrain, spawn.x + spec.wheelbase) + r };
      drawVehicle(ctx, {
        spec,
        rear,
        front,
        rearBody: { x: rear.x, y: rear.y + spec.bodyLift },
        frontBody: { x: front.x, y: front.y + spec.bodyLift },
        wheelAngle: 0,
      });
    }
  }

  private drawSparks(ctx: CanvasRenderingContext2D): void {
    for (const s of this.sparks) {
      const t = s.life / s.max;
      ctx.globalAlpha = 1 - t;
      if (s.kind === 'ring') {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 0.06;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, s.size + t * 1.4, (s.size + t * 1.4) * 0.3, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawPreviewLabel(ctx: CanvasRenderingContext2D, cam: Camera, p: NonNullable<EditorOverlay['preview']>): void {
    const at = cam.toScreen(p.to.x, p.to.y);
    const text = p.valid ? `${p.length.toFixed(2)} m   $${p.cost.toLocaleString('en-US')}` : p.reason;
    ctx.font = `600 13px ${UI_FONT}`;
    const w = ctx.measureText(text).width + 16;
    const x = Math.min(Math.max(at.x + 14, 4), cam.width - w - 4);
    const y = Math.max(at.y - 34, 4);
    ctx.fillStyle = p.valid ? PALETTE.paper : PALETTE.danger;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, 24, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.valid ? PALETTE.ink : '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(text, x + 8, y + 12.5);
  }
}

/** Draws one member between a and b in world coordinates. `tint` replaces the material colour. */
function drawMember(
  ctx: CanvasRenderingContext2D,
  a: Vec2,
  b: Vec2,
  mat: Material,
  tint: string | null,
  alpha: number,
): void {
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  if (mat.drivable) {
    // the joint line is the road's surface; the deck hangs below it
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    let nx = dy / len;
    let ny = -dx / len;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    const w = mat.width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(b.x + nx * w, b.y + ny * w);
    ctx.lineTo(a.x + nx * w, a.y + ny * w);
    ctx.closePath();
    ctx.fillStyle = tint ?? mat.color;
    ctx.fill();
    ctx.lineWidth = 0.04;
    ctx.strokeStyle = mat.edge;
    ctx.stroke();
    if (!tint) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 0.035;
      ctx.setLineDash([0.25, 0.22]);
      ctx.beginPath();
      ctx.moveTo(a.x + nx * w * 0.45, a.y + ny * w * 0.45);
      ctx.lineTo(b.x + nx * w * 0.45, b.y + ny * w * 0.45);
      ctx.stroke();
      ctx.setLineDash([]);
      if (mat.id === 'reinforced') {
        ctx.strokeStyle = '#d52b1e';
        ctx.lineWidth = 0.06;
        ctx.beginPath();
        ctx.moveTo(a.x + nx * w * 0.9, a.y + ny * w * 0.9);
        ctx.lineTo(b.x + nx * w * 0.9, b.y + ny * w * 0.9);
        ctx.stroke();
      }
    }
  } else {
    ctx.strokeStyle = mat.edge;
    ctx.lineWidth = mat.width + 0.05;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = tint ?? mat.color;
    ctx.lineWidth = mat.width;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawJoint(ctx: CanvasRenderingContext2D, x: number, y: number, ring: string | null): void {
  ctx.fillStyle = PALETTE.paper;
  ctx.strokeStyle = ring ?? PALETTE.ink;
  ctx.lineWidth = ring ? 0.07 : 0.04;
  ctx.beginPath();
  ctx.arc(x, y, ring ? 0.16 : 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
