import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import { SPACE } from "@/config/studySpace";
import type { HeroLayoutContextType } from "@/context/HeroLayoutContext";
import { mobileComposition, type StudioDevice } from "@/lib/mobileComposition";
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

function surname(edge: number, size: number, gap: number) {
  return edge + (gap - lastStart) * size;
}

export function spaceTitle(leftX: number, rightX: number) {
  const em = (rightX - leftX) / span;
  const x = leftX - em * firstStart;
  return { em, x, surname: surname(x + firstEnd * em, em, SPACE.gap) };
}

const S = CONFIG.mobile.STUDIO;
const capCenter = karla.baseline - karla.cap / 2;

export function studioTitle(width: number, height: number, device: StudioDevice) {
  const page = mobileComposition(width, height, device);
  const { top, bottom, content, horizontal: inline, header } = page;
  const axis = page.studio?.variant !== "b";
  const spec = axis ? S.AXIS : S.TYPE;
  const area = height - top - bottom;
  const cy = top + area * .49;
  const role = Math.max(14, Math.min(24, height * .047, content * spec.role));
  const size = inline ? Math.min(content / span, area * .31)
    : Math.min(content / (lastEnd - lastStart), area * (axis ? .201 : .305));
  const cap = size * karla.cap;
  const lineWidth = size * (inline ? span : lastEnd - lastStart);
  const left = (width - lineWidth) * .5;
  const right = left + lineWidth;
  const gap = Math.min(area * spec.gap, size * .5);
  const glassHeight = inline ? size * SPACE.glass.height : Math.min(lineWidth * spec.glass, area * spec.height);
  const glassX = inline ? left + (firstEnd - firstStart + SPACE.gap * .5) * size :
    axis ? width * .5 : right - glassHeight * .51;
  const cue = header * 1.65;
  const glassY = inline ? cy - header * .4 : axis ? cy - cue : cy - (cap + gap + cue) / 2;
  const x = (axis && !inline ? (width - (firstEnd - firstStart) * size) / 2 : left) - size * firstStart;
  const y = inline ? glassY : axis ? glassY - (glassHeight + cap) / 2 - gap : glassY - role * 1.27;
  const surnameX = inline ? x + (firstEnd + SPACE.gap - lastStart) * size : left - lastStart * size;
  const surnameY = inline ? y : glassY + (glassHeight + cap) / 2 + gap + cue;
  const roleY = inline ? Math.max(y + size * .7, y + cap / 2 + role) :
    axis ? surnameY + cap / 2 + size * .26 + role * 1.38 : y + cap / 2 + role * 1.52;
  return { page, left, right, roleY, role, axis, x, y: y + karla.cap / 2 * size, size,
    surnameX, surnameY: surnameY + karla.cap / 2 * size, glassX, glassY, glassHeight };
}

function compactType(layout: HeroLayoutContextType, title: ReturnType<typeof studioTitle>) {
  const { viewport, pxTo3DWidth: unit } = layout;
  const { page, size, x, y, surnameX, surnameY, glassX, glassY, glassHeight } = title;
  const em = size * unit;
  const target = page.edge - firstStart * page.signature;
  const left = (value: number) => value * unit - viewport.width / 2;
  const top = (value: number) => viewport.height / 2 - value * unit;
  return {
    em, title,
    at(progress: number) {
      const travel = 1 - (1 - progress) ** close.ease;
      const fit = smoothstep(progress, 0, close.fit);
      const tuck = smoothstep(progress, 0, close.labels);
      const closing = smoothstep(progress, .06, close.labels);
      const middle = Math.min(size, page.content / (advance + lastEnd - firstStart));
      const font = lerp(lerp(size, middle, tuck), page.signature, fit);
      const firstX = lerp(lerp(x, page.edge - firstStart * font, tuck), target, fit);
      const firstY = lerp(y - size * karla.baseline, page.masthead, travel);
      return {
        x: left(firstX), y: top(firstY), size: font * unit, closing,
        surname: left(page.horizontal
          ? firstX + (advance + (SPACE.gap - closedGap) * (1 - closing)) * font
          : lerp(surnameX, firstX + advance * font, tuck)),
        surnameY: top(firstY + (surnameY - y) * (1 - closing)),
        glassX: left(page.horizontal
          ? firstX + (firstEnd + (SPACE.gap * .5) * (1 - closing)) * font
          : lerp(glassX, firstX + firstEnd * font, closing ** 2)),
        glassY: top(firstY + font * capCenter + (glassY - y + size * karla.cap / 2) * (1 - closing)),
        glassHeight: (page.horizontal ? font * SPACE.glass.height * (1 - closing)
          : glassHeight * (1 - smoothstep(progress, 0, close.labels * .62))) * unit,
      };
    },
  };
}

export function compose(layout: HeroLayoutContextType, device?: StudioDevice) {
  if (device && mobileComposition(layout.size.width, layout.size.height, device).compact) {
    return compactType(layout, studioTitle(layout.size.width, layout.size.height, device));
  }
  const { leftX, rightX, viewport, titleSettledBottomY, titleSettledFontSize, titleFontSize } = layout;
  const { em, x: initialX } = spaceTitle(leftX, rightX);
  const centerY = viewport.height * (.5 - SPACE.center);
  const titleY = titleSettledBottomY + titleSettledFontSize;
  const titleX = leftX - titleFontSize * CONFIG.title.VISUAL_FONT_CORRECTION_X;
  const initialY = centerY + em * capCenter;

  return {
    em, title: undefined,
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
        x, y, size, closing, surnameY: y,
        surname: surname(edge, size, gap),
        glassX: edge + gap * size / 2,
        glassY: y - size * capCenter,
        glassHeight: size * SPACE.glass.height * (1 - SPACE.glass.shrink * closing),
      };
    },
  };
}

export type Typesetting = ReturnType<typeof compose>;
export type Frame = ReturnType<Typesetting["at"]> & { type: Typesetting; entry: number; progress: number; alpha: number };
