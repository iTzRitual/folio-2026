import { SKATE } from "@/config/skate";
import { SKATE_GRIND } from "@/config/skateGrind";
import { BalanceInput } from "./balance";
import { isShift, nextFlick, rideKeys, rideShortcut, type SkateFlick } from "./keyboard";
import { SkateTrace } from "./trace";

export type SkateAction = (typeof rideKeys)[keyof typeof rideKeys] | "brake" | "jump" | "nose" | "swap";
export type { SkateFlick };
type Flick = { trick: SkateFlick; nose: boolean };

const opposite: Partial<Record<SkateAction, SkateAction>> = {
  left: "right", right: "left", up: "down", down: "up",
};
const push = Math.round(SKATE.ride.pushWindow / SKATE.ride.tick);
const steer = Math.round(SKATE.ride.steerWindow / SKATE.ride.tick);
const hold = Math.round(SKATE.ride.holdWindow / SKATE.ride.tick);
const driveActions = new Set<SkateAction>(["left", "right", "up", "down", "crouch"]);
const { push: timing, tick: dt } = SKATE.ride;

export class SkateInput {
  readonly trace = new SkateTrace();
  readonly balance = new BalanceInput();
  private heldEnd = 1;
  private steer = 0;
  private stickSide = 0;
  private turn = 0;
  private drive = 0;
  private forward = false;
  private blockedDrive = 0;
  private pressedAt = 0;
  private releasedAt = -Infinity;
  private nextPush = 0;
  private impulse = 0;
  private weight = 0;
  private letGo = false;
  private tick = 0;
  private chargeEpoch = 0;
  private readonly until = new Map<SkateAction, number>();
  private readonly spinUntil = new Map<SkateAction, number>();
  private readonly spinKeys = new Set<SkateAction>();
  private readonly queue: Flick[] = [];
  private readonly buttons = new Set<SkateAction>();
  private readonly keyboard = new Map<string, SkateAction>();
  private readonly active = new Set<SkateAction>();
  private readonly taps = new Set<SkateAction>();
  private release?: Flick;
  private keyboardPop?: Flick & { code: string };
  private swapKey?: string;
  private shift = false;

  constructor(readonly onLip: () => boolean = () => false, readonly balancing: () => boolean = () => false) {}

  get x() { return Number(this.wants("right")) - Number(this.wants("left")) || this.steer; }
  get turnTap() { return this.turn; }
  get spinX() {
    const right = this.spinKeys.has("right") || (this.spinUntil.get("right") ?? 0) > this.tick;
    const left = this.spinKeys.has("left") || (this.spinUntil.get("left") ?? 0) > this.tick;
    return Number(right) - Number(left) || this.steer;
  }
  private get heldDrive() { return Number(this.held("down")) - Number(this.held("up")) || this.drive; }
  get z() { return this.blockedDrive ? 0 : Number(this.wants("down")) - Number(this.wants("up")) || this.drive; }

  get push() { return this.impulse; }
  get trick() { return this.queue[0]?.trick ?? null; }
  get charging() { return this.held("jump") || this.held("nose"); }
  get chargeId() { return this.chargeEpoch; }
  get nose() { return this.queue[0]?.nose ?? this.held("nose"); }
  get railWeight() { return this.charging ? this.weight : 0; }
  get brake() { return this.wants("brake") || (this.held("up") && this.held("down")); }
  get manualTap() { return this.balance.manual(this.tick); }
  get manualEnd() { return this.wants("manual") ? this.heldEnd : this.manualTap; }
  get correction() { return this.balance.correction(this.heldDrive, this.tick); }
  get lipReleased() { return this.letGo; }

  holdManual(nose = this.shift) {
    this.swapKey = undefined;
    this.buttons.add("manual");
    this.sync("manual", nose);
  }

  private clearDrive() {
    this.until.delete("up");
    this.until.delete("down");
    this.impulse = 0;
    this.pressedAt = this.releasedAt = -Infinity;
  }

  beginBalance() {
    this.balance.reset(true);
    this.clearDrive();
    if (Math.abs(this.steer) >= SKATE_GRIND.turnRelease) this.stickSide = Math.sign(this.steer);
  }

  waitForRelease() {
    this.clearDrive();
    this.blockedDrive = Math.sign(this.heldDrive);
  }

  aimRail(x: number, y: number, threshold: number) {
    this.weight = Math.abs(y) >= threshold && Math.abs(x) <= Math.abs(y) * SKATE_GRIND.weightCone ? -Math.sign(y) : 0;
  }

  stick(x: number, z: number) {
    this.steerStick(x);
    this.drive = Math.min(1, Math.max(-1, z));
    this.pedal(true);
  }

  padStick(x: number, y: number) {
    this.steerStick(x);
    this.balance.stick(x, y, this.tick, this.balancing(), this.brake || this.onLip());
  }

  private steerStick(x: number) {
    this.steer = Math.min(1, Math.max(-1, x));
    if (Math.abs(this.steer) < SKATE_GRIND.turnRelease) this.stickSide = 0;
    else if (Math.abs(this.steer) >= SKATE_GRIND.turnDeadZone && Math.sign(this.steer) !== this.stickSide) {
      this.stickSide = Math.sign(this.steer);
      this.turn = this.steer;
    }
  }

  private pedal(touch = false) {
    if (this.heldDrive * this.blockedDrive > 0) return;
    this.blockedDrive = 0;
    const active = this.held("up") || -this.drive >= (this.forward ? timing.release : timing.engage);
    const balancing = this.balancing();
    if (this.brake || this.onLip()) this.balance.reset(true);
    else if (touch || balancing) this.balance.sample(this.heldDrive, this.tick, balancing);
    if (balancing || this.manualTap) {
      this.forward = active;
      return this.clearDrive();
    }
    if (this.held("down") || this.held("brake") || this.drive > timing.release) {
      this.forward = active;
      this.impulse = 0;
      this.pressedAt = this.releasedAt = -Infinity;
      this.until.delete("up");
      return;
    }
    if (active === this.forward) return;
    this.forward = active;
    if (active) {
      this.pressedAt = this.tick;
      if (this.tick < this.nextPush || (this.tick - this.releasedAt) * dt > timing.rhythm) return;
      this.impulse = timing.stride;
      this.nextPush = this.tick + Math.round(timing.recovery / dt);
    } else if (this.pressedAt !== -Infinity) {
      this.releasedAt = this.tick;
      const duration = (this.tick - this.pressedAt) * dt;
      if (this.pressedAt < this.nextPush || duration >= timing.long) return;
      this.impulse = timing.tap * Math.min(1, (timing.long - duration) / (timing.long - timing.short));
    }
  }

  private enqueue(trick: SkateFlick, nose: boolean) {
    if (this.queue.length >= 3) return;
    const entry = { trick, nose };
    this.queue.push(entry);
    return entry;
  }

  flick(trick: SkateFlick, nose = this.held("nose") || !!this.release?.nose) {
    this.cancelJump();
    this.enqueue(trick, nose);
  }

  cancelJump() {
    this.keyboardPop = undefined;
    this.weight = 0;
    if (this.trace.phase === "drawing") this.trace.clear();
    for (const action of ["jump", "nose"] as const) {
      this.buttons.delete(action);
      this.active.delete(action);
      this.taps.delete(action);
    }
    if (this.release && this.queue.at(-1) === this.release) this.queue.pop();
    this.release = undefined;
  }

  set(action: SkateAction, pressed: boolean) {
    if (pressed) this.buttons.add(action);
    else this.buttons.delete(action);
    this.sync(action);
  }

  cancelHold(action: "manual" | "lip") {
    this.set(action, false);
    if (action === "lip") this.letGo = false;
    this.until.delete(action);
    if (!this.held(action)) this.taps.delete(action);
  }

  private bufferDirection(action: SkateAction, active: Set<SkateAction>, until: Map<SkateAction, number>) {
    const reverse = opposite[action];
    if (!reverse || ((action === "up" || action === "down") && this.balancing())) return;
    until.delete(reverse);
    if (active.has(reverse)) {
      until.delete(action);
      return;
    }
    const duration = action === "left" || action === "right" ? steer : push;
    const start = Math.max(this.tick, until.get(action) ?? 0);
    until.set(action, Math.min(this.tick + 2 * duration, start + duration));
  }

  private sync(action: SkateAction, nose = false) {
    if (action === "left" || action === "right") {
      const spin = this.buttons.has(action) || this.keyboard.has(action === "left" ? "KeyA" : "KeyD");
      if (!spin) this.spinKeys.delete(action);
      else if (!this.spinKeys.has(action)) {
        this.spinKeys.add(action);
        this.bufferDirection(action, this.spinKeys, this.spinUntil);
      }
    }
    const held = this.buttons.has(action) || [...this.keyboard.values()].includes(action);
    if (held === this.active.has(action)) return;
    if (action === "lip") this.letGo = !held;
    if (!held) {
      this.active.delete(action);
      if (action === "up" || action === "down" || action === "brake") this.pedal();
      if ((action === "jump" || action === "nose") && !this.charging)
        this.release = this.enqueue("ollie", action === "nose");
      return;
    }
    if ((action === "jump" || action === "nose") && !this.charging) {
      this.chargeEpoch++;
      this.weight = 0;
    }
    this.active.add(action);
    if (action === "left" || action === "right") this.turn = action === "left" ? -1 : 1;
    if (action === "up" || action === "down" || action === "brake") this.pedal();
    this.taps.add(action);
    if (action === "jump" || action === "nose") this.release = undefined;
    this.bufferDirection(action, this.active, this.until);
    if (action === "manual") this.heldEnd = nose ? -1 : 1;
    if (action === "lip" || action === "brake") this.until.set(action, this.tick + hold);
  }

  held(action: SkateAction) { return this.active.has(action); }
  wants(action: SkateAction) { return this.held(action) || (this.until.get(action) ?? 0) > this.tick; }
  pressed(action: SkateAction) { return this.taps.has(action); }

  finishTick() {
    this.tick++;
    this.letGo = false;
    this.impulse = 0;
    this.trace.advance(SKATE.ride.tick);
    this.turn = 0;
    this.taps.clear();
    this.release = undefined;
    if (this.queue.length) this.queue.shift();
  }

  clear(keepDrive = false, keepReplay = false) {
    this.keyboardPop = this.swapKey = undefined;
    this.shift = false;
    this.blockedDrive = 0;
    this.letGo = false;
    if (!keepReplay || this.trace.phase !== "released") this.trace.clear();
    if (keepDrive) {
      for (const [code, action] of this.keyboard) if (!driveActions.has(action)) this.keyboard.delete(code);
      for (const action of this.buttons) if (!driveActions.has(action)) this.buttons.delete(action);
      for (const action of this.active) if (!driveActions.has(action)) this.active.delete(action);
    } else {
      this.keyboard.clear();
      this.spinKeys.clear();
      this.buttons.clear();
      this.active.clear();
      this.stick(0, 0);
    }
    this.balance.reset(keepDrive);
    this.until.clear();
    this.spinUntil.clear();
    this.queue.length = 0;
    this.turn = 0;
    this.taps.clear();
    this.impulse = this.nextPush = 0;
    this.pressedAt = this.releasedAt = -Infinity;
    this.forward = this.held("up") || -this.drive >= timing.engage;
    this.release = undefined;
  }

  bind() {
    const key = (event: KeyboardEvent) => {
      const { code, repeat } = event;
      const down = event.type === "keydown";
      const button = typeof Element !== "undefined" && event.target instanceof Element && event.target.closest("button");
      const allowed = !button && rideShortcut(event, this.held("manual"));
      if (down && !repeat) this.swapKey = undefined;
      if (isShift(code)) {
        this.shift = down ? allowed : !!event.shiftKey;
        if (down && !repeat && allowed && !this.held("manual")) this.swapKey = code;
        if (!down && this.swapKey === code) {
          this.swapKey = undefined;
          if (allowed && !this.shift) this.taps.add("swap");
        }
        return;
      }
      const pop = code === "KeyK" || code === "KeyI";
      const flick = /^Key[UJLO]$/.test(code);
      if (down) {
        if (!allowed || !(pop || flick || Object.hasOwn(rideKeys, code))) return;
      } else if (!this.keyboard.has(code) && this.keyboardPop?.code !== code) return;
      if (allowed) {
        event.preventDefault();
        event.stopPropagation();
      }
      if (down && (repeat || this.keyboard.has(code))) return;
      if (pop) {
        if (down) {
          if (this.charging) return;
          const nose = code === "KeyI";
          this.keyboardPop = { code, nose, trick: "ollie" };
          this.set(nose ? "nose" : "jump", true);
          this.weight = nose ? 1 : -1;
        } else if (this.keyboardPop) {
          if (!allowed) return this.cancelJump();
          this.flick(this.keyboardPop.trick, this.keyboardPop.nose);
        }
      } else if (flick) {
        const trick = nextFlick(this.keyboardPop?.trick ?? "ollie", code);
        if (!trick) return;
        if (this.keyboardPop) this.keyboardPop.trick = trick;
        else if (!this.charging) this.flick(trick);
      } else {
        const action = rideKeys[code as keyof typeof rideKeys];
        if (down) this.keyboard.set(code, action);
        else this.keyboard.delete(code);
        this.sync(action, event.shiftKey ?? this.shift);
      }
    };
    const pointer = (event: PointerEvent) => {
      this.swapKey = undefined;
      this.shift = event.shiftKey;
    };
    const clear = () => this.clear();
    const options = { capture: true };
    window.addEventListener("keydown", key, options);
    window.addEventListener("keyup", key, options);
    window.addEventListener("pointerdown", pointer, options);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    return (mode?: "pause") => {
      window.removeEventListener("keydown", key, options);
      window.removeEventListener("keyup", key, options);
      window.removeEventListener("pointerdown", pointer, options);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
      this.clear(false, mode === "pause");
    };
  }
}
