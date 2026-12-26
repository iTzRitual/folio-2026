import type { StrokePoint } from "@/lib/skate/trace";

export function trailMask(ctx: CanvasRenderingContext2D, points: readonly StrokePoint[],
  x: number, y: number, scale: number, width: number) {
  ctx.save();
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.beginPath();
  for (const point of points) ctx.lineTo((point.x - x) * scale, (point.y - y) * scale);
  ctx.strokeStyle = "#00ffff";
  ctx.shadowColor = "#0000ff";
  ctx.shadowBlur = width * 1.4;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineWidth = width * .44;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();
  ctx.restore();
}
