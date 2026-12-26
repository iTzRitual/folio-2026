import { FLIPS, SKATE_TRICKS as tune } from "@/config/skateTricks";
import type { SkateFlick } from "./input";

type Flip = (typeof FLIPS)[keyof typeof FLIPS];
type Axis = "roll" | "spin";

const rotations = Object.values(FLIPS);
const tau = Math.PI * 2;

function curve(t: number, entry: number) {
  return t + t * (1 - t) * ((entry - 1) * (1 - t) + tune.snap * t);
}

export class BoardFlip {
  move: Flip;
  time = 0;
  private since = 0;
  private fromRoll = 0;
  private fromSpin = 0;
  private rollRate = 1 - tune.snap;
  private spinRate = 1 - tune.snap;
  private duration: number;

  constructor(flick: Exclude<SkateFlick, "ollie">, readonly late: boolean) {
    this.move = FLIPS[flick];
    this.duration = this.period(this.move);
  }

  private period(move: Flip) {
    if (!this.late) return move.duration;
    if (!move.spin && Math.abs(move.roll) === 1) return tune.lateFlip;
    if (!move.roll && Math.abs(move.spin) === 1) return tune.lateShove;
    return Math.max(tune.lateComplex, move.duration * .88);
  }

  get progress() { return Math.min(1, (this.time - this.since) / this.duration); }
  get complete() { return this.progress >= 1; }
  get catchable() {
    return this.progress >= tune.catchFraction &&
      Math.max(Math.abs(this.move.roll - this.angle("roll")), Math.abs(this.move.spin - this.angle("spin")) / 2) <= tune.maxCatchTurns;
  }

  private angle(axis: Axis) {
    const from = axis === "roll" ? this.fromRoll : this.fromSpin;
    return from + (this.move[axis] - from) * curve(this.progress, axis === "roll" ? this.rollRate : this.spinRate);
  }

  private velocity(axis: Axis) {
    const t = this.progress;
    const entry = axis === "roll" ? this.rollRate : this.spinRate;
    const from = axis === "roll" ? this.fromRoll : this.fromSpin;
    const rate = 1 + (entry - 1) * (1 - t) * (1 - 3 * t) + tune.snap * t * (2 - 3 * t);
    return (this.move[axis] - from) * rate / this.duration;
  }

  get yaw() { return this.angle("spin") * Math.PI; }
  get roll() { return this.angle("roll") * tau; }

  get tuck() {
    if (this.move.spin * this.move.roll <= 0) return 0;
    return Math.sin(Math.PI * this.progress) ** 2 * tune.tuck;
  }

  extend(flick: SkateFlick) {
    if (flick === "ollie" || this.time - this.since > tune.linkWindow || this.time > tune.chainWindow || this.late) return false;
    const addition = FLIPS[flick];
    if (this.move.roll * addition.roll < 0 || this.move.spin * addition.spin < 0) return false;
    const next = rotations.find(m => m.roll === this.move.roll + addition.roll && m.spin === this.move.spin + addition.spin);
    if (!next) return false;
    const vr = this.velocity("roll"), vs = this.velocity("spin");
    this.fromRoll = this.angle("roll");
    this.fromSpin = this.angle("spin");
    this.since = this.time;
    this.duration = Math.max(this.period(next) - this.since,
      Math.abs(next.roll - this.fromRoll) * tune.minRollTime,
      Math.abs(next.spin - this.fromSpin) * tune.minSpinTime);
    this.rollRate = vr ? Math.min(2, vr * this.duration / (next.roll - this.fromRoll)) : 1 - tune.snap;
    this.spinRate = vs ? Math.min(2, vs * this.duration / (next.spin - this.fromSpin)) : 1 - tune.snap;
    this.move = next;
    return true;
  }
}
