import { Euler, MathUtils, Matrix4 } from "three";
import { SKATE_COLLISION } from "@/config/skateCollision";
import { SKATE_PIPE } from "@/config/skatePipe";
import { BOARD_SHAPE as board } from "@/config/skateSupport";
import type { SkateInput } from "./input";
import type { Park } from "./park";
import { parkFrame, pipeFrame, skylight } from "./pipePlan";
import { angleTo, ride, type SkateBoard } from "./ride";

const { ride: tuning, shell } = SKATE_PIPE;
const { tick } = ride;
const { z, radius, centerY, left, right } = skylight;
const laneMin = left + board.halfWidth, laneMax = right - board.halfWidth;
const { clamp, lerp, smoothstep } = MathUtils;
const tau = 2 * Math.PI;
const alignAt = Math.PI - shell.opening - Math.asin(board.halfLength / radius);
const rake = Math.atan2(board.rearY - board.frontY, board.front - board.rear);
const spin = new Matrix4(), tilt = new Matrix4(), orientation = new Euler();

function seat(b: SkateBoard, angle: number, stance: number) {
  const { support } = b;
  const heading = b.heading + pipeFrame.yaw + stance;
  const reach = board.front * Math.abs(Math.sin(heading)) + board.halfWidth * Math.abs(Math.cos(heading));
  const wheel = radius - board.radius;
  const lift = board.clearance + wheel - Math.sqrt(wheel * wheel - reach * reach);
  const offset = -Math.sin(angle) * lift;
  support.x = b.x + parkFrame.dx(0, offset);
  support.y = b.y + Math.cos(angle) * lift;
  support.z = b.z + parkFrame.dz(0, offset);
  spin.makeRotationY(parkFrame.yaw).multiply(tilt.makeRotationX(-angle))
    .multiply(tilt.makeRotationY(heading)).multiply(tilt.makeRotationZ(rake));
  orientation.setFromRotationMatrix(spin, "YZX");
  b.yaw = support.yaw = orientation.y;
  b.pitch = support.pitch = orientation.z;
  b.roll = support.roll = orientation.x;
}

export class PipeRide {
  private angle: number;
  private speed: number;
  private readonly track: number;
  private readonly slip: number;
  private returning = false;
  private steer = 0;
  private slope = 0;

  static enter(b: SkateBoard, park: Park, stance: number) {
    if (!park.terrain || b.mode !== "ride" || b.sliding || b.braking) return null;
    const x = pipeFrame.x(b.x, b.z);
    if (x < laneMin || x > laneMax) return null;
    const vx = pipeFrame.dx(b.vx, b.vz), vz = pipeFrame.dz(b.vx, b.vz);
    if (Math.abs(vz) < tuning.load * Math.cos(tuning.cone) || Math.abs(vx) > Math.abs(vz)) return null;
    const direction = Math.sign(vz);
    const across = (pipeFrame.z(b.x, b.z) - z) * direction;
    if (across < 0 || across > radius * Math.sin(tuning.cone) ||
      -direction * Math.sin(b.heading + pipeFrame.yaw) < Math.cos(tuning.cone) ||
      Math.abs(Math.hypot(across, centerY - b.ground) - radius) > SKATE_COLLISION.skin ||
      b.ground >= centerY || Math.abs(b.y - b.ground) > SKATE_COLLISION.step) return null;
    const angle = Math.asin(across / radius);
    const slope = vx / Math.hypot(vz, b.vy);
    const control = x + slope * (alignAt - angle) * radius / 3;
    if (control < laneMin || control > laneMax) return null;
    return new PipeRide(b, stance, x, direction, angle, slope);
  }

  private constructor(b: SkateBoard, stance: number, private readonly start: number, private readonly direction: number,
    private readonly entry: number, private readonly entrySlope: number) {
    this.track = clamp(start + entrySlope * (alignAt - entry) * radius / 2, laneMin, laneMax);
    this.slip = angleTo(Math.atan2(-direction, entrySlope), b.heading + pipeFrame.yaw);
    this.angle = entry;
    this.speed = Math.min(tuning.speed, b.speed);
    b.mode = "loop";
    b.charge = b.steer = b.boost = b.pumpTime = 0;
    b.nitro = false;
    this.place(b, stance);
  }

  private line(previousX: number, previousAngle: number) {
    if (this.angle >= tau - alignAt) {
      const span = alignAt * radius;
      const t = 1 - (tau - this.angle) / alignAt;
      const turn = -this.direction * Math.tan(this.steer);
      const slope = t * clamp(turn, 2 * (laneMin - this.track) / span, 2 * (laneMax - this.track) / span);
      const distance = radius * (this.angle - Math.max(previousAngle, tau - alignAt));
      return { x: previousX + distance * (this.slope + slope) / 2, slope };
    }
    const span = (alignAt - this.entry) * radius;
    const t = clamp((this.angle - this.entry) * radius / span, 0, 1);
    const x = lerp(this.start, this.track, t * t * (3 - 2 * t)) + this.entrySlope * span * t * (1 - t) ** 2;
    const slope = 6 * (this.track - this.start) * t * (1 - t) / span + this.entrySlope * (1 - t) * (1 - 3 * t);
    return { x, slope };
  }

  private place(b: SkateBoard, stance: number, previousAngle = this.angle) {
    const { angle, speed, direction } = this;
    const { x, slope } = this.line(pipeFrame.x(b.x, b.z), previousAngle);
    this.slope = slope;
    const along = speed / Math.hypot(1, slope);
    const s = Math.sin(angle), c = Math.cos(angle);
    const across = z + direction * radius * s;
    const vx = along * slope, vz = direction * along * c;
    b.x = parkFrame.x(x, across);
    b.y = b.ground = centerY - radius * c;
    b.z = parkFrame.z(x, across);
    b.vx = parkFrame.dx(vx, vz);
    b.vy = along * s;
    b.vz = parkFrame.dz(vx, vz);
    b.speed = Math.abs(speed);
    const slip = this.slip * (1 - smoothstep(angle, this.entry, alignAt));
    b.heading += angleTo(b.heading, Math.atan2(-direction, slope) + slip + parkFrame.yaw);
    seat(b, direction * angle, stance);
    return along;
  }

  static recover(b: SkateBoard, stance: number, time: number, loop: PipeRide) {
    const fall = Math.max(0, b.y - b.ground);
    const remaining = (b.vy + Math.sqrt(b.vy ** 2 + 2 * ride.gravity * fall)) / ride.gravity;
    const t = smoothstep(time / (time + remaining), 0, 1);
    const landingAngle = Math.atan2(pipeFrame.z(b.x, b.z) - z, centerY - b.ground);
    seat(b, lerp(loop.direction * loop.angle, landingAngle, t), stance);
  }

  advance(b: SkateBoard, input: SkateInput, stance: number) {
    const { angle, speed } = this;
    const { gravity, drag } = tuning;
    this.steer = clamp(this.steer + input.x * tick * tuning.steerRate, -tuning.steer, tuning.steer);
    const tangent = 1 / Math.hypot(1, this.slope);
    b.braking = angle < Math.PI && (input.z > 0 || input.brake);
    const pumping = !this.returning && !b.braking && angle < Math.PI / 2;
    const reserve = tuning.speed ** 2 - speed ** 2 - 2 * gravity * radius * (1 - Math.cos(angle));
    const effort = pumping ? Math.min(-input.z * tuning.push, Math.max(0, reserve) / (2 * speed * tick)) : 0;
    const brake = b.braking ? Math.min(tuning.brake, Math.max(0, speed) / tick) : 0;
    const acceleration = (effort - gravity * Math.sin(angle)) * tangent - drag * speed - brake;
    this.angle += (speed + acceleration * tick / 2) * tangent * tick / radius;
    const correction = gravity * (Math.sin(angle) - Math.sin(this.angle)) * tangent / 2;
    this.speed += (acceleration + correction) * tick;
    if (this.speed <= 0) this.returning = true;
    const exit = this.returning && this.angle <= this.entry;
    const finish = this.angle >= tau;
    this.angle = clamp(this.angle, this.entry, tau);
    const along = this.place(b, stance, angle);
    if (exit || finish) {
      b.mode = "ride";
      b.braking = false;
      return finish ? "complete" : "exit";
    }
    const normal = along ** 2 + radius * gravity * Math.cos(this.angle);
    if (normal < 0) return "release";
  }
}
