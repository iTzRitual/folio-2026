import { RAIL } from "@/config/studyRail";

const { flat, curve, drift } = RAIL.arc;

export function arcPoint(at: number, focus: number) {
  const d = Math.max(0, Math.abs(at) - flat);
  const x = Math.sign(at) * (Math.min(flat, Math.abs(at)) + d / (1 + curve * d));
  return x - focus * drift * (1 - Math.exp(-d * 4));
}

export function arcStep(pointer: number, focus: number) {
  const side = Math.sign(pointer);
  const x = Math.abs(pointer);
  if (x <= Math.abs(arcPoint(side * .5, focus))) return 0;
  return side * (x > Math.abs(arcPoint(side * 1.5, focus)) ? 2 : 1);
}
