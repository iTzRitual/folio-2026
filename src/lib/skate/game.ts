import { MathUtils } from "three";
import { SKATE } from "@/config/skate";
import { SkateInput, type SkateFlick } from "./input";
import { BOARD_LENGTH, createPark, type Park } from "./park";

type Mode = "ride" | "air" | "grind" | "manual" | "bail";
type Rail = Park["rails"][number];
type Flip = Exclude<SkateFlick, "ollie">;
export type SkateEvent =
  | { type: "trick"; name: string; points: number }
  | { type: "hold"; points: number }
  | { type: "land"; speed: number }
  | { type: "pop" | "bail" | "reset" | "grind" | "manual" };

const ride = SKATE.ride;
const dt = ride.tick;
const { clamp, damp, smootherstep } = MathUtils;
const tau = 2 * Math.PI;
const axle = BOARD_LENGTH * ride.axleOffset;
const manualLift = axle * Math.sin(ride.manualAngle);
const tricks = {
  kickflip: { name: "Kickflip", points: 180, roll: -tau, spin: 0, duration: ride.flipTime },
  heelflip: { name: "Heelflip", points: 200, roll: tau, spin: 0, duration: ride.flipTime },
  shove: { name: "Pop Shove-it", points: 140, roll: 0, spin: Math.PI, duration: ride.shoveTime },
  "360": { name: "360 Shove-it", points: 320, roll: 0, spin: tau, duration: ride.shoveTime * 1.4 },
  varial: { name: "Varial Kickflip", points: 380, roll: -tau, spin: Math.PI, duration: ride.flipTime * 1.28 },
} as const;

function createBoard({ spawn }: Park) {
  return {
    ...spawn, y: 0, ground: 0, vx: 0, vz: 0, speed: 0,
    yaw: 0, pitch: 0, roll: 0, charge: 0, mode: "ride" as Mode,
  };
}

export type SkateBoard = ReturnType<typeof createBoard>;

function approach(current: number, target: number, amount: number) {
  return current + clamp(target - current, -amount, amount);
}

export class SkateGame {
  readonly input = new SkateInput();
  readonly park: Park;
  readonly board: SkateBoard;
  private clock = 0;
  private heading = 0;
  private lean = 0;
  private slideYaw = 0;
  private stance = 0;
  private vy = 0;
  private rail: Rail | null = null;
  private railCooldown = 0;
  private manualLock = false;
  private holdTime = 0;
  private reverseTime = 0;
  private bailTime = 0;
  private flight: { x: number; z: number; quarter: boolean; styled: boolean } | null = null;
  private spinOut = false;
  private motion: Flip | null = null;
  private elapsed = 0;
  private queued: SkateFlick | null = null;
  private bufferTime = 0;

  constructor(portrait: boolean, private readonly emit: (event: SkateEvent) => void) {
    this.park = createPark(portrait);
    this.board = createBoard(this.park);
  }

  reset() {
    Object.assign(this.board, createBoard(this.park));
    this.input.clear();
    this.heading = this.lean = this.slideYaw = this.stance = this.vy = this.elapsed = 0;
    this.bailTime = this.holdTime = this.reverseTime = this.railCooldown = this.bufferTime = 0;
    this.flight = this.rail = this.queued = this.motion = null;
    this.manualLock = this.spinOut = false;
    this.emit({ type: "reset" });
  }

  update(seconds: number) {
    this.clock += clamp(seconds, 0, ride.maxFrame);
    while (this.clock + 1e-10 >= dt) {
      this.clock -= dt;
      this.step();
      this.input.finishTick();
    }
  }

  private step() {
    const { board, input } = this;
    if (input.pressed("reset")) return this.reset();
    if (board.mode === "bail") return this.recover();
    this.railCooldown = Math.max(0, this.railCooldown - dt);
    if (!input.wants("manual")) this.manualLock = false;
    if (input.held("jump") && board.mode !== "air") {
      board.charge = Math.min(1, board.charge + dt / ride.chargeTime);
    }
    const pressed = input.trick;
    if (pressed) {
      this.queued = pressed;
      this.bufferTime = this.motion ? tricks[this.motion].duration - this.elapsed + dt : ride.inputBuffer;
    }
    if (this.queued && !this.motion) this.play(this.queued);
    if ((this.bufferTime -= dt) <= 0) this.queued = null;
    if (!input.held("jump")) board.charge = 0;
    if (this.rail) this.slide(this.rail);
    else this.drive();
    board.speed = Math.hypot(board.vx, board.vz);
    board.ground = this.park.groundHeight(board.x, board.z);
    if (board.mode === "air") this.fly();
    else if (!this.rail) this.rideGround();
    if (board.mode === "manual" || board.mode === "grind") this.hold();
    this.pose();
  }

  private play(move: SkateFlick) {
    const { board } = this;
    if (board.mode !== "air") {
      const power = move === "ollie" ? board.charge : Math.max(.52, board.charge);
      this.vy = MathUtils.lerp(ride.ollie, ride.charged, power);
      this.rail = null;
      this.railCooldown = ride.lockout;
      this.flight = { x: board.x, z: board.z, quarter: false, styled: false };
      this.spinOut = false;
      board.charge = 0;
      board.mode = "air";
      this.emit({ type: "pop" });
    } else if (move === "ollie" || (this.vy < 0 && board.y - board.ground < -this.vy * ride.inputBuffer)) return;
    else if (!this.flight || (this.flight.quarter && !this.flight.styled)) this.emit({ type: "pop" });
    this.queued = null;
    if (move === "ollie") return;
    this.motion = move;
    this.elapsed = 0;
  }

  private drive() {
    const { board: b, input, park: { walls, bounds } } = this;
    const airborne = b.mode === "air";
    const length = Math.max(1, Math.hypot(input.x, input.z));
    const acceleration = airborne ? ride.airControl : ride.acceleration;
    const stop = airborne ? 0 : input.x || input.z ? ride.turn : ride.drag;
    if (this.reverseTime > 0) this.reverseTime -= dt;
    else b.vx = approach(b.vx, input.x * ride.cruise / length, dt * (input.x ? acceleration : stop));
    b.vz = approach(b.vz, input.z * ride.strafe / length, dt * (input.z ? acceleration : stop));
    let x = b.x + b.vx * dt;
    let z = b.z + b.vz * dt;
    if (!airborne && !input.wants("grind")) {
      for (const rail of this.park.rails) {
        const distance = Math.max(rail.x1 - x, x - rail.x2);
        if (distance > ride.railApproach || b.y >= rail.y - ride.railClearance) continue;
        const clearance = ride.railMargin * (1 - smootherstep(distance, axle, ride.railApproach));
        if (Math.abs(z - rail.z1) >= clearance) continue;
        const side = Math.sign(b.z - rail.z1) || (rail.z1 > 0 ? -1 : 1);
        z = approach(b.z, rail.z1 + side * clearance, dt * ride.strafe);
        b.vz = (z - b.z) / dt;
      }
    }
    for (const wall of walls) {
      if (x <= wall.left || x >= wall.right || z >= wall.front + .01 || z < wall.back) continue;
      if (b.z >= wall.front + .01) {
        z = wall.front + .01;
        b.vz = 0;
      } else {
        x = b.x <= wall.left ? wall.left : wall.right;
        b.vx = 0;
      }
    }
    b.x = clamp(x, bounds.left, bounds.right);
    b.z = clamp(z, bounds.back, bounds.front);
    if (b.z !== z) b.vz = 0;
    if (b.x === x) return;
    if (b.ground >= ride.launchHeight && Math.abs(b.vx) > ride.launchSpeed) {
      this.reverseTime = ride.returnTime;
      if (!airborne) {
        this.flight = { x: b.x, z: b.z, quarter: true, styled: false };
        this.vy = Math.abs(b.vx) * .98;
        this.manualLock = b.mode === "manual";
      } else if (this.flight) this.flight.quarter = true;
      b.vx *= -.67;
      b.y = Math.max(b.y, this.park.groundHeight(b.x, b.z));
      b.mode = "air";
    } else b.vx = 0;
  }

  private nearbyRail() {
    const { board: b, input } = this;
    if (this.railCooldown || !input.wants("grind") || Math.abs(b.vx) < .07 || this.vy > 0) return;
    const truck = b.x + Math.sign(b.vx) * axle;
    return this.park.rails.find(r => truck >= r.x1 && truck <= r.x2
      && Math.abs(b.z - r.z1) < ride.catchRadius && b.y <= r.y + ride.railClearance);
  }

  private catchRail(rail: Rail) {
    const b = this.board;
    this.vy = b.vz = this.holdTime = 0;
    this.rail = rail;
    b.mode = "grind";
    b.y = damp(b.y, rail.y, 52, dt);
    b.vx = Math.sign(b.vx) * Math.max(Math.abs(b.vx), ride.grindSpeed);
    this.emit({ type: "grind" });
    this.emit(this.spinOut
      ? { type: "trick", name: "Boardslide", points: 240 }
      : { type: "trick", name: "50-50 Grind", points: 160 });
  }

  private slide(rail: Rail) {
    const b = this.board;
    b.x += b.vx * dt;
    b.y = damp(b.y, rail.y, 52, dt);
    b.z = damp(b.z, rail.z1, 44, dt);
    if ((b.vx < 0 ? b.x < rail.x1 : b.x > rail.x2) || !this.input.wants("grind")) {
      this.rail = null;
      b.mode = "air";
      this.vy = .08;
      this.railCooldown = ride.lockout;
      this.spinOut = false;
    }
  }

  private hold() {
    const manual = this.board.mode === "manual";
    const ticks = Math.round(this.holdTime / dt);
    this.holdTime += dt;
    if ((ticks + 1) % Math.round(.1 / dt) === 0) this.emit({ type: "hold", points: manual ? 12 : 22 });
    if (manual && this.holdTime >= ride.maxManual) this.manualLock = true;
  }

  private surface(x: number, z: number, base = this.park.groundHeight(x, z)) {
    let floor = base;
    for (const rail of this.park.rails) {
      if (this.board.y < rail.y - ride.railClearance && !this.input.wants("grind")) continue;
      const dx = Math.max(0, rail.x1 - x, x - rail.x2);
      const dz = Math.max(0, Math.abs(z - rail.z1) - .006);
      floor = Math.max(floor, rail.y * (1 - dx / .036 - dz / .018));
    }
    return floor;
  }

  private rideGround() {
    const { board: b } = this;
    const rail = this.nearbyRail();
    if (rail) return this.catchRail(rail);
    this.spinOut = false;
    const floor = this.surface(b.x, b.z, b.ground);
    const lift = b.mode === "manual" ? manualLift : 0;
    if (b.y > floor + ride.stepHeight + lift) {
      b.mode = "air";
      return;
    }
    b.y = floor;
    const manual = this.input.wants("manual") && !this.manualLock && b.speed >= ride.manualSpeed;
    if (manual) b.y += manualLift;
    if (manual && b.mode !== "manual") {
      this.holdTime = 0;
      b.mode = "manual";
      this.emit({ type: "manual" });
      this.emit({ type: "trick", name: "Manual", points: 90 });
    } else if (!manual && b.mode !== "ride") {
      b.mode = "ride";
      this.emit({ type: "land", speed: b.speed });
    }
  }

  private fly() {
    const { board: b } = this;
    b.y += this.vy * dt - .5 * ride.gravity * dt * dt;
    this.vy -= ride.gravity * dt;
    const floor = this.surface(b.x, b.z, b.ground);
    const contact = b.y <= floor && this.vy <= 0;
    b.y = Math.max(b.y, floor);
    if (this.motion) {
      this.elapsed += dt;
      const move = tricks[this.motion];
      if (this.elapsed >= move.duration || (contact && this.elapsed >= move.duration * .8)) {
        this.stance = (this.stance + move.spin) % tau;
        this.spinOut = move.spin !== 0;
        if (this.flight) this.flight.styled = true;
        this.motion = null;
        this.emit({ type: "trick", name: move.name, points: move.points });
      } else if (contact) return this.bail();
    }
    const rail = !this.motion && this.nearbyRail();
    if (!contact && !rail) return;
    this.vy = 0;
    if (this.flight) this.scoreFlight(this.flight);
    this.flight = null;
    if (rail) this.catchRail(rail);
    else this.rideGround();
  }

  private scoreFlight({ x, z, quarter, styled }: NonNullable<SkateGame["flight"]>) {
    if (quarter && styled) this.emit({ type: "trick", name: "Quarter Air", points: 220 });
    if (!quarter && !styled) this.emit({ type: "trick", name: "Ollie", points: 60 });
    const b = this.board;
    for (const gap of this.park.gaps) {
      if (Math.min(z, b.z) < gap.back || Math.max(z, b.z) > gap.front) continue;
      if (Math.min(x, b.x) > gap.left + axle || Math.max(x, b.x) < gap.right - axle) continue;
      this.emit({ type: "trick", name: gap.name, points: gap.points });
    }
  }

  private pose() {
    const b = this.board;
    const angle = Math.atan2(-b.vz, b.vx) - this.heading;
    if (b.speed > .025) this.heading += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-ride.rotation * dt));
    const nose = this.heading + this.stance;
    const dx = Math.cos(nose) * axle;
    const dz = -Math.sin(nose) * axle;
    const ahead = this.surface(b.x + dx, b.z + dz);
    const behind = this.surface(b.x - dx, b.z - dz);
    let pitch = Math.atan2(ahead - behind, axle * 2);
    if (b.mode === "air") pitch = this.vy * ride.airPitch * Math.cos(this.stance);
    if (b.mode === "manual") pitch += ride.manualAngle * Math.cos(this.stance);
    if (b.mode === "grind") pitch = 0;
    const carve = b.mode === "ride" ? -Math.sin(angle) * b.speed * ride.lean / ride.cruise : 0;
    this.lean = damp(this.lean, carve, ride.rotation, dt);
    this.slideYaw = damp(this.slideYaw, this.rail && this.spinOut ? Math.PI / 2 : 0, 32, dt);
    b.pitch = damp(b.pitch, pitch + b.charge * ride.chargeAngle * Math.cos(this.stance), 25, dt);
    b.yaw = nose + this.slideYaw;
    b.roll = this.lean * Math.cos(this.stance);
    if (this.motion) {
      const move = tricks[this.motion];
      const progress = smootherstep(this.elapsed, 0, move.duration);
      b.yaw += move.spin * progress;
      b.roll = move.roll * progress;
    }
  }

  private bail() {
    const b = this.board;
    this.motion = this.queued = this.flight = null;
    this.spinOut = false;
    b.mode = "bail";
    b.y = b.ground;
    this.bailTime = this.vy = b.vx = b.vz = b.speed = 0;
    this.emit({ type: "bail" });
  }

  private recover() {
    const b = this.board;
    this.bailTime += dt;
    const t = Math.min(1, this.bailTime / ride.bailTime);
    b.y = b.ground + .034 * Math.sin(Math.PI * t);
    b.pitch = .47 * Math.sin(t * tau);
    b.roll = tau * smootherstep(t, 0, 1);
    if (t === 1) {
      b.mode = "ride";
      b.roll = b.pitch = 0;
    }
  }
}
