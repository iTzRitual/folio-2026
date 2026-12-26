import { MathUtils } from "three";
import type { SkateInput } from "./input";
import { rampHeight, rampSlope, type Park, type Ramp } from "./park";
import { angleTo, axle, ride, type SkateBoard } from "./ride";
import { BOARD_SHAPE, clearCoping, supportPose } from "./support";

const { lerp, smootherstep } = MathUtils;
const { dropIn, tick } = ride;

export function canStall(ramp: Ramp, b: SkateBoard, input: SkateInput) {
  if (ramp.kind !== "quarter" || b.mode !== "ride" || !input.held("grind") || input.charging) return false;
  const across = ramp.axis === "x" ? b.z : b.x;
  const min = ramp.axis === "x" ? ramp.back : ramp.left;
  const max = ramp.axis === "x" ? ramp.front : ramp.right;
  return b.vy > b.speed * dropIn.alignment && across >= min + BOARD_SHAPE.halfWidth && across <= max - BOARD_SHAPE.halfWidth;
}

function entryPoint(ramp: Ramp, inside: number) {
  const { profile } = ramp;
  let distance = axle;
  for (let i = inside > 0 ? 0 : profile.length - 1; profile[i + inside]; i += inside) {
    const [a, h] = profile[i], [b, k] = profile[i + inside];
    const segment = Math.hypot(b - a, k - h);
    if (distance <= segment) return lerp(a, b, distance / segment);
    distance -= segment;
  }
  return profile[inside > 0 ? profile.length - 1 : 0][0];
}

export class DropIn {
  private elapsed = 0;
  private readonly inside: number;
  private readonly lip: number;
  private readonly top: number;
  private readonly startAngle: number;
  private readonly target: number;
  private readonly targetAngle: number;
  private readonly targetReach: number;
  private readonly targetLift: number;
  readonly stance: number;
  readonly rollout: number;

  constructor(private readonly ramp: Ramp, b: SkateBoard, park: Park) {
    const { axis, profile } = ramp;
    const inside = this.inside = profile[0][1] > profile.at(-1)![1] ? 1 : -1;
    [this.lip, this.top] = inside > 0 ? profile[0] : profile.at(-1)!;
    const inward = axis === "x" ? inside > 0 ? 0 : Math.PI : -inside * Math.PI / 2;
    b.heading += angleTo(b.heading, inward);
    this.stance = Math.round((b.yaw - b.heading) / Math.PI) * Math.PI;
    this.startAngle = b.pitch * Math.cos(this.stance);
    this.target = entryPoint(ramp, inside);
    const entry = { x: b.x, z: b.z, [axis]: this.target, ground: 0, y: 0 };
    entry.ground = entry.y = rampHeight(ramp, entry.x, entry.z);
    const foot = inside > 0 ? profile.at(-1)! : profile[0];
    this.rollout = Math.sqrt(2 * (entry.y - foot[1]) / ride.gravity);
    const pose = supportPose(park, entry, b.heading + this.stance);
    const angle = this.targetAngle = pose.pitch * Math.cos(this.stance);
    const x = (pose[axis] - this.lip) * inside, y = pose.y - this.top;
    this.targetReach = x * Math.cos(angle) + y * Math.sin(angle);
    this.targetLift = y * Math.cos(angle) - x * Math.sin(angle);
    b.mode = "stall";
    b.speed = b.vx = b.vy = b.vz = b.charge = b.boost = b.pumpTime = 0;
    b.braking = b.sliding = false;
  }

  advance(b: SkateBoard, input: SkateInput) {
    if (input.grindReleased) b.mode = "dropIn";
    this.elapsed += tick;
    if (b.mode === "stall") this.elapsed = Math.min(this.elapsed, dropIn.mount);
    const time = this.elapsed - dropIn.mount;
    if (time >= dropIn.commit) {
      const { axis } = this.ramp;
      b[axis] = this.target;
      b.ground = b.y = rampHeight(this.ramp, b.x, b.z);
      const slope = rampSlope(this.ramp, b.x, b.z);
      b.speed = Math.sqrt(2 * ride.gravity * (this.top - b.y));
      const speed = this.inside * b.speed / Math.hypot(1, slope);
      b[axis === "x" ? "vx" : "vz"] = speed;
      b.vy = speed * slope;
      b.mode = "ride";
      return true;
    }
    const diving = time > 0;
    const angle = diving
      ? lerp(dropIn.angle, this.targetAngle, smootherstep(time, 0, dropIn.commit))
      : lerp(this.startAngle, dropIn.angle, smootherstep(this.elapsed, 0, dropIn.mount));
    const c = Math.cos(angle), s = Math.sin(angle);
    const reach = diving ? lerp(this.targetReach, dropIn.pivot, smootherstep(angle, this.targetAngle, dropIn.rollOff)) : dropIn.pivot;
    const rise = Math.cos(this.stance) < 0 ? dropIn.noseRise : dropIn.tailRise;
    const lift = lerp(diving ? this.targetLift : BOARD_SHAPE.clearance, -rise, smootherstep(angle, dropIn.rollOff, dropIn.seat));
    const pose = b.support;
    const cross = this.ramp.axis === "x" ? "z" : "x";
    pose[cross] = b[cross];
    pose[this.ramp.axis] = this.lip + this.inside * (reach * c - lift * s);
    pose.y = this.top + (diving ? s : Math.max(0, s)) * reach + lift * c;
    pose.yaw = b.yaw = b.heading + this.stance;
    pose.pitch = b.pitch = angle * Math.cos(this.stance);
    pose.roll = b.roll = 0;
    clearCoping(this.ramp, pose);
    b[this.ramp.axis] = pose[this.ramp.axis] + this.inside * BOARD_SHAPE.clearance * s;
    b.y = pose.y - BOARD_SHAPE.clearance * c;
    b.ground = rampHeight(this.ramp, b.x, b.z);
    return false;
  }
}
