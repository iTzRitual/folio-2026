import type { SkateFlick, SkateInput } from "./input";
import { StrokeMotion, type StrokePoint } from "./trace";
import { moveLabel, Scoops } from "./gesture";
import { SKATE_GESTURE } from "@/config/skateGesture";
import { SKATE } from "@/config/skate";

type PadState = Pick<Gamepad, "connected" | "mapping" | "axes" | "buttons">
  & Partial<Pick<Gamepad, "vibrationActuator" | "id" | "index">>;

const keys = {
  south: 1 << 0, east: 1 << 1, pin: 1 << 2, swap: 1 << 3, lip: 1 << 7,
  brake: 1 << 4, crouch: 1 << 5, marker: 1 << 10, camera: 1 << 11, reset: 1 << 8, menu: 1 << 9,
  up: 1 << 12, down: 1 << 13, left: 1 << 14, right: 1 << 15,
};
const held = {
  up: keys.south | keys.up, down: keys.east | keys.down,
  swap: keys.swap, lip: keys.lip, crouch: keys.crouch, brake: keys.brake, reset: keys.reset,
};
const actions = Object.keys(held) as (keyof typeof held)[];
const navigation = keys.south | keys.east | keys.pin | keys.menu | keys.brake | keys.crouch
  | keys.up | keys.down | keys.left | keys.right;
const riding = actions.reduce((bits, action) => bits | held[action], keys.left | keys.right | keys.menu | keys.camera | keys.marker);
const horizontal = (1 << 16) | (1 << 17), vertical = (1 << 18) | (1 << 19), flick = 1 << 20;
const { deadZone, pull, release, diagonal, scoop, windowMs } = SKATE.pad;
const { intent, manualEngage, shoulder, lift, diagonalHold, drift, centerHold, retreat, reach: minReach, rim } = SKATE_GESTURE.pad;
const sonyButtons = [1, 2, 0, 3];
const xboxButtons = [0, 1, 2, 3, 4, 5, -1, -1, 6, 7, 9, 10];
const hat = [keys.up, keys.up | keys.right, keys.right, keys.right | keys.down,
  keys.down, keys.down | keys.left, keys.left, keys.left | keys.up];

function supported(pad?: PadState | null): pad is PadState {
  return !!pad?.connected && (pad.mapping === "standard" ||
    (pad.mapping === "" && pad.axes.length >= 2 && pad.buttons.length >= 2));
}

function axis(value: number) {
  return Number.isFinite(value) && Math.abs(value) <= 1 ? value : 0;
}

export class PadSample {
  index = -1;
  private rightReady = false;
  at = 0;
  mask = 0;
  leftX = 0;
  leftY = 0;
  rx = 0;
  ry = 0;

  read(pad: PadState, at: number, index = pad.index ?? -1) {
    this.index = index;
    this.at = at;
    this.mask = 0;
    const raw = pad.mapping === "";
    const sony = raw && /054c|dualsense|dualshock|playstation/i.test(pad.id ?? "");
    const xbox = raw && pad.axes.length >= 6 && /045e|xbox/i.test(pad.id ?? "");
    const buttons = sony ? sonyButtons : xbox ? xboxButtons : undefined;
    for (let i = 0; i < 16; i++) {
      const button = pad.buttons[buttons?.[i] ?? i];
      if (button?.pressed || button?.value >= .5) this.mask |= 1 << i;
    }
    this.leftX = axis(pad.axes[0]);
    this.leftY = axis(pad.axes[1]);
    const right = !raw || sony || xbox || pad.axes.length === 4;
    this.rx = right ? axis(pad.axes[xbox ? 3 : 2]) : 0;
    this.ry = right ? axis(pad.axes[xbox ? 4 : sony && pad.axes.length >= 6 ? 5 : 3]) : 0;
    if (raw && !sony && !xbox && !this.rightReady) {
      this.rightReady = Math.hypot(this.rx, this.ry) < release;
      if (!this.rightReady) this.rx = this.ry = 0;
    }
    if (sony && pad.axes.length > 9) {
      const direction = (pad.axes[9] + 1) * (hat.length - 1) / 2;
      const rounded = Math.round(direction);
      if (Math.abs(rounded - direction) < .1) this.mask |= hat[rounded] ?? 0;
    }
    if (xbox) {
      if (pad.axes[5] > .5) this.mask |= keys.lip;
      if (pad.axes[6] < -.5) this.mask |= keys.left;
      if (pad.axes[6] > .5) this.mask |= keys.right;
      if (pad.axes[7] < -.5) this.mask |= keys.up;
      if (pad.axes[7] > .5) this.mask |= keys.down;
    }
  }

  axes(x: number, y: number, right: number) {
    return (this.leftX <= -x ? 1 << 16 : this.leftX >= x ? 1 << 17 : 0)
      | (this.leftY <= -y ? 1 << 18 : this.leftY >= y ? 1 << 19 : 0)
      | (Math.max(Math.abs(this.rx), Math.abs(this.ry)) >= right ? flick : 0);
  }

  activity(paused: boolean, balancing: boolean) {
    if (paused) return (this.mask & navigation) | (this.axes(intent, intent, intent) & vertical);
    return (this.mask & riding) | this.axes(intent, balancing ? intent : manualEngage, intent);
  }
}

export class SkatePad {
  scroll?: (direction: number, now: number) => void;
  choose?: (x: number, y: number) => void;
  pin?: () => void;
  private buttons = 0;
  private motor?: GamepadHapticActuator;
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
  private last = 0;
  private blocked = 0;
  private activity = 0;
  private readonly devices = new Map<number, PadSample>();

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
    if (this.ownsInput()) this.input.clear(false, true);
    this.centering = false;
    this.cancelFlick();
    this.buttons = 0;
    this.suppress();
  }

  suppress(sample?: PadSample) {
    if (sample) this.last = sample.mask | sample.axes(intent, intent, release);
    this.blocked = this.last;
    this.activity = 0;
  }

  get deviceIndex() { return this.index; }
  get cancelHeld() { return !!(this.buttons & keys.east); }

  readRaw(pad: PadState, now: number, destination: PadSample) {
    if (!supported(pad) || pad.index !== this.index) return false;
    const sample = this.devices.get(this.index)!;
    sample.read(pad, now);
    Object.assign(destination, sample);
    return true;
  }

  poll(pads: ArrayLike<PadState | null>, now: number, paused: boolean, destination?: PadSample) {
    if (this.index >= 0 && !supported(pads[this.index])) {
      const active = this.ownsInput();
      this.reset();
      this.motor = undefined;
      this.index = -1;
      this.devices.clear();
      this.change(false);
      if (active && !paused) this.pause();
      return;
    }
    let next = this.index;
    const balancing = this.input.balancing();
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (!supported(pad)) {
        this.devices.delete(i);
        continue;
      }
      let sample = this.devices.get(i);
      if (!sample) this.devices.set(i, sample = new PadSample());
      const previous = sample.activity(paused, balancing);
      sample.read(pad, now, i);
      if (next < 0 || (sample.activity(paused, balancing) & ~previous)) next = i;
    }
    if (next < 0) return;
    if (next !== this.index) {
      if (this.index < 0) this.change(true);
      else this.reset();
      this.index = next;
      this.last = this.blocked = 0;
    }
    this.motor = pads[next]?.vibrationActuator;
    const sample = this.devices.get(next)!;
    if (destination) Object.assign(destination, sample);
    else this.apply(sample, paused);
    return true;
  }

  apply(sample: PadSample, paused: boolean) {
    if (sample.index !== -1 && sample.index !== this.index) return;
    this.last = sample.mask | sample.axes(intent, intent, release);
    this.blocked &= sample.mask | sample.axes(deadZone, deadZone, release);
    const activity = sample.activity(paused, this.input.balancing());
    if (activity & ~this.activity & ~this.blocked) this.active?.();
    this.activity = activity;
    if (!this.ownsInput()) return;
    const now = sample.at, mask = sample.mask & ~this.blocked;
    const leftX = this.blocked & horizontal ? 0 : sample.leftX;
    const leftY = this.blocked & vertical ? 0 : sample.leftY;
    const rx = this.blocked & flick ? 0 : sample.rx;
    const ry = this.blocked & flick ? 0 : sample.ry;
    const reach = Math.hypot(rx, ry);
    const centered = reach < release;
    const pressed = mask & ~this.buttons;
    if ((pressed & keys.menu) || (paused && (pressed & (keys.south | keys.east)))) {
      this.reset();
      if (paused && (pressed & keys.east)) this.leave();
      else this.pause();
      return;
    }
    if (paused) {
      const direction = !this.choose && mask & (keys.up | keys.down)
        ? Number(!!(mask & keys.down)) - Number(!!(mask & keys.up)) : leftY;
      if (Math.abs(direction) >= intent) this.scroll?.(direction, now);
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
    for (const action of actions) {
      const bits = held[action];
      if (!!(mask & bits) !== !!(this.buttons & bits)) this.input.set(action, !!(mask & bits));
    }
    const x = (mask & (keys.left | keys.right)) ? Number(!!(mask & keys.right)) - Number(!!(mask & keys.left)) : leftX;
    const steer = Math.sign(x) * Math.max(0, Math.abs(x) - deadZone) / (1 - deadZone);
    const balance = this.input.balancing() && (mask & (keys.up | keys.down))
      ? Number(!!(mask & keys.down)) - Number(!!(mask & keys.up)) : leftY;
    this.input.padStick(steer, balance);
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
