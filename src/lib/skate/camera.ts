import { MathUtils, Vector3 } from "three";
import { SKATE } from "@/config/skate";
import type { SkateBoard } from "./game";
import { contains, rampHeight, type Park } from "./park";
import { angleTo } from "./ride";

const { overview, follow, fall } = SKATE.camera;
const { damp, lerp, clamp, degToRad } = MathUtils;
const tilt = degToRad(overview.tilt);
const sin = Math.sin(tilt), cos = Math.cos(tilt);
const tangent = Math.tan(degToRad(overview.fov) / 2);

function shot(fov: number) {
  return { position: new Vector3(), target: new Vector3(), fov };
}

export type SkateShot = ReturnType<typeof shot>;

function fit(y: number, z: number, halfWidth: number, aspect: number) {
  const height = y - overview.focusY;
  const depth = z - overview.focusZ;
  const vertical = Math.abs(height * cos - depth * sin) / overview.fillY;
  const horizontal = halfWidth / (overview.fillX * aspect);
  return height * sin + depth * cos + Math.max(horizontal, vertical) / tangent;
}

function blocked(park: Park, x: number, y: number, z: number) {
  if (x > park.bounds.right || z < park.bounds.back) return true;
  for (const prop of park.walls) if (prop.height > y && contains(prop, x, z)) return true;
  for (const ramp of park.ramps) {
    if (!contains(ramp, x, z)) continue;
    const h = rampHeight(ramp, x, z);
    if (y < h + .006 && (ramp.kind !== "bridge" || y > h - .02)) return true;
  }
  return false;
}

export class SkateCamera {
  readonly overhead = shot(overview.fov);
  readonly chase = shot(follow.fov);
  private heading = 0;
  private line = 0;
  private vert = 0;
  private profile = 0;
  private lift = 0;
  private arm = 1;
  private sway = 0;
  private initialized = false;
  private readonly last = new Vector3();

  constructor(private readonly park: Park) {}

  reset() {
    this.initialized = false;
  }

  update(b: SkateBoard, dt: number, aspect: number, screenAspect: number, chasing: boolean) {
    const snap = !this.initialized || this.last.distanceToSquared(b) > .25 ** 2;
    this.frame(b, dt, chasing ? screenAspect : aspect, snap);
    this.track(b, dt, snap);
    this.last.copy(b);
    this.initialized = true;
    return this;
  }

  private frame(b: SkateBoard, dt: number, aspect: number, snap: boolean) {
    const { bounds: { left, right, back, front }, roof } = this.park;
    const wide = Math.max(overview.minAspect, aspect);
    const half = (right - left) / 2;
    const distance = Math.max(
      fit(0, front, half, wide),
      fit(.17, front, half, wide),
      fit(.3, back, half, wide),
      fit(roof.height + .09, roof.back, half, wide),
    );
    const side = Math.max(0, half * (1 - aspect / wide));
    const center = (left + right) / 2;
    const x = center + clamp(b.x - center, -side, side) + Math.min(0, b.x - left);
    const { target, position } = this.overhead;
    target.set(snap ? x : damp(target.x, x, 12, dt), overview.focusY, overview.focusZ);
    position.set(target.x, target.y + distance * sin, target.z + distance * cos);
  }

  private approach(b: SkateBoard, dt: number, snap: boolean) {
    const { bounds } = this.park;
    const { transition } = follow;
    const gap = transition.approach;
    let framing = 0;
    for (const ramp of this.park.ramps) {
      if (ramp.kind !== "quarter" && ramp.kind !== "wall") continue;
      const rear = ramp.axis === "z";
      const east = ramp.right === bounds.right;
      if (rear ? b.x < ramp.left || b.x > ramp.right : b.z < ramp.back || b.z > ramp.front) continue;
      const distance = rear ? b.z - bounds.back : east ? bounds.right - b.x : b.x - bounds.left;
      const aim = rear ? Math.sin(this.line) : Math.cos(this.line);
      const approach = (1 - MathUtils.smootherstep(distance, .008, gap)) * Math.abs(aim);
      if (approach <= framing) continue;
      framing = approach;
      const a = transition.angle;
      if (rear) this.profile = Math.PI / 2 + (b.x > (bounds.left + bounds.right) / 2 ? -a : a);
      else this.profile = east ? a : Math.PI - a;
    }
    this.vert = snap ? framing : damp(this.vert, framing, transition.speed, dt);
    return this.line + angleTo(this.line, this.profile) * this.vert;
  }

  private track(b: SkateBoard, dt: number, snap: boolean) {
    const { chase, park } = this;
    if (b.mode === "fall") return this.drop(b, b.fallTime);
    if (b.mode === "air" && b.vy < 0 && b.y > 0) {
      const speed = Math.sqrt(b.vy ** 2 + 2 * SKATE.ride.gravity * b.y);
      const time = (speed + b.vy) / SKATE.ride.gravity;
      if (time < Math.min(fall.anticipation, speed * fall.panTime) &&
        (b.z + b.vz * time > park.bounds.front || b.x + b.vx * time < park.bounds.left - SKATE.ride.curb))
        return this.drop(b, -time);
    }
    const { transition } = follow;
    if (snap || b.mode !== "air") this.line = b.heading;
    const direction = this.approach(b, dt, snap);
    const turn = angleTo(this.heading, direction);
    this.heading = snap ? direction : this.heading + clamp(turn * (1 - Math.exp(-follow.turn * dt)), -follow.maxTurn * dt, follow.maxTurn * dt);
    const side = clamp(turn * 2.5, -1, 1) * follow.corner;
    this.sway = snap ? 0 : damp(this.sway, side, 9, dt);
    const dx = Math.cos(this.heading), dz = -Math.sin(this.heading);
    const altitude = b.mode === "air" ? Math.max(0, b.y - b.ground) : 0;
    const height = b.y - Math.min(follow.airMax, altitude * .44);
    this.lift = snap ? height : damp(this.lift, height, follow.climb, dt);
    this.lift = clamp(this.lift, b.y - follow.airMax, b.y + follow.airMax);
    const rise = follow.height + (b.wallRide ? .052 : this.vert * transition.lift);
    const length = follow.distance + .018 * b.boost + this.vert * (transition.distance + altitude * .79);
    const backX = -dx * length - dz * this.sway;
    const backZ = -dz * length + dx * this.sway + (b.wallRide ? .088 : 0);
    let allowed = 1;
    for (let i = 1; i <= 16; i++) {
      const t = i / 16;
      const y = lerp(b.y + .012, this.lift + rise, t);
      if (blocked(park, b.x + backX * t, y, b.z + backZ * t)) {
        allowed = (i - 1) / 16;
        break;
      }
    }
    this.arm = snap || allowed < this.arm ? allowed : damp(this.arm, allowed, 10, dt);
    const offset = (1 - this.arm) * .052;
    chase.position.set(b.x + backX * this.arm, this.lift + rise + offset, b.z + backZ * this.arm);
    const ahead = follow.lead * (.3 + .7 * this.arm) * (1 - this.vert * .95);
    const targetY = lerp(this.lift, b.y, follow.float) + follow.focus - this.vert * altitude * .34;
    chase.target.set(b.x + dx * ahead, targetY, b.z + dz * ahead);
    chase.fov = follow.fov + b.boost * follow.boostFov + this.vert * transition.fov;
    const slot = park.tunnel;
    if (b.y < slot.height && b.z <= slot.front) {
      const tunnel = SKATE.camera.tunnel;
      const distance = Math.max(slot.left - b.x, b.x - slot.right, 0);
      const margin = (b.x > slot.right ? dx : -dx) > 0 ? tunnel.distance : 0;
      const t = 1 - MathUtils.smootherstep(distance - margin, 0, tunnel.approach);
      const side = dx >= 0 ? 1 : -1;
      chase.position.x = lerp(chase.position.x, b.x - side * tunnel.distance, t);
      chase.position.y = lerp(chase.position.y, tunnel.height, t);
      chase.position.z = lerp(chase.position.z, slot.line, t);
      chase.target.x = lerp(chase.target.x, b.x, t);
      chase.target.y = lerp(chase.target.y, tunnel.focus, t);
      chase.target.z = lerp(chase.target.z, b.z, t);
      chase.fov = lerp(chase.fov, tunnel.fov, t);
    }
  }

  private drop(b: SkateBoard, t: number) {
    const { chase, park: { bounds, cabinet } } = this;
    const crossingX = b.x - t * b.vx, crossingZ = b.z - t * b.vz;
    const front = crossingZ > bounds.front;
    const rear = crossingZ < cabinet.back;
    const left = crossingX < cabinet.left ? cabinet.left : bounds.left;
    const past = Math.max(0, t - b.fallEnd * .84);
    const x = b.x - b.vx * past, z = b.z - b.vz * past;
    const y = b.y - b.vy * past - .5 * SKATE.ride.gravity * past ** 2;
    const arrivalSpeed = Math.max(0, -b.vy - SKATE.ride.gravity * t);
    const lead = Math.min(fall.anticipation, arrivalSpeed * fall.panTime);
    const pan = MathUtils.smootherstep(t + lead, 0, fall.panTime);
    const dx = Math.cos(this.heading), dz = -Math.sin(this.heading);
    const sideX = dx > .15 || crossingX > bounds.right - fall.reach ? -fall.reach : fall.reach;
    const eyeX = front ? x + sideX : rear ? x - fall.reach : Math.min(x + fall.gap, left - fall.gap);
    const eyeZ = front ? Math.max(z - fall.gap, bounds.front + fall.gap)
      : rear ? (bounds.back + cabinet.back) / 2 : z + fall.reach;
    chase.position.set(
      lerp(x - dx * follow.distance, eyeX, pan),
      y + follow.height + pan * fall.lift,
      lerp(z - dz * follow.distance, eyeZ, pan),
    );
    if (y < 0) {
      const clearance = Math.max(0, chase.position.y) / -y;
      const clip = SKATE.camera.clip.chase;
      if (front) chase.position.z = Math.max(chase.position.z, bounds.front + clip - (z - bounds.front) * clearance);
      else chase.position.x = Math.min(chase.position.x, left - clip + (left - x) * clearance);
    }
    chase.target.set(x + (1 - pan) * dx * follow.lead, y + follow.focus + pan * fall.focus, z + (1 - pan) * dz * follow.lead);
    chase.fov = follow.fov + fall.fov * pan;
  }
}
