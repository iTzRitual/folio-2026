import { MathUtils } from "three";
import { SKATE } from "@/config/skate";
import { rampProfile, type Frame, type Ramp, type TerrainField } from "./course";
import { BOARD_LENGTH, type Park } from "./park";
import { slopeFrame } from "./surface";

type Motion = { x: number; z: number; ground: number; vx: number; vy: number; vz: number };
const { transition, tick, cruise } = SKATE.ride;

function enterWall(field: TerrainField, b: Motion, rim: number, { dx, dz, slope }: ReturnType<TerrainField["sample"]>) {
  const excess = slope / (Math.hypot(1, slope) + 1);
  let low = 0, high = (rim - b.ground) * excess;
  for (let i = 0; i < 14; i++) {
    const distance = (low + high) / 2;
    const height = field.height(b.x + dx * distance, b.z + dz * distance);
    if (distance < (rim - height) * excess) low = distance;
    else high = distance;
  }
  b.x += dx * low;
  b.z += dz * low;
  b.ground = field.height(b.x, b.z);
}

export function rollIn(field: TerrainField, b: Motion, rim: number, entering: boolean) {
  const start = field.sample(b.x, b.z);
  const normal = b.vx * start.dx + b.vz * start.dz;
  const delta = normal * (Math.hypot(1, start.slope) - 1);
  b.vx += start.dx * delta;
  b.vz += start.dz * delta;
  if (entering) enterWall(field, b, rim, start);
  const { dx, dz, slope } = entering ? field.sample(b.x, b.z) : start;
  const angle = Math.atan(slope) * (rim - b.ground) / BOARD_LENGTH;
  const speed = b.vx * dx + b.vz * dz;
  const shift = speed * (Math.cos(angle) - 1);
  b.vx += dx * shift;
  b.vz += dz * shift;
  b.vy = speed * Math.sin(angle);
}

export function wallTravel(field: TerrainField, b: Motion, dx: number, dz: number, slope: number, speed: number) {
  const x = b.x + (b.vx - speed * dx) * tick;
  const z = b.z + (b.vz - speed * dz) * tick;
  const span = Math.hypot(b.vx, b.vz) * tick;
  const target = b.ground + speed * tick * slope / Math.hypot(1, slope);
  let low = -span, high = span;
  for (let i = 0; i < 14; i++) {
    const distance = (low + high) / 2;
    const sample = field.sample(x + dx * distance, z + dz * distance);
    if (sample.height < target && (speed <= 0 || sample.slope >= transition.lipGrade)) low = distance;
    else high = distance;
  }
  const leaving = speed > 0 && field.sample(x + dx * high, z + dz * high).slope < transition.lipGrade;
  return { position: high, release: leaving ? slope : undefined };
}

export function transitionFrame(park: Park, ramp: Ramp | undefined, b: Motion, slope: number, frame?: Frame) {
  if (!park.terrain || !ramp || ramp.mega || b.vy <= 0 || Math.abs(slope) < transition.popStart) return;
  if (ramp.kind !== "quarter" && !ramp.field) {
    if (!ramp.bend || ramp.bowl || ramp.finish !== "bank") return;
    const profile = rampProfile(ramp, b.x, b.z);
    const [a, h] = profile.at(-2)!, [c, k] = profile.at(-1)!;
    if (k - h < (c - a) * transition.lipGrade) return;
  }
  return frame ?? slopeFrame(ramp, b);
}

export function launchTransition(b: Motion, { dx, dz }: Frame, slope: number, rise: number, transfer: boolean) {
  const sign = Math.sign(slope);
  const normal = (b.vx * dx + b.vz * dz) * sign;
  if (normal < 0 || b.vy <= 0) return rise;
  const speed = Math.hypot(normal, b.vy);
  const load = Math.abs(slope) * Math.max(1, (speed / cruise) ** 2);
  const blend = MathUtils.smoothstep(load, transition.popStart, transition.popFull);
  const across = Math.abs(b.vx * dz - b.vz * dx);
  const inward = b.vy * transition.returnTilt + Math.min(across, b.vy) * transition.carveTilt;
  const target = transfer ? Math.max(normal, speed * transition.transferTilt) : -inward;
  const outward = MathUtils.lerp(normal, target, blend);
  b.vx += dx * sign * (outward - normal);
  b.vz += dz * sign * (outward - normal);
  return Math.sqrt(Math.max(0, rise ** 2 + normal ** 2 - outward ** 2));
}
