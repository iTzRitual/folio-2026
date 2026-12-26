import { SKATE_GESTURE } from "@/config/skateGesture";
import type { StrokePoint } from "@/lib/skate/trace";

const { levels } = SKATE_GESTURE.trail.motion;
const intensity = Array.from({ length: levels + 1 }, (_, i) => `rgb(0,0,${Math.round(255 * Math.sqrt(i / levels))})`);

export function trailMask(ctx: CanvasRenderingContext2D, points: readonly StrokePoint[],
  x: number, y: number, scale: number, width: number) {
  ctx.save();
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.lineWidth = width * 7;
  let band = -1;
  for (let i = 1; i < points.length; i++) {
    const level = Math.round((points[i].energy ?? 0) * levels);
    if (level !== band) {
      if (band >= 0) ctx.stroke();
      ctx.beginPath();
      ctx.moveTo((points[i - 1].x - x) * scale, (points[i - 1].y - y) * scale);
      ctx.strokeStyle = intensity[level];
      band = level;
    }
    ctx.lineTo((points[i].x - x) * scale, (points[i].y - y) * scale);
  }
  if (band >= 0) ctx.stroke();
  ctx.globalCompositeOperation = "lighter";
  ctx.beginPath();
  for (const point of points) ctx.lineTo((point.x - x) * scale, (point.y - y) * scale);
  ctx.strokeStyle = "#00ff00";
  ctx.shadowColor = "#00ff00";
  ctx.shadowBlur = width * 1.55;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineWidth = width * .44;
  ctx.strokeStyle = "#ff0000";
  ctx.stroke();
  ctx.restore();
}
