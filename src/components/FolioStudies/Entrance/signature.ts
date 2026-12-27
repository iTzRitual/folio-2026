import { OFFSET } from "@/config/studyOffset";
import { calculateHeroSafeZone } from "@/lib/heroSafeZone";

export function range(t: number, start = 0, end = 1) {
  return Math.min(1, Math.max(0, (t - start) / (end - start)));
}

export function smooth(t: number, start = 0, end = 1) {
  const x = range(t, start, end);
  return x * x * (3 - 2 * x);
}

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function typeset(viewportWidth: number, viewportHeight: number) {
  const { marginX } = calculateHeroSafeZone({ viewportWidth, viewportHeight });
  const width = viewportWidth - marginX * 2;
  const first = width * OFFSET.firstSize;
  const last = width * OFFSET.lastSize;
  const baseline = viewportHeight * OFFSET.firstBaseline;
  return {
    width, height: viewportHeight, cx: viewportWidth / 2, cy: viewportHeight / 2,
    first: { x: marginX - first * OFFSET.karlaBearing, y: baseline, size: first },
    last: {
      x: marginX + width * OFFSET.inset - last * OFFSET.karlaBearing,
      y: baseline + last * OFFSET.linePitch,
      size: last,
    },
  };
}

export type SignatureLayout = ReturnType<typeof typeset>;
