import { MathUtils } from "three";
import { SKATE } from "@/config/skate";
import { SKATE_COLLISION } from "@/config/skateCollision";
import { SKATE_SLIDE } from "@/config/skateSlide";
import type { SkateInput } from "./input";
import { BOARD_LENGTH, contains, insideSolid, type Park } from "./park";
import { contact, curvatureAt, slopeFrame, tangentVelocity, travel } from "./surface";
import { wallTravel } from "./transition";
import { BOARD_SHAPE } from "./support";

export const ride = SKATE.ride;
export const axle = BOARD_LENGTH * ride.axleOffset;
const { clamp, damp, lerp } = MathUtils;
const dt = ride.tick;
type Mode = "ride" | "air" | "grind" | "manual" | "slide" | "bail" | "fall" | "stall" | "dropIn" | "loop";
type AirTurn = { kind: "pop" | "coast" | "drop"; time: number; heading: number };

export function spawnBoard({ spawn, groundHeight }: Park) {
  const ground = groundHeight(spawn.x, spawn.z);
  return {
    support: { ...spawn, y: ground + BOARD_SHAPE.clearance, pitch: 0, roll: 0 },
    ...spawn, heading: spawn.yaw, pitch: 0, roll: 0, steer: 0, ground, y: ground, rim: undefined as number | undefined,
    vx: 0, vy: 0, vz: 0, speed: 0, charge: 0, crouch: 0, boost: 0, pumpTime: 0, braking: false,
    mode: "ride" as Mode, wallRide: false, sliding: false, nitro: false, fallTime: 0, fallEnd: SKATE.fall.end as number,
  };
}

export type SkateBoard = ReturnType<typeof spawnBoard>;

export function underMonitor({ tunnel, monitor }: Park, b: SkateBoard) {
  return b.y < tunnel.height && (contains(tunnel, b.x, b.z) || insideSolid(monitor, b.x, b.z));
}

function approach(value: number, target: number, distance: number) {
  return value + clamp(target - value, -distance, distance);
}

export function angleTo(from: number, to: number) {
  const turn = to - from;
  return Math.atan2(Math.sin(turn), Math.cos(turn));
}

export class Trucks {
  private angular = 0;
  private padTime = 0;
  private lastPad = -1;
  private pushTime = 0;
  private strength = 0;
  private carry = 0;
  private skid: { start: number; angle: number; elapsed: number; duration: number } | null = null;

  reset() {
    this.angular = 0;
    this.resetDrive();
  }

  resetDrive() {
    this.padTime = 0;
    this.lastPad = -1;
    this.pushTime = this.strength = this.carry = 0;
    this.skid = null;
  }

  get landingAngle() { return this.skid?.angle; }

  axleAngle(b: SkateBoard, along = b.vx * Math.cos(b.heading) - b.vz * Math.sin(b.heading)) {
    if (b.sliding || b.wallRide || (b.mode !== "ride" && b.mode !== "manual" && b.mode !== "loop")) return 0;
    const halfBase = (BOARD_SHAPE.front - BOARD_SHAPE.rear) / 2;
    const angle = Math.atan(-this.angular * halfBase / Math.max(ride.carveSpeed, b.speed));
    const limit = ride.trucks.maxSteer;
    return clamp(angle, -limit, limit) * (along < -ride.switchSpeed ? -1 : 1);
  }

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
    const { vx, vz } = tangentVelocity(ramp, b);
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

  private push(b: SkateBoard, input: SkateInput, speed: number) {
    if (b.mode !== "ride" || b.braking || input.z > 0 || speed < 0) {
      this.carry = this.strength = 0;
      return speed;
    }
    this.carry = Math.max(0, this.carry - dt);
    if (input.push) {
      this.pushTime = 0;
      this.strength = input.push;
      if (input.push === ride.push.stride) this.carry = ride.push.carry;
    }
    if (!this.strength) return speed;
    const t = this.pushTime;
    this.pushTime = Math.min(1, t + dt / ride.push.duration);
    const impulse = this.strength * .5 * (Math.cos(Math.PI * t) - Math.cos(Math.PI * this.pushTime));
    if (this.pushTime === 1) this.strength = 0;
    return speed + Math.min(impulse, Math.max(0, ride.push.maxSpeed - speed));
  }

  private drive(b: SkateBoard, throttle: number, park: Park) {
    if (this.lastPad >= 0 && !contains(park.boosts[this.lastPad], b.x, b.z)) this.lastPad = -1;
    this.padTime = throttle < 0 || b.braking || b.mode !== "ride" ? 0 : Math.max(0, this.padTime - dt);
    if (this.carry && this.lastPad < 0) {
      this.lastPad = park.boosts.findIndex(zone => zone.nitroHeight === undefined && contains(zone, b.x, b.z)
        && b.vx * zone.vx + b.vz * zone.vz > .09
        && Math.cos(b.heading) * zone.vx - Math.sin(b.heading) * zone.vz > Math.cos(ride.boostCone)
        && b.y + ride.clearance >= park.groundHeight(b.x, b.z));
      if (this.lastPad >= 0) this.padTime = ride.boostTime;
    }
    b.boost = damp(b.boost, Number(this.padTime > 0 || b.nitro), this.padTime || b.nitro ? 9 : 7, dt);
    const max = throttle < 0 ? ride.reverse : this.padTime ? ride.turbo + ride.boostGain : ride.cruise;
    return throttle * max;
  }

  private nitro(b: SkateBoard, park: Park) {
    if (b.braking || b.mode !== "ride") return false;
    for (const zone of park.boosts) {
      if (zone.target || zone.nitroHeight === undefined || !contains(zone, b.x, b.z) ||
        Math.abs(b.ground - zone.nitroHeight) > SKATE_COLLISION.skin) continue;
      const { entry, cone } = ride.nitro;
      const facing = Math.cos(b.heading) * zone.vx - Math.sin(b.heading) * zone.vz;
      if (facing < Math.cos(cone) || b.vx * zone.vx + b.vz * zone.vz < entry) continue;
      return true;
    }
    return false;
  }

  steer(b: SkateBoard, control: number, rate: number, pumping = false) {
    const response = control ? ride.rotation : ride.steerRelease;
    this.angular = damp(this.angular, -control * rate, response, dt);
    if (Math.abs(this.angular) < .001) this.angular = 0;
    let turn = this.angular * dt;
    if (pumping && !control && !this.angular && !b.sliding && !b.braking) {
      const { align, tracking } = ride.halfpipe;
      const offset = b.heading - Math.round(b.heading / Math.PI) * Math.PI;
      const weight = 1 - MathUtils.smoothstep(Math.abs(offset), align / 2, align);
      turn -= offset * weight * damp(0, 1, tracking * Math.min(1, b.speed / ride.cruise), dt);
    }
    b.heading += turn;
    return turn;
  }

  roll(b: SkateBoard, input: SkateInput, park: Park, extension: number) {
    const ramp = contact(park, b);
    const { vx, vz, u, dx, dz, slope, scale } = tangentVelocity(ramp, b);
    const pipe = ramp?.halfpipe;
    const forward = Math.cos(b.heading), across = Math.sin(b.heading);
    let longitudinal = vx * forward - vz * across;
    const lateral = vx * across + vz * forward;
    const brake = input.brake;
    const manual = b.mode === "manual";
    const driveAxis = manual ? 0 : input.z;
    const drift = brake && Math.abs(input.x) > .3 && b.speed >= (b.sliding ? .1 : ride.slideSpeed);
    if (drift && this.skid && this.skid.angle * input.x < 0) this.skid = null;
    else this.settleSlide();
    const rollback = pipe && longitudinal < 0 && driveAxis < 0;
    b.braking = !!this.skid || brake || (!rollback && driveAxis * longitudinal > .02);
    b.sliding = !!this.skid || drift;
    longitudinal = this.push(b, input, longitudinal);
    const throttle = this.carry ? 1 : -driveAxis;
    const belt = this.nitro(b, park);
    b.nitro = belt || (b.nitro && longitudinal > ride.turbo + ride.boostGain);
    const drive = this.drive(b, throttle, park);
    const coast = rollback || (pipe && Math.abs(slope) > ride.halfpipe.pushGrade);
    const target = belt ? ride.nitro.speed : coast ? 0 : drive;
    const speed = Math.abs(longitudinal);
    const steer = lerp(ride.pivot, ride.turn, clamp(speed / ride.carveSpeed, 0, 1));
    const stability = lerp(1, ride.highSpeedTurn, MathUtils.smoothstep(speed, ride.cruise, ride.turbo));
    const rate = b.nitro ? ride.nitro.turn : steer * stability;
    const pumping = pipe && ramp.kind === "quarter" && extension > 0 && !manual && speed < ride.halfpipe.limit;
    const turn = this.steer(b, input.x, underMonitor(park, b) ? ride.tunnelTurn : b.sliding ? SKATE_SLIDE.steerRate : rate, pumping);

    const gravity = ride.gravity * slope / scale;
    const along = forward * dx - across * dz;
    const side = across * dx + forward * dz;
    if (b.braking) {
      const effort = this.skid && !brake ? lerp(ride.rolling, ride.slideDrag, Math.sin(this.skid.angle) ** 2)
        : b.sliding ? ride.slideDrag : ride.braking;
      longitudinal = approach(longitudinal, 0, effort * dt / (brake ? 1 : scale));
      if (!brake) longitudinal -= gravity * along * dt;
    } else {
      const power = belt ? ride.nitro.acceleration : ride.acceleration * (1 + b.boost);
      const smooth = ramp?.kind === "quarter" || ramp?.kind === "wall";
      const friction = manual ? SKATE.balance.coast : pipe ? ride.halfpipe.friction : smooth ? ride.rampDrag : 1;
      const drag = (ride.rolling + ride.resistance * speed ** 2) * friction / scale;
      const pushing = speed < Math.abs(target);
      const rollingUp = longitudinal * target > 0;
      const effortRatio = rollingUp ? Math.abs(throttle) * MathUtils.smoothstep(speed, .03, .17) : 0;
      const effort = pushing ? power * Math.min(1, 2 / scale) : drag;
      if (pushing || !this.carry || speed > ride.push.maxSpeed) longitudinal = approach(longitudinal, target, dt * effort);
      const uphill = gravity * along * target > 0;
      const assist = uphill && !b.nitro && !pipe ? (ramp?.kind === "bridge" ? Math.abs(throttle) : ride.uphillAssist * effortRatio) : 0;
      const pumpLimit = pipe ? ride.halfpipe.limit : ride.turbo;
      if (extension > 0 && ramp && b.mode === "ride" && speed < pumpLimit) {
        const { maxGain, leverage } = pipe || ramp.field ? ride.halfpipe : ride.pump;
        const load = Math.min(maxGain, curvatureAt(ramp, b) * leverage);
        const gain = load * along ** 2 * extension / scale;
        const impulse = Math.min(pumpLimit - speed, speed * gain);
        longitudinal += Math.sign(longitudinal) * impulse;
        if (impulse > ride.pump.minAcceleration * dt) b.pumpTime = ride.pump.feedback;
      }
      longitudinal -= gravity * along * (1 - assist) * dt;
      longitudinal *= 1 - Math.abs(turn) * ride.carveDrag;
    }
    const alongWall = ramp?.mega && vx === 0 && vz < 0 && (
      (forward < 0 && b.x - ramp.left < BOARD_SHAPE.halfLength) ||
      (forward > 0 && ramp.right - b.x < BOARD_SHAPE.halfLength));
    const grip = alongWall ? 1 : Math.exp(-ride.grip * dt);
    let slip = (lateral + longitudinal * Math.sin(turn) * .32 - gravity * side * dt) * grip;
    if (!longitudinal && Math.abs(slip) < 1e-6) slip = 0;
    const limit = b.nitro ? ride.nitro.speed : pipe ? ride.halfpipe.limit :
      Math.min(ride.turbo + ride.boostGain, Math.max(ride.turbo, Math.abs(target), speed));
    longitudinal = clamp(longitudinal, -limit, limit);
    b.vx = longitudinal * Math.cos(b.heading) + slip * Math.sin(b.heading);
    b.vz = -longitudinal * Math.sin(b.heading) + slip * Math.cos(b.heading);
    const velocity = b.vx * dx + b.vz * dz;
    const path = ramp?.field && slope > ride.transition.wallGrade
      ? wallTravel(ramp.field, b, dx, dz, slope, velocity)
      : ramp && travel(ramp, b, u, velocity);
    const correction = path ? path.position - u - velocity * dt : 0;
    let x = b.x + b.vx * dt + dx * correction;
    let z = b.z + b.vz * dt + dz * correction;
    const vert = pipe && ramp.kind === "quarter" && path?.release !== undefined;
    if (vert) x = path.position;
    if (ramp?.bend && !ramp.field && path && slope > 0 && velocity > 0) {
      const end = ramp.profile.at(-1)![0];
      const frame = ramp.bend.frame(x, z);
      if (frame.u > end || path.release !== undefined) {
        x += (path.position - frame.u) * frame.dx;
        z += (path.position - frame.u) * frame.dz;
      }
    }
    this.translate(b, park, x, z);
    b.ground = park.groundHeight(b.x, b.z, b.y + SKATE_COLLISION.step, ramp);
    const next = contact(park, b);
    const launch = ramp && path?.release !== undefined && x === b.x && z === b.z
      ? { ramp, slope: path.release, frame: ramp.field ? { u, dx, dz } : undefined } : undefined;
    if (launch?.ramp.mega && b.vz < 0) {
      const speed = Math.hypot(b.vx, b.vz);
      const climb = b.ground - launch.ramp.profile.at(-1)![1];
      const approach = Math.sqrt(speed ** 2 + 2 * ride.gravity * climb);
      const span = speed * Math.sin(ride.nitro.cone);
      b.vx = clamp(approach * Math.cos(b.heading), -span, span);
      b.vz = -Math.sqrt(speed ** 2 - b.vx ** 2);
    }
    const surface = slopeFrame(launch?.ramp ?? next, b);
    const grade = launch?.slope ?? surface.slope;
    const frame = launch?.frame ?? surface;
    const normal = b.vx * frame.dx + b.vz * frame.dz;
    const horizontal = vert ? 0 : normal / Math.hypot(1, grade);
    b.vx += frame.dx * (horizontal - normal);
    b.vz += frame.dz * (horizontal - normal);
    b.vy = vert ? Math.abs(normal) : horizontal * grade;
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

  fly(b: SkateBoard, input: SkateInput, park: Park, flight?: AirTurn, guided = false) {
    this.settleSlide();
    this.carry = this.strength = this.padTime = 0;
    b.braking = b.nitro = false;
    b.boost = damp(b.boost, 0, 6, dt);
    const turn = input.spinX;
    if (flight && flight.kind !== "drop") this.spin(b, turn, flight);
    else this.steer(b, turn, ride.dropTurn);
    const drift = guided ? 0 : -turn * dt * ride.airGrip;
    const vx = b.vx;
    b.vx = vx * Math.cos(drift) + b.vz * Math.sin(drift);
    b.vz = b.vz * Math.cos(drift) - vx * Math.sin(drift);
    this.translate(b, park, b.x + b.vx * dt, b.z + b.vz * dt);
  }

  private translate(b: SkateBoard, park: Park, nextX: number, nextZ: number) {
    const { bounds } = park;
    const x = Math.min(nextX, bounds.right);
    const back = nextZ > b.z || park.wallRide(x, bounds.back) ? bounds.back : bounds.back + ride.wallClearance;
    const z = Math.max(nextZ, back);
    if (x !== nextX) b.vx = 0;
    if (z !== nextZ) b.vz = 0;
    b.x = x;
    b.z = z;
  }
}
