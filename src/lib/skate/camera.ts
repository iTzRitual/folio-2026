import { MathUtils, Vector3 } from "three";
import { SKATE } from "@/config/skate";
import { SKATE_PIPE } from "@/config/skatePipe";
import { deckFront } from "./klodzkoPlan";
import { BowlCamera, type SkateShot } from "./pipeCamera";
import type { SkateBoard } from "./game";
import { contains, insideSolid, rampHeight, type Park } from "./park";
import { angleTo } from "./ride";

const { follow, fall, crouch } = SKATE.camera;
const { damp, lerp, clamp } = MathUtils;

export type { SkateShot };

function blocked(park: Park, x: number, y: number, z: number) {
  if (x > park.bounds.right || z < park.bounds.back) return true;
  for (const prop of park.solids) {
    if (y < prop.top && y > prop.bottom && insideSolid(prop, x, z)) return true;
  }
  if (park.fixtures) for (const prop of park.fixtures) {
    if (y < prop.top && y > prop.bottom && insideSolid(prop, x, z)) return true;
  }
  for (const ramp of park.ramps) {
    if (ramp.bowl || ramp.approach || y < ramp.base[0] || !contains(ramp, x, z)) continue;
    const h = rampHeight(ramp, x, z);
    if (y < h + .006 && (ramp.kind !== "bridge" || y > h - .02)) return true;
  }
  return false;
}

export class SkateCamera {
  readonly chase: SkateShot = { position: new Vector3(), target: new Vector3(), fov: follow.fov };
  private readonly bowl: BowlCamera;
  private heading = 0;
  private line = 0;
  private vert = 0;
  private profile = 0;
  private lift = 0;
  private takeoff = 0;
  private bankDrop = 0;
  private arm = 1;
  private sway = 0;
  private initialized = false;
  private departure?: SkateShot;
  private readonly last = new Vector3();

  constructor(private readonly park: Park) {
    this.bowl = new BowlCamera(park);
  }

  reset() {
    this.initialized = false;
  }

  update(b: SkateBoard, dt: number) {
    const snap = !this.initialized || this.last.distanceToSquared(b) > .25 ** 2;
    if (snap) this.departure = undefined;
    this.track(b, dt, snap);
    this.last.copy(b);
    this.initialized = true;
    return this;
  }

  private front(x: number) {
    return this.park.terrain ? deckFront(x) : this.park.bounds.front;
  }

  private approach(b: SkateBoard, dt: number, snap: boolean) {
    const { bounds } = this.park;
    const { transition } = follow;
    const gap = transition.approach;
    let framing = 0;
    for (const ramp of this.park.ramps) {
      if (this.park.gallery && (b.y >= this.park.gallery.bottom) !== !!ramp.base[0] && contains(this.park.gallery, b.x, b.z)) continue;
      if (ramp.halfpipe && !ramp.transition && contains(ramp, b.x, b.z)) {
        const [start] = ramp.profile, end = ramp.profile.at(-1)!;
        const bend = Math.sign(end[1] - start[1]);
        const distance = (b.x - ramp.left) / (ramp.right - ramp.left);
        const angle = (Math.PI / 2 - transition.angle) * (bend > 0 ? distance : 1 - distance);
        this.profile = Math.PI / 2 - angle * bend;
        framing = 1;
        break;
      }
      if (ramp.kind !== "quarter" && ramp.kind !== "wall") continue;
      const rear = ramp.axis === "z";
      const first = ramp.profile[0], last = ramp.profile.at(-1)!;
      const positive = last[1] > first[1];
      const lip = positive ? last[0] : first[0];
      if (rear ? b.x < ramp.left || b.x > ramp.right : b.z < ramp.back || b.z > ramp.front) continue;
      const distance = Math.abs(lip - b[ramp.axis]);
      const aim = rear ? Math.sin(this.line) : Math.cos(this.line);
      const approach = (1 - MathUtils.smootherstep(distance, .008, gap)) * Math.abs(aim);
      if (approach <= framing) continue;
      framing = approach;
      const a = transition.angle;
      if (rear) this.profile = (positive ? -1 : 1) * (Math.PI / 2 + (b.x > (bounds.left + bounds.right) / 2 ? -a : a));
      else this.profile = positive ? a : Math.PI - a;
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
      const x = b.x + b.vx * time, z = b.z + b.vz * time;
      if (time < Math.min(fall.anticipation, speed * fall.panTime) &&
        (z > this.front(x) || x < park.bounds.left - SKATE.ride.curb) && !park.supported(x, z, b.y)) {
        if (!snap && !this.departure && this.bowl.overBowl(chase.position)) {
          this.departure = {
            position: chase.position.clone().sub(this.last),
            target: chase.target.clone().sub(this.last),
            fov: chase.fov,
          };
        }
        return this.drop(b, -time);
      }
    }
    this.departure = undefined;
    const { transition } = follow;
    if (snap || b.mode !== "air") this.line = b.heading;
    const direction = this.approach(b, dt, snap);
    const turn = angleTo(this.heading, direction);
    const transitionLimit = this.vert * transition.distance > SKATE.camera.clip ? SKATE_PIPE.camera.maxAim : follow.maxTurn;
    const limit = Math.min(transitionLimit, this.bowl.turnLimit(b)) * dt;
    this.heading = snap ? direction : this.heading + clamp(turn * (1 - Math.exp(-follow.turn * dt)), -limit, limit);
    const side = clamp(turn * 2.5, -1, 1) * follow.corner;
    this.sway = snap ? 0 : damp(this.sway, side, 9, dt);
    const dx = Math.cos(this.heading), dz = -Math.sin(this.heading);
    const altitude = b.mode === "air" ? Math.max(0, b.y - b.ground) : 0;
    const height = b.y - Math.min(follow.airMax, altitude * .44);
    if (snap || b.mode !== "air") this.takeoff = b.ground;
    const airOffset = Math.min(altitude, Math.max(follow.airMax, b.y - this.takeoff));
    const lift = snap ? height : damp(this.lift, height, follow.climb, dt);
    const floor = snap ? -Infinity : this.lift - follow.height * follow.climb * dt;
    this.lift = Math.max(floor, clamp(lift, b.y - follow.airMax, b.y + follow.airMax));
    const low = MathUtils.smootherstep(b.crouch, 0, 1) * (1 - this.vert);
    const bank = this.bowl.transition(b, low, dt, snap);
    const framing = Math.max(this.vert, bank);
    this.bankDrop = snap || !bank ? 0 : damp(this.bankDrop, airOffset, transition.speed, dt);
    const drop = Math.max(this.vert * airOffset, bank * this.bankDrop);
    const rise = lerp(follow.height, crouch.height, low) + (b.wallRide ? .052 : framing * transition.lift);
    const length = lerp(follow.distance, crouch.distance, low) + .018 * b.boost
      + framing * transition.distance + this.vert * airOffset * .79;
    const backX = -dx * length - dz * this.sway;
    const backZ = -dz * length + dx * this.sway + (b.wallRide ? .088 : 0);
    const roof = park.gallery && b.y < park.gallery.bottom && contains(park.gallery, b.x, b.z) ? park.gallery.bottom
      : park.ceiling && contains(park.ceiling, b.x, b.z) ? park.ceiling.height : Infinity;
    const headroom = roof - SKATE.camera.clip * 2;
    const cameraY = Math.min(this.lift + rise, headroom);
    let allowed = 1;
    for (let i = 1; i <= 16; i++) {
      const t = i / 16;
      const y = lerp(Math.min(b.y + .012, headroom), cameraY, t);
      if (blocked(park, b.x + backX * t, y, b.z + backZ * t)) {
        allowed = (i - 1) / 16;
        break;
      }
    }
    this.arm = snap || allowed < this.arm ? allowed : damp(this.arm, allowed, 10, dt);
    const offset = (1 - this.arm) * follow.closeLift;
    chase.position.set(b.x + backX * this.arm, Math.min(cameraY + offset, headroom), b.z + backZ * this.arm);
    const ahead = lerp(follow.lead, crouch.lead, low) * lerp(follow.closeLead, 1, this.arm ** 3) * (1 - framing * .95);
    const targetY = lerp(this.lift, b.y, follow.float) + follow.focus - drop * .34;
    chase.target.set(b.x + dx * ahead, targetY, b.z + dz * ahead);
    chase.fov = lerp(follow.fov, crouch.fov, low) + b.boost * follow.boostFov + framing * transition.fov;
    if (park.terrain) this.bowl.frame(b, chase, dt, snap);
    if (b.y < park.tunnel.height) this.underpass(b, dx, dz);
  }

  private underpass(b: SkateBoard, dx: number, dz: number) {
    const { chase, park } = this;
    const { monitor: body, tunnel: slot } = park;
    const tunnel = SKATE.camera.tunnel;
    let distance = Infinity;
    for (let i = 0; i <= 2; i++) {
      const arm = tunnel.distance * i / 2;
      const x = b.x - dx * arm, z = b.z - dz * arm;
      const u = x - body.x, v = z - body.z;
      const wide = Math.abs(u * body.cos - v * body.sin) - body.halfX;
      const deep = Math.abs(u * body.sin + v * body.cos) - body.halfZ;
      distance = Math.min(distance, Math.max(wide, deep), Math.max(slot.left - x, x - slot.right, z - slot.front));
    }
    const t = 1 - MathUtils.smootherstep(distance, 0, tunnel.approach);
    if (!t) return;
    let arm = tunnel.distance;
    for (let i = 1; i <= 16; i++) {
      const s = i / 16;
      const x = b.x - dx * s * arm, z = b.z - dz * s * arm;
      if (blocked(park, x, lerp(tunnel.focus, tunnel.height, s), z)) {
        arm *= (i - 1) / 16;
        break;
      }
    }
    const aim = lerp(follow.closeLead, tunnel.focus, arm / tunnel.distance);
    chase.position.x = lerp(chase.position.x, b.x - dx * arm, t);
    chase.position.y = lerp(chase.position.y, tunnel.height, t);
    chase.position.z = lerp(chase.position.z, b.z - dz * arm, t);
    chase.target.x = lerp(chase.target.x, b.x + dx * aim, t);
    chase.target.y = lerp(chase.target.y, tunnel.focus, t);
    chase.target.z = lerp(chase.target.z, b.z + dz * aim, t);
    chase.fov = lerp(chase.fov, tunnel.fov, t);
  }

  private drop(b: SkateBoard, t: number) {
    const { chase, park: { bounds, cabinet } } = this;
    const crossingX = b.x - t * b.vx, crossingZ = b.z - t * b.vz;
    const edge = this.front(crossingX);
    const front = crossingZ > edge;
    const rear = crossingZ < cabinet.back;
    const left = crossingX < cabinet.left ? cabinet.left : bounds.left;
    const past = Math.max(0, t - b.fallEnd * .84);
    const x = b.x - b.vx * past, z = b.z - b.vz * past;
    const y = b.y - b.vy * past - .5 * SKATE.ride.gravity * past ** 2;
    const arrivalSpeed = Math.max(0, -b.vy - SKATE.ride.gravity * t);
    const lead = Math.min(fall.anticipation, arrivalSpeed * fall.panTime);
    const dx = Math.cos(this.heading), dz = -Math.sin(this.heading);
    const sideX = dx > .15 || crossingX > bounds.right - fall.reach ? -fall.reach : fall.reach;
    const eyeX = front ? x + sideX : rear ? x - fall.reach : Math.min(x + fall.gap, left - fall.gap);
    const eyeZ = front ? Math.max(z - fall.gap, edge + fall.gap)
      : rear ? (bounds.back + cabinet.back) / 2 : z + fall.reach;
    const start = this.departure;
    const pan = MathUtils.smootherstep(t + lead, 0, start ? SKATE_PIPE.camera.fallPan : fall.panTime);
    const lift = MathUtils.smootherstep(t + lead, 0, fall.panTime);
    chase.position.set(
      lerp(x + (start?.position.x ?? -dx * follow.distance), eyeX, pan),
      y + lerp(start?.position.y ?? follow.height, follow.height + fall.lift, lift),
      lerp(z + (start?.position.z ?? -dz * follow.distance), eyeZ, pan),
    );
    if (y < 0) {
      const clearance = Math.max(0, chase.position.y) / -y;
      const clip = SKATE.camera.clip;
      if (front) chase.position.z = Math.max(chase.position.z, edge + clip - (z - edge) * clearance);
      else chase.position.x = Math.min(chase.position.x, left - clip + (left - x) * clearance);
    }
    chase.target.set(
      x + (1 - pan) * (start?.target.x ?? dx * follow.lead),
      y + lerp(start?.target.y ?? follow.focus, follow.focus + fall.focus, pan),
      z + (1 - pan) * (start?.target.z ?? dz * follow.lead),
    );
    chase.fov = lerp(start?.fov ?? follow.fov, follow.fov + fall.fov, pan);
  }
}
