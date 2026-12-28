import { COMPOSITION } from "@/config/studyComposition";
import { afterCopy } from "@/data/afterCopy";
import type { PrefaceMeasure } from "@/lib/detailsLayout";
import { measureTextWidth } from "@/lib/textMetrics";

export const sentence = afterCopy.original.pair;

export function prefaces(copy: typeof afterCopy.original) {
  const lead: PrefaceMeasure = ({ width, height }) => {
    const N = COMPOSITION.note;
    const em = Math.max(N.min, Math.min(N.max, width * N.size));
    const line = em * N.leading;
    return {
      em, line, lines: copy.pair, top: 0, spacing: N.tracking,
      height: line * copy.pair.length + Math.min(height * N.gap, em * 2),
    };
  };

  const carried: PrefaceMeasure = input => {
    const N = COMPOSITION.trail;
    const item = lead(input);
    const em = input.width * N.size;
    const line = em * N.leading;
    const height = Math.max(item.height, line * copy.pair.length + Math.min(input.height * COMPOSITION.note.gap, em));
    return { ...item, em, line, height };
  };

  const pause: PrefaceMeasure = ({ width, height, room, ready }) => {
    const N = COMPOSITION.interlude;
    const lines = copy.spread;
    const measure = Math.max(...lines.map(text => measureTextWidth(text, 100, N.tracking, ready) / 100));
    const em = Math.min(width * N.size, width * N.fit / measure, room * N.maxHeight);
    const line = em * N.leading;
    const top = (room - line * lines.length) * N.axis;
    return {
      em, line, lines, top, spacing: N.tracking, height: room + height * N.gap,
    };
  };

  return { lead, carried, pause };
}

export const { lead, carried, pause } = prefaces(afterCopy.original);
