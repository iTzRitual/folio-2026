import { SKATE } from "@/config/skate";

const keys = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  ShiftLeft: "boost", ShiftRight: "boost", KeyN: "jump", Space: "swap",
  KeyJ: "flip", KeyK: "shove", KeyU: "heel", KeyI: "varial", KeyO: "360",
  KeyL: "grind", KeyM: "manual", KeyR: "reset",
} as const;

export type SkateAction = (typeof keys)[keyof typeof keys] | "brake";
export type SkateFlick = "ollie" | "kickflip" | "heelflip" | "shove" | "360" | "varial";

const shortcuts: Partial<Record<SkateAction, SkateFlick>> = {
  flip: "kickflip", heel: "heelflip", shove: "shove", "360": "360", varial: "varial",
};
const opposite: Partial<Record<SkateAction, SkateAction>> = {
  left: "right", right: "left", up: "down", down: "up",
};
const push = Math.round(SKATE.ride.pushWindow / SKATE.ride.tick);
const steer = Math.round(SKATE.ride.steerWindow / SKATE.ride.tick);
const hold = Math.round(SKATE.ride.holdWindow / SKATE.ride.tick);
const driveActions = new Set<SkateAction>(["left", "right", "up", "down", "boost"]);

export class SkateInput {
  private steer = 0;
  private drive = 0;
  private tick = 0;
  private readonly until = new Map<SkateAction, number>();
  private readonly queue: SkateFlick[] = [];
  private readonly buttons = new Set<SkateAction>();
  private readonly keyboard = new Map<string, SkateAction>();
  private readonly active = new Set<SkateAction>();
  private readonly taps = new Set<SkateAction>();
  private release = false;

  get x() { return Number(this.wants("right")) - Number(this.wants("left")) || this.steer; }
  get z() { return Number(this.wants("down")) - Number(this.wants("up")) || this.drive; }
  get trick() { return this.queue[0] ?? (this.release ? "ollie" : null); }

  stick(x: number, z: number) {
    this.steer = Math.min(1, Math.max(-1, x));
    this.drive = Math.min(1, Math.max(-1, z));
  }

  flick(trick: SkateFlick) {
    this.cancelJump();
    if (this.queue.length < 2) this.queue.push(trick);
  }

  cancelJump() {
    for (const [code, action] of this.keyboard) if (action === "jump") this.keyboard.delete(code);
    this.set("jump", false);
    this.release = false;
  }

  set(action: SkateAction, pressed: boolean) {
    if (pressed) this.buttons.add(action);
    else this.buttons.delete(action);
    this.sync(action);
  }

  private sync(action: SkateAction) {
    const held = this.buttons.has(action) || [...this.keyboard.values()].includes(action);
    if (held === this.active.has(action)) return;
    if (!held) {
      this.active.delete(action);
      if (action === "jump") this.release = true;
      return;
    }
    this.active.add(action);
    this.taps.add(action);
    const trick = shortcuts[action];
    if (trick) this.flick(trick);
    const reverse = opposite[action];
    if (reverse) {
      this.until.delete(reverse);
      if (this.active.has(reverse)) {
        this.until.delete(action);
        return;
      }
      const duration = action === "left" || action === "right" ? steer : push;
      const start = Math.max(this.tick, this.until.get(action) ?? 0);
      this.until.set(action, Math.min(this.tick + 2 * duration, start + duration));
    }
    if (action === "grind" || action === "manual" || action === "boost" || action === "brake") {
      this.until.set(action, this.tick + hold);
    }
  }

  held(action: SkateAction) { return this.active.has(action); }
  wants(action: SkateAction) { return this.held(action) || (this.until.get(action) ?? 0) > this.tick; }
  pressed(action: SkateAction) { return this.taps.has(action); }

  finishTick() {
    this.tick++;
    this.taps.clear();
    this.release = false;
    if (this.queue.length) this.queue.shift();
  }

  clear(keepDrive = false) {
    if (keepDrive) {
      for (const [code, action] of this.keyboard) if (!driveActions.has(action)) this.keyboard.delete(code);
      for (const action of this.buttons) if (!driveActions.has(action)) this.buttons.delete(action);
      for (const action of this.active) if (!driveActions.has(action)) this.active.delete(action);
    } else {
      this.keyboard.clear();
      this.buttons.clear();
      this.active.clear();
      this.stick(0, 0);
    }
    this.until.clear();
    this.queue.length = 0;
    this.finishTick();
  }

  bind() {
    const key = (event: KeyboardEvent) => {
      if (!Object.hasOwn(keys, event.code)) return;
      const action = keys[event.code as keyof typeof keys];
      const down = event.type === "keydown";
      if (down && (event.ctrlKey || event.metaKey || event.altKey || event.isComposing)) return;
      if (!down && !this.keyboard.has(event.code)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      if (down) this.keyboard.set(event.code, action);
      else this.keyboard.delete(event.code);
      this.sync(action);
    };
    const clear = () => this.clear();
    const options = { capture: true };
    window.addEventListener("keydown", key, options);
    window.addEventListener("keyup", key, options);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    return () => {
      window.removeEventListener("keydown", key, options);
      window.removeEventListener("keyup", key, options);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
      clear();
    };
  }
}
