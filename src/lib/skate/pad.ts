import type { SkateFlick, SkateInput } from "./input";
import { StrokeMotion, type StrokePoint } from "./trace";
import { moveLabel, Scoops } from "./gesture";
import { SKATE_GESTURE } from "@/config/skateGesture";
import { SKATE } from "@/config/skate";

type PadState = Pick<Gamepad, "connected" | "mapping" | "axes" | "buttons"> & Partial<Pick<Gamepad, "vibrationActuator">>;

const keys = {
  resume: 1 << 0, leave: 1 << 1, pin: 1 << 2, swap: 1 << 3, grind: 1 << 7,
  brake: 1 << 4, crouch: 1 << 5, manual: 1 << 6, marker: 1 << 10, camera: 1 << 11, reset: 1 << 8, menu: 1 << 9,
  up: 1 << 12, down: 1 << 13, left: 1 << 14, right: 1 << 15,
};
const held = ["swap", "grind", "manual", "crouch", "brake", "reset"] as const;
const { deadZone, pull, release, diagonal, scoop, windowMs } = SKATE.pad;
const { shoulder, lift, diagonalHold, drift, centerHold, retreat, reach: minReach, rim } = SKATE_GESTURE.pad;

export class PadSample {
  at = 0;
  mask = 0;
  leftX = 0;
  leftY = 0;
  rx = 0;
  ry = 0;

  read(pad: PadState, at: number) {
    this.at = at;
    this.mask = 0;
    for (let i = 0; i < 16; i++) if (pad.buttons[i]?.pressed) this.mask |= 1 << i;
    this.leftX = pad.axes[0] || 0;
    this.leftY = pad.axes[1] || 0;
    this.rx = pad.axes[2] || 0;
    this.ry = pad.axes[3] || 0;
  }
}

export class SkatePad {
  scroll?: (direction: number, now: number) => void;
  choose?: (x: number, y: number) => void;
  pin?: () => void;
  private buttons = 0;
  private motor?: GamepadHapticActuator;
  private analog = false;
  private preload = 0;
  private centering = false;
  private traceId = 0;
  private readonly motion = new StrokeMotion("pad");
  private scoops = new Scoops();
  private pullX = 0;
  private lastMotion = 0;
  private neutral?: StrokePoint & { since: number };
  private edge?: StrokePoint;
  private pending?: { move: SkateFlick; at: number; reach: number; angle: number; tip?: StrokePoint };
  private index = -1;
  private waitForNeutral = false;
  private readonly immediate = new PadSample();

  constructor(private input: SkateInput, private change: (connected: boolean) => void,
    private pause: () => void, private leave: () => void, private active?: () => void, private camera?: () => void,
    private marker?: () => void, private page?: (delta: number) => void, private ownsInput = () => true) {}

  pulse(duration: number, strength: number) {
    if (!this.motor?.playEffect) return;
    try {
      void this.motor.playEffect("dual-rumble", {
        duration, strongMagnitude: strength, weakMagnitude: strength * .7,
      }).catch(() => {});
    } catch {}
  }

  reset() {
    this.input.cancelJump();
    this.input.stick(0, 0);
    for (const action of held) {
      if (action === "grind" || action === "manual") this.input.cancelHold(action);
      else this.input.set(action, false);
    }
    this.centering = this.analog = false;
    this.cancelFlick();
    this.buttons = 0;
    this.waitForNeutral = true;
  }

  get deviceIndex() { return this.index; }

  poll(pads: ArrayLike<PadState | null>, now: number, paused: boolean, destination?: PadSample) {
    let pad = pads[this.index];
    if (!pad?.connected) {
      if (this.index !== -1) {
        const active = this.ownsInput();
        if (active) this.reset();
        this.motor = undefined;
        this.index = -1;
        this.change(false);
        if (active && !paused) this.pause();
        return;
      }
      for (let i = 0; i < pads.length; i++) {
        const candidate = pads[i];
        if (candidate?.connected && candidate.mapping === "standard") {
          pad = candidate;
          this.index = i;
          this.change(true);
          break;
        }
      }
    }
    if (!pad?.connected) return;
    this.motor = pad.vibrationActuator;
    const sample = destination ?? this.immediate;
    sample.read(pad, now);
    if (!destination) this.apply(sample, paused);
    return true;
  }

  apply({ at: now, mask, leftX, leftY, rx, ry }: PadSample, paused: boolean) {
    const reach = Math.hypot(rx, ry);
    const centered = reach < release;
    if (this.waitForNeutral) {
      if (!mask) {
        this.waitForNeutral = false;
        this.centering = !centered;
      }
      return;
    }
    const pressed = mask & ~this.buttons;
    if (pressed || reach >= release || Math.abs(leftX) > deadZone || Math.abs(leftY) > deadZone)
      this.active?.();
    if ((pressed & keys.menu) || (paused && (pressed & (keys.resume | keys.leave)))) {
      this.reset();
      if (paused && (pressed & keys.leave)) this.leave();
      else this.pause();
      return;
    }
    if (paused) {
      const direction = !this.choose && mask & (keys.up | keys.down)
        ? Number(!!(mask & keys.down)) - Number(!!(mask & keys.up)) : leftY;
      if (Math.abs(direction) > deadZone) this.scroll?.(direction, now);
      const x = Number(!!(pressed & keys.right)) - Number(!!(pressed & keys.left));
      const y = Number(!!(pressed & keys.down)) - Number(!!(pressed & keys.up));
      if (pressed & keys.brake) this.page?.(-1);
      else if (pressed & keys.crouch) this.page?.(1);
      else if (this.choose && (x || y)) this.choose(x, y);
      else if (x) this.page?.(x);
      else if (pressed & keys.pin) this.pin?.();
      this.buttons = mask;
      return;
    }
    if (pressed & keys.camera) this.camera?.();
    if (pressed & keys.marker) this.marker?.();
    const x = (mask & (keys.left | keys.right)) ? Number(!!(mask & keys.right)) - Number(!!(mask & keys.left)) : leftX;
    const z = (mask & (keys.up | keys.down)) ? Number(!!(mask & keys.down)) - Number(!!(mask & keys.up)) : leftY;
    const length = Math.hypot(x, z);
    const gain = length <= deadZone ? 0 : Math.min(1, (length - deadZone) / (1 - deadZone)) / length;
    const center = deadZone * .75 * Math.min(1, Math.max(0, (Math.abs(z) - deadZone) / .3));
    const steer = Math.sign(x) * Math.max(0, Math.abs(x) - center) / (1 - center);
    if (gain || this.analog) this.input.stick(steer * gain, z * gain);
    this.analog = gain > 0;
    for (const action of held) {
      const bits = keys[action];
      if (!!(mask & bits) !== !!(this.buttons & bits)) this.input.set(action, !!(mask & bits));
    }
    this.buttons = mask;
    if (mask & keys.reset) {
      this.cancelFlick();
      this.centering = !centered;
      return;
    }
    if (this.centering) {
      this.centering = !centered;
      return;
    }
    const { trace } = this.input;
    if (this.traceId && !trace.drawing(this.traceId)) {
      this.cancelFlick();
      this.centering = !centered;
      return;
    }
    const energy = this.motion.sample(rx, ry, now);
    if (!this.traceId) {
      if (centered || this.input.charging) return;
      this.traceId = trace.begin("pad");
    }
    trace.point(this.traceId, rx, ry, energy);
    const trick = this.readFlick(rx, ry, now, reach);
    if (!trick) return;
    const nose = this.preload < 0;
    const tip = trick === "shove" || trick === "frontShove" ? this.edge
      : this.pending?.move === trick ? this.pending.tip : undefined;
    trace.end(this.traceId, moveLabel(trick, nose), tip);
    this.input.flick(trick, nose);
    this.cancelFlick();
    this.centering = !centered;
  }

  private readFlick(rx: number, ry: number, now: number, reach: number): SkateFlick | undefined {
    const { trace } = this.input;
    const centered = reach < release;
    if (!this.preload && Math.abs(ry) >= pull) {
      this.preload = Math.sign(ry);
      this.pullX = rx;
      this.scoops = new Scoops();
      this.input.set(this.preload < 0 ? "nose" : "jump", true);
      trace.label = this.preload < 0 ? "Nollie" : "Ollie";
    }
    if (!this.preload) {
      if (centered) this.cancelFlick();
      return;
    }
    this.input.aimRail(rx, ry, pull);
    const y = ry * this.preload;
    if (this.pending && (reach < this.pending.reach - retreat || centered)) return this.pending.move;
    if (centered) {
      const settling = !!this.neutral;
      this.neutral ??= { x: rx, y: ry, since: now };
      if (Math.hypot(rx - this.neutral.x, ry - this.neutral.y) > drift) {
        this.lastMotion = now;
        this.neutral.x = rx;
        this.neutral.y = ry;
      }
      const elapsed = now - this.lastMotion;
      const expired = elapsed >= windowMs || now - this.neutral.since >= windowMs;
      if (this.scoops.active && (expired || (settling && elapsed >= centerHold))) return this.scoops.shove;
      if (expired) this.cancelFlick();
      return;
    }
    this.lastMotion = now;
    this.neutral = undefined;
    if (Math.abs(rx) < diagonal) this.pullX = 0;
    if (y >= -shoulder && y < pull && (Math.abs(rx - this.pullX) > diagonal || Math.abs(rx) < diagonal)) {
      this.scoops.sample(rx, scoop);
      if (this.scoops.active) {
        if (Math.abs(rx) >= scoop && (!this.edge || this.edge.x * rx < 0 || Math.abs(rx) >= Math.abs(this.edge.x)))
          this.edge = trace.points.at(-1);
        trace.label = moveLabel(this.scoops.shove, this.preload < 0);
      }
    }
    if (y >= pull && Math.abs(rx) < diagonal) {
      this.scoops.sample(rx, scoop);
      this.edge = undefined;
    }
    if (y > -lift || reach < (this.scoops.active ? minReach : pull)) return;
    const direction = Math.abs(rx) >= diagonal ? Math.sign(rx) : 0;
    const move = this.scoops.finish(direction);
    if (!this.scoops.active || (!direction && reach >= rim)) return move;
    const angle = Math.atan2(rx, -y);
    if (move !== this.pending?.move || Math.abs(angle - this.pending.angle) > drift) {
      this.pending = { move, at: now, reach, angle, tip: trace.points.at(-1) };
    } else if (reach > this.pending.reach) {
      this.pending.reach = reach;
      this.pending.tip = trace.points.at(-1);
    }
    trace.label = moveLabel(move, this.preload < 0);
    if (now - this.pending.at >= diagonalHold) return move;
  }

  private cancelFlick() {
    const { trace } = this.input;
    if (trace.drawing(this.traceId)) {
      if (this.preload) this.input.cancelJump();
      else trace.clear();
    }
    this.preload = this.traceId = 0;
    this.motion.reset();
    this.neutral = undefined;
    this.edge = undefined;
    this.pending = undefined;
  }
}
