import { SKATE } from "@/config/skate";
import { SKATE_GESTURE } from "@/config/skateGesture";
import { MathUtils } from "three";

export type StrokePoint = { x: number; y: number; energy?: number };
type Source = "mouse" | "pad";
const { duration, mouseSpan, sample } = SKATE_GESTURE.trace;
const { motion } = SKATE_GESTURE.trail;
const { maxSamples } = SKATE.gesture;

export class StrokeMotion {
  private x = 0;
  private y = 0;
  private at?: number;
  private speed?: number;
  energy?: number;

  constructor(private readonly source: Source) {}

  reset() {
    this.at = this.speed = this.energy = undefined;
  }

  sample(x: number, y: number, at?: number) {
    if (at === undefined || !Number.isFinite(at)) return;
    if (this.at !== undefined) {
      const dt = at - this.at;
      if (dt <= 0) return this.energy;
      if (x === this.x && y === this.y) {
        if (this.speed === undefined || dt >= 2 * motion.smoothMs) {
          this.at = at;
          this.speed = undefined;
          this.energy = 0;
        }
        return this.energy;
      }
      const [slow, fast] = motion[this.source];
      const speed = Math.min(fast, Math.hypot(x - this.x, y - this.y) * 1000 / dt);
      this.speed = this.speed === undefined ? speed : MathUtils.damp(this.speed, speed, 1 / motion.smoothMs, dt);
      this.energy = MathUtils.smoothstep(this.speed, slow, fast);
    }
    this.at = at;
    this.x = x;
    this.y = y;
    return this.energy;
  }
}

export class SkateTrace {
  private readonly path: StrokePoint[] = [];
  private scale = 1;
  readonly duration = duration;
  phase: "idle" | "drawing" | "released" = "idle";
  source: Source = "mouse";
  label = "";
  age = 0;
  id = 0;

  get points(): readonly StrokePoint[] { return this.path; }

  begin(source: Source) {
    this.clear();
    this.phase = "drawing";
    this.source = source;
    this.scale = source === "mouse" ? mouseSpan : 1;
    this.path.push({ x: 0, y: 0 });
    return ++this.id;
  }

  drawing(id: number) {
    return id === this.id && this.phase === "drawing";
  }

  point(id: number, x: number, y: number, energy?: number) {
    if (!this.drawing(id)) return;
    const span = Math.max(Math.abs(x), Math.abs(y));
    if (span > this.scale) {
      const factor = this.scale / span;
      for (const point of this.path) {
        point.x *= factor;
        point.y *= factor;
      }
      this.scale = span;
    }
    x /= this.scale;
    y /= this.scale;
    const last = this.path.at(-1)!;
    if (Math.hypot(last.x - x, last.y - y) < sample) return;
    if (this.path.length >= maxSamples) {
      for (let i = 1; i < maxSamples / 2; i++) this.path[i] = this.path[i * 2];
      this.path.length = maxSamples / 2;
    }
    this.path.push(energy === undefined ? { x, y } : { x, y, energy });
  }

  end(id: number, label: string, tip?: StrokePoint) {
    if (!this.drawing(id)) return;
    if (tip) {
      const index = this.path.lastIndexOf(tip);
      if (index >= 0) this.path.length = index + 1;
    }
    this.phase = "released";
    this.age = 0;
    this.label = label;
  }

  advance(dt: number) {
    if (this.phase === "idle") return;
    this.age += dt;
    if (this.phase === "released" && this.age >= duration) this.clear();
  }

  clear() {
    this.path.length = 0;
    this.phase = "idle";
    this.age = 0;
    this.label = "";
  }
}
