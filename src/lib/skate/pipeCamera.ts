import { MathUtils, Vector3 } from "three";
import { SKATE } from "@/config/skate";
import { SKATE_PIPE } from "@/config/skatePipe";
import { profileHeight, type Profile } from "./course";
import { H } from "./klodzkoPlan";
import { contains, rampHeight, type Park, type Ramp } from "./park";
import { parkFrame, pipeFrame, shellSection, shellThickness, skylight } from "./pipePlan";
import { angleTo, type SkateBoard } from "./ride";

export type SkateShot = { position: Vector3; target: Vector3; fov: number };

const { camera, shell } = SKATE_PIPE;
const { loop } = camera;
const { follow, crouch } = SKATE.camera;
const { x, z, centerY, left, right, radius } = skylight;
const { clamp, lerp, smootherstep } = MathUtils;
const outer = radius + shellThickness(Math.PI / 2);
const crest = centerY + radius + shellThickness(0);
const margin = H(camera.clearance);
const bankRate = camera.maxTurn / camera.maxTilt;
const runway = H(camera.runway), lead = H(camera.lead) - margin * 2;
const arch: Profile = Array.from({ length: shell.segments + 1 }, (_, i) => {
  const { across, height } = shellSection(Math.PI / 2 * i / shell.segments, 1);
  return [across, height];
});

function gap(u: number) {
  return Math.max(left - u, u - right);
}

export class BowlCamera {
  private readonly surface?: Ramp;
  private readonly slopes: Ramp[];
  private readonly eye = new Vector3();
  private tilt = -Math.PI / 2;
  private loopSide = 1;
  private orbit = 0;
  private yaw = 0;
  private pitch = 0;
  private constrained = false;
  private loopWeight = 0;
  private climb = 0;
  private framing = 0;

  constructor(park: Park) {
    this.surface = park.ramps.find(r => r.field);
    this.slopes = park.ramps.flatMap(r => r.approach ? [r.approach] : r.bowl && !r.field ? [r] : []);
  }

  overBowl(p: { x: number; z: number }) {
    return !!this.surface && contains(this.surface, p.x, p.z);
  }

  private turning(b: SkateBoard) {
    if (b.mode === "grind" || b.mode === "slide") return true;
    const release = this.constrained ? camera.maxTurn / follow.turn : Math.PI / 2;
    return b.mode !== "air" && Math.abs(angleTo(this.yaw, b.heading)) > release;
  }

  turnLimit(b: SkateBoard) {
    return this.constrained || (this.turning(b) && this.overBowl(b)) ? camera.maxTurn : follow.maxTurn;
  }

  transition(b: SkateBoard, low: number, dt: number, snap: boolean) {
    if (!this.surface) return 0;
    if (snap || b.mode !== "air") {
      this.climb = 0;
      if (b.mode === "ride" && b.vy > 0 && this.overBowl(b) && gap(pipeFrame.x(b.x, b.z)) > 0) {
        const { carveSpeed, transition } = SKATE.ride;
        const grade = b.vy / Math.max(Math.hypot(b.vx, b.vz), carveSpeed);
        this.climb = MathUtils.smoothstep(grade, transition.popStart, transition.popFull) * (1 - low);
      }
    }
    const step = dt * bankRate;
    this.framing = snap ? this.climb : this.framing + clamp(this.climb - this.framing, -step, step);
    return MathUtils.smoothstep(this.framing, 0, 1);
  }

  frame(b: SkateBoard, chase: SkateShot, dt: number, snap: boolean) {
    const { eye } = this;
    const { position, target } = chase;
    if (!this.surface) return;
    if ((snap || !this.constrained) && !this.overBowl(b) && !this.overBowl(position) &&
      !this.slopes.some(r => contains(r, b.x, b.z) || contains(r, position.x, position.z))) {
      this.tilt = -Math.PI / 2;
      this.loopWeight = 0;
      this.constrained = false;
      return;
    }
    const p = b.support;
    const u = pipeFrame.x(p.x, p.z), w = pipeFrame.z(p.x, p.z) - z;
    const end = gap(u);
    const dy = p.y - centerY;
    const r = Math.hypot(w, Math.max(0, dy));
    const exterior = r > radius + shellThickness(Math.atan2(w, dy)) / 2;
    const side = Math.sign(u - x);
    const low = smootherstep(b.crouch, 0, 1);
    eye.set(pipeFrame.x(position.x, position.z), position.y, pipeFrame.z(position.x, position.z) - z);
    const dx = u - eye.x, dz = w - eye.z;
    const arm = Math.hypot(dx, dz);
    if (!arm) return;

    if (snap || !this.loopWeight) this.loopSide = Math.abs(dx) > margin ? -Math.sign(dx) : side || 1;
    const phase = b.mode === "loop" ? .5 + dy / (2 * Math.hypot(w, dy)) : 0;
    this.loopWeight = snap ? phase : Math.max(phase, this.loopWeight - dt * (b.mode === "loop" ? loop.release : loop.recovery));
    if (this.loopWeight) {
      const length = H(loop.distance) * lerp(1, crouch.distance / follow.distance, low);
      eye.x = lerp(eye.x, u + this.loopSide * length, this.loopWeight);
      eye.y = lerp(eye.y, centerY + radius * loop.lift + dy * loop.follow, this.loopWeight);
      eye.z = lerp(eye.z, w * loop.follow - dz * loop.inset, this.loopWeight);
      target.lerp(p, this.loopWeight);
    }

    const orbit = Math.atan2(eye.z - w, eye.x - u);
    const delta = angleTo(this.orbit, orbit);
    const step = camera.maxTurn * dt;
    const lag = snap || !this.constrained ? 0 : delta - clamp(delta, -step, step);
    this.orbit = orbit - lag;
    if (lag || this.loopWeight) {
      const length = Math.max(Math.min(arm, crouch.distance), Math.hypot(eye.x - u, eye.z - w));
      eye.x = u + length * Math.cos(this.orbit);
      eye.z = w + length * Math.sin(this.orbit);
      target.lerp(p, smootherstep(Math.abs(lag), 0, camera.align));
    }

    if (end > 0) {
      const guard = smootherstep(Math.abs(w), radius, radius + margin) * smootherstep(end, 0, margin) *
        smootherstep(Math.hypot(eye.z, eye.y - centerY), radius - margin, radius) *
        (1 - smootherstep(Math.abs(eye.z), radius, outer + margin));
      eye.x += side * Math.max(0, Math.min(end, margin) - gap(eye.x)) * guard;
    }
    if (!exterior || (this.loopWeight && end > 0)) {
      const scale = Math.min(1, (radius - margin) / Math.hypot(eye.z, eye.y - centerY));
      const mouth = gap(eye.x);
      const axial = 1 - smootherstep(Math.abs(dz) / arm, 0, camera.align);
      const interior = Math.max(axial, smootherstep(-end, 0, radius), smootherstep(-Math.max(end, mouth), 0, margin));
      const extent = lerp(smootherstep(margin - mouth, 0, margin + radius), 1 - smootherstep(mouth, 0, radius), interior);
      const rim = 1 - smootherstep(r, radius, outer);
      const blend = Math.max(this.loopWeight, rim * Math.max(extent, this.loopWeight * (2 - this.loopWeight)));
      const correction = lerp(1, scale, blend);
      eye.z *= correction;
      eye.y = centerY + (eye.y - centerY) * correction;
    }
    position.set(parkFrame.x(eye.x, z + eye.z), eye.y, parkFrame.z(eye.x, z + eye.z));

    const approach = smootherstep(end, H(camera.tiltSpan) / 2, lead) * (1 - smootherstep(end, runway, runway + radius)) *
      (1 - smootherstep(Math.abs(w), 0, radius)) * smootherstep(-side * dx / arm, camera.align, 1);
    const dip = approach * (1 - low) * (1 - smootherstep(end, lead, runway + radius));
    position.y -= H(camera.dip) * dip;
    this.clearBank(b, chase, dt, snap, exterior, Math.abs(dz) > arm * camera.align);
    if (approach) {
      chase.fov += camera.widen * approach;
      const run = Math.hypot(target.x - position.x, target.z - position.z);
      const pitch = Math.atan2(position.y - target.y, run);
      const up = Math.atan2(crest - position.y, end + Math.abs(eye.x - u));
      const down = Math.atan2(position.y - p.y, Math.hypot(position.x - p.x, position.z - p.z));
      const span = Math.tan(MathUtils.degToRad(chase.fov) / 2);
      const tilt = Math.max(down - Math.atan(camera.boardLimit * span), Math.min(pitch, Math.atan(camera.archLimit * span) - up));
      target.y = lerp(target.y, position.y - run * Math.tan(tilt), approach);
    }
    const aiming = this.steady(chase, dt, snap);
    const nearShell = end < radius && Math.abs(w) < outer + arm;
    this.constrained = aiming || this.turning(b) || !!lag || !!this.loopWeight || this.tilt > 0 || !!approach || nearShell;
  }

  private steady({ position, target }: SkateShot, dt: number, snap: boolean) {
    const tx = target.x - position.x, ty = target.y - position.y, tz = target.z - position.z;
    const yaw = Math.atan2(-tz, tx), pitch = Math.atan2(ty, Math.hypot(tx, tz));
    const turn = angleTo(this.yaw, yaw), lift = pitch - this.pitch;
    const scale = camera.maxAim * dt / Math.hypot(turn, lift);
    if (!snap && this.constrained && scale < 1) {
      this.yaw += turn * scale;
      this.pitch += lift * scale;
      const length = Math.hypot(tx, ty, tz);
      const arm = Math.cos(this.pitch) * length;
      target.set(
        position.x + arm * Math.cos(this.yaw),
        position.y + length * Math.sin(this.pitch),
        position.z - arm * Math.sin(this.yaw),
      );
      return true;
    }
    this.yaw = yaw;
    this.pitch = pitch;
    return false;
  }

  private clearBank(b: SkateBoard, chase: SkateShot, dt: number, snap: boolean, exterior: boolean, crossing: boolean) {
    const { position, target } = chase;
    const p = b.support;
    const { surface } = this;
    if (!surface?.field) return;
    const { field } = surface;
    const rise = position.y - p.y;
    const dx = position.x - p.x, dz = position.z - p.z;
    const arm = Math.hypot(dx, dz);
    if (!arm) return;
    const slope = (step: number) => {
      const t = (step / camera.samples) ** 2;
      const x = p.x + t * dx, v = p.z + t * dz;
      let h = contains(surface, x, v) ? field.height(x, v) : -Infinity;
      for (const ramp of this.slopes) {
        if ((ramp.bowl || crossing) && contains(ramp, x, v)) h = Math.max(h, rampHeight(ramp, x, v));
      }
      if (exterior && gap(pipeFrame.x(x, v)) <= 0) {
        const w = Math.abs(pipeFrame.z(x, v) - z);
        if (w <= outer) h = Math.max(h, profileHeight(arch, w));
      }
      const reach = Math.sqrt(rise ** 2 + arm ** 2 * (1 - t * t) + margin ** 2);
      return Math.min(h - p.y + margin * t, reach) / t;
    };
    let required = rise, peak = 0;
    for (let i = 1; i <= camera.samples; i++) {
      const value = slope(i);
      if (value > required) {
        required = value;
        peak = i;
      }
    }
    for (let step = .5; peak && step >= 1 / 32; step /= 2) {
      const low = slope(peak - step);
      const high = peak < camera.samples ? slope(peak + step) : -Infinity;
      if (Math.max(low, high) <= required) continue;
      peak += low > high ? -step : step;
      required = Math.max(low, high);
    }

    const rest = Math.atan2(rise, arm);
    const minimum = Math.atan2(required, arm);
    let pitch = rest;
    if (b.mode === "ride" && b.vx * dx + b.vz * dz < 0 && gap(pipeFrame.x(b.x, b.z)) > 0) {
      const motion = smootherstep(b.speed, 0, SKATE.ride.carveSpeed);
      const span = H(camera.tiltSpan);
      let h = field.height(b.x, b.z);
      for (let i = 1; i <= camera.samples; i++) {
        const d = i * span / camera.samples;
        const next = field.height(b.x - dx * d / arm, b.z - dz * d / arm);
        const angle = Math.min(camera.maxTilt, Math.atan2(h - next, span / camera.samples));
        const weight = 1 - smootherstep(d, margin * 2, span);
        pitch = Math.max(pitch, lerp(rest, angle, weight * motion));
        h = next;
      }
    }
    const step = camera.maxTurn * dt;
    const start = Math.max(rest, this.tilt);
    const aim = b.mode === "air" && !this.loopWeight
      ? MathUtils.damp(start, pitch, bankRate, dt) : pitch;
    const change = clamp(aim - start, -step, step);
    this.tilt = Math.max(minimum, snap ? pitch : start + change);
    if (this.tilt > rest) {
      const angle = this.tilt;
      const length = Math.hypot(arm, rise);
      const reach = length * Math.cos(angle) / arm;
      position.x = p.x + dx * reach;
      position.z = p.z + dz * reach;
      position.y = p.y + length * Math.sin(angle);
      target.lerp(p, 1 - reach);
    } else this.tilt = -Math.PI / 2;
  }
}
