import type { VehicleSpec } from '../sim/vehicles';
import { PALETTE } from './palette';

export interface VehiclePose {
  spec: VehicleSpec;
  rear: { x: number; y: number };
  front: { x: number; y: number };
  rearBody: { x: number; y: number };
  frontBody: { x: number; y: number };
  wheelAngle: number;
}

/** Draws a vehicle in world coordinates (the context already maps meters, y up). */
export function drawVehicle(ctx: CanvasRenderingContext2D, pose: VehiclePose): void {
  const { spec } = pose;
  const ox = (pose.rearBody.x + pose.frontBody.x) / 2;
  const oy = (pose.rearBody.y + pose.frontBody.y) / 2;
  let ux = pose.frontBody.x - pose.rearBody.x;
  let uy = pose.frontBody.y - pose.rearBody.y;
  const ul = Math.hypot(ux, uy) || 1;
  ux /= ul;
  uy /= ul;

  ctx.save();
  // local frame: x along the vehicle, y up out of its roof, origin on the body line between the axles
  ctx.transform(ux, uy, -uy, ux, ox, oy);
  const L = spec.wheelbase;
  const lift = spec.bodyLift;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.05;
  ctx.strokeStyle = PALETTE.ink;

  if (spec.type === 'car') {
    shape(ctx, [
      [-L / 2 - 0.6, -lift + 0.12],
      [L / 2 + 0.65, -lift + 0.12],
      [L / 2 + 0.7, 0.05],
      [L / 2 + 0.35, 0.22],
      [0.65, 0.28],
      [0.25, 0.78],
      [-0.75, 0.8],
      [-1.15, 0.3],
      [-L / 2 - 0.55, 0.22],
    ]);
    fillStroke(ctx, spec.color);
    shape(ctx, [
      [0.12, 0.33],
      [0.5, 0.33],
      [0.2, 0.68],
      [0.12, 0.68],
    ]);
    fillStroke(ctx, PALETTE.glass, 0.03);
    shape(ctx, [
      [-0.95, 0.33],
      [-0.02, 0.33],
      [-0.02, 0.68],
      [-0.68, 0.7],
    ]);
    fillStroke(ctx, PALETTE.glass, 0.03);
  } else if (spec.type === 'van') {
    roundRect(ctx, -L / 2 - 0.7, -lift + 0.14, L + 1.55, lift + 0.95, 0.18);
    fillStroke(ctx, spec.color);
    // a red stripe and a row of windows: a little alpine bus
    ctx.fillStyle = '#c8281c';
    ctx.fillRect(-L / 2 - 0.7, -lift + 0.4, L + 1.55, 0.12);
    for (let i = 0; i < 4; i++) {
      roundRect(ctx, -L / 2 - 0.45 + i * 0.72, 0.38, 0.55, 0.42, 0.06);
      fillStroke(ctx, PALETTE.glass, 0.03);
    }
    shape(ctx, [
      [L / 2 + 0.42, 0.38],
      [L / 2 + 0.78, 0.38],
      [L / 2 + 0.78, 0.82],
      [L / 2 + 0.42, 0.82],
    ]);
    fillStroke(ctx, PALETTE.glass, 0.03);
  } else {
    // cargo box
    roundRect(ctx, -L / 2 - 0.85, -lift + 0.32, L + 0.35, lift + 1.25, 0.08);
    fillStroke(ctx, '#e9edf0');
    ctx.strokeStyle = 'rgba(23, 50, 77, 0.35)';
    ctx.lineWidth = 0.03;
    for (let x = -L / 2 - 0.5; x < L / 2 - 0.6; x += 0.5) {
      ctx.beginPath();
      ctx.moveTo(x, -lift + 0.4);
      ctx.lineTo(x, 1.5);
      ctx.stroke();
    }
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 0.05;
    // cab
    shape(ctx, [
      [L / 2 - 0.4, -lift + 0.18],
      [L / 2 + 0.95, -lift + 0.18],
      [L / 2 + 0.95, 0.35],
      [L / 2 + 0.7, 0.95],
      [L / 2 - 0.4, 0.98],
    ]);
    fillStroke(ctx, spec.color);
    shape(ctx, [
      [L / 2 + 0.05, 0.42],
      [L / 2 + 0.72, 0.42],
      [L / 2 + 0.58, 0.82],
      [L / 2 + 0.05, 0.82],
    ]);
    fillStroke(ctx, PALETTE.glass, 0.03);
    // chassis
    ctx.fillStyle = '#3b4249';
    ctx.fillRect(-L / 2 - 0.8, -lift + 0.12, L + 1.7, 0.2);
  }
  ctx.restore();

  drawWheel(ctx, pose.rear.x, pose.rear.y, spec.wheelRadius, pose.wheelAngle);
  drawWheel(ctx, pose.front.x, pose.front.y, spec.wheelRadius, pose.wheelAngle);
}

function drawWheel(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number): void {
  ctx.fillStyle = PALETTE.tire;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.hub;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.tire;
  ctx.lineWidth = r * 0.12;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = angle + (i * Math.PI) / 1.5;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5);
  }
  ctx.stroke();
}

function shape(ctx: CanvasRenderingContext2D, pts: [number, number][]): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function fillStroke(ctx: CanvasRenderingContext2D, fill: string, width = 0.05): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = width;
  ctx.stroke();
}
