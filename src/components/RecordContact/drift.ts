import { MathUtils, type Matrix4, type Vector4 } from "three";
import { CONFIG } from "@/config/constants";
import type { DriftVariant } from "@/lib/scrollLoop";
import { sheetHeight, sheetWidth } from "./letterPose";

const C = CONFIG.scrollLoop;

export function driftPhase(progress: number) {
  return MathUtils.lerp(progress, MathUtils.smoothstep(progress, 0, 1), .65);
}

export function setDriftFront(front: Vector4, variant: DriftVariant, phase: number, aspect: number, discX: number, discY: number) {
  const margin = C.DRIFT_MARGIN;
  if (variant === "drift-vinyl") {
    const radius = Math.hypot(Math.max(discX, aspect - discX), Math.max(discY, 1 - discY));
    return front.set(discX, discY, MathUtils.lerp(-margin, radius + margin, phase), 1);
  }
  const slope = variant === "drift-slope" ? C.DRIFT_SLOPE / aspect : 0;
  const length = Math.hypot(slope, 1);
  const x = -slope / length;
  const y = -1 / length;
  return front.set(x, y, MathUtils.lerp(x * aspect + y - margin, margin, phase), 0);
}

export function driftInkMask(front: Vector4, paper: Matrix4, height: number) {
  const e = paper.elements;
  const a = e[0] / e[15], b = e[1] / e[15];
  const c = e[4] / e[15], d = e[5] / e[15];
  const left = e[12] / e[15], top = e[13] / e[15];
  const scale = Math.hypot(a, b);
  const fade = height * C.DRIFT_INK_FADE / scale;
  const offset = height * front.z;
  if (front.w) {
    const x = front.x * height - left, y = front.y * height - top;
    const cx = (x * a + y * b) / (scale * scale);
    const cy = (x * c + y * d) / (scale * scale);
    const radius = offset / scale;
    if (radius + fade <= 0) return "";
    return `radial-gradient(circle at ${cx}px ${cy}px, transparent ${radius}px, black ${radius + fade}px)`;
  }
  const nx = a * front.x + b * front.y;
  const ny = c * front.x + d * front.y;
  const start = left * front.x + top * front.y + Math.min(0, nx * sheetWidth) + Math.min(0, ny * sheetHeight);
  const edge = (offset - start) / scale;
  if (edge + fade <= 0) return "";
  return `linear-gradient(${Math.atan2(nx, -ny)}rad, transparent ${edge}px, black ${edge + fade}px)`;
}
