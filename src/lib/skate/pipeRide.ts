import { Euler, MathUtils, Matrix4 } from "three";
import { SKATE_COLLISION } from "@/config/skateCollision";
import { ALAMOSA_DECK, SKATE_PIPE } from "@/config/skatePipe";
import { BOARD_SHAPE as board } from "@/config/skateSupport";
import type { TerrainField } from "./course";
import { landingTime } from "./flightPose";
import type { SkateInput } from "./input";
import { H } from "./klodzkoPlan";
import type { Park } from "./park";
import { parkFrame, pipeFrame, skylight } from "./pipePlan";
import { angleTo, ride, type SkateBoard, type Trucks } from "./ride";
import { contact } from "./surface";

const { ride: tuning } = SKATE_PIPE;
const { tick } = ride;
const { z, radius, centerY, left, right } = skylight;
const deck = H(ALAMOSA_DECK);
const laneMin = left + board.halfWidth, laneMax = right - board.halfWidth;
const { clamp, damp, lerp, smoothstep } = MathUtils;
const tau = 2 * Math.PI;
const rake = Math.atan2(board.rearY - board.frontY, board.front - board.rear);
const spin = new Matrix4(), tilt = new Matrix4(), orientation = new Euler();

function deckLanding(park: Park, b: SkateBoard, steer: number) {
  const time = landingTime(b, deck);
  const turn = -steer * tick * ride.airGrip;
  const c = Math.cos(turn), s = Math.sin(turn);
  let { x, z, vx, vz } = b;
  for (let t = 0; t < time; t += tick) {
    const next = vx * c + vz * s;
    vz = vz * c - vx * s;
    vx = next;
    const dt = Math.min(tick, time - t);
    x += vx * dt;
    z += vz * dt;
  }
  const axial = pipeFrame.x(x, z);
  if ((axial < left || axial > right) && park.groundHeight(x, z) >= deck - SKATE_COLLISION.skin) return { x, z };
}

function wallPoint(park: Park, direction: number, x: number, z: number, y: number) {
  const ground = park.groundHeight(x, z);
  if (ground < y) return;
  const field = contact(park, { x, z, ground })?.field;
  const dx = parkFrame.dx(0, direction), dz = parkFrame.dz(0, direction);
  if (!field || field.height(x + dx * board.clearance, z + dz * board.clearance) >= y) return;
  let low = 0, high = board.clearance;
  for (let i = 0; i < 16; i++) {
    const t = (low + high) / 2;
    if (field.height(x + dx * t, z + dz * t) >= y) low = t;
    else high = t;
  }
  x += dx * high;
  z += dz * high;
  const point = field.sample(x, z);
  if (point.slope >= ride.transition.wallGrade) return { x, z, ...point };
}

function seatWall(b: SkateBoard, point: NonNullable<ReturnType<typeof wallPoint>>) {
  b.x = point.x;
  b.z = point.z;
  b.y = point.height;
  return point.height;
}

function touchdown(field: TerrainField, b: SkateBoard, remaining: number) {
  const { x, y, z, vx, vy, vz } = b;
  let low = 0, high = remaining;
  for (let i = 0; i < 10; i++) {
    const t = (low + high) / 2;
    const floor = field.height(x + vx * t, z + vz * t);
    if (y + (vy - ride.gravity * t / 2) * t > floor) low = t;
    else high = t;
  }
  return field.sample(x + vx * low, z + vz * low);
}

function seat(b: SkateBoard, angle: number, stance: number, yaw = parkFrame.yaw) {
  const { support } = b;
  const heading = b.heading - yaw + stance;
  const front = board.front + board.halfWidth * Math.abs(Math.sin(b.steer));
  const reach = front * Math.abs(Math.sin(heading)) + board.halfWidth * Math.abs(Math.cos(heading));
  const wheel = radius - board.radius;
  const lift = board.clearance + wheel - Math.sqrt(wheel * wheel - reach * reach);
  const offset = -Math.sin(angle) * lift;
  support.x = b.x + Math.sin(yaw) * offset;
  support.y = b.y + Math.cos(angle) * lift;
  support.z = b.z + Math.cos(yaw) * offset;
  spin.makeRotationY(yaw).multiply(tilt.makeRotationX(-angle))
    .multiply(tilt.makeRotationY(heading)).multiply(tilt.makeRotationZ(rake));
  orientation.setFromRotationMatrix(spin, "YZX");
  b.yaw = support.yaw = orientation.y;
  b.pitch = support.pitch = orientation.z;
  b.roll = support.roll = orientation.x;
}

export class PipeRide {
  private angle: number;
  private speed: number;
  private slip: number;
  private returning = false;
  private deckExit = false;
  private skim?: ReturnType<typeof wallPoint>;

  static enter(b: SkateBoard, park: Park, stance: number, turn = 0) {
    if (!park.terrain || b.mode !== "ride" || b.sliding || b.braking) return null;
    const x = pipeFrame.x(b.x, b.z);
    if (x < laneMin || x > laneMax) return null;
    const vx = pipeFrame.dx(b.vx, b.vz), vz = pipeFrame.dz(b.vx, b.vz);
    const along = Math.hypot(vz, b.vy);
    if (along < tuning.load || Math.abs(vx) > along * Math.tan(tuning.carve)) return null;
    const direction = Math.sign(vz);
    const across = (pipeFrame.z(b.x, b.z) - z) * direction;
    const heading = b.heading + pipeFrame.yaw;
    const tangent = -direction * Math.sin(heading);
    if (across < 0 || across > radius * Math.sin(tuning.climb) ||
      tangent < Math.cos(tuning.cone) || direction * turn * Math.cos(heading) < 0 ||
      Math.abs(Math.hypot(across, centerY - b.ground) - radius) > SKATE_COLLISION.skin ||
      b.ground >= centerY || Math.abs(b.y - b.ground) > SKATE_COLLISION.step) return null;
    const angle = Math.asin(across / radius);
    const crest = x + (Math.PI - angle) * radius * Math.cos(heading) / tangent;
    if (crest < laneMin || crest > laneMax) return null;
    return new PipeRide(b, stance, x, direction, angle, Math.atan2(-direction * along, vx), park);
  }

  private constructor(b: SkateBoard, stance: number, private x: number, private readonly direction: number,
    private readonly entry: number, heading: number, private readonly park: Park) {
    this.slip = angleTo(b.heading + pipeFrame.yaw, heading);
    this.angle = entry;
    this.speed = Math.min(tuning.speed, b.speed);
    b.mode = "loop";
    b.charge = b.boost = b.pumpTime = 0;
    b.nitro = false;
    this.place(b, stance, heading);
  }

  private place(b: SkateBoard, stance: number, heading: number) {
    const { angle, speed, direction, x } = this;
    const along = -direction * speed * Math.sin(heading);
    const s = Math.sin(angle), c = Math.cos(angle);
    const across = z + direction * radius * s;
    const vx = speed * Math.cos(heading), vz = direction * along * c;
    b.x = parkFrame.x(x, across);
    b.y = b.ground = centerY - radius * c;
    b.z = parkFrame.z(x, across);
    b.vx = parkFrame.dx(vx, vz);
    b.vy = along * s;
    b.vz = parkFrame.dz(vx, vz);
    b.speed = Math.abs(speed);
    seat(b, direction * angle, stance);
    return along;
  }

  static recover(b: SkateBoard, stance: number, time: number, loop: PipeRide) {
    const wall = b.y >= deck && loop.skim;
    const overDeck = loop.deckExit && b.y >= deck;
    const remaining = landingTime(b, overDeck || wall ? deck : b.ground);
    const belowDeck = loop.deckExit && !overDeck;
    const fraction = time / (time + remaining);
    const t = overDeck || wall ? fraction : belowDeck ? smoothstep(deck - b.y, 0, deck - b.ground) : smoothstep(fraction, 0, 1);
    const start = belowDeck ? 0 : angleTo(0, loop.direction * loop.angle);
    const landingAngle = overDeck ? 0 : Math.atan2(pipeFrame.z(b.x, b.z) - z, centerY - b.ground);
    const x = pipeFrame.x(b.x, b.z);
    const outside = Math.max(left - x, x - right);
    const field = !overDeck && !wall && outside > 0 && contact(loop.park, b)?.field;
    const point = wall || (field && touchdown(field, b, remaining));
    if (point) {
      const { dx, dz, slope } = point;
      const mix = wall ? 1 : smoothstep(outside, 0, board.halfLength);
      const tilt = Math.atan(slope);
      const along = t * mix * tilt * pipeFrame.dx(dx, dz);
      const across = lerp(start, lerp(landingAngle, tilt * pipeFrame.dz(dx, dz), mix), t);
      seat(b, Math.hypot(along, across), stance, parkFrame.yaw + Math.atan2(along, across));
    } else {
      seat(b, lerp(start, landingAngle, t), stance);
    }
  }

  wallContact(b: SkateBoard) {
    if (!this.skim || b.y > deck) return;
    const point = wallPoint(this.park, this.direction, b.x, b.z, b.y);
    if (point) return seatWall(b, point);
  }

  advance(b: SkateBoard, input: SkateInput, stance: number, trucks: Trucks) {
    const { angle, speed } = this;
    const { gravity, drag } = tuning;
    trucks.steer(b, input.x, tuning.steerRate);
    b.steer = trucks.axleAngle(b, speed) * Math.cos(stance);
    this.slip = damp(this.slip, 0, ride.grip, tick);
    const heading = b.heading + pipeFrame.yaw + this.slip;
    const tangent = -this.direction * Math.sin(heading);
    b.braking = angle < Math.PI && (input.z > 0 || input.brake);
    const pumping = !this.returning && !b.braking && angle < Math.PI / 2;
    const reserve = tuning.speed ** 2 - speed ** 2 - 2 * gravity * radius * (1 - Math.cos(angle));
    const effort = pumping ? Math.min(-input.z * tuning.push, Math.max(0, reserve) / (2 * speed * tick)) : 0;
    const brake = b.braking ? Math.min(tuning.brake, Math.max(0, speed) / tick) : 0;
    const acceleration = (effort - gravity * Math.sin(angle)) * tangent - drag * speed - brake;
    const distance = (speed + acceleration * tick / 2) * tick;
    this.x += distance * Math.cos(heading);
    this.angle += distance * tangent / radius;
    const correction = gravity * (Math.sin(angle) - Math.sin(this.angle)) * tangent / 2;
    this.speed += (acceleration + correction) * tick;
    if (this.speed <= 0) this.returning = true;
    const exit = this.returning && this.angle <= this.entry;
    const finish = this.angle >= tau;
    this.angle = clamp(this.angle, this.entry, tau);
    const along = this.place(b, stance, heading);
    const margin = Math.min(this.x - left, right - this.x);
    const normal = along ** 2 + radius * gravity * Math.cos(this.angle);
    let late = false, release = normal < 0 || (b.y > centerY && tangent <= 0);
    if (margin < 0 && this.angle > Math.PI && b.vy < 0 && b.y > deck && normal >= 0 && tangent > 0) {
      const time = landingTime(b, deck);
      const rotation = Math.abs(angleTo(0, this.angle));
      if (time * ride.airTurn <= rotation) {
        late = time * (ride.airTurn + Math.abs(along) / radius) < rotation;
        if (!late) release = true;
      }
    }
    const length = late ? board.halfLength : board.front;
    const reach = length * Math.abs(Math.cos(heading)) + board.halfWidth * Math.abs(tangent);
    const approach = this.angle < Math.PI / 2 && b.y < centerY - board.halfLength;
    const belowRim = margin < -board.halfWidth && this.angle > Math.PI && b.y <= deck;
    const end = belowRim || margin < (approach ? board.halfWidth : -reach);
    const carve = this.angle < Math.PI / 2 && tangent < Math.cos(tuning.carve);
    if (end && (late || b.y > centerY)) release = true;
    if (belowRim && !finish) {
      const ground = this.park.groundHeight(b.x, b.z);
      const gap = b.y - ground;
      if (ground >= deck - board.radius || gap < -SKATE_COLLISION.step) {
        const point = wallPoint(this.park, this.direction, b.x, b.z, b.y);
        if (!point) return;
        seatWall(b, point);
      }
      if (gap > SKATE_COLLISION.step) release = true;
    }
    if (release) {
      const hit = b.y > deck && deckLanding(this.park, b, input.spinX);
      if (hit && late) this.skim = wallPoint(this.park, this.direction, hit.x, hit.z, deck - board.radius);
      this.deckExit = !!hit && !this.skim;
      b.steer = 0;
      return "release";
    }
    if (exit || finish || end || carve || tangent <= 0) {
      b.mode = "ride";
      b.braking = false;
      return finish ? "complete" : this.returning ? "exit" : "carve";
    }
  }
}
