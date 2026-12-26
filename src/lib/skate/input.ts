import { SKATE } from "@/config/skate";

const keys = {
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down",
  Space: "jump", KeyJ: "flip", KeyK: "shove",
  KeyU: "heel", KeyI: "varial", KeyO: "360",
  KeyL: "grind", KeyM: "manual", KeyR: "reset",
} as const;

export type SkateAction = (typeof keys)[keyof typeof keys];
export type SkateFlick = "ollie" | "kickflip" | "heelflip" | "shove" | "360" | "varial";

const flicks: Partial<Record<SkateAction, SkateFlick>> = {
  flip: "kickflip", heel: "heelflip", shove: "shove", "360": "360", varial: "varial",
};

const opposite: Partial<Record<SkateAction, SkateAction>> = {
  left: "right", right: "left", up: "down", down: "up",
};

export class SkateInput {
  private time = 0;
  private readonly until = new Map<SkateAction, number>();
  private stickX = 0;
  private stickZ = 0;
  private readonly queue: SkateFlick[] = [];
  private readonly touch = new Set<SkateAction>();
  private readonly keyboard = new Map<string, SkateAction>();
  private readonly active = new Set<SkateAction>();
  private readonly down = new Set<SkateAction>();
  private readonly up = new Set<SkateAction>();

  get x() { return Number(this.wants("right")) - Number(this.wants("left")) || this.stickX; }
  get z() { return Number(this.wants("down")) - Number(this.wants("up")) || this.stickZ; }

  stick(x: number, z: number) {
    const length = Math.max(1, Math.hypot(x, z));
    this.stickX = x / length;
    this.stickZ = z / length;
  }

  flick(trick: SkateFlick) {
    this.set("jump", false);
    if (this.queue.length < 2) this.queue.push(trick);
  }

  set(action: SkateAction, pressed: boolean) {
    if (pressed) this.touch.add(action);
    else this.touch.delete(action);
    this.sync(action);
  }

  private sync(action: SkateAction) {
    const held = this.touch.has(action) || [...this.keyboard.values()].includes(action);
    if (held === this.active.has(action)) return;
    if (held) {
      this.active.add(action);
      this.down.add(action);
      const trick = flicks[action];
      if (trick && this.queue.length < 2) this.queue.push(trick);
      const reverse = opposite[action];
      if (reverse) {
        this.until.delete(reverse);
        const push = SKATE.ride.pushWindow;
        const start = Math.max(this.time, this.until.get(action) ?? 0);
        this.until.set(action, Math.min(this.time + 2 * push, start + push));
      } else if (action === "grind" || action === "manual") {
        this.until.set(action, this.time + SKATE.ride.holdWindow);
      }
    } else {
      this.active.delete(action);
      this.up.add(action);
    }
  }

  held(action: SkateAction) { return this.active.has(action); }
  wants(action: SkateAction) { return this.held(action) || (this.until.get(action) ?? 0) > this.time; }
  pressed(action: SkateAction) { return this.down.has(action); }
  get trick() { return this.queue[0] ?? (this.up.has("jump") ? "ollie" : null); }

  finishTick() {
    this.time += SKATE.ride.tick;
    this.down.clear();
    this.up.clear();
    if (this.queue.length) this.queue.shift();
  }

  clear() {
    this.keyboard.clear();
    this.touch.clear();
    this.active.clear();
    this.until.clear();
    this.queue.length = 0;
    this.stick(0, 0);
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
