import { MathUtils } from "three";
import { RAIL } from "@/config/studyRail";

const F = RAIL.fold;
const { smoothstep, clamp, lerp } = MathUtils;

function crease(at: number) {
  const d = Math.abs(at);
  if (d <= .5) return lerp(F.spine, 1, smoothstep(d, 0, .5));
  if (d < 1.5) return lerp(1, F.valley, smoothstep(d, .5, 1.5));
  return lerp(F.valley, F.tip, smoothstep(d, 1.5, 2));
}

export function foldEdge(at: number, x: number, speed: number) {
  const d = Math.abs(at);
  const a = Math.min(d, .5);
  const b = clamp(d - .5, 0, 1);
  const c = clamp((d - 1.5) * 2, 0, 1);
  const focus = smoothstep(x * Math.sign(at), .34, .86);
  const expand = focus * F.expand * smoothstep(d, 0, .5) * (1 - smoothstep(d, .5, 1.65));
  const take = smoothstep(Math.abs(speed), 0, 1);
  const squeeze = (1 - smoothstep(d, .5, 2)) * take;
  const opening = a + b * F.wing + c * (.5 - F.wing) - expand;
  const offset = Math.sign(at) * opening * (1 - F.compress * squeeze);
  const scale = crease(at) - squeeze * F.dip + expand * .52;
  const lift = Math.sin(at * Math.PI) * take * F.lift * Math.sign(speed);
  return { offset, scale, lift };
}

export function foldStep(pointer: number, focus: number, speed: number) {
  const side = Math.sign(pointer);
  const x = Math.abs(pointer);
  if (x > 1 || x <= Math.abs(foldEdge(.5 * side, focus, speed).offset)) return 0;
  return side * (x > Math.abs(foldEdge(1.5 * side, focus, speed).offset) ? 2 : 1);
}
