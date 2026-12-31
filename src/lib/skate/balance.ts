import { MathUtils } from "three";
import { SKATE } from "@/config/skate";
import { SKATE_GESTURE } from "@/config/skateGesture";

const { ride: { tick: dt }, balance: tune } = SKATE;
const { manualEngage, manualRelease, manualSlope } = SKATE_GESTURE.pad;
const buffer = Math.round(tune.landingBuffer / dt);

export class BalanceInput {
  private direction = 0;
  private since = -Infinity;
  private first = 0;
  private released = -Infinity;
  private requested = 0;
  private expires = 0;
  private lean = 0;
  private until = 0;
  private stickEnd = 0;
  private suppressTilt = false;
  private tilt?: number;
  drag = 0;

  reset(keepStick = false) {
    this.direction = this.first = this.requested = this.lean = this.drag = 0;
    this.since = this.released = -Infinity;
    if (!keepStick) this.stickEnd = 0;
    this.suppressTilt = !!this.stickEnd;
    this.tilt = undefined;
  }

  stick(x: number, y: number, tick: number, balancing: boolean, blocked: boolean) {
    if (this.stickEnd * y < manualRelease) {
      this.stickEnd = 0;
      this.suppressTilt = false;
    }
    if (!this.stickEnd && Math.abs(y) >= manualEngage && Math.abs(y) >= Math.abs(x) * manualSlope) {
      this.stickEnd = Math.sign(y);
      if (!balancing && !blocked) this.requested = this.stickEnd;
    }
    if (this.stickEnd && this.requested === this.stickEnd) this.expires = tick + buffer;
    const lean = Math.max(0, Math.abs(y) - SKATE.pad.deadZone) / (1 - SKATE.pad.deadZone);
    this.tilt = balancing && !this.suppressTilt ? Math.sign(y) * lean : 0;
  }

  sample(value: number, tick: number, balancing: boolean) {
    const threshold = this.direction * value > 0 ? tune.release : tune.engage;
    const next = Math.abs(value) >= threshold ? Math.sign(value) : 0;
    if (this.direction === next) return;
    if (balancing) {
      if (next) {
        this.lean = next;
        this.until = tick + Math.round(tune.tapResponse / dt);
      }
    } else if (this.direction) {
      const short = (tick - this.since) * dt <= tune.tap;
      if (short && this.first === -this.direction && (this.since - this.released) * dt <= tune.pair) {
        this.requested = this.direction;
        this.expires = tick + buffer;
        this.first = 0;
      } else {
        this.first = short ? this.direction : 0;
        this.released = tick;
      }
    }
    this.direction = next;
    this.since = balancing ? -Infinity : tick;
  }

  manual(tick: number) {
    return tick < this.expires ? this.requested : 0;
  }

  correction(value: number, tick: number) {
    if (this.tilt !== undefined) return this.tilt;
    if (Math.abs(this.drag) >= tune.deadZone) return this.drag;
    if (this.lean && this.lean === this.direction) return value;
    return tick < this.until ? this.lean : 0;
  }
}

export class SkateBalance {
  position = 0;
  private velocity = 0;
  private elapsed = 0;
  private drift = 1;

  start(direction: number) {
    this.position = this.velocity = this.elapsed = 0;
    this.drift = Math.sign(direction) || 1;
  }

  advance(control: number) {
    this.elapsed += dt;
    const bias = this.drift * (tune.drift + tune.wobble * Math.sin(this.elapsed * tune.frequency));
    const force = (bias + tune.instability * this.position) * (1 + tune.growth * this.elapsed);
    this.velocity = MathUtils.damp(this.velocity, force + control * tune.correction, tune.response, dt);
    this.position += this.velocity * dt;
    return Math.abs(this.position) >= 1;
  }
}
