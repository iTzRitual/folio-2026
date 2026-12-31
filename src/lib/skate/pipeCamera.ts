import { MathUtils, Spherical, Vector3 } from "three";
import { SKATE_BOWL as bowl } from "@/config/skateBowl";
import { FRONT_BOWL, SKATE_PIPE } from "@/config/skatePipe";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { deckHeight } from "./alamosa";
import { bowlField } from "./bowlField";
import { apronFront, H, outline, X, Z } from "./klodzkoPlan";
import { parkFrame, pipeFrame, shellThickness, skylight } from "./pipePlan";
import { angleTo, type SkateBoard } from "./ride";

const { camera } = SKATE_PIPE;
const { x, z, centerY, left, right, radius } = skylight;
const { clamp, lerp, smootherstep } = MathUtils;
const outer = radius + shellThickness(Math.PI / 2);
const margin = H(camera.clearance);
const lead = H(camera.lead);
const westRun = H(-bowl.trough.west - SKATE_PIPE.length / 2);
const crest = centerY + radius + shellThickness(0);
const join = X(bowl.join), west = X(bowl.left);

function frontWeight(b: SkateBoard, desk: boolean) {
  const approach = H(camera.approach);
  const deep = 1 - smootherstep(b.x, join, X(bowl.apron.knee[0]));
  const ready = Z(bowl.apron.knee[1]) - margin - deep * (approach + margin);
  return smootherstep(b.z, ready - (desk ? lead : approach), ready) *
    (1 - smootherstep(b.x, X(bowl.apron.side), X(bowl.apron.side) + approach));
}

function toPark(p: Vector3) {
  p.set(parkFrame.x(p.x, p.z), p.y, parkFrame.z(p.x, p.z));
}

export class BowlCamera {
  private readonly turns = new Map<number, number>();
  private readonly start = new Spherical();
  private readonly end = new Spherical();
  private readonly board = new Vector3();
  private readonly origin = new Vector3();
  private readonly eye = new Vector3();
  private readonly aim = new Vector3();
  private yaw = 0;
  private side = 1;
  private lane = 0;
  private weight = 0;
  private radial = 0;
  private flank = 0;
  private release = 1;
  private reach = 1;

  constructor(private readonly desk = false) {}

  update(b: SkateBoard, dt: number, reset: boolean) {
    reset ||= !this.weight;
    const across = pipeFrame.z(b.x, b.z);
    const entry = join + H(bowl.apron.straight) * (1 - smootherstep(Math.abs(across - z), radius, 2 * radius));
    this.weight = FRONT_BOWL ? frontWeight(b, this.desk)
      : this.desk ? smootherstep(b.x - west, 0, H(camera.approach)) * smootherstep(entry - b.x, 0, lead)
      : smootherstep(entry - b.x, 0, H(camera.approach));
    if (reset || !this.weight || this.weight === 1) this.turns.clear();
    if (!this.weight) return 0;
    this.release = reset ? 1 : MathUtils.damp(this.reach, 1, camera.returnRate, dt);
    this.reach = 1;
    this.origin.copy(b);
    const along = pipeFrame.x(b.x, b.z);
    this.board.set(along, b.y, across);
    const gap = Math.max(left - along, along - right);
    this.radial = Math.hypot(across - z, Math.max(0, b.y - centerY));
    const axial = (1 - smootherstep(gap, 0, lead)) * (1 - smootherstep(this.radial, radius, outer));
    const bearing = b.heading + pipeFrame.yaw;
    const forward = Math.cos(bearing);
    const side = Math.sign(along - x);
    if (FRONT_BOWL && gap > 0 && Math.abs(forward) < camera.align) this.side = -side;
    else if (reset || (b.mode !== "loop" && Math.abs(forward) > camera.align))
      this.side = forward < -camera.align ? -1 : 1;
    const cross = FRONT_BOWL ? smootherstep(Math.abs(Math.sin(bearing)), 0, camera.align) : 0;
    const rate = cross < this.flank ? camera.turn / 3 : camera.turn / 2;
    this.flank = reset ? cross : MathUtils.damp(this.flank, cross, rate, dt);
    const axis = this.side < 0 ? Math.PI : 0;
    const heading = b.mode === "air" && !reset ? this.yaw : bearing;
    const crossing = (1 - smootherstep(gap, 0, radius - margin)) *
      (1 - smootherstep(this.radial, radius, outer + radius)) * (1 - smootherstep(side * forward, camera.align, 1));
    const lane = lerp(axial, crossing, this.flank);
    const direction = heading + angleTo(heading, axis) * lane;
    const follow = MathUtils.damp(this.lane, lane, camera.turn * camera.align, dt);
    this.lane = reset ? lane : lerp(lane, follow, smootherstep(this.flank, 0, camera.align));
    const step = angleTo(this.yaw, direction) * (1 - Math.exp(-dt * camera.turn));
    this.yaw = reset ? direction : this.yaw + clamp(step, -dt * camera.maxTurn, dt * camera.maxTurn);
    return this.weight;
  }

  frame(position: Vector3, target: Vector3, aspect = 1) {
    const { board: b, eye, aim, lane, weight, yaw, flank } = this;
    if (!weight) return;
    const narrow = 1 - smootherstep(aspect, camera.narrow, 1);
    const distance = H(this.desk ? lerp(camera.desk, camera.portrait, narrow) : camera.chase);
    const scale = this.desk ? camera.bowlDesk : 1;
    const dx = Math.cos(yaw), dz = -Math.sin(yaw);
    const arm = H(camera.bowlArm) * scale;
    const gap = Math.max(left - b.x, b.x - right);
    const side = Math.sign(b.x - x);
    const edge = Math.abs(b.z - z) - outer;
    const deck = H(deckHeight(this.origin.x, this.origin.z));
    const head = Math.max(deck + H(camera.headroom), b.y + H(camera.bowlRise) * scale);
    eye.set(b.x - dx * lerp(arm, distance, lane), head, b.z - dz * arm * (1 - flank * lane));
    const rim = smootherstep(this.radial, radius * camera.align, radius) *
      (1 - smootherstep(edge, 0, margin));
    if (gap > 0) {
      const limit = (side > 0 ? right : left) + side * margin;
      const guard = (1 - smootherstep(edge, 0, radius)) * smootherstep(gap, 0, radius - margin);
      eye.x += side * Math.max(0, side * (limit - eye.x)) * lerp(rim, guard, flank);
    }
    const mouth = Math.max(left - eye.x, eye.x - right);
    const inside = lane + (1 - lane) * (1 - flank) * (1 - smootherstep(mouth, 0, H(camera.approach))) *
      (1 - smootherstep(this.radial, radius, outer));
    eye.y = lerp(eye.y, centerY + radius * camera.lift + (b.y - centerY) * camera.follow, inside);
    eye.z = lerp(eye.z, z + radius * (camera.shoulder * dx - dz * camera.align) + (b.z - z) * camera.follow, inside);

    if (edge >= 0 && gap < H(camera.approach)) {
      const away = Math.sign(b.z - z);
      const cover = (1 - smootherstep(gap, 0, H(camera.approach))) * (1 - flank * smootherstep(mouth, 0, margin));
      eye.z += away * Math.max(0, outer + margin - (eye.z - z) * away) * cover;
    }

    const runway = side > 0 ? 1 - smootherstep(gap, H(camera.runway), H(camera.runway) + 2 * radius)
      : 1 - smootherstep(gap, 0, westRun + radius);
    const approach = (1 - flank) * runway * smootherstep(gap, 0, H(camera.tiltSpan)) *
      (1 - smootherstep(Math.abs(b.z - z), radius * camera.shoulder, radius)) *
      smootherstep(-side * dx, camera.align, 1);
    if (approach) {
      eye.x = lerp(eye.x, b.x - dx * distance, approach);
      eye.y = lerp(eye.y, b.y + H(camera.rise), approach);
      eye.z = lerp(eye.z, b.z + radius * camera.shoulder * dx * (1 - narrow) - dz * distance, approach);
    }
    if (flank && gap < lead + 2 * radius) {
      const lip = Math.abs(Math.abs(b.z - z) - radius);
      const shorten = flank * (1 - lane) * (1 - smootherstep(lip, margin, 2 * radius)) *
        (1 - smootherstep(gap, lead, lead + 2 * radius));
      eye.x = lerp(eye.x, b.x, shorten);
      eye.z = lerp(eye.z, b.z, shorten);
    }
    if (b.y < deck && gap > 0 && this.origin.x < X(bowl.apron.side) &&
      (!FRONT_BOWL || (outline(this.origin.x, this.origin.z) &&
        (this.origin.x < X(bowl.apron.knee[0]) || this.origin.z >= apronFront(this.origin.x))))) this.clearBank();
    const focus = lerp(camera.focus, camera.narrowFocus, narrow);
    const ahead = H(lerp(camera.bowlLead, camera.look, lane));
    aim.set(b.x + dx * ahead, lerp(b.y, centerY, lane * (1 - focus)),
      lerp(b.z + dz * ahead, z, lane * (1 - focus)));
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
    if (this.desk && weight < 1) {
      const { origin } = this;
      const start = this.start.setFromVector3(position.sub(origin));
      const end = this.end.setFromVector3(eye.sub(origin));
      const distance = start.radius * (end.radius / start.radius) ** weight;
      const previous = this.turns.get(aspect) ?? 0;
      const turn = previous + angleTo(start.theta + previous, end.theta);
      if (FRONT_BOWL) this.turns.set(aspect, turn);
      position.setFromSphericalCoords(distance, lerp(start.phi, end.phi, weight),
        start.theta + turn * weight).add(origin);
      target.sub(origin).multiplyScalar((1 - weight) * distance / start.radius)
        .addScaledVector(aim.sub(origin), weight * distance / end.radius).add(origin);
    } else {
      position.lerp(eye, weight);
      target.lerp(aim, weight);
    }
  }

  private clearBank() {
    const { board, eye } = this;
    const rise = eye.y - board.y;
    if (rise <= 0) return;
    const field = bowlField();
    const dx = eye.x - board.x, dz = eye.z - board.z;
    const px = parkFrame.dx(dx, dz), pz = parkFrame.dz(dx, dz);
    const origin = board.y + BOARD_SHAPE.clearance / 2;
    const slope = (step: number) => {
      const t = (step / camera.samples) ** 2;
      return (field.height(this.origin.x + t * px, this.origin.z + t * pz) - origin) / t;
    };
    let required = 0, peak = 0;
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
    const ratio = Math.min(this.release, rise / (required + margin));
    this.reach = Math.min(this.reach, ratio);
    eye.x = board.x + dx * ratio;
    eye.z = board.z + dz * ratio;
  }
}
