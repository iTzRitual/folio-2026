import { CanvasTexture, MathUtils, SRGBColorSpace } from "three";
import { SKATE_GESTURE } from "@/config/skateGesture";
import type { SkateTrace, StrokePoint } from "@/lib/skate/trace";
import { trailMask } from "./TrailMask";

const { replay: { tile, radius, fade, settle }, width } = SKATE_GESTURE.trail;
const ink = "#100e14", white = "#f4feff";
const tau = Math.PI * 2;
const tipY = Math.sqrt(27);
export const traceTip = `M-12 0L-3 ${-tipY}A6 6 0 1 1 -3 ${tipY}Z`;

export function traceFrame(trace: SkateTrace) {
  if (trace.phase === "idle") return 0;
  if (trace.phase === "drawing") return 1;
  return MathUtils.smoothstep(trace.duration - trace.age, 0, fade);
}

export function traceScale(points: readonly StrokePoint[], stick: boolean) {
  let left = 0, right = 0, top = 0, bottom = 0;
  if (!stick) for (const point of points) {
    left = Math.min(left, point.x);
    right = Math.max(right, point.x);
    top = Math.min(top, point.y);
    bottom = Math.max(bottom, point.y);
  }
  const x = (left + right) / 2, y = (top + bottom) / 2;
  let square = stick ? 1 : .01;
  for (const point of points) square = Math.max(square, (point.x - x) ** 2 + (point.y - y) ** 2);
  return { x, y, scale: 36 / Math.sqrt(square) };
}

export function tracePath(points: readonly StrokePoint[], stick: boolean) {
  const { x, y, scale } = traceScale(points, stick);
  const positions = points.map(p => ({ x: (p.x - x) * scale, y: (p.y - y) * scale }));
  const path = positions.map((p, i) => (i ? "L" : "M") + p.x.toFixed(2) + " " + p.y.toFixed(2)).join("");
  const start = positions[0], end = positions[positions.length - 1], previous = positions[positions.length - 2];
  const angle = Math.atan2(end.y - previous.y, end.x - previous.x) * 360 / tau;
  return { path, start, end, angle };
}

export function drawTrace(ctx: CanvasRenderingContext2D, trace: SkateTrace) {
  const { points } = trace;
  if (!points.length) return;
  const { x, y, scale } = traceScale(points, trace.source === "pad");
  ctx.save();
  ctx.translate(tile * 1.5, tile / 2);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, tau);
  ctx.fillStyle = "#080d1aeb";
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = trace.phase === "drawing" ? "#81f9ff" : "#c8edffbd";
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = tau * i / 8;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const start = i % 2 ? 47 : 44;
    ctx.moveTo(start * dx, start * dy);
    ctx.lineTo(49 * dx, 49 * dy);
  }
  ctx.stroke();
  const first = points[0], end = points[points.length - 1];
  ctx.save();
  ctx.translate(-tile, 0);
  trailMask(ctx, points, x, y, scale, width);
  ctx.restore();
  ctx.beginPath();
  ctx.arc((first.x - x) * scale, (first.y - y) * scale, 5, 0, tau);
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = white;
  ctx.stroke();
  ctx.translate((end.x - x) * scale, (end.y - y) * scale);
  let from = points.length - 1;
  while (from && Math.hypot(end.x - points[from].x, end.y - points[from].y) * scale < 10) from--;
  ctx.beginPath();
  if (trace.phase === "released" && points.length > 1) {
    ctx.rotate(Math.atan2(end.y - points[from].y, end.x - points[from].x));
    ctx.moveTo(-12, 0);
    ctx.lineTo(-3, -tipY);
    ctx.arc(0, 0, 6, -tau / 3, tau / 3);
    ctx.lineTo(-12, 0);
    ctx.closePath();
  } else ctx.arc(0, 0, 6, 0, tau);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = white;
  ctx.fill();
  ctx.restore();
}

export function createReplay() {
  const canvas = document.createElement("canvas");
  canvas.width = tile * 2;
  canvas.height = tile;
  const ctx = canvas.getContext("2d")!;
  ctx.lineJoin = "round";
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  let tip: StrokePoint | undefined;
  let phase: SkateTrace["phase"] = "idle";
  return {
    texture, alpha: 0, energy: 0,
    update(trace: SkateTrace) {
      this.alpha = traceFrame(trace);
      this.energy = trace.phase === "released" ? 1 - MathUtils.smoothstep(trace.age, 0, settle) : this.alpha;
      const end = trace.points.at(-1);
      if (!this.alpha || (tip === end && phase === trace.phase)) return;
      tip = end;
      phase = trace.phase;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawTrace(ctx, trace);
      texture.needsUpdate = true;
    },
  };
}
