import { SKATE } from "@/config/skate";
import type { SkateFlick } from "./input";

export type StrokePoint = { x: number; y: number };

const { slop, sample, sweep, side, diagonal, maxSamples } = SKATE.gesture;
export const moves: Record<SkateFlick, string> = {
  ollie: "Ollie", kickflip: "Kickflip", heelflip: "Heelflip", shove: "Pop Shove-it",
  "360": "360 Shove-it", varial: "Varial Kickflip",
};

export function readStroke(points: readonly StrokePoint[]): SkateFlick | null {
  if (points.length < 2) return null;
  const first = points[0], end = points[points.length - 1];
  let bottom = first;
  let left = first.x, right = first.x, top = first.y, distance = 0;
  let prior = first;
  for (const point of points) {
    distance += Math.hypot(point.x - prior.x, point.y - prior.y);
    left = Math.min(left, point.x);
    right = Math.max(right, point.x);
    top = Math.min(top, point.y);
    if (point.y > bottom.y) bottom = point;
    prior = point;
  }
  const width = right - left, height = bottom.y - top;
  if (Math.max(width, height) < slop) return null;
  const dx = end.x - first.x, dy = end.y - first.y;
  const pull = bottom.y - first.y, lift = bottom.y - end.y;
  if (width >= slop && height >= slop) {
    const arc = Math.max(Math.min(first.x, end.x) - left, right - Math.max(first.x, end.x));
    const loop = Math.min(width, height) > Math.max(width, height) * sweep &&
      Math.hypot(dx, dy) < Math.min(width, height) * .67 && distance > (width + height) * 1.14;
    if (loop || (arc > Math.max(slop, height * sweep) && width > height * sweep && Math.abs(dy) > height * .63))
      return "360";
    if (pull >= slop && lift <= Math.max(slop, height * .28) && Math.abs(dx) >= .55 * height &&
      points.some(p => p.y > top + height * .73 && Math.abs(p.x - first.x) < width * .31)) return "shove";
    if (pull > height * .59 && lift > height * .59 && Math.abs(dx) > height * .66 &&
      (bottom.x - first.x) / dx > .2 && (end.x - bottom.x) / dx > .2) return "varial";
  }
  const travel = pull >= slop && lift >= slop ? end.x - bottom.x : dx;
  const rise = lift >= slop ? lift : Math.abs(dy);
  if (Math.abs(travel) * side > rise) return "shove";
  if (lift < slop) return null;
  if (Math.abs(travel) > Math.max(slop / 2, rise * diagonal)) return travel < 0 ? "kickflip" : "heelflip";
  return "ollie";
}

export class FlickStroke {
  readonly points: StrokePoint[] = [];

  add(x: number, y: number) {
    const last = this.points.at(-1);
    if (last && Math.hypot(last.x - x, last.y - y) < sample) return;
    if (this.points.length >= maxSamples) {
      for (let i = 1; i < maxSamples / 2; i++) this.points[i] = this.points[i * 2];
      this.points.length = maxSamples / 2;
    }
    this.points.push({ x, y });
  }

  get move() { return readStroke(this.points); }

  get path() {
    return this.points.map(({ x, y }, i) => (i ? "L" : "M") + Math.round(x) + " " + Math.round(y)).join("");
  }
}
