import { MathUtils } from "three";
import { RAIL_TRICKS, SKATE_GRIND as tuning } from "@/config/skateGrind";
import { lineFrame, type GrindLine } from "./edges";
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
  weight: number;
  side: number;
  offset: number;
  tilt: number;
};

export function catchGrind(lines: readonly GrindLine[], b: SkateBoard, input: SkateInput, fromWall: boolean, crosswise = false) {
  const air = b.mode === "air";
  const weight = air ? input.railWeight : 0;
  const assisted = input.wants("grind");
  if (b.sliding || b.braking || input.wants("brake") || (!assisted && input.wants("manual"))) return;
  const alignment = fromWall ? tuning.wallTransferAlignment : assisted ? tuning.assistedAlignment : tuning.alignment;
  for (const line of lines) {
    if (!air && line.kind === "rail") continue;
    const along = b[line.axis];
    if (along < line.start || along > line.end) continue;
    const frame = lineFrame(line, along);
    const cross = line.axis === "x" ? b.z : b.x;
    const span = line.axis === "x" ? frame.dx : frame.dz;
    const radius = line.kind === "rail" ? assisted ? ride.catchRadius : tuning.railRadius
      : assisted ? tuning.edgeAssist : tuning.edgeRadius;
    if (Math.abs(cross - frame.cross) * span > radius) {
      if (!weight) continue;
      const direction = line.axis === "x" ? -Math.sin(b.heading) : Math.cos(b.heading);
      if (!crosswise && Math.abs(direction) < Math.sqrt(1 - tuning.boardslideAlignment ** 2)) continue;
      const reach = crosswise ? Math.sign(frame.cross - cross) : direction * weight;
      if (Math.abs(cross + reach * tuning.slideReach - frame.cross) * span > radius) continue;
    }
    if (!air && !line.trace && line.ramp && !contains(line.ramp, b.x, b.z)) continue;
    const slope = line.slopeAt(along);
    const horizontal = b.vx * frame.dx + b.vz * frame.dz;
    const normal = b.vy - horizontal * slope;
    if (air && line.kind === "coping" && !assisted && !weight && Math.abs(Math.sin(b.pitch)) > tuning.alignment) continue;
    const offset = b.y - line.heightAt(along);
    const contact = line.kind === "coping" ? tuning.copingContact : tuning.contact;
    if (offset > contact || (air && normal > 0) || offset < -contact + Math.min(0, normal) * dt) continue;
    const scale = Math.hypot(1, slope);
    const speed = (horizontal + slope * b.vy) / scale;
    const transverse = b.vz * frame.dx - b.vx * frame.dz;
    const approach = air ? Math.hypot(horizontal, transverse) : b.speed;
    if (Math.abs(speed) < ride.grindSpeed || speed * horizontal <= 0) continue;
    if (air && Math.abs(horizontal) * scale < ride.grindSpeed) continue;
    if (Math.abs(air ? horizontal : speed) < alignment * approach) continue;
    const distance = line.distanceAlong(along);
    if ((speed > 0 ? line.length - distance : distance) < axle) continue;
    return { line, speed, distance, steering: 0, weight, side: 0, offset: 0, tilt: 0 };
  }
}

function place(b: SkateBoard, grind: Grind, park: Park) {
  const { line, distance, speed } = grind;
  const axis = line.axis;
  const cross = axis === "x" ? "z" : "x";
  const along = line.positionAt(distance);
  const slope = line.slopeAt(along);
  const horizontal = speed / Math.hypot(1, slope);
  const frame = lineFrame(line, along);
  const capture = grind.offset ? tuning.slideCapture : tuning.capture;
  if (line.trace) {
    const previous = lineFrame(line, b[axis]);
    const perpendicular = (b[cross] - previous.cross) * previous.dz;
    b[cross] = frame.cross + damp(perpendicular, grind.offset, capture, dt) / frame.dz;
    const yaw = Math.atan2(-frame.dz, frame.dx);
    b.heading += angleTo(b.heading, yaw + (Math.cos(b.heading - yaw) < 0 ? Math.PI : 0));
  } else b[cross] = damp(b[cross], frame.cross + grind.offset, capture, dt);
  b[axis] = along;
  const pitch = grind.side ? tuning.slidePitch : tuning.truckPitch;
  grind.tilt = damp(grind.tilt, -grind.weight * pitch, capture, dt);
  b.y = line.heightAt(along);
  b.ground = park.groundHeight(b.x, b.z, b.y + ride.clearance);
  b.vx = frame.dx * horizontal;
  b.vz = frame.dz * horizontal;
  b.vy = horizontal * slope;
  b.speed = Math.abs(speed);
}

export function engageGrind(grind: Grind, b: SkateBoard, park: Park, crosswise = false, stance = 0) {
  const { line, weight } = grind;
  const frame = lineFrame(line, b[line.axis]);
  const axis = Math.atan2(-frame.dz, frame.dx);
  const facing = Math.cos(b.heading - axis);
  const sideways = Math.abs(facing) < tuning.boardslideAlignment;
  const reverse = sideways ? grind.speed < 0 : facing < 0;
  b.heading += angleTo(b.heading, axis + (reverse ? Math.PI : 0));
  if (sideways || crosswise) {
    const side = Math.sign(angleTo(b.heading + stance, b.yaw) || 1);
    const across = Math.sign(line.axis === "x" ? Math.cos(b.heading) : Math.sin(b.heading));
    const approach = Math.sign(b[line.axis === "x" ? "z" : "x"] - frame.cross);
    const inside = line.inside || (!sideways && approach);
    grind.side = weight && inside ? inside * across * weight : side;
    grind.offset = grind.side * across * weight * tuning.slideReach * Math.cos(tuning.slidePitch);
  }
  b.mode = "grind";
  b.braking = false;
  place(b, grind, park);
  if (grind.side) return weight > 0 ? RAIL_TRICKS.noseslide : weight < 0 ? RAIL_TRICKS.tailslide : RAIL_TRICKS.boardslide;
  return weight > 0 ? RAIL_TRICKS.nosegrind : weight < 0 ? RAIL_TRICKS.fiveO : RAIL_TRICKS.grind;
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
  const assist = driving > 0 && speed * gravity > 0
    ? Math.abs(input.z) * (line.ramp?.kind === "bridge" ? 1 : ride.uphillAssist) : 0;
  const resistance = braking ? direction * ride.braking : (gravity + direction * tuning.drag) * (1 - assist);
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
