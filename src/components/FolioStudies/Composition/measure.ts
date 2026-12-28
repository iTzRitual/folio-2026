import { COMPOSITION } from "@/config/studyComposition";
import { heroContent } from "@/data/content";
import type { PrefaceMeasure } from "@/lib/detailsLayout";
import { measureTextWidth } from "@/lib/textMetrics";

const words = heroContent.subtitle.split(" ");
export const sentence = [words.slice(0, 5).join(" "), words.slice(5).join(" ")];
const pauses = [words.slice(0, 4), words.slice(4, 7), words.slice(7)].map(row => row.join(" "));

export const lead: PrefaceMeasure = ({ width, height }) => {
  const N = COMPOSITION.note;
  const em = Math.max(N.min, Math.min(N.max, width * N.size));
  const line = em * N.leading;
  return {
    em, line, lines: sentence, top: 0, spacing: N.tracking,
    height: line * sentence.length + Math.min(height * N.gap, em * 2),
  };
};

export const carried: PrefaceMeasure = input => {
  const N = COMPOSITION.trail;
  const item = lead(input);
  const em = input.width * N.size;
  return { ...item, em, line: em * N.leading };
};

export const pause: PrefaceMeasure = ({ width, height, room, ready }) => {
  const N = COMPOSITION.interlude;
  const measure = Math.max(...pauses.map(text => measureTextWidth(text, 100, N.tracking, ready) / 100));
  const em = Math.min(width * N.size, width * N.fit / measure, room * N.maxHeight);
  const line = em * N.leading;
  const top = (room - line * pauses.length) * N.axis;
  return {
    em, line, lines: pauses, top, spacing: N.tracking, height: room + height * N.gap,
  };
};
