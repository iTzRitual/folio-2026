import { MathUtils } from "three";
import { SKATE_COLLISION } from "@/config/skateCollision";
import { SKATE_GRIND } from "@/config/skateGrind";
import { lineFrame, type GrindLine } from "./edges";
import { landingTime } from "./flightPose";
import type { Grind } from "./grind";
import type { SkateInput } from "./input";
import { axle, ride, type SkateBoard } from "./ride";

const { lipAim, stall } = SKATE_GRIND;
const { tick } = ride;
const { clamp } = MathUtils;

function project(line: GrindLine, x: number, z: number) {
  const xAxis = line.axis === "x";
  const along = xAxis ? x : z, across = xAxis ? z : x;
  const s = clamp(along, line.start, line.end);
  const a = lineFrame(line, s);
  const scale = xAxis ? a.dx : a.dz, slope = xAxis ? a.dz : a.dx;
  const at = clamp(s + scale * ((along - s) * scale + (across - a.cross) * slope), line.start, line.end);
  const frame = lineFrame(line, at);
  const xGap = (xAxis ? at : frame.cross) - x;
  const zGap = (xAxis ? frame.cross : at) - z;
  return { at, frame, xGap, zGap, gap: Math.hypot(xGap, zGap) };
}

export function approachCoping(lines: readonly GrindLine[], b: SkateBoard, aligning: boolean) {
  let nearest = lipAim.reach;
  let target;
  for (const line of lines) {
    if (line.kind !== "coping" || b[line.axis] < line.start - nearest || b[line.axis] > line.end + nearest) continue;
    const height = line.heightAt(b[line.axis]);
    if (height > b.y + SKATE_GRIND.copingContact || b.y - height > lipAim.reach + b.vy ** 2 / (2 * ride.gravity)) continue;
    const remaining = landingTime(b, height);
    const { gap, xGap, zGap } = project(line, b.x + b.vx * remaining, b.z + b.vz * remaining);
    if (!aligning && remaining < lipAim.alignTime) continue;
    if (gap > nearest || gap > lipAim.correction * (remaining + tick) + lipAim.gap) continue;
    nearest = gap;
    target = { line, remaining, gap, xGap, zGap };
  }
  if (!target) return;
  const { gap, xGap, zGap, remaining } = target;
  const step = Math.min(tick / (remaining + tick), lipAim.correction * tick / Math.max(gap, 1e-6));
  b.x += step * xGap;
  b.z += step * zGap;
  return target;
}

export function catchCoping(line: GrindLine, b: SkateBoard, input: SkateInput, heading: number): Grind | undefined {
  const { frame, at, gap } = project(line, b.x, b.z);
  const offset = b.y - line.heightAt(at);
  if (gap > lipAim.gap || offset > SKATE_COLLISION.seam || offset < b.vy * tick - SKATE_GRIND.copingContact) return;
  const distance = line.distanceAlong(at);
  const tangent = b.vx * frame.dx + b.vz * frame.dz;
  const right = Math.sin(heading) * frame.dx + Math.cos(heading) * frame.dz;
  const direction = Math.abs(tangent) >= lipAim.minApproach ? Math.sign(tangent)
    : Math.sign(input.x * right) || (distance > line.length / 2 ? -1 : 1);
  if ((direction > 0 ? line.length - distance : distance) < axle) return;
  const speed = direction * Math.hypot(tangent, b.vy * lipAim.carry);
  if (Math.abs(speed) <= stall) return;
  return { line, distance, speed, weight: input.railWeight, side: 0, steering: 0, offset: 0, tilt: 0 };
}
