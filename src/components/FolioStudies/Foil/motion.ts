import { FOIL } from "@/config/studyFoil";
import { SIGNATURE } from "@/config/studySignature";
import { mix, smooth, type SignatureLayout } from "../Entrance/signature";

type Word = SignatureLayout["first"];
const { span, first, last, gap, arc } = FOIL;

export function followReflection(value: number, loading: number, elapsed: number) {
  const dt = Math.max(0, Math.min(FOIL.stepMs, elapsed));
  const target = Math.min(1, loading / FOIL.melt[1]);
  const advance = Math.max(0, target - value) * -Math.expm1(-dt / FOIL.followMs);
  return value + Math.min(dt / FOIL.fullSweepMs, advance);
}

export function billboard({ cx, height }: SignatureLayout) {
  const width = Math.min(cx * 2 * span[0], height * span[1]);
  const a = width / first.width;
  const b = width / last.width;
  const top = (height - first.height * a - (last.height + gap) * b) / 2;
  const x = cx - width / 2;
  return {
    first: { x: x - a * first.bearing, y: top + a * first.top, size: a },
    last: { x: x - b * last.bearing, y: top + a * first.height + b * (gap + last.top), size: b },
  };
}

function glide(from: Word, to: Word, t: number, bend: number): Word {
  if (t === 1) return to;
  return {
    x: mix(from.x, to.x, t),
    y: mix(from.y, to.y, t) + bend * t * (1 - t) * 4,
    size: mix(from.size, to.size, t),
  };
}

export function foilPose(layout: SignatureLayout, reveal: number) {
  const start = billboard(layout);
  const a = smooth(reveal, ...SIGNATURE.travel.first);
  const b = smooth(reveal, ...SIGNATURE.travel.last);
  const bend = layout.height * arc;
  return {
    first: glide(start.first, layout.first, a, -bend),
    last: glide(start.last, layout.last, b, bend),
  };
}

export function printWord({ x, y, size }: Word) {
  return `translate(${x} ${y}) scale(${size / SIGNATURE.em})`;
}

export function plate({ x, y, size }: Word, spec: typeof first | typeof last) {
  const width = size * spec.atlasWidth;
  return [x, y - size * spec.atlasTop, width, width * spec.rows / 64] as const;
}
