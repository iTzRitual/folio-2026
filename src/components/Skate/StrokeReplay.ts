import type { SkateTrace, StrokePoint } from "@/lib/skate/trace";

const ink = "#100e14", white = "#fffdf1", yellow = "#ffda50";
const tau = Math.PI * 2;

export function traceFrame(trace: SkateTrace) {
  if (trace.phase === "idle") return 0;
  if (trace.phase === "drawing") return 1;
  return Math.min(1, Math.ceil(12 * (trace.duration - trace.age) / .32) / 12);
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

export function drawTrace(ctx: CanvasRenderingContext2D, trace: SkateTrace, alpha: number) {
  const { points } = trace;
  if (!alpha || !points.length) return;
  const { x, y, scale } = traceScale(points, trace.source === "pad");
  ctx.save();
  ctx.translate(862, 207);
  ctx.lineCap = "round";
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, tau);
  ctx.fillStyle = "#0e101bd4";
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = trace.phase === "drawing" ? yellow : "#fffdf1bd";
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
  ctx.beginPath();
  for (const p of points) ctx.lineTo((p.x - x) * scale, (p.y - y) * scale);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.strokeStyle = yellow;
  ctx.lineWidth = 5.5;
  ctx.stroke();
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
    ctx.moveTo(6, 0);
    ctx.lineTo(-10, -8);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-10, 8);
    ctx.closePath();
  } else ctx.arc(0, 0, 6, 0, tau);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = white;
  ctx.fill();
  ctx.restore();
}
