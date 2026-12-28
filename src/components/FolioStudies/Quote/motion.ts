import { MathUtils } from "three";
import { QUOTE, QUOTE_MOTION, type QuoteStudy } from "@/config/studyQuote";
import { heroContent } from "@/data/content";
import { detailsEntryOffset, type PrefaceMeasure } from "@/lib/detailsLayout";
import { measureTextWidth } from "@/lib/textMetrics";

const words = heroContent.subtitle.split(" ");

export function strongLine(study: QuoteStudy, row: number) {
  return QUOTE[study].bold.some(i => i === row);
}

export function quoteMeasure(study: QuoteStudy): PrefaceMeasure {
  const spec = QUOTE[study];
  const ends = [...spec.breaks, words.length];
  const lines = ends.map((end, i) => words.slice(ends[i - 1] ?? 0, end).join(" "));
  const spacing = spec.tracking;
  return ({ width, height, ready }) => {
    const longest = Math.max(...lines.map((text, i) =>
      measureTextWidth(text, 100, spacing, ready, strongLine(study, i) ? 800 : 300) / 100,
    ));
    const em = Math.min(width * spec.fit / longest, height * spec.em);
    const line = em * spec.leading;
    const top = spec.top * height;
    const block = top + lines.length * line + (spec.gap + spec.hold) * height;
    return { lines, spacing, em, line, top, height: block };
  };
}

export function quoteDistance(progress: number, after: number) {
  return after - detailsEntryOffset(1, progress);
}

export function quoteLift(study: QuoteStudy, progress: number, distance: number) {
  const { lead, hold } = QUOTE[study];
  const arrival = lead * 2 * progress * (1 - progress) ** 2;
  const settle = MathUtils.smoothstep(distance, -hold - QUOTE_MOTION.settle, hold);
  return arrival - hold * settle;
}

export function quoteInk(study: QuoteStudy, row: number, distance: number) {
  const { from, to, breaks, overlap } = QUOTE[study];
  if (distance <= from) return 0;
  if (distance >= to) return 1;
  const stride = 1 - overlap;
  const t = (distance - from) / (to - from);
  return MathUtils.clamp(t * (1 + breaks.length * stride) - row * stride, 0, 1);
}
