import type { FLIPS } from "@/config/skateTricks";
import type { StrokePoint } from "./trace";

export const flicks = ["ollie", "kickflip", "heelflip", "shove", "frontShove", "360", "front360"] as const;
export type Flick = typeof flicks[number];
type Scoop = "left" | "right" | "return";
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
export type Gesture = Flick | Combo;
export type Device = "keyboard" | "pad" | "touch";

export function guideDevice(pad: boolean, keyboard: boolean, coarse: boolean): Device {
  return pad ? "pad" : coarse && !keyboard ? "touch" : "keyboard";
}

export function moveOf(gesture: Gesture) {
  return typeof gesture === "string" ? gesture : gesture[0];
}

function flickRoute(move: Flick, pad: boolean, nose: boolean) {
  const sign = nose ? -1 : 1;
  const side = flickSide(move);
  const shove = move === "shove" || move === "frontShove";
  const spin = move === "360" || move === "front360";
  const points: StrokePoint[] = [];
  const stops: number[] = [];
  function add(x: number, y: number) {
    points.push({ x, y: sign * y });
  }
  add(0, 0);
  if (pad || (shove && nose)) {
    add(0, 1);
    stops.push(1);
  }
  if (spin || (shove && pad)) {
    for (let i = 1; i <= (spin ? 16 : 8); i++) {
      const angle = Math.PI * i / 16;
      add(side * Math.sin(angle), Math.cos(angle) - (pad ? 0 : 1));
    }
  } else if (shove) add(side, nose ? 1 : 0);
  else if (move === "ollie") add(0, -1);
  else if (pad) add(side * Math.SQRT1_2, -Math.SQRT1_2);
  else add(side, -1);
  stops.push(points.length - 1);
  const directions = stops.length === 2 ? ["load", move] : [move];
  return { points, stops, directions, duration: pad && move === "ollie" ? .48 : .85 };
}

function flickSide(move: Flick) {
  return move === "heelflip" || move === "frontShove" || move === "front360" ? 1 : -1;
}

export function describeGesture(gesture: Gesture, pad: boolean, nose: boolean) {
  const load = nose ? "up" : "down", pop = nose ? "down" : "up";
  const edge = nose ? "top" : "bottom", finish = nose ? "bottom" : "top";
  const start = pad ? "Pull " + load + ", then " : "";
  if (typeof gesture !== "string") {
    const [, ...steps] = gesture;
    const last = steps.pop() === "kick" ? "left" : "right";
    const scoops = steps.map(step => step === "return" ? "back to " + edge + " center" : step);
    return "Pull " + load + ", " + scoops.join(", ") + ". Flick to the " + finish + " " + last + ".";
  }
  const side = flickSide(gesture) === 1 ? "right" : "left";
  switch (gesture) {
    case "ollie": return pad ? start + "flick straight " + pop + "." : "Flick straight " + pop + ".";
    case "kickflip": case "heelflip":
      return (pad ? start + "flick" : "Flick") + " diagonally " + pop + " and " + side + ".";
    case "shove": case "frontShove":
      return pad ? start + "roll along the rim to the " + side + "."
        : nose ? "Pull up, then flick straight " + side + "." : "Flick straight " + side + ".";
    case "360": case "front360":
      return (pad ? start + "sweep" : "Sweep") + " a half circle " + side + " to the " + finish + ".";
  }
}

export function previewRoute(gesture: Gesture, pad: boolean, nose: boolean) {
  return typeof gesture === "string" ? flickRoute(gesture, pad, nose) : comboRoute(gesture, pad, nose);
}

export function strokeBeats({ points, stops }: ReturnType<typeof previewRoute>) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = lengths[lengths.length - 1];
  const load = stops.length > 1 ? lengths[stops[0]] / total : 0;
  const flick = stops.length > 1 ? lengths[stops[stops.length - 2]] / total : 0;
  return { load, flick };
}

function comboRoute(combo: Combo, pad: boolean, nose: boolean) {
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
