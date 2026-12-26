import type { SkateAction, SkateFlick } from "./input";
import { SKATE } from "@/config/skate";

type PadState = Pick<Gamepad, "connected" | "mapping" | "axes" | "buttons"> & Partial<Pick<Gamepad, "vibrationActuator">>;

type Controls = {
  set(action: SkateAction, pressed: boolean): void;
  stick(x: number, z: number): void;
  flick(trick: SkateFlick): void;
  cancelJump(): void;
};

const keys = {
  jump: 1 << 0, shove: 1 << 1, flip: 1 << 2, swap: 1 << 3, grind: 1 << 7,
  brake: 1 << 4, boost: 1 << 5, manual: 1 << 6, marker: 1 << 10, camera: 1 << 11, reset: 1 << 8, menu: 1 << 9,
  up: 1 << 12, down: 1 << 13, left: 1 << 14, right: 1 << 15,
};
const held = ["jump", "flip", "shove", "swap", "grind", "manual", "boost", "brake", "reset"] as const;
const { deadZone, pull, release, side, diagonal, scoop, windowMs } = SKATE.pad;

export class SkatePad {
  private buttons = 0;
  private motor?: GamepadHapticActuator;
  private analog = false;
  private armed = false;
  private sweep = 0;
  private pullX = 0;
  private lastPull = 0;
  private index = -1;
  private waitForNeutral = false;

  constructor(private input: Controls, private change: (connected: boolean) => void,
    private pause: () => void, private leave: () => void, private active?: () => void, private camera?: () => void, private marker?: () => void) {}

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
    this.armed = this.analog = false;
    this.sweep = 0;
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
    if (this.waitForNeutral) {
      if (!mask && Math.hypot(rx, ry) < deadZone) this.waitForNeutral = false;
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
    if (paused) return;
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
    for (const action of held) {
      const bits = keys[action];
      if (!!(mask & bits) !== !!(this.buttons & bits)) this.input.set(action, !!(mask & bits));
    }
    this.buttons = mask;
    if (pressed & keys.reset) {
      this.cancelFlick();
      return;
    }
    if (mask & keys.jump) {
      this.armed = false;
      return;
    }
    if (!this.armed && ry >= pull) {
      this.armed = true;
      this.sweep = 0;
      this.pullX = rx;
      this.lastPull = now;
      this.input.set("jump", true);
    }
    if (!this.armed) return;
    if (ry > release) this.lastPull = now;
    if (ry >= 0 && ry < pull && Math.abs(rx - this.pullX) > diagonal && Math.abs(rx) > Math.abs(this.sweep)) this.sweep = rx;
    const curve = Math.abs(this.sweep) >= scoop;
    const expired = now - this.lastPull >= windowMs;
    if (expired && !curve && ry > -pull) return this.cancelFlick();
    if (ry <= -pull || (!curve && ry < 0 && Math.abs(rx) > side) || expired) {
      let trick: SkateFlick = "ollie";
      if (curve) {
        const crossed = Math.abs(rx) >= diagonal && rx * this.sweep < 0;
        trick = ry >= -release ? "shove" : crossed ? "varial" : "360";
      } else if (Math.abs(rx) >= diagonal) {
        trick = rx < 0 ? "kickflip" : "heelflip";
      }
      this.input.flick(trick);
      this.armed = false;
    }
  }

  private cancelFlick() {
    if (this.armed) this.input.cancelJump();
    this.armed = false;
    this.sweep = 0;
  }
}
