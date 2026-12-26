import { SKATE } from "@/config/skate";
import { SKATE_GESTURE } from "@/config/skateGesture";

export type StrokePoint = { x: number; y: number };
type Source = "mouse" | "pad";
const { duration, mouseSpan, sample } = SKATE_GESTURE.trace;
const { maxSamples } = SKATE.gesture;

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

  point(id: number, x: number, y: number) {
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
    this.path.push({ x, y });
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
