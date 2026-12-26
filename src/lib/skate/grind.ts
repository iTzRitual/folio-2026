import { MathUtils } from "three";
import { SKATE_GRIND as tuning } from "@/config/skateGrind";
import type { GrindLine } from "./edges";
import type { SkateInput } from "./input";
import { contains, type Park } from "./park";
import { angleTo, axle, ride, type SkateBoard } from "./ride";

const { clamp, damp } = MathUtils;
const dt = ride.tick;

export type Grind = {
  line: GrindLine;
  distance: number;
  speed: number;
  steering: number;
};

export function catchGrind(lines: readonly GrindLine[], b: SkateBoard, input: SkateInput, fromWall: boolean) {
  const air = b.mode === "air";
  const assisted = input.wants("grind");
  if (b.sliding || b.braking || input.wants("brake") || (!assisted && input.wants("manual"))) return;
  const alignment = fromWall ? tuning.wallTransferAlignment : assisted ? tuning.assistedAlignment : tuning.alignment;
  for (const line of lines) {
    if (!air && line.kind === "rail") continue;
    const along = b[line.axis];
    if (along < line.start || along > line.end) continue;
    const cross = line.axis === "x" ? b.z : b.x;
    const radius = line.kind === "rail" ? assisted ? ride.catchRadius : tuning.railRadius
      : assisted ? tuning.edgeAssist : tuning.edgeRadius;
    if (Math.abs(cross - line.cross) > radius) continue;
    if (!air && line.ramp && !contains(line.ramp, b.x, b.z)) continue;
    const slope = line.slopeAt(along);
    const horizontal = line.axis === "x" ? b.vx : b.vz;
    const normal = b.vy - horizontal * slope;
    const offset = b.y - line.heightAt(along);
    const contact = line.kind === "coping" ? tuning.copingContact : tuning.contact;
    if (offset > contact || (air && normal > 0) || offset < -contact + Math.min(0, normal) * dt) continue;
    const scale = Math.hypot(1, slope);
    const speed = (horizontal + slope * b.vy) / scale;
    const transverse = line.axis === "x" ? b.vz : b.vx;
    const approach = air ? Math.hypot(horizontal, transverse) : b.speed;
    if (Math.abs(speed) < ride.grindSpeed || speed * horizontal <= 0) continue;
    if (air && Math.abs(horizontal) * scale < ride.grindSpeed) continue;
    if (Math.abs(air ? horizontal : speed) < alignment * approach) continue;
    const distance = line.distanceAlong(along);
    if ((speed > 0 ? line.length - distance : distance) < axle) continue;
    return { line, speed, distance, steering: 0 };
  }
}

function place(b: SkateBoard, grind: Grind, park: Park) {
  const { line, distance, speed } = grind;
  const axis = line.axis;
  const cross = axis === "x" ? "z" : "x";
  const along = line.positionAt(distance);
  const slope = line.slopeAt(along);
  const horizontal = speed / Math.hypot(1, slope);
  b[axis] = along;
  b[cross] = damp(b[cross], line.cross, tuning.capture, dt);
  b.y = line.heightAt(along);
  b.ground = park.groundHeight(b.x, b.z, b.y + ride.clearance);
  b.vx = axis === "x" ? horizontal : 0;
  b.vz = axis === "z" ? horizontal : 0;
  b.vy = horizontal * slope;
  b.speed = Math.abs(speed);
}

export function engageGrind(grind: Grind, b: SkateBoard, park: Park) {
  const axis = grind.line.axis === "x" ? 0 : -Math.PI / 2;
  const facing = Math.cos(b.heading - axis);
  const sideways = Math.abs(facing) < tuning.boardslideAlignment;
  const reverse = sideways ? grind.speed < 0 : facing < 0;
  b.heading += angleTo(b.heading, axis + (reverse ? Math.PI : 0));
  b.mode = "grind";
  b.braking = false;
  place(b, grind, park);
  return sideways;
}

export function grindPitch({ line }: Grind, b: SkateBoard) {
  const along = line.axis === "x" ? Math.cos(b.heading) : -Math.sin(b.heading);
  return Math.atan(line.slopeAt(b[line.axis]) * along);
}

export function steerOff({ line }: Grind, b: SkateBoard, steering: number, pop: boolean) {
  let turn = -steering * (pop ? tuning.popSteer : tuning.exitSteer);
  if (line.kind === "coping" && line.ramp?.kind !== "kicker" && line.inside) {
    const inward = line.inside * Math.sign(line.axis === "x" ? -b.vx : b.vz);
    turn = Math.abs(turn) * inward;
  }
  const vx = b.vx;
  b.vx = vx * Math.cos(turn) + b.vz * Math.sin(turn);
  b.vz = b.vz * Math.cos(turn) - vx * Math.sin(turn);
  b.heading += turn;
}

export function advanceGrind(grind: Grind, b: SkateBoard, input: SkateInput, park: Park) {
  const { line, speed } = grind;
  const direction = Math.sign(speed);
  const slope = line.slopeAt(b[line.axis]);
  const driving = -input.z * (b.vx * Math.cos(b.heading) - b.vz * Math.sin(b.heading));
  const braking = input.wants("brake") || driving < 0 || (input.held("up") && input.held("down"));
  const gravity = ride.gravity * slope / Math.hypot(1, slope);
  const pump = driving > 0 && speed * gravity > 0
    ? Math.abs(input.z) * (line.ramp?.kind === "bridge" ? 1 : ride.pump) : 0;
  const resistance = braking ? direction * ride.braking : (gravity + direction * tuning.drag) * (1 - pump);
  const next = speed - resistance * dt;
  grind.speed = direction * clamp(direction * next, 0, ride.turbo + ride.boostGain);
  grind.distance += (speed + grind.speed) * dt / 2;
  grind.steering = Math.abs(input.x) > tuning.turnDeadZone ? grind.steering + input.x * dt : 0;
  b.boost = damp(b.boost, 0, 7, dt);
  b.braking = braking;
  place(b, grind, park);
  if (Math.abs(grind.steering) >= tuning.turnTime) {
    steerOff(grind, b, input.x, false);
    return "turn";
  }
  if (Math.abs(grind.speed) < tuning.stall) return "stall";
  if (grind.distance <= 0 || grind.distance >= line.length) return "end";
}
