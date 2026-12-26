import type { SkateAction, SkateFlick } from "./input";
import { SKATE } from "@/config/skate";

type PadState = Pick<Gamepad, "connected" | "mapping" | "axes" | "buttons"> & Partial<Pick<Gamepad, "vibrationActuator">>;

type Controls = {
  set(action: SkateAction, pressed: boolean): void;
  stick(x: number, z: number): void;
  flick(trick: SkateFlick, nose?: boolean): void;
  cancelJump(keepKeyboard?: boolean): void;
};

const keys = {
  jump: 1 << 0, shove: 1 << 1, flip: 1 << 2, swap: 1 << 3, grind: 1 << 7,
  brake: 1 << 4, boost: 1 << 5, manual: 1 << 6, marker: 1 << 10, camera: 1 << 11, reset: 1 << 8, menu: 1 << 9,
  up: 1 << 12, down: 1 << 13, left: 1 << 14, right: 1 << 15,
};
const held = ["jump", "swap", "grind", "manual", "boost", "brake", "reset"] as const;
const { deadZone, pull, release, side, diagonal, scoop, windowMs } = SKATE.pad;

export class SkatePad {
  private buttons = 0;
  private motor?: GamepadHapticActuator;
  private analog = false;
  private preload = 0;
  private centering = false;
  private sweep = 0;
  private pullX = 0;
  private lastPull = 0;
  private index = -1;
  private waitForNeutral = false;

  constructor(private input: Controls, private change: (connected: boolean) => void,
    private pause: () => void, private leave: () => void, private active?: () => void, private camera?: () => void,
    private marker?: () => void, private page?: (delta: number) => void) {}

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
    for (const action of held) this.input.set(action, false);
    this.centering = this.analog = false;
    this.preload = this.sweep = 0;
    this.buttons = 0;
    this.waitForNeutral = true;
  }

  poll(pads: ArrayLike<PadState | null>, now: number, paused: boolean) {
    let pad = pads[this.index];
    if (!pad?.connected) {
      if (this.index !== -1) {
        this.reset();
        this.motor = undefined;
        this.change(false);
        this.index = -1;
        if (!paused) this.pause();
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
    let mask = 0;
    for (let i = 0; i < 16; i++) if (pad.buttons[i]?.pressed) mask |= 1 << i;
    const rx = pad.axes[2] || 0, ry = pad.axes[3] || 0;
    const centered = Math.hypot(rx, ry) < deadZone;
    if (this.waitForNeutral) {
      if (!mask && centered) this.waitForNeutral = false;
      return;
    }
    const pressed = mask & ~this.buttons;
    if (pressed || pad.axes.some(value => Math.abs(value) > deadZone)) this.active?.();
    if ((pressed & keys.menu) || (paused && (pressed & (keys.jump | keys.shove)))) {
      this.reset();
      if (paused && (pressed & keys.shove)) this.leave();
      else this.pause();
      return;
    }
    if (paused) {
      if (pressed & (keys.left | keys.brake)) this.page?.(-1);
      if (pressed & (keys.right | keys.boost)) this.page?.(1);
      this.buttons = mask;
      return;
    }
    if (pressed & keys.camera) this.camera?.();
    if (pressed & keys.marker) this.marker?.();
    const x = (mask & (keys.left | keys.right)) ? Number(!!(mask & keys.right)) - Number(!!(mask & keys.left)) : pad.axes[0] || 0;
    const z = (mask & (keys.up | keys.down)) ? Number(!!(mask & keys.down)) - Number(!!(mask & keys.up)) : pad.axes[1] || 0;
    const length = Math.hypot(x, z);
    const gain = length <= deadZone ? 0 : Math.min(1, (length - deadZone) / (1 - deadZone)) / length;
    const center = deadZone * .75 * Math.min(1, Math.max(0, (Math.abs(z) - deadZone) / .3));
    const steer = Math.sign(x) * Math.max(0, Math.abs(x) - center) / (1 - center);
    if (gain || this.analog) this.input.stick(steer * gain, z * gain);
    this.analog = gain > 0;
    if (pressed & keys.jump) this.cancelFlick();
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
    if (centered) this.centering = false;
    if (mask & keys.jump) this.centering = !centered;
    const tap = pressed & (keys.flip | keys.shove);
    if (!this.centering && !(mask & keys.jump)) {
      const trick = this.readFlick(rx, ry, now);
      if (trick && !(tap && trick === "ollie")) {
        this.input.flick(trick, this.preload < 0);
        this.preload = 0;
        this.centering = !centered;
      }
    }
    if (tap) {
      const nose = this.preload ? this.preload < 0 : undefined;
      if (tap & keys.shove) this.input.flick(rx >= diagonal ? "frontShove" : "shove", nose);
      if (tap & keys.flip) this.input.flick(rx >= diagonal ? "heelflip" : "kickflip", nose);
      this.preload = 0;
      this.centering = !centered;
    }
  }

  private readFlick(rx: number, ry: number, now: number): SkateFlick | undefined {
    if (!this.preload && Math.abs(ry) >= pull) {
      this.preload = Math.sign(ry);
      this.sweep = 0;
      this.pullX = rx;
      this.lastPull = now;
      this.input.set(this.preload < 0 ? "nose" : "jump", true);
    }
    if (!this.preload) return;
    const y = ry * this.preload;
    if (y > release) this.lastPull = now;
    if (y >= 0 && y < pull && Math.abs(rx - this.pullX) > diagonal && Math.abs(rx) > Math.abs(this.sweep)) this.sweep = rx;
    const curve = Math.abs(this.sweep) >= scoop;
    const expired = now - this.lastPull >= windowMs;
    if (expired && !curve && y > -pull) {
      this.cancelFlick();
      return;
    }
    if (y <= -pull || (!curve && y < 0 && Math.abs(rx) > side) || expired) {
      if (curve) {
        if (y >= -release) return this.sweep < 0 ? "shove" : "frontShove";
        if (Math.abs(rx) >= diagonal && rx * this.sweep < 0) return "varial";
        return this.sweep < 0 ? "360" : "front360";
      }
      if (Math.abs(rx) >= diagonal) return rx < 0 ? "kickflip" : "heelflip";
      return "ollie";
    }
  }

  private cancelFlick() {
    if (this.preload) this.input.cancelJump(true);
    this.preload = this.sweep = 0;
  }
}
