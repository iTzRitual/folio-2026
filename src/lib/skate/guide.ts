import type { FLIPS } from "@/config/skateTricks";
import type { StrokePoint } from "./trace";

type Scoop = "left" | "right" | "return";
export type GuideStep = "load" | Scoop | "kick" | "heel";
export const combos = [
  ["varial", "left", "kick"],
  ["varialHeel", "right", "heel"],
  ["inward", "left", "heel"],
  ["hard", "right", "kick"],
  ["doubleKick", "left", "right", "kick"],
  ["doubleHeel", "left", "right", "heel"],
  ["tre", "left", "return", "left", "kick"],
  ["laser", "right", "return", "right", "heel"],
  ["hard360", "right", "return", "right", "kick"],
  ["inward360", "left", "return", "left", "heel"],
  ["nightmare", "left", "return", "left", "right", "kick"],
  ["daydream", "right", "return", "right", "left", "heel"],
  ["tripleKick", "left", "right", "left", "kick"],
  ["tripleHeel", "left", "right", "left", "heel"],
] as const satisfies readonly [keyof typeof FLIPS, ...Scoop[], "kick" | "heel"][];

export type Combo = typeof combos[number];

export function describeSteps(steps: readonly GuideStep[], nose: boolean) {
  const edge = nose ? "top" : "bottom", finish = nose ? "lower" : "upper";
  const labels = {
    load: nose ? "Pull up" : "Pull down",
    left: "left", right: "right", return: "back to " + edge + " center",
    kick: "finish " + finish + " left", heel: "finish " + finish + " right",
  };
  return steps.map(step => labels[step]).join(", ") + ".";
}

export function previewRoute(combo: Combo, pad: boolean, nose: boolean) {
  const [, ...steps] = combo;
  const points: StrokePoint[] = [{ x: 0, y: 0 }, { x: 0, y: 1 }];
  const directions = ["load", ...steps] as const;
  const stops = [1];
  function curve(cx: number, cy: number, x: number, y: number) {
    const start = points[points.length - 1];
    for (let i = 1; i <= 8; i++) {
      const t = i / 8, s = 1 - t;
      points.push({
        x: s * s * start.x + 2 * t * s * cx + t * t * x,
        y: s * s * start.y + 2 * t * s * cy + t * t * y,
      });
    }
  }
  for (const [i, step] of steps.entries()) {
    const final = step === "kick" || step === "heel";
    const side = step === "left" || step === "kick" ? -1 : 1;
    const prev = points[points.length - 1];
    if (!pad) {
      if (final && prev.x * side < 0) curve(prev.x * .7, -.4, side, -.8);
      else if (final) points.push({ x: side, y: -.8 });
      else if (step === "return") points.push({ x: 0, y: .85 });
      else if (!prev.x) points.push({ x: side, y: i ? .72 : 1 });
      else curve(0, i === 1 ? .4 : .02, side, .86);
    } else if (final) {
      points.push({ x: Math.SQRT1_2 * side, y: -Math.SQRT1_2 });
    } else if (step === "return") {
      points.push({ x: 0, y: 1 });
    } else if (!prev.x) {
      const control = i ? .16 : .85;
      curve(control * side, control, side, 0);
    } else {
      curve(0, i === 1 ? .64 : -.47, side, 0);
    }
    stops.push(points.length - 1);
  }
  if (nose) for (const p of points) p.y *= -1;
  return { points, stops, directions, duration: .42 * directions.length };
}
