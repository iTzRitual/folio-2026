import { MathUtils, Vector3 } from "three";
import { SKATE_BOWL as bowl } from "@/config/skateBowl";
import { FRONT_BOWL, SKATE_PIPE } from "@/config/skatePipe";
import { deckHeight } from "./alamosa";
import { bowlField } from "./bowlField";
import { apronFront, H, outline, X, Z } from "./klodzkoPlan";
import { parkFrame, pipeFrame, shellThickness, skylight } from "./pipePlan";
import { angleTo, type SkateBoard } from "./ride";

const { bank, camera, shell } = SKATE_PIPE;
const { x, z, centerY, left, right, radius } = skylight;
const { clamp, lerp, smoothstep, smootherstep } = MathUtils;
const outer = radius + shellThickness(Math.PI / 2);
const margin = H(camera.clearance);
const flare = H(shell.flare);
const lead = H(camera.lead);
const approachSpan = H(camera.approach);
const trail = H(camera.bowlArm);
const headroom = H(camera.headroom);
const bankStart = left + H(shell.rim);
const bankEnd = bankStart + H(bank.width);
const westRun = H(-bowl.trough.west - SKATE_PIPE.length / 2);
const crest = centerY + radius + shellThickness(0);
const join = X(bowl.join);

function frontWeight(b: SkateBoard) {
  const deep = 1 - smootherstep(b.x, join, X(bowl.apron.knee[0]));
  const offset = margin + flare + deep * (approachSpan + margin);
  return smoothstep(b.z + offset, Z(bowl.forecourt.crest) - approachSpan, Z(bowl.apron.knee[1])) *
    (1 - smootherstep(b.x, X(bowl.apron.side), X(bowl.apron.side) + approachSpan));
}

function endGap(along: number) {
  return Math.max(left - along, along - right);
}

function outsideWeight(board: Vector3, radial: number, gap: number) {
  if (!FRONT_BOWL || radial <= radius) return 0;
  const vertical = board.y - centerY;
  const thickness = shellThickness(Math.atan2(board.z - z, vertical));
  const bankGap = Math.max(bankStart - board.x, board.x - bankEnd);
  const onBank = 1 - smootherstep(bankGap, 0, flare);
  const alongShell = smootherstep(-gap, 0, radius);
  const overArch = smootherstep(vertical, 0, radius * camera.align) * (1 - smootherstep(gap, 0, radius));
  return Math.max(onBank, alongShell, overArch) * smootherstep(radial - radius, 0, thickness * .9);
}

function toPark(p: Vector3) {
  p.set(parkFrame.x(p.x, p.z), p.y, parkFrame.z(p.x, p.z));
}

export class BowlCamera {
  private readonly board = new Vector3();
  private readonly origin = new Vector3();
  private readonly support = new Vector3();
  private readonly eye = new Vector3();
  private readonly aim = new Vector3();
  private yaw = 0;
  private side = 1;
  private lane = 0;
  private weight = 0;
  private compression = 0;
  private radial = 0;
  private flank = 0;
  private outside = 0;
  private release = 1;
  private reach = 1;

  update(b: SkateBoard, dt: number, reset: boolean) {
    reset ||= !this.weight;
    const across = pipeFrame.z(b.x, b.z);
    const entry = join + H(bowl.apron.straight) * (1 - smootherstep(Math.abs(across - z), radius, 2 * radius));
    this.weight = FRONT_BOWL ? frontWeight(b)
      : smootherstep(entry - b.x, 0, approachSpan);
    if (!this.weight) return 0;
    this.release = reset ? 1 : MathUtils.damp(this.reach, 1, camera.returnRate, dt);
    this.reach = 1;
    this.compression = smoothstep(b.crouch, 0, 1);
    this.origin.copy(b);
    this.support.copy(b.support);
    const along = pipeFrame.x(b.x, b.z);
    this.board.set(along, b.y, across);
    const gap = endGap(along);
    this.radial = Math.hypot(across - z, Math.max(0, b.y - centerY));
    const outside = outsideWeight(this.board, this.radial, gap);
    this.outside = reset ? outside : MathUtils.damp(this.outside, outside, camera.turn / 3, dt);
    const axial = (1 - smootherstep(gap, 0, lead)) * (1 - smootherstep(this.radial, radius, outer));
    const bearing = b.heading + pipeFrame.yaw;
    const forward = Math.cos(bearing);
    const side = Math.sign(along - x);
    const atEnd = gap > 0 || (reset && this.radial > outer);
    if (FRONT_BOWL && atEnd && Math.abs(forward) < camera.align) this.side = -side;
    else if (reset || (b.mode !== "loop" && Math.abs(forward) > camera.align))
      this.side = forward < -camera.align ? -1 : 1;
    const cross = FRONT_BOWL ? smootherstep(Math.abs(Math.sin(bearing)), 0, camera.align) : 0;
    const rate = cross < this.flank ? camera.turn / 3 : camera.turn / 2;
    this.flank = reset ? cross : MathUtils.damp(this.flank, cross, rate, dt);
    const axis = this.side < 0 ? Math.PI : 0;
    const heading = b.mode === "air" && !reset ? this.yaw : bearing;
    const exit = smootherstep(gap, 0, radius - margin);
    const outward = smootherstep(side * forward, camera.align, 1);
    const crossing = (1 - exit) * (1 - exit * outward) * (1 - smoothstep(this.radial, radius, outer + radius));
    const lane = lerp(axial, crossing, this.flank) * (1 - this.outside);
    const direction = heading + angleTo(heading, axis) * lane;
    const laneRate = camera.turn * lerp(1 / 3, camera.align, Math.max(this.outside, exit));
    const follow = MathUtils.damp(this.lane, lane, laneRate, dt);
    this.lane = reset ? lane : lerp(lane, follow, smootherstep(this.flank, 0, camera.align));
    const step = angleTo(this.yaw, direction) * (1 - Math.exp(-dt * camera.turn));
    const lowCrossing = this.compression * this.flank * (1 - this.outside) * smootherstep(lane, 0, camera.align);
    const limit = dt * camera.maxTurn * lerp(1, camera.crouch.arm, lowCrossing);
    this.yaw = reset ? direction : this.yaw + clamp(step, -limit, limit);
    return this.weight;
  }

  frame(position: Vector3, target: Vector3, aspect = 1) {
    const { board: b, eye, aim, lane, weight, yaw, outside } = this;
    if (!weight) return;
    const flank = this.flank * (1 - outside);
    const narrow = 1 - smootherstep(aspect, camera.narrow, 1);
    const distance = H(camera.chase);
    const dx = Math.cos(yaw), dz = -Math.sin(yaw);
    const gap = endGap(b.x);
    const side = Math.sign(b.x - x);
    const edge = Math.abs(b.z - z) - outer;
    const descent = outside * smootherstep((b.z - z) * dz, 0, radius) * (1 - smootherstep(edge, 0, trail));
    const arm = lerp(trail, headroom, descent);
    const deck = H(deckHeight(this.origin.x, this.origin.z));
    const head = Math.max(deck + headroom, b.y + H(camera.bowlRise));
    eye.set(b.x - dx * lerp(arm, distance, lane), head, b.z - dz * arm * (1 - flank * lane));
    const rim = (1 - outside) * smootherstep(this.radial, radius * camera.align, radius) *
      (1 - smootherstep(edge, 0, margin));
    if (gap > 0) {
      const limit = (side > 0 ? right : left) + side * margin;
      const guard = (1 - smootherstep(edge, 0, radius)) * smootherstep(gap, 0, radius - margin);
      eye.x += side * Math.max(0, side * (limit - eye.x)) * lerp(rim, guard, flank);
    }
    const mouth = endGap(eye.x);
    const inside = lane + (1 - lane) * (1 - outside) * (1 - flank) * (1 - smootherstep(mouth, 0, approachSpan)) *
      (1 - smootherstep(this.radial, radius, outer));
    eye.y = lerp(eye.y, centerY + radius * camera.lift + (b.y - centerY) * camera.follow, inside);
    eye.z = lerp(eye.z, z + radius * (camera.shoulder * dx - dz * camera.align) + (b.z - z) * camera.follow, inside);

    if (edge >= 0 && gap < approachSpan) {
      const away = Math.sign(b.z - z);
      const cover = (1 - outside) * (1 - smootherstep(gap, 0, approachSpan)) *
        (1 - this.flank * smootherstep(mouth, 0, margin));
      eye.z += away * Math.max(0, outer + margin - (eye.z - z) * away) * cover;
    }

    const runway = side > 0 ? 1 - smootherstep(gap, H(camera.runway), H(camera.runway) + 2 * radius)
      : 1 - smootherstep(gap, 0, westRun + radius);
    const approach = (1 - outside) * (1 - flank) * runway * smootherstep(gap, 0, H(camera.tiltSpan)) *
      (1 - smootherstep(Math.abs(b.z - z), radius * camera.shoulder, radius)) *
      smootherstep(-side * dx, camera.align, 1);
    if (approach) {
      eye.x = lerp(eye.x, b.x - dx * distance, approach);
      eye.y = lerp(eye.y, b.y + H(camera.rise), approach);
      eye.z = lerp(eye.z, b.z + radius * camera.shoulder * dx * (1 - narrow) - dz * distance, approach);
    }
    if (this.flank && gap < lead + 2 * radius) {
      const lip = Math.abs(Math.abs(b.z - z) - radius);
      const porch = smootherstep(gap, -flare, flare) * (1 - smootherstep(b.y - deck, 0, radius));
      const shorten = lerp(flank, this.flank, porch) * (1 - lane) * (1 - smootherstep(lip, margin, 2 * radius)) *
        (1 - smootherstep(gap, lead, lead + 2 * radius));
      eye.x = lerp(eye.x, b.x, shorten);
      eye.z = lerp(eye.z, b.z, shorten);
    }
    const low = this.compression;
    const inset = lerp(1, camera.crouch.arm, low);
    eye.set(lerp(b.x, eye.x, inset), lerp(b.y, eye.y, lerp(1, camera.crouch.rise, low)), lerp(b.z, eye.z, inset));
    if (b.y < deck && gap > 0 && this.origin.x < X(bowl.apron.side) &&
      (!FRONT_BOWL || (outline(this.origin.x, this.origin.z) &&
        (this.origin.x < X(bowl.apron.knee[0]) || this.origin.z >= apronFront(this.origin.x))))) this.clearBank();
    const focus = lerp(camera.focus, camera.narrowFocus, narrow);
    const ahead = H(lerp(camera.bowlLead, camera.look, lane));
    aim.set(b.x + dx * ahead, lerp(b.y, centerY, lane * (1 - focus)),
      lerp(b.z + dz * ahead, z, lane * (1 - focus)));
    aim.lerp(b, low * (1 - camera.crouch.focus));
    const leadLimit = eye.distanceTo(b) * lerp(camera.safeLead, camera.portraitLead, narrow);
    const offset = aim.distanceTo(b);
    if (offset > leadLimit) aim.lerp(b, 1 - leadLimit / offset);
    if (approach) {
      const down = Math.atan2(eye.y - b.y, Math.hypot(eye.x - b.x, eye.z - b.z));
      const up = Math.atan2(crest - eye.y, gap + Math.abs(eye.x - b.x));
      const pitch = lerp(-up, down, camera.pitchBias);
      const run = Math.hypot(aim.x - eye.x, aim.z - eye.z);
      const room = smootherstep(Math.hypot(eye.x - b.x, eye.z - b.z) / distance, camera.align, 1);
      aim.y = lerp(aim.y, eye.y - run * Math.tan(pitch), approach * room);
    }
    toPark(eye);
    toPark(aim);
    position.lerp(eye, weight);
    target.lerp(aim, weight);
  }

  private clearBank() {
    const { support, eye } = this;
    const rise = eye.y - support.y;
    if (rise <= 0) return;
    const field = bowlField();
    const dx = eye.x - pipeFrame.x(support.x, support.z);
    const dz = eye.z - pipeFrame.z(support.x, support.z);
    const px = parkFrame.dx(dx, dz), pz = parkFrame.dz(dx, dz);
    const slope = (step: number) => {
      const t = (step / camera.samples) ** 2;
      return (field.height(support.x + t * px, support.z + t * pz) - support.y) / t + margin;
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
      const high = peak < camera.samples ? slope(peak + step) : 0;
      if (Math.max(low, high) <= required) continue;
      peak += low > high ? -step : step;
      required = Math.max(low, high);
    }
    const ratio = Math.min(this.release, rise / required);
    this.reach = Math.min(this.reach, ratio);
    eye.x -= dx * (1 - ratio);
    eye.z -= dz * (1 - ratio);
  }
}
