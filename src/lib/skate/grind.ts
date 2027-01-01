import { MathUtils } from "three";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { RAIL_TRICKS, SKATE_GRIND as tuning } from "@/config/skateGrind";
import { lineFrame, type GrindLine } from "./edges";
import type { SkateInput } from "./input";
import { contains, type Park } from "./park";
import { angleTo, axle, ride, type SkateBoard } from "./ride";

const { clamp, damp } = MathUtils;
const dt = ride.tick;
const maxReach = BOARD_SHAPE.tip.x + tuning.tipMargin;
const tipStart = BOARD_SHAPE.front + BOARD_SHAPE.radius;

export type Grind = {
  line: GrindLine;
  distance: number;
  speed: number;
  steering: number;
  weight: number;
  slide?: boolean;
  side: number;
  offset: number;
  tilt: number;
};

type Contact = {
  position: number;
  gap: number;
  along: number;
  across: number;
  radius: number;
};

function deckContact(line: GrindLine, b: SkateBoard, hit: Contact, stance: number, street: boolean, crosswise: boolean) {
  const { position, gap, along, across, radius } = hit;
  const flipped = Math.cos(stance) < 0;
  const front = flipped ? -BOARD_SHAPE.rear : BOARD_SHAPE.front;
  const rear = flipped ? -BOARD_SHAPE.front : BOARD_SHAPE.rear;
  const pitch = flipped ? -b.pitch : b.pitch;
  const flat = Math.cos(pitch);
  const direction = along * flat;
  const reach = across * flat;
  if (street) {
    if (flat <= 0 || Math.cos(b.roll) <= 0) return;
    const sideways = Math.abs(along) < tuning.boardslideAlignment;
    const length = BOARD_SHAPE.tip.x * flat;
    const intersection = across ? clamp(-gap / across, -length, length) : 0;
    const at = clamp(position + intersection * along, line.start, line.end) - position;
    const local = at * along - gap * across;
    const lateral = Math.abs(at * across + gap * along);
    const end = Math.sign(local);
    const overhang = position < line.start || position > line.end;
    const pastTruck = Math.abs(local) - (end > 0 ? front : -rear) * flat;
    const tip = pastTruck > BOARD_SHAPE.radius * flat;
    const width = tip ? BOARD_SHAPE.shoulderTip.z : BOARD_SHAPE.halfWidth;
    const onDeck = Math.hypot(Math.max(0, Math.abs(local) - length), Math.max(0, lateral - width)) <= tuning.tipMargin;
    if (onDeck && tip && pastTruck * Math.abs(across) > BOARD_SHAPE.halfWidth * Math.abs(along))
      return { weight: end, slide: true };
    if (crosswise && !sideways) {
      if (overhang) return;
      const weight = Math.abs(gap) >= tipStart * flat ? Math.sign(gap * along) : 0;
      return { weight, slide: true };
    }
    if (sideways) {
      if (!onDeck) return;
      const casting = (end > 0) !== flipped ? BOARD_SHAPE.casting.front : -BOARD_SHAPE.casting.rear;
      if (Math.abs(local) < casting * flat) return { weight: 0, slide: true };
      return { weight: end, slide: false };
    }
    if (overhang && onDeck && pastTruck >= 0) return { weight: end, slide: false };
  }
  const nose = position + front * direction;
  const tail = position + rear * direction;
  const frontGap = nose >= line.start && nose <= line.end ? Math.abs(gap + front * reach) : Infinity;
  const rearGap = tail >= line.start && tail <= line.end ? Math.abs(gap + rear * reach) : Infinity;
  const closest = Math.min(frontGap, rearGap);
  if (!Number.isFinite(closest)) return;
  const centered = Math.abs(gap) <= radius;
  if (!centered && closest > BOARD_SHAPE.halfWidth + tuning.tipMargin) return;
  if (closest > radius) return centered && position >= line.start && position <= line.end ? { weight: 0, slide: false } : undefined;
  if (Math.abs(frontGap - rearGap) > tuning.truckBias) return { weight: frontGap < rearGap ? 1 : -1, slide: false };
  const rise = (front - rear) * Math.sin(pitch) - (line.heightAt(nose) - line.heightAt(tail));
  return { weight: Math.abs(rise) > tuning.heightBias ? -Math.sign(rise) : 0, slide: false };
}

export function catchGrind(lines: readonly GrindLine[], b: SkateBoard, input: SkateInput, fromWall: boolean, crosswise = false, stance = 0) {
  const air = b.mode === "air";
  const aim = air ? input.railWeight : 0;
  const intent = air && (input.held("manual") || input.held("lip"));
  const manual = input.manualEnd;
  if (b.sliding || b.braking || input.brake || b.mode === "manual" || (manual && !intent)) return;
  let best: Grind | undefined;
  let nearest = Infinity;
  for (const line of lines) {
    if (!air && line.kind === "rail") continue;
    const street = air && !fromWall && line.kind !== "coping" && (!line.ramp || !!line.ramp.rim || line.airOnly || intent);
    const assist = intent && street;
    if (manual && !street) continue;
    const along = b[line.axis];
    const overhang = along - clamp(along, line.start, line.end);
    if (overhang && (!street || line.trace || Math.abs(overhang) > maxReach)) continue;
    const frame = lineFrame(line, along);
    const alongX = line.axis === "x";
    const cross = alongX ? b.z : b.x;
    const span = alongX ? frame.dx : -frame.dz;
    const radius = line.kind === "rail" ? tuning.railRadius : street ? tuning.ledgeRadius : tuning.edgeRadius;
    const transverse = b.vz * frame.dx - b.vx * frame.dz;
    const gap = (cross - frame.cross) * span;
    const limit = air ? maxReach : radius;
    if (Math.abs(gap) > limit + (street ? Math.abs(transverse) * dt : 0)) continue;
    if (!air && !line.trace && line.ramp && !contains(line.ramp, b.x, b.z)) continue;
    const slope = line.slopeAt(along);
    const horizontal = b.vx * frame.dx + b.vz * frame.dz;
    const normal = b.vy - horizontal * slope;
    if (line.kind === "coping" && Math.cos(b.pitch) * Math.cos(b.roll) < tuning.copingUpright) continue;
    const offset = b.y - line.heightAt(along);
    const contact = line.kind === "coping" ? tuning.copingContact : tuning.contact;
    const tolerance = line.kind === "rail" && Math.abs(gap) > BOARD_SHAPE.track ? 0 : contact;
    if (offset > contact || (air && normal > 0) || offset < Math.min(0, normal) * dt - tolerance) continue;
    const scale = Math.hypot(1, slope);
    const speed = (horizontal + slope * b.vy) / scale;
    const approach = air ? Math.hypot(horizontal, transverse) : b.speed;
    const minimum = assist ? tuning.assistedSpeed : ride.grindSpeed;
    if (Math.abs(speed) < minimum || speed * horizontal <= 0) continue;
    if (air && Math.abs(horizontal) * scale < minimum) continue;
    const alignment = fromWall ? tuning.wallTransferAlignment : assist ? tuning.assistedAlignment
      : street ? tuning.streetAlignment : tuning.alignment;
    if (Math.abs(air ? horizontal : speed) < alignment * approach) continue;
    const elapsed = street && offset < 0 && normal < 0 ? Math.min(dt, offset / normal) : 0;
    const position = along - (alongX ? b.vx : b.vz) * elapsed;
    const contactGap = gap - transverse * elapsed;
    const endGap = position - clamp(position, line.start, line.end);
    const separation = contactGap * contactGap + endGap * endGap;
    if (separation > limit * limit || separation >= nearest) continue;
    const distance = line.distanceAlong(along) + overhang;
    if ((speed > 0 ? line.length - distance : distance) < axle) continue;
    const facing = Math.cos(b.heading) * frame.dx - Math.sin(b.heading) * frame.dz;
    const sideways = Math.abs(facing) < tuning.boardslideAlignment;
    let weight = aim;
    let slide = crosswise || sideways;
    if (air && !street && slide) {
      const across = sideways ? Math.sin(b.heading) * frame.dx + Math.cos(b.heading) * frame.dz : Math.sign(facing);
      const reach = Math.abs(across * Math.cos(b.pitch));
      if (!aim && Math.abs(gap) > BOARD_SHAPE.tip.x * reach + tuning.tipMargin) continue;
      if (!aim && Math.abs(gap) >= tipStart * reach) weight = Math.sign(gap * across);
      if (Math.abs(gap) > radius && (!weight || Math.abs(Math.abs(gap) - tuning.slideReach) > radius)) continue;
    } else if (air) {
      const across = -Math.cos(b.heading) * frame.dz - Math.sin(b.heading) * frame.dx;
      const hit = deckContact(line, b, { position, gap: contactGap, along: facing, across, radius }, stance, street, crosswise);
      if (!hit) continue;
      if (sideways && !hit.slide && !intent && !aim && contactGap * transverse > 0) {
        const front = (hit.weight > 0) === (Math.cos(stance) > 0);
        const axleGap = (front ? BOARD_SHAPE.front : -BOARD_SHAPE.rear) * Math.abs(across * Math.cos(b.pitch));
        if (offset > -normal * dt || Math.abs(contactGap) > axleGap + Number.EPSILON) continue;
      }
      weight ||= hit.weight;
      slide = hit.slide;
    }
    nearest = separation;
    best = { line, speed, distance, steering: 0, weight, slide, side: 0, offset: 0, tilt: 0 };
    if (!air || !nearest) break;
  }
  return best;
}

export function grindPosition({ line, distance }: Grind) {
  if (distance < 0) return line.start + distance;
  if (distance > line.length) return line.end + (distance - line.length);
  return line.positionAt(distance);
}

function place(b: SkateBoard, grind: Grind, park: Park) {
  const { line, speed } = grind;
  const axis = line.axis;
  const cross = axis === "x" ? "z" : "x";
  const along = grindPosition(grind);
  const slope = line.slopeAt(along);
  const horizontal = speed / Math.hypot(1, slope);
  const frame = lineFrame(line, along);
  const capture = grind.offset ? tuning.slideCapture : tuning.capture;
  if (line.trace) {
    const previous = lineFrame(line, b[axis]);
    const perpendicular = (b[cross] - previous.cross) * (axis === "x" ? previous.dx : previous.dz);
    b[cross] = frame.cross + damp(perpendicular, grind.offset, capture, dt) / (axis === "x" ? frame.dx : frame.dz);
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
  if (grind.slide ?? (sideways || crosswise)) {
    const side = Math.sign(angleTo(b.heading + stance, b.yaw) || 1);
    const across = Math.sign(line.axis === "x" ? Math.cos(b.heading) : Math.sin(b.heading));
    const approach = Math.sign(b[line.axis === "x" ? "z" : "x"] - frame.cross);
    const inside = approach || line.inside;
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
  const braking = input.brake;
  const gravity = ride.gravity * slope / Math.hypot(1, slope);
  const assist = driving > 0 && speed * gravity > 0
    ? Math.abs(input.z) * (line.ramp?.kind === "bridge" ? 1 : ride.uphillAssist) : 0;
  const resistance = braking ? direction * ride.braking : (gravity + direction * tuning.drag) * (1 - assist);
  const next = speed - resistance * dt;
  grind.speed = direction * clamp(direction * next, 0, ride.turbo + ride.boostGain);
  const distance = grind.distance + (speed + grind.speed) * dt / 2;
  grind.distance = direction > 0 ? Math.min(line.length, distance) : Math.max(0, distance);
  if (input.turnTap) grind.steering = Math.sign(input.turnTap) * dt;
  else if (grind.steering) grind.steering += Math.sign(grind.steering) * dt;
  b.boost = damp(b.boost, 0, 7, dt);
  b.braking = braking;
  place(b, grind, park);
  if (Math.abs(grind.steering) >= tuning.turnTime) {
    steerOff(grind, b, Math.sign(grind.steering), false);
    return "turn";
  }
  if (Math.abs(grind.speed) < tuning.stall) return "stall";
  if (direction > 0 ? grind.distance >= line.length : grind.distance <= 0) return "end";
}
