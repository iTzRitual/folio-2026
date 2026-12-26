import { SKATE } from "@/config/skate";
import { FLIPS } from "@/config/skateTricks";
import type { SkateFlick, SkateInput } from "./input";

export type StrokePoint = { x: number; y: number };
type Stroke = { move: SkateFlick; nose: boolean };

const { slop, sample, sweep, side, diagonal, maxSamples } = SKATE.gesture;
export const moves: Record<SkateFlick, string> = {
  ollie: "Ollie", kickflip: FLIPS.kickflip.name, heelflip: FLIPS.heelflip.name, varial: FLIPS.varial.name,
  shove: FLIPS.shove.name, frontShove: FLIPS.frontShove.name,
  "360": FLIPS["360"].name, front360: FLIPS.front360.name,
};

function classify(points: readonly StrokePoint[]): Stroke | null {
  if (points.length < 2) return null;
  const first = points[0], end = points[points.length - 1];
  let bottom = first;
  let left = first.x, right = first.x, top = first.y, distance = 0, area = 0;
  let prior = first;
  for (const point of points) {
    distance += Math.hypot(point.x - prior.x, point.y - prior.y);
    area += (prior.x - first.x) * (point.y - first.y) - (prior.y - first.y) * (point.x - first.x);
    left = Math.min(left, point.x);
    right = Math.max(right, point.x);
    top = Math.min(top, point.y);
    if (point.y > bottom.y) bottom = point;
    prior = point;
  }
  const width = right - left, height = bottom.y - top;
  if (Math.hypot(width, height) < slop) return null;
  const dx = end.x - first.x, dy = end.y - first.y;
  const pull = bottom.y - first.y, lift = bottom.y - end.y;
  const preloaded = pull >= slop && lift >= Math.max(slop, pull * .24);
  if (width >= slop && height >= slop) {
    const loop = Math.min(width, height) > Math.max(width, height) * sweep &&
      Math.hypot(dx, dy) < Math.min(width, height) * .67 && distance > (width + height) * 1.14 &&
      Math.abs(area) > width * height * .65;
    if (loop) return { move: area < 0 ? "360" : "front360", nose: false };
    const west = Math.min(first.x, end.x) - left, east = right - Math.max(first.x, end.x);
    if (Math.max(west, east) > Math.max(slop * .75, height * sweep) && (preloaded ? lift : Math.abs(dy)) > height * .63)
      return { move: west > east ? "360" : "front360", nose: false };
    if (pull >= slop && lift <= Math.max(slop, height * .28) && Math.abs(dx) >= .55 * height &&
      points.some(p => p.y > top + height * .73 && Math.abs(p.x - first.x) < width * .31))
      return { move: dx < 0 ? "shove" : "frontShove", nose: false };
    if (pull > height * .59 && lift > height * .59 && Math.abs(dx) > height * .66 &&
      (bottom.x - first.x) / dx > .2 && (end.x - bottom.x) / dx > .2) return { move: "varial", nose: false };
  }
  const travel = preloaded ? end.x - bottom.x : dx;
  const rise = preloaded ? lift : Math.abs(dy);
  if (Math.hypot(travel, rise) < slop) return null;
  if (Math.abs(travel) * side > rise) return { move: travel < 0 ? "shove" : "frontShove", nose: false };
  const nose = !preloaded && dy > 0;
  if (Math.abs(travel) > Math.max(slop / 2, rise * diagonal))
    return { move: travel < 0 ? "kickflip" : "heelflip", nose };
  return { move: "ollie", nose };
}

export function readStroke(points: readonly StrokePoint[]): SkateFlick | null {
  return classify(points)?.move ?? null;
}

export class FlickStroke {
  readonly points: StrokePoint[] = [];
  private result?: Stroke | null;

  add(x: number, y: number, final = false) {
    const last = this.points.at(-1);
    if (last && (final ? last.x === x && last.y === y : Math.hypot(last.x - x, last.y - y) < sample)) return;
    if (this.points.length >= maxSamples) {
      for (let i = 1; i < maxSamples / 2; i++) this.points[i] = this.points[i * 2];
      this.points.length = maxSamples / 2;
    }
    this.points.push({ x, y });
    this.result = undefined;
  }

  private get stroke() {
    if (this.result === undefined) this.result = classify(this.points);
    return this.result;
  }

  get move() { return this.stroke?.move ?? null; }
  get nose() { return this.stroke?.nose ?? false; }

  get path() {
    return this.points.map(({ x, y }, i) => (i ? "L" : "M") + Math.round(x) + " " + Math.round(y)).join("");
  }
}

export class FlickDrag extends FlickStroke {
  private charge: "jump" | "nose" | null = "jump";

  constructor(private readonly input: SkateInput) {
    super();
    input.set("jump", true);
  }

  preview() {
    const nose = this.nose || this.input.noseKey;
    const next = nose ? "nose" : "jump";
    if (this.charge && this.input.charging && this.charge !== next) {
      this.input.set(next, true);
      this.input.set(this.charge, false);
      this.charge = next;
    }
    const move = this.move;
    if (!move) return nose ? "Nollie ↓" : "Flick ↑ ↓";
    if (!nose) return moves[move];
    return move === "ollie" ? "Nollie" : "Nollie " + moves[move];
  }

  finish(cancel = false) {
    if (!this.charge) return;
    this.charge = null;
    if (!this.input.charging) return;
    const move = this.move;
    if (move && !cancel) this.input.flick(move, this.nose || this.input.noseKey);
    else this.input.cancelJump(true);
  }
}
