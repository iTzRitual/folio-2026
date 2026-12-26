import { SKATE } from "@/config/skate";

const keys = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  ShiftLeft: "boost", ShiftRight: "boost", KeyN: "jump", KeyV: "nose", Space: "swap",
  KeyJ: "flip", KeyK: "shove", KeyU: "heel", KeyI: "varial", KeyO: "360",
  KeyH: "frontShove", KeyY: "front360",
  KeyL: "grind", KeyM: "manual", KeyR: "reset",
} as const;

export type SkateAction = (typeof keys)[keyof typeof keys] | "brake";
export type SkateFlick = "ollie" | "kickflip" | "heelflip" | "shove" | "360" | "varial" | "frontShove" | "front360";
type Flick = { trick: SkateFlick; nose: boolean };

const shortcuts: Partial<Record<SkateAction, SkateFlick>> = {
  flip: "kickflip", heel: "heelflip", shove: "shove", "360": "360", varial: "varial",
  frontShove: "frontShove", front360: "front360",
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
  private readonly queue: Flick[] = [];
  private readonly buttons = new Set<SkateAction>();
  private readonly keyboard = new Map<string, SkateAction | null>();
  private readonly active = new Set<SkateAction>();
  private readonly taps = new Set<SkateAction>();
  private release?: Flick;

  get x() { return Number(this.wants("right")) - Number(this.wants("left")) || this.steer; }
  get z() { return Number(this.wants("down")) - Number(this.wants("up")) || this.drive; }
  get trick() { return this.queue[0]?.trick ?? null; }
  get noseKey() { return this.keyboard.has("KeyV"); }
  get charging() { return this.held("jump") || this.held("nose"); }
  get nose() { return this.queue[0]?.nose ?? (this.held("nose") || (this.charging && this.noseKey)); }

  stick(x: number, z: number) {
    this.steer = Math.min(1, Math.max(-1, x));
    this.drive = Math.min(1, Math.max(-1, z));
  }

  private enqueue(trick: SkateFlick, nose: boolean) {
    if (this.queue.length >= 3) return;
    const entry = { trick, nose };
    this.queue.push(entry);
    return entry;
  }

  flick(trick: SkateFlick, nose = this.held("nose") || this.noseKey || !!this.release?.nose) {
    this.cancelJump();
    this.enqueue(trick, nose);
  }

  cancelJump(keepKeyboard = false) {
    if (!keepKeyboard) {
      for (const [code, action] of this.keyboard) {
        if (action === "jump" || action === "nose") this.keyboard.set(code, null);
      }
    }
    for (const action of ["jump", "nose"] as const) {
      this.buttons.delete(action);
      if (keepKeyboard && [...this.keyboard.values()].includes(action)) continue;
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

  private sync(action: SkateAction) {
    const held = this.buttons.has(action) || [...this.keyboard.values()].includes(action);
    if (held === this.active.has(action)) return;
    if (!held) {
      this.active.delete(action);
      if ((action === "jump" || action === "nose") && !this.charging)
        this.release = this.enqueue("ollie", action === "nose" || this.noseKey);
      return;
    }
    this.active.add(action);
    this.taps.add(action);
    if (action === "jump" || action === "nose") this.release = undefined;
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
    this.release = undefined;
    if (this.queue.length) this.queue.shift();
  }

  clear(keepDrive = false) {
    if (keepDrive) {
      for (const [code, action] of this.keyboard) if (!action || !driveActions.has(action)) this.keyboard.delete(code);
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
      if (down && (event.repeat || this.keyboard.has(event.code))) return;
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
