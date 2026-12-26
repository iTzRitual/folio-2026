import { MathUtils } from "three";
import { SKATE } from "@/config/skate";
import { SKATE_SLIDE } from "@/config/skateSlide";
import type { SkateInput } from "./input";
import { BOARD_LENGTH, contains, type Park } from "./park";
import { contact, slopeAt, travel } from "./surface";

export const ride = SKATE.ride;
export const axle = BOARD_LENGTH * ride.axleOffset;
const { clamp, damp, lerp } = MathUtils;
const dt = ride.tick;
type Mode = "ride" | "air" | "grind" | "manual" | "slide" | "bail" | "fall";
type AirTurn = { kind: "pop" | "coast" | "drop"; time: number; heading: number };

export function spawnBoard({ spawn }: Park) {
  return {
    ...spawn, heading: spawn.yaw, pitch: 0, roll: 0, ground: 0, y: 0,
    vx: 0, vy: 0, vz: 0, speed: 0, charge: 0, boost: 0, braking: false,
    mode: "ride" as Mode, wallRide: false, sliding: false, fallTime: 0, fallEnd: SKATE.fall.end as number,
  };
}

export type SkateBoard = ReturnType<typeof spawnBoard>;

export function underMonitor({ tunnel }: Park, b: SkateBoard) {
  return b.y < tunnel.height && contains(tunnel, b.x, b.z);
}

function approach(value: number, target: number, distance: number) {
  return value + clamp(target - value, -distance, distance);
}

export function angleTo(from: number, to: number) {
  const turn = to - from;
  return Math.atan2(Math.sin(turn), Math.cos(turn));
}

export function grade(park: Park, board: SkateBoard, angle: number, probe = axle) {
  const ramp = contact(park, board);
  if (ramp) return slopeAt(ramp, board) * (ramp.axis === "x" ? Math.cos(angle) : -Math.sin(angle));
  const { x, z, ground } = board;
  const dx = Math.cos(angle) * probe;
  const dz = -Math.sin(angle) * probe;
  const step = 2.2 * probe;
  const front = park.groundHeight(x + dx, z + dz, ground + step);
  const rear = park.groundHeight(x - dx, z - dz, ground + step);
  return ((Math.abs(front - ground) <= step ? front : ground)
    - (Math.abs(rear - ground) <= step ? rear : ground)) / (2 * probe);
}

export class Trucks {
  private angular = 0;
  private padTime = 0;
  private lastPad = -1;
  private skid: { start: number; angle: number; elapsed: number; duration: number } | null = null;

  reset() {
    this.angular = this.padTime = 0;
    this.lastPad = -1;
    this.skid = null;
  }

  get landingAngle() { return this.skid?.angle; }

  get skidWeight() {
    if (!this.skid) return 1;
    return Math.abs(this.skid.start) >= SKATE_SLIDE.scoreAngle ? Math.abs(Math.sin(this.skid.angle)) : 0;
  }

  catchSlide(b: SkateBoard, park: Park, offset: number, approach: number, reverse: boolean) {
    this.angular = 0;
    this.skid = null;
    if (b.speed < SKATE_SLIDE.entrySpeed || underMonitor(park, b)) return;
    const yaw = b.heading + offset;
    if (Math.abs(Math.sin(yaw - approach)) < Math.sin(SKATE_SLIDE.entryAngle)) return;
    const ramp = contact(park, b);
    const scale = Math.hypot(1, slopeAt(ramp, b));
    const vx = b.vx * (ramp?.axis === "x" ? scale : 1);
    const vz = b.vz * (ramp?.axis === "z" ? scale : 1);
    const line = Math.atan2(-vz, vx) + (reverse ? Math.PI : 0);
    const difference = angleTo(line, yaw);
    const swap = Math.abs(difference) > Math.PI / 2 ? Math.sign(difference) * Math.PI : 0;
    const angle = difference - swap;
    if (Math.abs(angle) < SKATE_SLIDE.entryAngle) return;
    const duration = SKATE_SLIDE.settleTime + SKATE_SLIDE.turnTime * Math.abs(angle) / (Math.PI / 2);
    this.skid = { start: angle, angle, elapsed: 0, duration };
    b.heading += angleTo(b.heading, line);
    b.sliding = b.braking = true;
    return swap;
  }

  private settleSlide() {
    const skid = this.skid;
    if (!skid) return;
    skid.elapsed += dt;
    if (skid.elapsed >= skid.duration) this.skid = null;
    else skid.angle = skid.start * (1 - MathUtils.smootherstep(skid.elapsed, 0, skid.duration));
  }

  private drive(b: SkateBoard, input: SkateInput, park: Park) {
    const throttle = -input.z;
    const turbo = input.wants("boost") && throttle > 0 && !b.braking;
    const pad = turbo ? park.boosts.findIndex(zone => contains(zone, b.x, b.z)
      && b.vx * zone.vx + b.vz * zone.vz > .09
      && Math.cos(b.heading) * zone.vx - Math.sin(b.heading) * zone.vz > Math.cos(ride.boostCone)
      && b.y + ride.clearance >= park.groundHeight(b.x, b.z)) : -1;
    this.padTime = turbo ? Math.max(0, this.padTime - dt) : 0;
    if (pad >= 0 && pad !== this.lastPad) this.padTime = ride.boostTime;
    this.lastPad = pad;
    b.boost = damp(b.boost, Number(turbo), turbo ? 9 : 7, dt);
    const max = throttle < 0 ? ride.reverse : lerp(ride.cruise, ride.turbo, b.boost);
    return throttle * (max + (this.padTime ? ride.boostGain : 0));
  }

  private steer(b: SkateBoard, control: number, rate: number) {
    const response = control ? ride.rotation : ride.steerRelease;
    this.angular = damp(this.angular, -control * rate, response, dt);
    if (Math.abs(this.angular) < .001) this.angular = 0;
    const turn = this.angular * dt;
    b.heading += turn;
    return turn;
  }

  roll(b: SkateBoard, input: SkateInput, park: Park) {
    const ramp = contact(park, b);
    const slope = slopeAt(ramp, b);
    const scale = Math.hypot(1, slope);
    const vx = b.vx * (ramp?.axis === "x" ? scale : 1);
    const vz = b.vz * (ramp?.axis === "z" ? scale : 1);
    const forward = Math.cos(b.heading), across = Math.sin(b.heading);
    let longitudinal = vx * forward - vz * across;
    const lateral = vx * across + vz * forward;
    const brake = input.wants("brake") || (input.held("up") && input.held("down"));
    const drift = brake && Math.abs(input.x) > .3 && b.speed >= (b.sliding ? .1 : ride.slideSpeed);
    if (drift && this.skid && this.skid.angle * input.x < 0) this.skid = null;
    else this.settleSlide();
    b.braking = !!this.skid || brake || input.z * longitudinal > .02;
    b.sliding = !!this.skid || drift;
    const target = this.drive(b, input, park);
    const speed = Math.abs(longitudinal);
    const steer = lerp(ride.pivot, ride.turn, clamp(speed / ride.carveSpeed, 0, 1));
    const stability = lerp(1, ride.highSpeedTurn, MathUtils.smoothstep(speed, ride.cruise, ride.turbo));
    const turn = this.steer(b, input.x, underMonitor(park, b) ? ride.tunnelTurn : b.sliding ? SKATE_SLIDE.steerRate : steer * stability);

    const gravity = ride.gravity * slope / scale;
    const along = ramp?.axis === "z" ? -across : forward;
    const side = ramp?.axis === "z" ? forward : across;
    if (b.braking) {
      const effort = this.skid && !brake ? lerp(ride.rolling, ride.slideDrag, Math.sin(this.skid.angle) ** 2)
        : b.sliding ? ride.slideDrag : ride.braking;
      longitudinal = approach(longitudinal, 0, effort * dt / (brake ? 1 : scale));
      if (!brake) longitudinal -= gravity * along * dt;
    } else {
      const power = ride.acceleration * (1 + b.boost);
      const smooth = ramp?.kind === "quarter" || ramp?.kind === "wall";
      const drag = (ride.rolling + ride.resistance * speed ** 2) * (smooth ? ride.rampDrag : 1) / scale;
      const pushing = speed < Math.abs(target);
      const rollingUp = longitudinal * target > 0;
      const pump = rollingUp ? Math.abs(input.z) * MathUtils.smoothstep(speed, .03, .17) : 0;
      const effort = pushing ? power * Math.min(1, 2 / scale) : drag;
      longitudinal = approach(longitudinal, target, dt * effort);
      const uphill = gravity * along * target > 0;
      const assist = uphill ? (ramp?.kind === "bridge" ? Math.abs(input.z) : ride.pump * pump) : 0;
      longitudinal -= gravity * along * (1 - assist) * dt;
      longitudinal *= 1 - Math.abs(turn) * ride.carveDrag;
    }
    const slip = (lateral + longitudinal * Math.sin(turn) * .32 - gravity * side * dt) * Math.exp(-ride.grip * dt);
    const limit = Math.max(ride.turbo, Math.abs(target));
    longitudinal = clamp(longitudinal, -limit, limit);
    b.vx = longitudinal * Math.cos(b.heading) + slip * Math.sin(b.heading);
    b.vz = -longitudinal * Math.sin(b.heading) + slip * Math.cos(b.heading);
    const path = ramp && travel(ramp, b[ramp.axis], ramp.axis === "x" ? b.vx : b.vz);
    const x = ramp?.axis === "x" && path ? path.position : b.x + b.vx * dt;
    const z = ramp?.axis === "z" && path ? path.position : b.z + b.vz * dt;
    this.translate(b, park, x, z);
    b.ground = park.groundHeight(b.x, b.z, b.y + ride.clearance);
    const next = contact(park, b);
    const launch = ramp && path?.release !== undefined && b[ramp.axis] === path.position
      ? { ramp, slope: path.release } : undefined;
    const grade = launch?.slope ?? slopeAt(next, b);
    const axis = (launch?.ramp ?? next)?.axis === "z" ? "vz" : "vx";
    b[axis] /= Math.hypot(1, grade);
    b.vy = b[axis] * grade;
    b.speed = Math.hypot(b.vx, b.vy, b.vz);
    return launch;
  }

  private spin(b: SkateBoard, control: number, flight: AirTurn) {
    if (flight.time <= dt) this.angular = 0;
    const target = -clamp(control / ride.airFullTilt, -1, 1) * ride.airTurn;
    this.angular = damp(this.angular, target, control ? ride.airResponse : ride.airRelease, dt);
    const angle = b.heading - flight.heading;
    const landingSpeed = Math.sqrt(Math.max(0, b.vy ** 2 + 2 * ride.gravity * (b.y - b.ground)));
    if (angle * this.angular > 0 && b.vy + landingSpeed < ride.gravity * ride.airCatchTime) {
      const gap = Math.PI - Math.abs(angle) % Math.PI;
      this.angular = clamp(this.angular, -gap * ride.airBrake, gap * ride.airBrake);
    }
    b.heading += this.angular * dt;
  }

  fly(b: SkateBoard, input: SkateInput, park: Park, flight?: AirTurn) {
    this.settleSlide();
    b.braking = false;
    b.boost = damp(b.boost, 0, 6, dt);
    if (flight && flight.kind !== "drop") this.spin(b, input.x, flight);
    else this.steer(b, input.x, ride.dropTurn);
    const drift = -input.x * dt * ride.airGrip;
    const vx = b.vx;
    b.vx = vx * Math.cos(drift) + b.vz * Math.sin(drift);
    b.vz = b.vz * Math.cos(drift) - vx * Math.sin(drift);
    this.translate(b, park, b.x + b.vx * dt, b.z + b.vz * dt);
  }

  private translate(b: SkateBoard, park: Park, nextX: number, nextZ: number) {
    const { bounds, tunnel } = park;
    const gap = ride.wallClearance;
    let x = Math.min(nextX, bounds.right);
    const back = nextZ > b.z || park.wallRide(x, bounds.back) ? bounds.back : bounds.back + gap;
    let z = Math.max(nextZ, back);
    if (b.y + ride.curb > tunnel.height && b.y < park.roof.height - ride.curb && contains(tunnel, x, z)) {
      if (b.x <= tunnel.left || b.x >= tunnel.right) x = b.x <= tunnel.left ? tunnel.left : tunnel.right;
    }
    for (const wall of park.walls) {
      if (b.y + ride.curb >= wall.height) continue;
      const left = wall.left - gap, right = wall === park.cabinet ? bounds.left : wall.right + gap;
      const back = wall.back - gap, front = wall.front + gap;
      if (x <= left || x >= right || z <= back || z >= front) continue;
      if (wall === park.cabinet && b.x > wall.right && b.z <= front && b.z >= back) x = right;
      else if (b.x <= left || b.x >= right) x = b.x <= left ? left : right;
      else if (b.z <= back || b.z >= front) z = b.z <= back ? back : front;
      else if (wall === park.walls[0] && park.isRoof(x, z)) {
        x = b.x;
        z = b.z;
      }
    }
    const ceiling = b.y + ride.clearance;
    if (park.groundHeight(x, z, ceiling) > ceiling) {
      if (park.groundHeight(x, b.z, ceiling) <= ceiling) z = b.z;
      else if (park.groundHeight(b.x, z, ceiling) <= ceiling) x = b.x;
      else {
        x = b.x;
        z = b.z;
      }
    }
    if (x !== nextX) b.vx = 0;
    if (z !== nextZ) b.vz = 0;
    b.x = x;
    b.z = z;
  }
}
