import { profileHeight, type Frame } from "./course";
import { MathUtils } from "three";
import { SKATE_COLLISION } from "@/config/skateCollision";
import { SKATE } from "@/config/skate";
import { MANUAL_TRICKS, SKATE_GRIND } from "@/config/skateGrind";
import { SkateBalance } from "./balance";
import { FLIPS, SKATE_TRICKS as tricks } from "@/config/skateTricks";
import { GalleryJump } from "./transfer";
import { SKATE_PIPE } from "@/config/skatePipe";
import { PipeRide } from "./pipeRide";
import { DeckContacts } from "./collision";
import { canStall, DropIn } from "./dropIn";
import { BoardFlip } from "./flip";
import { flightPose, takeoffPose } from "./flightPose";
import { approachCoping, catchCoping } from "./copingCatch";
import { SkateInput, type SkateFlick } from "./input";
import { BOARD_LENGTH, contains, createPark, insideSolid, type Park, type Ramp } from "./park";
import { angleTo, axle, ride, spawnBoard, Trucks, underMonitor, type SkateBoard } from "./ride";
import { contact, landing, slopeAt, slopeFrame, tangentVelocity } from "./surface";
import { BOARD_SHAPE, supportPose, surfacePose } from "./support";
import { sweptLanding } from "./terrainCollision";
import { launchTransition, rollIn, transitionFrame } from "./transition";
import { SafePositions, type Checkpoint } from "./respawn";
import { SkateRoutes } from "./routes";
import { lineFrame, makeGrindLines, type GrindLine } from "./edges";
import { advanceGrind, catchGrind, engageGrind, grindPosition, steerOff, type Grind } from "./grind";

export type { SkateBoard } from "./ride";
export type SkateEvent =
  | { type: "trick"; name: string; points: number; stationary?: boolean; route?: boolean }
  | { type: "hold"; points: number }
  | { type: "land"; speed: number; impact?: number; rollout?: number }
  | { type: "bail"; offDesk?: boolean }
  | { type: "reset"; fallEnd?: number }
  | { type: "pop" | "grind" | "manual" };

type Rail = Park["rails"][number];
type Attempt = { flick: SkateFlick; nose: boolean };
type Takeoff = "pop" | "coast" | "drop";
type Flight = {
  kind: Takeoff;
  carryManual: boolean;
  pipe?: PipeRide;
  face?: Ramp;
  transition?: Frame;
  departure?: ReturnType<typeof takeoffPose>;
  pitch: number;
  slope: number;
  rise: number;
  x: number;
  z: number;
  heading: number;
  speed: number;
  overRail?: Rail;
  fromRail?: GrindLine;
  time: number;
  styled: boolean;
  nose: boolean;
  quarterAir: boolean;
  transfer: boolean;
  rimWeight: number;
  assistUntil?: number;
  tapped?: boolean;
};

const { clamp, damp, lerp, smootherstep } = MathUtils;
const tau = 2 * Math.PI;
const dt = ride.tick;
export class SkateGame {
  readonly input = new SkateInput(() => this.stall !== null, () => this.balancing);
  readonly balance = new SkateBalance();
  readonly park: Park;
  readonly board: SkateBoard;
  private readonly routes: SkateRoutes;
  private readonly trucks = new Trucks();
  private readonly contacts = new DeckContacts();
  private readonly safePositions = new SafePositions();
  private saved: Checkpoint | null = null;
  private landing: number | null = null;
  private remainder = 0;
  private pending: Attempt | null = null;
  private buffer = 0;
  private flight: Flight | null = null;
  private jump: GalleryJump | null = null;
  private loop: PipeRide | null = null;
  private stall: DropIn | null = null;
  private flip: BoardFlip | null = null;
  private stance = 0;
  private switchRequest: "pending" | "coasting" | null = null;
  private turnMemory = 0;
  private reverseTime = 0;
  private crosswise = false;
  private bank = 0;
  private slideAngle = 0;
  private skid = 0;
  private slideImpact = 0;
  private transfer: "wall" | "rail" | null = null;
  private transferTime = 0;
  private readonly lines: GrindLine[];
  private rail: Grind | null = null;
  private lockout = 0;
  private holdTicks = 0;
  private manualLock = false;
  private manualEnd = 1;
  private latched = false;
  private bailTime = 0;

  constructor(scene: boolean | Park, private readonly emit: (event: SkateEvent) => void) {
    this.park = typeof scene === "boolean" ? createPark(scene) : scene;
    this.lines = makeGrindLines(this.park);
    this.board = spawnBoard(this.park);
    this.routes = new SkateRoutes(this.park);
  }

  get balancing() { return this.board.mode === "manual" || this.board.mode === "grind"; }

  get rampMove() {
    const { board, flight, park } = this;
    if (flight) {
      if (flight.quarterAir && !flight.transfer && !flight.carryManual && !this.jump) return "air";
      return;
    }
    if (board.mode !== "ride" || board.vy <= board.speed * SKATE_GRIND.lipAim.minClimb || board.wallRide || board.sliding) return;
    const face = contact(park, board);
    if (face && !face.halfpipe && transitionFrame(park, face, board, slopeAt(face, board))) return "climb";
  }

  get grindPoint() {
    if (!this.rail) return;
    const { line, distance, speed, weight, side, tilt } = this.rail;
    const alongX = line.axis === "x";
    const forward = alongX ? Math.cos(this.board.heading) : -Math.sin(this.board.heading);
    const truck = side ? 0 : weight ? weight * Math.sign(forward) : -Math.sign(speed);
    const along = line.positionAt(distance + truck * axle * Math.cos(tilt));
    const { cross } = lineFrame(line, along);
    return { x: alongX ? along : cross, y: line.heightAt(along), z: alongX ? cross : along };
  }

  get checkpoint() { return this.saved; }

  saveCheckpoint() {
    const { x, y, z, heading, mode, wallRide } = this.board;
    if (mode !== "ride" || wallRide) return false;
    this.saved = { x, y, z, heading };
    return true;
  }

  clearCheckpoint() {
    this.saved = null;
  }

  reset() {
    this.safePositions.reset();
    this.restart(this.saved);
  }

  private retry(fallEnd?: number) {
    const point = this.saved ?? this.safePositions.last(this.park);
    this.restart(point, fallEnd);
    if (!this.saved) this.input.waitForRelease();
  }

  private restart(point: Checkpoint | null, fallEnd?: number) {
    this.input.clear(true);
    this.trucks.reset();
    this.routes.reset();
    this.contacts.reset();
    Object.assign(this.board, spawnBoard(this.park));
    this.landing = null;
    this.loop = null;
    this.stall = null;
    this.pending = this.flip = this.rail = this.flight = this.transfer = this.jump = null;
    this.switchRequest = null;
    this.turnMemory = this.reverseTime = 0;
    this.skid = this.slideImpact = this.transferTime = 0;
    this.lockout = this.holdTicks = this.buffer = this.bailTime = 0;
    this.stance = this.bank = this.slideAngle = 0;
    this.crosswise = this.manualLock = this.latched = false;
    this.balance.start(1);
    if (point) {
      const { y, heading } = point;
      Object.assign(this.board, point, { yaw: heading, ground: y });
      this.pose();
    }
    this.emit(fallEnd === undefined ? { type: "reset" } : { type: "reset", fallEnd });
  }

  update(seconds: number, beforeTick?: (remaining: number) => boolean) {
    this.remainder += clamp(seconds, 0, ride.maxFrame);
    while (this.remainder + 1e-10 >= dt) {
      this.remainder -= dt;
      if (beforeTick && !beforeTick(this.remainder)) {
        this.remainder = 0;
        return;
      }
      this.step();
      this.input.finishTick();
    }
  }

  private step() {
    const { board: b, input } = this;
    if (input.pressed("reset")) return this.retry();
    if (b.mode === "fall") return this.fall();
    if (b.mode === "bail") return this.recover();
    const { steer, holdTurn } = SKATE_PIPE.intent;
    this.turnMemory = Math.abs(input.x) >= steer ? Math.sign(input.x) * holdTurn
      : Math.sign(this.turnMemory) * Math.max(0, Math.abs(this.turnMemory) - dt);
    if (b.mode !== "ride" || b.vy >= 0) this.reverseTime = 0;
    if (this.loop) return this.rideLoop(this.loop);
    const compressed = b.crouch;
    const crouching = input.held("crouch") && !b.wallRide && !b.sliding && this.canPop();
    b.crouch = crouching ? Math.min(1, b.crouch + dt / ride.crouch.compress)
      : Math.max(0, b.crouch - dt / ride.crouch.release);
    if (this.stall) {
      const rolling = this.stall.advance(b, input);
      if (b.mode === "stall") {
        if (input.charging || input.trick) input.cancelJump();
        return;
      }
      this.readGesture();
      if (rolling) {
        const { rollout } = this.stall;
        this.stall = null;
        this.lockout = ride.lockout;
        this.pose();
        this.emit({ type: "trick", name: "Drop In", points: 180 });
        this.emit({ type: "land", speed: b.speed, impact: 0, rollout });
      }
      return;
    }
    this.contacts.begin(b);
    if (!this.jump) {
      this.selectFront();
      this.jump = GalleryJump.enter(b, this.park);
      if (this.jump) {
        this.trucks.reset();
        this.switchRequest = null;
      }
    }
    b.pumpTime = Math.max(0, b.pumpTime - dt);
    this.lockout = Math.max(0, this.lockout - dt);
    if ((this.transferTime -= dt) <= 0) this.transfer = null;
    this.updateManualHold();
    const free = (!this.jump || !!this.flight) && !underMonitor(this.park, b) && this.park.supported(b.x, b.z, b.y);
    if (free) this.readGesture();
    else this.pending = null;
    if (this.pending) {
      if (!this.flip) this.startMove(this.pending);
      this.buffer -= dt;
      if (this.buffer <= 0) this.pending = null;
    }
    if (!free || !input.charging || !this.canPop()) b.charge = 0;
    if (this.flight) this.fly(this.flight);
    else if (this.jump) {
      if (this.jump.landed) {
        if (this.jump.stop(b)) {
          this.jump = null;
          input.waitForRelease();
        }
      } else if (this.jump.approach(b)) this.launch("coast", b.vy, this.jump.ramp, b.vy / b.vx);
    } else if (this.rail) this.grind(this.rail);
    else if (b.wallRide) this.wall();
    else this.roll(input.held("crouch") ? 0 : compressed ** 2 - b.crouch ** 2);
    if (this.stall || this.loop) return;
    if (!this.park.supported(b.x, b.z) && b.y <= 0) return this.leaveDesk();
    if (this.balancing && this.holdTicks && this.balance.advance(input.correction)) return this.bail();
    this.pose();
    if (this.contacts.resolve(this.park, b)) return this.bail();
    if (this.contacts.ceilingHit && this.flight && !this.flight.tapped) {
      this.flight.tapped = true;
      this.emit({ type: "trick", name: "Ceiling Tap", points: ride.nitro.points });
    }
    if (this.rail) {
      const { line } = this.rail;
      const at = b[line.axis];
      if (Math.abs(grindPosition(this.rail) - at) > SKATE_COLLISION.skin) {
        this.rail.distance = line.distanceAlong(at);
        const { dx, dz } = lineFrame(line, at);
        this.rail.speed = (dx * b.vx + dz * b.vz) * Math.hypot(1, line.slopeAt(at));
      }
    }
    if (!this.flight && !this.rail && !b.wallRide && b.y - b.ground > ride.curb) {
      this.landing = null;
      this.launch("drop", Math.min(0, b.vy));
    }
    this.safePositions.record(this.park, b);
    const route = this.routes.update(b);
    if (route) {
      this.emit({ type: "trick", ...route, route: true });
      if (b.mode === "ride" && !b.wallRide) this.landing ??= 0;
    }
    if (this.landing !== null) {
      this.emit({ type: "land", speed: b.speed, impact: this.landing });
      this.landing = null;
    }
    if (b.wallRide || b.mode === "manual" || b.mode === "grind") {
      this.holdTicks++;
      if (this.holdTicks % Math.round(.1 / dt) === 0) {
        const { manual, noseManual, grind } = SKATE.balance.hold;
        this.emit({ type: "hold", points: b.mode !== "manual" ? grind : this.manualEnd < 0 ? noseManual : manual });
      }
    }
  }

  private canPop() {
    if (this.jump) return false;
    return !this.flight || (this.flight.kind !== "pop" && !this.flight.styled && this.flight.time <= ride.coyoteTime);
  }

  private readGesture() {
    const { board: b, input } = this;
    if (input.charging && this.canPop()) b.charge = Math.min(1, b.charge + dt / ride.chargeTime);
    if (!input.trick) return;
    this.pending = this.flip?.extend(input.trick) ? null : { flick: input.trick, nose: input.nose };
    this.buffer = this.flight?.kind === "drop" ? ride.dropBuffer : ride.inputBuffer;
  }

  private startMove({ flick: move, nose }: Attempt) {
    const b = this.board;
    let late = false;
    if (this.flight && !this.canPop()) {
      if (move === "ollie") return;
      const drop = this.flight.kind === "drop" && !this.flight.styled;
      const required = drop ? FLIPS[move].duration * tricks.catchFraction : tricks.minCommit;
      const fall = -b.vy * required + .5 * ride.gravity * required ** 2;
      if (b.vy < 0 && b.y - b.ground < fall) {
        if (!drop) this.pending = null;
        return;
      }
      late = this.flight.styled || this.flight.time >= tricks.lateAfter;
      if (this.flight.kind !== "pop" && !this.flight.styled) this.emit({ type: "pop" });
    } else {
      const coast = this.flight?.kind === "coast" ? this.flight : null;
      const face = coast?.face ?? (this.rail || this.flight || b.wallRide ? undefined : contact(this.park, b));
      const power = move === "ollie" ? b.charge : Math.max(.56, b.charge);
      const impulse = lerp(ride.ollie, ride.charged, power) + b.crouch * ride.crouch.extraPop;
      const slope = coast?.slope ?? slopeAt(face, b);
      const transition = coast?.transition ?? transitionFrame(this.park, face, b, slope);
      const velocity = this.flight?.kind === "drop" ? 0 : b.vy;
      if (b.wallRide) this.peelOff();
      if (face && !transition) {
        const { dx, dz } = slopeFrame(face, b);
        const recoil = Math.sin(Math.atan(slope)) ** 5 * impulse * ride.rampKick;
        b.vx -= dx * recoil;
        b.vz -= dz * recoil;
      }
      this.launch("pop", impulse + Math.max(-impulse * .5, velocity), face, slope, nose, transition);
    }
    this.pending = null;
    if (move !== "ollie") this.flip = new BoardFlip(move, late);
  }

  private launch(kind: Takeoff, rise: number, face?: Ramp, slope = slopeAt(face, this.board), nose = false, transition?: Frame) {
    const b = this.board;
    if (this.rail) {
      this.transfer = "rail";
      this.transferTime = ride.transferTime;
      const { line } = this.rail;
      slope = line.slopeAt(b[line.axis]);
      const turn = this.input.turnTap || Math.sign(this.rail.steering);
      if (kind === "pop" && turn) {
        steerOff(this.rail, b, turn, true);
        this.slideAngle = angleTo(b.heading + this.stance, b.yaw);
      }
    }
    const { dx, dz } = transition ?? slopeFrame(face, b);
    const transfer = !!transition && kind === "coast" && this.input.held("crouch");
    if (transition) rise = launchTransition(b, transition, slope, rise, transfer);
    const along = this.rail ? this.rail.line.axis === "z" ? -Math.sin(b.heading) : Math.cos(b.heading)
      : Math.cos(b.heading) * dx - Math.sin(b.heading) * dz;
    const pitch = Math.atan(slope * along);
    const departure = transition || face?.field || face?.halfpipe || (kind === "drop" && face?.bend)
      ? takeoffPose(b, b.heading + this.stance + this.slideAngle) : undefined;
    b.rim = undefined;
    this.flight = {
      kind, face, slope, pitch, rise, nose, transition, departure, transfer, rimWeight: 0,
      fromRail: this.rail?.line,
      carryManual: b.mode === "manual" && kind !== "pop" && !this.manualLock,
      quarterAir: (face?.kind === "quarter" || !!transition) && Math.abs(pitch) > .65 && b.vy > 0,
      x: b.x, z: b.z, heading: b.heading, speed: b.speed, time: 0, styled: false,
    };
    this.rail = null;
    this.crosswise = false;
    this.lockout = kind === "coast" ? 0 : ride.lockout;
    b.mode = "air";
    b.sliding = false;
    b.vy = rise;
    if (kind === "pop") {
      this.manualLock = false;
      b.charge = 0;
      this.emit({ type: "pop" });
    }
  }

  private rideLoop(loop: PipeRide) {
    const { board: b, input } = this;
    if (input.charging || input.trick) input.cancelJump();
    this.contacts.begin(b);
    const result = loop.advance(b, input, this.stance, this.trucks);
    if (!result) return;
    this.loop = null;
    if (result === "complete") {
      this.emit({ type: "trick", name: "Skylight Loop", points: SKATE_PIPE.ride.points });
      this.emit({ type: "land", speed: b.speed, impact: 0 });
      return;
    }
    if (result === "release") {
      b.ground = this.park.groundHeight(b.x, b.z, b.y);
      this.launch("drop", b.vy);
      this.flight!.pipe = loop;
    } else {
      b.y = b.ground = this.park.groundHeight(b.x, b.z);
      if (result === "exit") this.followMomentum();
      if (b.vy < 0 && result === "carve") landing(b, contact(this.park, b));
      this.pose();
      if (this.contacts.resolve(this.park, b)) this.bail();
    }
  }

  private roll(extension: number) {
    const { board: b, park, input } = this;
    const { ground, vy: rise, vx: dx, vz: dz, x, z } = b;
    const release = this.trucks.roll(b, input, park, extension);
    this.loop = input.x ? null : PipeRide.enter(b, park, this.stance, this.turnMemory);
    if (this.loop) {
      this.trucks.resetDrive();
      this.pending = this.transfer = this.switchRequest = null;
      this.slideAngle = this.bank = 0;
      return;
    }
    const curb = b.ground ? Math.max(ride.curb, 1.4 * dt * b.speed) : SKATE_COLLISION.step;
    const drop = !park.supported(b.x, b.z, b.y) || ground - b.ground > curb;
    const face = park.terrain && ground > 0 && (drop || (!rise && ground > b.ground))
      ? contact(park, { x, z, ground }) : undefined;
    const field = face?.field;
    const edge = field && !rise && field.sample(b.x, b.z).slope > ride.transition.wallGrade;
    if (drop || (edge && b.sliding)) {
      if (face && (rise || face.field)) {
        b.vx = dx;
        b.vz = dz;
        return this.launch("drop", rise, face, face.field ? slopeAt(face, { x, z, ground }) : undefined);
      }
      return this.launch("drop", rise);
    }
    if (edge && b.mode === "ride") b.rim = ground;
    if (b.rim !== undefined) {
      const wall = field ?? contact(park, b)?.field;
      if (!wall || b.ground >= b.rim || b.ground <= b.rim - BOARD_LENGTH) b.rim = undefined;
      else rollIn(wall, b, b.rim, !!edge);
    }
    b.y = b.ground;
    const { vy, vx } = b;
    if (release && canStall(release.ramp, b, input)) {
      this.trucks.reset();
      this.pending = this.transfer = this.switchRequest = null;
      this.slideAngle = b.steer = this.bank = 0;
      this.stall = new DropIn(release.ramp, b, park);
      this.stance = this.stall.stance;
      this.stall.advance(b, input);
      return;
    }
    if (release?.ramp.kind === "wall" && vy > ride.wallSpeed && input.wants("lip")) {
      b.wallRide = true;
      b.mode = "ride";
      b.sliding = b.braking = false;
      this.trucks.reset();
      const direction = b.x > (park.bounds.left + park.bounds.right) / 2 ? -1 : 1;
      const side = Math.abs(vx) > .05 ? Math.sign(vx) : Math.sign(input.x) || direction;
      b.vx = side * Math.max(Math.abs(vx), .52 * vy);
      b.vy = Math.sqrt(Math.max(0, vx ** 2 + vy ** 2 - b.vx ** 2));
      b.vz = 0;
      b.heading += angleTo(b.heading, b.vx > 0 ? 0 : Math.PI);
      this.holdTicks = 0;
      this.emit({ type: "trick", name: "Wallride", points: 280 });
      if (this.transfer === "rail") this.emit({ type: "trick", name: "Rail to Wall", points: 480 });
      this.transfer = null;
      return;
    }
    if (release) {
      const { ramp, slope, frame } = release;
      const transition = ramp.halfpipe ? undefined : transitionFrame(park, ramp, b, slope, frame);
      return this.launch("coast", b.vy, ramp, slope, false, transition);
    }
    if (b.vy < 0) this.followMomentum();
    const rail = !b.sliding && this.targetRail();
    if (rail) return this.lockRail(rail);
    if (b.sliding) {
      if (b.mode !== "slide") this.skid = this.slideImpact = 0;
      b.mode = "slide";
      const before = this.skid;
      this.skid += dt * b.speed * this.trucks.skidWeight;
      if (before < ride.slideDistance && this.skid >= ride.slideDistance)
        this.emit({ type: "trick", name: "Powerslide", points: 170 });
      return;
    }
    this.touchDown(b.mode === "slide" ? this.slideImpact : 0);
  }

  private aimCoping(flight: Flight) {
    const { board, input } = this;
    if (this.rampMove !== "air") return;
    if (input.held("manual") || input.held("lip")) {
      if (input.held("manual")) this.manualLock = true;
      flight.assistUntil = flight.time + SKATE_GRIND.lipAim.commit;
    }
    if (board.vy >= 0 || !flight.assistUntil || flight.time > flight.assistUntil || input.brake) return;
    return approachCoping(this.lines, board, flight.rimWeight > 0);
  }

  private fly(flight: Flight) {
    const { board: b, park } = this;
    flight.time += dt;
    const { x, z } = b;
    const surface = !park.terrain ? contact(park, b) : undefined;
    this.trucks.fly(b, this.input, park, flight, !!this.jump);
    const before = b.y;
    b.y += b.vy * dt - .5 * ride.gravity * dt * dt;
    b.vy -= ride.gravity * dt;
    b.speed = Math.hypot(b.vx, b.vy, b.vz);
    const aim = this.aimCoping(flight);
    const settle = SKATE_GRIND.lipAim.alignTime;
    const step = dt / (aim ? Math.min(settle, aim.remaining + dt) : settle);
    flight.rimWeight = clamp(flight.rimWeight + (aim ? step : -step), 0, 1);
    const west = flight.face;
    if (west?.kind === "quarter" && west.left === park.bounds.left && b.x < west.left
      && b.x > west.left - axle && b.z >= west.back && b.z <= west.front && b.vy < 0 && b.y <= west.profile[0][1])
      b.x = west.left;
    const ceiling = Math.max(before, b.y) + SKATE_COLLISION.step;
    const supported = park.supported(b.x, b.z, ceiling);
    const layer = park.terrain?.layer(b.x, b.z, ceiling);
    b.ground = !supported ? 0 : layer ? flight.pipe?.wallContact(b) ?? sweptLanding(layer, b, x, before, z)
      : park.groundHeight(b.x, b.z, ceiling, surface);
    const touching = supported && b.y <= b.ground;
    if (touching) b.y = b.ground;
    if (flight.kind === "pop" && !flight.overRail) {
      flight.overRail = park.rails.find(r => b.x >= r.x1 && b.x <= r.x2
        && Math.abs(b.z - r.z1) < .012 && b.y > (r.profile ? profileHeight(r.profile, b.x) : r.y) + .004);
    }

    const coping = aim && !this.lockout && supported && !underMonitor(park, b)
      ? catchCoping(aim.line, b, this.input, flight.heading) : undefined;
    if (this.flip) {
      this.flip.time += dt;
      if (this.flip.complete || ((touching || coping) && this.flip.catchable)) this.catchFlip(flight, this.flip);
      else if (touching) return this.bail();
    }
    const rail = !this.jump && (!this.flip || this.flip.catchable) && (coping ?? this.targetRail());
    if (!touching && !rail) return;
    if (this.flip) this.catchFlip(flight, this.flip);
    const stationary = this.stationary(flight);
    if (flight.kind === "pop" && !flight.styled) this.scorePop(flight, stationary);
    if (flight.quarterAir && (flight.kind === "pop" || flight.styled))
      this.emit({ type: "trick", name: "Quarter Air", points: 220 });
    const { gallery } = park;
    if (gallery && flight.quarterAir && flight.x > gallery.right && contains(gallery, b.x, b.z) && b.ground >= gallery.top)
      this.emit({ type: "trick", name: "Gallery Transfer", points: 650 });
    if (touching && gallery && flight.face?.base[0] === gallery.top && flight.face.kind === "kicker") {
      if (b.ground === park.sill.top && insideSolid(park.sill, b.x, b.z))
        this.emit({ type: "trick", name: "Window Seat", points: 950 });
      if (b.ground === park.vinyl.top && insideSolid(park.vinyl, b.x, b.z))
        this.emit({ type: "trick", name: "Needle Drop", points: 1200 });
    }
    const halfTurns = Math.round(Math.abs(b.heading - flight.heading) / Math.PI);
    if (halfTurns && Math.abs(Math.abs(b.heading - flight.heading) - halfTurns * Math.PI) < .48)
      this.emit({ type: "trick", name: halfTurns * 180 + " Spin", points: halfTurns * 150, stationary });
    for (const gap of park.gaps) {
      if (Math.min(flight.z, b.z) < gap.back || Math.max(flight.z, b.z) > gap.front) continue;
      if (Math.min(flight.x, b.x) > gap.left + (gap.leftMargin ?? axle) || Math.max(flight.x, b.x) < gap.right - axle) continue;
      this.emit({ type: "trick", name: gap.name, points: gap.points });
    }
    const bar = flight.overRail;
    if (bar && !rail && Math.abs(b.ground - bar.base) <= ride.clearance) {
      if (Math.min(flight.x, b.x) <= bar.x1 + axle && Math.max(flight.x, b.x) >= bar.x2 - axle)
        this.emit({ type: "trick", name: bar.name + " Gap", points: 310 });
      else if (Math.min(flight.z, b.z) < bar.z1 - axle && Math.max(flight.z, b.z) > bar.z1 + axle)
        this.emit({ type: "trick", name: "Rail Hop", points: 140 });
    }
    this.flight = null;
    if (rail) return this.lockRail(rail);
    const approach = Math.atan2(-b.vz, b.vx);
    const reverse = this.input.z > 0 && (flight.transition ? flight.pitch < 0 : Math.cos(approach - flight.heading) < 0);
    const ground = contact(park, b);
    const wallTransfer = this.transfer === "rail" && ground?.kind === "wall" && this.input.held("lip");
    const impact = landing(b, ground, wallTransfer);
    if (this.jump?.land(b)) {
      this.trucks.reset();
      this.followMomentum();
      this.crosswise = false;
      b.mode = "ride";
      this.landing = impact;
      return;
    }
    this.jump = null;
    const swap = this.trucks.catchSlide(b, park, this.slideAngle, approach, reverse);
    if (swap !== undefined) {
      b.mode = "slide";
      this.stance = (this.stance + swap) % tau;
      this.crosswise = false;
      this.skid = 0;
      this.slideImpact = impact;
      return;
    }
    this.followMomentum(reverse);
    const resumeManual = flight.carryManual && !flight.styled && (!this.latched || flight.time <= ride.coyoteTime);
    this.touchDown(impact, resumeManual);
  }

  private scorePop(flight: Flight, stationary: boolean) {
    this.emit({ type: "trick", name: flight.nose ? "Nollie" : "Ollie", points: flight.nose ? 100 : 60, stationary });
  }

  private catchFlip(flight: Flight, { move, late }: BoardFlip) {
    this.flip = null;
    this.stance = (this.stance + move.spin * Math.PI) % tau;
    this.crosswise = move.spin !== 0;
    const stationary = this.stationary(flight);
    if (late && !flight.styled && flight.kind === "pop") this.scorePop(flight, stationary);
    const name = late ? "Late " + move.name.replace("Pop ", "") : (flight.nose ? "Nollie " : "") + move.name;
    const points = move.points + (late ? tricks.lateBonus : flight.nose ? tricks.noseBonus : 0);
    this.emit({ type: "trick", name, points, stationary });
    flight.styled = true;
  }

  private swapEnds() {
    this.board.heading += Math.PI;
    this.stance = (this.stance - Math.PI) % tau;
  }

  private selectFront() {
    const b = this.board;
    if (this.input.pressed("swap")) this.switchRequest = this.switchRequest === "pending" ? null : "pending";
    if (!this.switchRequest || this.flight || b.wallRide || b.sliding) return;
    if (this.switchRequest === "pending") {
      this.swapEnds();
      this.switchRequest = "coasting";
    }
    if (b.speed < ride.switchSpeed || b.vx * Math.cos(b.heading) - b.vz * Math.sin(b.heading) >= 0)
      this.switchRequest = null;
  }

  private followMomentum(reverse = false) {
    const { board: b, input } = this;
    const held = this.reverseTime;
    this.reverseTime = 0;
    if (this.switchRequest || (input.z > 0 && !reverse) || b.speed < ride.switchSpeed || b.sliding) return;
    const ramp = contact(this.park, b);
    const { vx, vz } = tangentVelocity(ramp, b);
    const forward = vx * Math.cos(b.heading) - vz * Math.sin(b.heading);
    const backward = reverse ? forward : -forward;
    if (backward < .55 * b.speed) return;
    if (ramp?.field && !reverse) {
      const intent = SKATE_PIPE.intent;
      const speed = Math.hypot(vx, vz);
      if (input.brake || speed < ride.switchSpeed) return;
      if (this.turnMemory && (speed < intent.speed || backward < intent.carveAlignment * speed)) return;
      if (this.turnMemory || speed < intent.speed || backward < intent.alignment * speed) {
        this.reverseTime = held + dt;
        if (this.reverseTime < intent.holdReverse) return;
        this.reverseTime = 0;
      }
    }
    this.swapEnds();
    b.braking = false;
  }

  private stationary(flight: Flight) {
    return flight.speed < .14 && Math.hypot(this.board.x - flight.x, this.board.z - flight.z) < BOARD_LENGTH / 2;
  }

  private manualClear(end: number) {
    const b = this.board;
    if (underMonitor(this.park, b)) return false;
    const { halfLength, halfWidth, clearance, top } = BOARD_SHAPE;
    const height = b.ground + clearance + top + (axle + halfLength) * Math.sin(ride.manualAngle + SKATE.balance.manualTilt);
    const x = end * Math.cos(b.heading) * halfLength / 2;
    const z = -end * Math.sin(b.heading) * halfLength / 2;
    for (const s of this.park.solids) {
      if (s.bottom <= b.ground || s.bottom >= height) continue;
      const dx = b.x + x - s.x, dz = b.z + z - s.z;
      if (Math.abs(dx * s.cos - dz * s.sin) < s.halfX + halfWidth + Math.abs(x * s.cos - z * s.sin) &&
        Math.abs(dx * s.sin + dz * s.cos) < s.halfZ + halfWidth + Math.abs(x * s.sin + z * s.cos)) return false;
    }
    return true;
  }

  private beginBalance(direction: number) {
    this.holdTicks = 0;
    this.input.beginBalance();
    this.balance.start(direction);
  }

  private updateManualHold() {
    const { input, board, flight } = this;
    const sameHold = input.held("manual") && !input.pressed("manual");
    const balancing = board.mode === "manual" || flight?.carryManual;
    if (!sameHold) this.manualLock = false;
    if (input.brake || (input.pressed("manual") && ((balancing && this.latched) || this.rampMove === "climb"))) this.manualLock = true;
    if (flight?.carryManual && (this.manualLock || (!this.latched && !sameHold))) flight.carryManual = false;
  }

  private touchDown(impact: number, resumeManual = false) {
    const { board: b, input } = this;
    this.crosswise = false;
    const continuing = b.mode === "manual" || resumeManual;
    const end = continuing && this.latched ? this.manualEnd : input.manualEnd;
    const manual = end && !this.manualLock && b.speed >= ride.manualSpeed && this.manualClear(end);
    b.y = b.ground;
    if (manual) {
      b.mode = "manual";
      if (continuing) return;
      this.manualEnd = end;
      this.latched = !input.held("manual");
      this.beginBalance(end);
      this.emit({ type: "manual" });
      const trick = end < 0 ? MANUAL_TRICKS.noseManual : MANUAL_TRICKS.manual;
      this.emit({ type: "trick", ...trick });
    } else if (b.mode !== "ride") {
      if (continuing && input.held("manual")) this.manualLock = true;
      b.mode = "ride";
      this.landing = impact;
    }
  }

  private targetRail() {
    const b = this.board;
    if (this.lockout || !this.park.supported(b.x, b.z, b.y) || underMonitor(this.park, b)) return;
    const spin = this.flip?.move.spin;
    const rail = catchGrind(this.lines, b, this.input, this.transfer === "wall",
      spin === undefined ? this.crosswise : spin !== 0, this.stance + (spin ?? 0) * Math.PI);
    if (!rail) return;
    if (this.input.held("manual") && (this.flight?.carryManual || this.flight?.fromRail === rail.line)) return;
    if (rail.line.kind === "coping" && (this.flight?.quarterAir || this.flip)) return;
    return rail;
  }

  private lockRail(rail: Grind) {
    this.trucks.reset();
    this.beginBalance(-rail.weight || Math.sign(rail.speed));
    this.rail = rail;
    const trick = engageGrind(rail, this.board, this.park, this.crosswise, this.stance);
    this.slideAngle = angleTo(this.board.heading + this.stance, this.board.yaw);
    if (this.input.railWeight) {
      const { trace } = this.input;
      trace.end(trace.id, trick.name);
      this.input.cancelJump();
      this.board.charge = 0;
    }
    this.emit({ type: "grind" });
    this.emit({ type: "trick", ...trick });
    if (this.transfer === "wall") this.emit({ type: "trick", name: "Wall to Rail", points: 480 });
    this.transfer = null;
  }

  private grind(rail: Grind) {
    const b = this.board;
    const exit = advanceGrind(rail, b, this.input, this.park);
    if (!exit) return;
    if (exit === "turn") this.slideAngle = angleTo(b.heading + this.stance, b.yaw);
    const { line } = rail;
    if (exit === "end" && line.kind === "edge" && line.ramp?.kind === "kicker" && b.vy > 0)
      return this.launch("coast", b.vy, line.ramp);
    if (line.kind !== "edge" || Math.abs(b.y - b.ground) > ride.curb) return this.launch("drop", b.vy);
    this.rail = null;
    this.crosswise = false;
    this.lockout = exit === "stall" ? BOARD_LENGTH / ride.grindSpeed : ride.lockout;
    this.transfer = "rail";
    this.transferTime = ride.transferTime;
    this.touchDown(0);
  }

  private wall() {
    const b = this.board;
    b.boost = damp(b.boost, 0, 7, dt);
    const { right } = this.park.bounds;
    b.x = Math.min(b.x + b.vx * dt, right);
    b.vy -= ride.gravity * dt;
    b.y += b.vy * dt;
    b.speed = Math.hypot(b.vx, b.vy);
    if (b.y <= b.ground || b.x === right) {
      b.y = Math.max(b.y, b.ground);
      this.peelOff();
      this.launch("drop", Math.min(0, b.vy));
    }
  }

  private peelOff() {
    const b = this.board;
    this.transfer = "wall";
    this.transferTime = ride.transferTime;
    b.wallRide = false;
    b.vz = ride.wallKick;
    b.heading += angleTo(b.heading, Math.atan2(-b.vz, b.vx));
  }

  private pose() {
    const { board: b, park } = this;
    const forward = Math.cos(this.stance);
    let pitch = 0;
    let roll = 0;
    b.steer = this.trucks.axleAngle(b) * forward;
    const sideways = b.sliding ? -Math.sign(this.input.x) * ride.slideAngle
      : (this.rail?.side ?? 0) * Math.PI / 2;
    const angle = damp(this.slideAngle, sideways, 24, dt);
    const landing = this.trucks.landingAngle;
    if (landing !== undefined) {
      this.slideAngle = landing;
    } else if (this.rail ? this.rail.line.trace : this.transfer === "rail") {
      const current = this.rail ? angleTo(b.heading + this.stance, b.yaw) : this.slideAngle;
      const limit = SKATE_GRIND.alignRate * dt;
      this.slideAngle = current + clamp(angleTo(current, angle), -limit, limit);
    } else this.slideAngle = angle;
    b.yaw = b.heading + this.stance + this.slideAngle;
    const support = b.support;
    if (b.wallRide) {
      pitch = Math.atan2(b.vy, Math.abs(b.vx));
      roll = Math.sign(b.vx) * Math.PI / 2;
    } else if (this.flight) {
      const { pitch: angle, heading, kind, rise, time, nose, pipe, departure } = this.flight;
      if (!this.flip && pipe) return PipeRide.recover(b, this.stance, time, pipe);
      const pop = kind === "pop" ? (nose ? -1 : 1) * tricks.tilt * Math.sin(Math.min(1, time * ride.gravity / rise) * Math.PI) : 0;
      const tuck = (nose ? -1 : 1) * (this.flip?.tuck ?? 0);
      if (departure) {
        flightPose(park, b, departure, rise, time, this.flip?.yaw ?? 0,
          (pop * Math.cos(angle) + tuck) * forward, (this.flip?.roll ?? 0) * forward, this.flight.rimWeight);
        this.bank = b.roll;
        return;
      }
      const orientation = Math.cos(b.heading - heading);
      const ground = surfacePose(park, b, b.heading, support);
      const descent = b.vy < 0 ? 1 - smootherstep(b.y - b.ground, 0, axle * 2) : 0;
      const exit = angle * orientation + pop * Math.cos(angle);
      pitch = lerp(exit + tuck, ground.pitch, descent);
      roll = ground.roll * descent;
    } else {
      const manual = b.mode === "manual" ? this.manualEnd * ride.manualAngle : 0;
      const correction = b.mode === "manual" ? SKATE.balance.manualTilt
        : this.rail ? SKATE.balance.grindTilt : 0;
      const load = (this.input.nose ? -1 : 1) * b.charge * ride.chargeAngle;
      const tilt = manual + load + (this.rail?.tilt ?? 0) + correction * this.balance.position;
      supportPose(park, b, b.yaw, tilt * forward, 0, this.rail?.line, support, b.mode === "ride" ? b.rim : undefined);
      b.pitch = support.pitch;
      b.yaw = support.yaw;
      this.bank = b.roll = support.roll;
      return;
    }
    b.pitch = damp(b.pitch, pitch * forward, 33, dt);
    this.bank = damp(this.bank, roll * forward, 29, dt);
    b.roll = this.bank;
    if (this.flip) {
      b.yaw += this.flip.yaw;
      b.roll += this.flip.roll * forward;
    }
    const offset = Math.sin(b.pitch) * BOARD_SHAPE.clearance;
    support.x = b.x - Math.cos(b.yaw) * offset;
    support.z = b.z + Math.sin(b.yaw) * offset;
    support.y = b.y + Math.cos(b.pitch) * BOARD_SHAPE.clearance;
    support.yaw = b.yaw;
    support.pitch = b.pitch;
    support.roll = b.roll;
  }

  private leaveDesk() {
    const b = this.board;
    this.flight = this.pending = this.flip = this.transfer = this.jump = this.rail = null;
    b.mode = "fall";
    b.steer = 0;
    const distance = SKATE.fall.depth + b.y;
    const time = (Math.sqrt(b.vy ** 2 + 2 * ride.gravity * distance) + b.vy) / ride.gravity;
    b.fallEnd = Math.min(SKATE.fall.end, time);
    b.wallRide = b.sliding = b.braking = b.nitro = false;
    b.charge = b.boost = b.crouch = b.pumpTime = 0;
    this.emit({ type: "bail", offDesk: true });
  }

  private fall() {
    const b = this.board;
    b.fallTime += dt;
    if (b.fallTime >= b.fallEnd + SKATE.fall.duration - SKATE.fall.end) return this.retry(b.fallEnd);
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.y += b.vy * dt - .5 * ride.gravity * dt ** 2;
    b.vy -= ride.gravity * dt;
    b.speed = Math.hypot(b.vx, b.vy, b.vz);
    const forward = b.vx * Math.cos(b.yaw) - b.vz * Math.sin(b.yaw);
    b.pitch -= Math.sign(forward) * SKATE.fall.pitch * dt;
    b.roll += SKATE.fall.roll * dt;
  }

  private bail() {
    const b = this.board;
    this.trucks.reset();
    this.flight = this.pending = this.flip = this.transfer = this.jump = this.rail = null;
    this.switchRequest = null;
    this.bailTime = this.bank = this.slideAngle = 0;
    this.manualLock = true;
    this.input.balance.reset(b.mode === "manual");
    this.landing = null;
    b.mode = "bail";
    b.nitro = false;
    b.steer = 0;
    b.y = b.ground;
    b.vx = b.vy = b.vz = b.speed = b.boost = b.crouch = b.pumpTime = 0;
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
      b.ground = this.park.groundHeight(b.x, b.z, b.y + SKATE_COLLISION.step);
      if (b.y > b.ground + SKATE_COLLISION.step) this.launch("drop", 0);
      this.contacts.begin(b);
      this.pose();
      this.contacts.resolve(this.park, b);
    }
  }
}
