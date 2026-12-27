import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import { SPACE } from "@/config/studySpace";
import type { HeroLayoutContextType } from "@/context/HeroLayoutContext";
import { heroContent } from "@/data/content";

const { lerp, smoothstep } = MathUtils;
const { karla, close } = SPACE;
export const [first, last] = heroContent.title.split(" ");
const firstEnd = karla.firstEnd + (first.length - 1) * karla.tracking + karla.outline;
const firstStart = karla.leftBearing - karla.outline;
const lastStart = karla.lastBearing - karla.outline;
const lastEnd = karla.lastEnd + (last.length - 1) * karla.tracking + karla.outline;
const advance = karla.firstAdvance + karla.spaceAdvance + (first.length + 1) * karla.tracking;
const closedGap = advance + lastStart - firstEnd;
const span = firstEnd - firstStart + SPACE.gap + lastEnd - lastStart;

export function compose(layout: HeroLayoutContextType) {
  const { leftX, rightX, viewport, titleSettledBottomY, titleSettledFontSize, titleFontSize } = layout;
  const em = (rightX - leftX) / span;
  const centerY = viewport.height * (.5 - SPACE.center);
  const titleY = titleSettledBottomY + titleSettledFontSize;
  const titleX = leftX - titleFontSize * CONFIG.title.VISUAL_FONT_CORRECTION_X;
  const capCenter = karla.baseline - karla.cap / 2;
  const initialY = centerY + em * capCenter;
  const initialX = leftX - em * firstStart;

  return {
    em,
    at(progress: number, entry: number) {
      const travel = 1 - (1 - progress) ** close.ease;
      const fit = smoothstep(progress, 0, close.fit);
      const closing = smoothstep(progress, close.start, close.end);
      const size = lerp(em, titleSettledFontSize, fit);
      const gap = lerp(SPACE.gap, closedGap, closing);
      const x = lerp(initialX, titleX, fit);
      const y = lerp(initialY, titleY, travel) - em * SPACE.entry.lift * (1 - entry) ** 4;
      const edge = x + firstEnd * size;
      return {
        x, y, size, closing,
        surname: edge + (gap - lastStart) * size,
        glassX: edge + gap * size / 2,
        glassY: y - size * capCenter,
      };
    },
  };
}

export type Typesetting = ReturnType<typeof compose>;
export type Frame = ReturnType<Typesetting["at"]> & { type: Typesetting; entry: number; progress: number; alpha: number };
