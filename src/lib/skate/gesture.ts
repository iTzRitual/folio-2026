import { SKATE } from "@/config/skate";
import { SKATE_GESTURE } from "@/config/skateGesture";
import { MANUAL_TRICKS } from "@/config/skateGrind";
import { FLIPS } from "@/config/skateTricks";
import type { SkateFlick, SkateInput } from "./input";
import { StrokeMotion, type StrokePoint } from "./trace";

export type { StrokePoint } from "./trace";
type Stroke = { move: SkateFlick; nose: boolean };

const { slop, sample, sweep, side, diagonal, maxSamples } = SKATE.gesture;
const { pullBand, sideGate, center, minLift, scoopLift, manual, manualSlope } = SKATE_GESTURE.mouse;
export const moves = Object.fromEntries([
  ["ollie", "Ollie"],
  ...Object.entries(FLIPS).map(([id, flip]) => [id, flip.name]),
]) as Record<SkateFlick, string>;

export function moveLabel(move: SkateFlick, nose: boolean) {
  if (!nose) return moves[move];
  return move === "ollie" ? "Nollie" : "Nollie " + moves[move];
}

export class Scoops {
  private pattern = "";
  private side = 0;

  get active() { return !!this.pattern; }

  sample(x: number, threshold: number) {
    if (Math.abs(x) < center) this.side = 0;
    if (Math.abs(x) < threshold || this.side === Math.sign(x)) return;
    this.side = Math.sign(x);
    this.pattern = (this.pattern + (x < 0 ? "L" : "R")).slice(-3);
  }

  get shove(): SkateFlick {
    return this.pattern.endsWith("L") ? "shove" : "frontShove";
  }

  finish(direction: number): SkateFlick {
    if (!direction) {
      if (!this.active) return "ollie";
      return this.shove === "shove" ? "360" : "front360";
    }
    const kick = direction < 0;
    switch (this.pattern) {
      case "L": return kick ? "varial" : "inward";
      case "R": return kick ? "hard" : "varialHeel";
      case "LL": return kick ? "tre" : "inward360";
      case "RR": return kick ? "hard360" : "laser";
      case "LR": case "RL": return kick ? "doubleKick" : "doubleHeel";
      case "LRL": case "RLR": return kick ? "tripleKick" : "tripleHeel";
      case "LLR": case "RRL": return kick ? "nightmare" : "daydream";
      default: return kick ? "kickflip" : "heelflip";
    }
  }
}

function classify(points: readonly StrokePoint[]): Stroke | null {
  if (points.length < 2) return null;
  const first = points[0], end = points[points.length - 1];
  let bottom = first, top = first;
  let left = first.x, right = first.x, distance = 0, area = 0;
  let prior = first, initial = 0;
  for (const point of points) {
    distance += Math.hypot(point.x - prior.x, point.y - prior.y);
    area += (prior.x - first.x) * (point.y - first.y) - (prior.y - first.y) * (point.x - first.x);
    left = Math.min(left, point.x);
    right = Math.max(right, point.x);
    if (point.y < top.y) top = point;
    if (point.y > bottom.y) bottom = point;
    if (!initial && Math.abs(point.y - first.y) >= slop) initial = Math.sign(point.y - first.y);
    prior = point;
  }
  const width = right - left, height = bottom.y - top.y;
  if (Math.hypot(width, height) < slop) return null;
  const dx = end.x - first.x, dy = end.y - first.y;
  const span = Math.max(right - first.x, first.x - left);
  if (initial) {
    const apex = initial > 0 ? bottom : top;
    const pull = Math.abs(apex.y - first.y), lift = (apex.y - end.y) * initial;
    const nose = initial < 0;
    const loading = points.findIndex(p => (p.y - first.y) * initial >= pull * pullBand);
    const centered = Math.abs(points[loading].x - first.x) <= Math.max(slop / 2, span * center);
    if (centered) {
      const scoops = new Scoops();
      if (span >= Math.max(slop, pull * sweep)) {
        for (let i = loading; i < points.length; i++) {
          const point = points[i];
          if ((point.y - first.y) * initial >= pull * pullBand) scoops.sample((point.x - first.x) / span, sideGate);
        }
      }
      if (lift >= Math.max(slop * .8, pull * (scoops.active ? scoopLift : minLift))) {
        const angled = Math.abs(dx) >= Math.max(slop / 2, scoops.active ? span * diagonal : lift * diagonal);
        return { move: scoops.finish(angled ? Math.sign(dx) : 0), nose };
      }
      if (scoops.active && Math.abs(dx) >= pull * .55) return { move: scoops.shove, nose };
    }
    if (pull > height * .59 && lift > height * .59 && Math.abs(dx) > height * .66 &&
      (apex.x - first.x) / dx > .2 && (end.x - apex.x) / dx > .2)
      return { move: dx < 0 ? "varial" : "varialHeel", nose };
  }
  if (width >= slop && height >= slop) {
    const loop = Math.min(width, height) > Math.max(width, height) * sweep &&
      Math.hypot(dx, dy) < Math.min(width, height) * .67 && distance > (width + height) * 1.14 &&
      Math.abs(area) > width * height * .65;
    if (loop) return { move: area < 0 ? "360" : "front360", nose: false };
    const west = Math.min(first.x, end.x) - left, east = right - Math.max(first.x, end.x);
    if (Math.max(west, east) > Math.max(slop * .75, height * sweep) && Math.abs(dy) > height * .63)
      return { move: west > east ? "360" : "front360", nose: dy > 0 };
  }
  if (Math.hypot(dx, dy) < slop) return null;
  if (Math.abs(dx) * side > Math.abs(dy)) return { move: dx < 0 ? "shove" : "frontShove", nose: false };
  if (Math.abs(dx) > Math.max(slop / 2, Math.abs(dy) * diagonal))
    return { move: dx < 0 ? "kickflip" : "heelflip", nose: dy > 0 };
  return { move: "ollie", nose: dy > 0 };
}

export function readStroke(points: readonly StrokePoint[]): SkateFlick | null {
  return classify(points)?.move ?? null;
}

export class FlickStroke {
  readonly points: StrokePoint[] = [];
  protected readonly motion = new StrokeMotion("mouse");
  private result?: Stroke | null;

  add(x: number, y: number, final = false, at?: number) {
    const energy = this.motion.sample(x, y, at);
    const last = this.points.at(-1);
    if (last && (final ? last.x === x && last.y === y : Math.hypot(last.x - x, last.y - y) < sample)) return;
    if (this.points.length >= maxSamples) {
      for (let i = 1; i < maxSamples / 2; i++) this.points[i] = this.points[i * 2];
      this.points.length = maxSamples / 2;
    }
    this.points.push(energy === undefined ? { x, y } : { x, y, energy });
    this.result = undefined;
  }

  private get stroke() {
    if (this.result === undefined) this.result = classify(this.points);
    return this.result;
  }

  get move() { return this.stroke?.move ?? null; }
  get nose() { return this.stroke?.nose ?? false; }
}

export class FlickDrag extends FlickStroke {
  private charge: "jump" | "nose" = "jump";
  private readonly chargeId: number;
  private id = 0;

  constructor(private readonly input: SkateInput) {
    super();
    if (input.charging || (input.trace.source === "pad" && input.trace.phase === "drawing")) input.cancelJump();
    input.set("jump", true);
    this.chargeId = input.chargeId;
  }

  private get active() {
    return this.input.charging && this.input.chargeId === this.chargeId;
  }

  override add(x: number, y: number, final = false, at?: number) {
    super.add(x, y, final, at);
    if (!this.active) return;
    const { trace } = this.input;
    const first = this.points[0];
    this.input.aimRail(x - first.x, y - first.y, slop * 2);
    if (this.id) trace.point(this.id, x - first.x, y - first.y, this.motion.energy);
    else if (this.move) {
      this.id = trace.begin("mouse");
      for (const point of this.points) trace.point(this.id, point.x - first.x, point.y - first.y, point.energy);
    }
  }

  preview() {
    if (!this.active) return "";
    const { trace } = this.input;
    const next = this.nose ? "nose" : "jump";
    if (this.charge !== next) {
      this.input.set(next, true);
      this.input.set(this.charge, false);
      this.charge = next;
    }
    const label = this.move ? moveLabel(this.move, this.nose) : "Flick ↑ ↓";
    if (trace.drawing(this.id)) trace.label = label;
    return label;
  }

  finish(cancel = false) {
    if (!this.active) return;
    const { trace } = this.input;
    if (cancel || !this.move || !trace.drawing(this.id)) return this.input.cancelJump();
    trace.end(this.id, moveLabel(this.move, this.nose));
    this.input.flick(this.move, this.nose);
  }
}

export class BalanceDrag {
  private mode: "grind" | "manual" | "balance" = "grind";
  private origin?: number;
  private id = 0;
  private readonly motion = new StrokeMotion("mouse");

  constructor(private readonly input: SkateInput, private x: number, private y: number) {
    if (input.balancing()) this.mode = "balance";
    else input.set("grind", true);
  }

  resume(x: number, y: number) {
    if (this.mode === "manual") return;
    this.motion.reset();
    this.x = x;
    this.y = y;
    this.id = 0;
  }

  add(x: number, y: number, at?: number) {
    if (this.input.onLip()) return;
    const dx = x - this.x, dy = y - this.y;
    if (this.input.balancing()) {
      const travel = y - (this.origin ?? this.y);
      this.input.balance.drag = Math.max(-1, Math.min(1, travel / SKATE.balance.mouseTravel));
      return;
    }
    if (this.mode === "balance") return;
    const energy = this.motion.sample(x, y, at);
    const { trace } = this.input;
    if (!this.input.held(this.mode)) return;
    const vertical = Math.abs(dy) >= manual && Math.abs(dy) >= Math.abs(dx) * manualSlope;
    if (!this.id && !this.input.charging && vertical) this.id = trace.begin("mouse");
    trace.point(this.id, dx, dy, energy);
    if (this.mode === "manual" || !vertical) return;
    this.input.set("grind", false);
    this.mode = "manual";
    this.input.holdManual(dy < 0);
    this.origin = y;
    if (trace.drawing(this.id)) trace.label = dy < 0 ? MANUAL_TRICKS.noseManual.name : MANUAL_TRICKS.manual.name;
  }

  finish(cancel = false) {
    const { trace } = this.input;
    this.input.balance.drag = 0;
    if (this.mode === "balance") return;
    if (cancel) this.input.cancelHold(this.mode);
    else this.input.set(this.mode, false);
    if (!trace.drawing(this.id)) return;
    if (cancel || this.mode === "grind") trace.clear();
    else trace.end(this.id, trace.label);
  }
}

export class FlickPointer {
  private stroke?: FlickDrag;
  private balance?: BalanceDrag;

  constructor(private readonly input: SkateInput) {}

  get drawing() { return !!this.stroke; }

  sample(buttons: number, x: number, y: number,
    samples?: readonly { clientX: number; clientY: number; timeStamp?: number }[], at?: number) {
    const drawing = Boolean(buttons & 1);
    if (buttons & 2) {
      this.balance ??= new BalanceDrag(this.input, x, y);
      if (!drawing && !this.stroke) this.balance.add(x, y, at);
    } else if (this.balance) {
      this.balance.finish();
      this.balance = undefined;
    }
    if (this.stroke && samples) {
      for (const point of samples) this.stroke.add(point.clientX, point.clientY, false, point.timeStamp);
    }
    if (drawing) this.stroke ??= new FlickDrag(this.input);
    if (!this.stroke) return;
    this.stroke.add(x, y, !drawing, at);
    const result = { label: this.stroke.preview(), points: this.stroke.points };
    if (!drawing) {
      this.stroke.finish();
      this.balance?.resume(x, y);
      this.stroke = undefined;
    }
    return result;
  }

  cancel() {
    this.stroke?.finish(true);
    this.balance?.finish(true);
    this.stroke = this.balance = undefined;
  }
}
