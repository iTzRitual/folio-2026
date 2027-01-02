import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import { SPACE } from "@/config/studySpace";
import type { HeroLayoutContextType } from "@/context/HeroLayoutContext";
import { mobileComposition, type StudioDevice } from "@/lib/mobileComposition";
import { heroContent } from "@/data/content";
import { stackedTitle } from "./stackedTitle";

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

export function hasStudioTitle(width: number, height: number, device: StudioDevice) {
  const page = mobileComposition(width, height, device);
  return page.compact || (device.variant === "pick" && page.tablet);
}

export function studioTitle(width: number, height: number, device: StudioDevice) {
  const page = mobileComposition(width, height, device);
  if (device.variant === "pick") {
    return stackedTitle(width, height, page, device.safe, { firstStart, lastStart, lastEnd });
  }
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
  return { page, edge: page.edge, stacked: false, left, right, roleY, role, axis, x, y: y + karla.cap / 2 * size, size,
    surnameX, surnameY: surnameY + karla.cap / 2 * size, glassX, glassY, glassHeight };
}

function compactType(layout: HeroLayoutContextType, title: ReturnType<typeof studioTitle>) {
  const { viewport, pxTo3DWidth: unit } = layout;
  const { page, edge, size, x, y, surnameX, surnameY, glassX, glassY, glassHeight } = title;
  const em = size * unit;
  const inline = page.horizontal && !title.stacked;
  const signature = page.tablet ? layout.titleSettledFontSize / unit : page.signature;
  const target = edge - firstStart * signature;
  const middle = Math.min(size, (layout.size.width - 2 * edge) / (advance + lastEnd - firstStart));
  const joined = edge - firstStart * middle;
  const masthead = page.tablet
    ? (viewport.height / 2 - layout.titleSettledBottomY - layout.titleSettledFontSize) / unit
    : page.masthead;
  const left = (value: number) => value * unit - viewport.width / 2;
  const top = (value: number) => viewport.height / 2 - value * unit;
  return {
    em, title,
    at(progress: number) {
      const travel = 1 - (1 - progress) ** close.ease;
      const fit = smoothstep(progress, 0, close.fit);
      const tuck = smoothstep(progress, 0, title.stacked ? S.STACKED.join : close.labels);
      const closing = smoothstep(progress, title.stacked ? S.STACKED.lift : .06, close.labels);
      const font = lerp(lerp(size, middle, tuck), signature, fit);
      const firstX = lerp(lerp(x, title.stacked ? joined : edge - firstStart * font, tuck), target, fit);
      const lastX = title.stacked
        ? lerp(lerp(surnameX, joined + advance * middle, tuck), target + advance * signature, fit)
        : lerp(surnameX, firstX + advance * font, tuck);
      const firstY = lerp(y - size * karla.baseline, masthead, travel);
      return {
        x: left(firstX), y: top(firstY), size: font * unit, closing,
        surname: left(inline
          ? firstX + (advance + (SPACE.gap - closedGap) * (1 - closing)) * font
          : lastX),
        surnameY: top(firstY + (surnameY - y) * (1 - closing)),
        glassX: left(inline
          ? firstX + (firstEnd + (SPACE.gap * .5) * (1 - closing)) * font
          : lerp(glassX, firstX + firstEnd * font, closing ** 2)),
        glassY: top(firstY + font * capCenter + (glassY - y + size * karla.cap / 2) * (1 - closing)),
        glassHeight: (inline ? font * SPACE.glass.height * (1 - closing)
          : glassHeight * (1 - smoothstep(progress, 0, close.labels * .62))) * unit,
      };
    },
  };
}

export function compose(layout: HeroLayoutContextType, device?: StudioDevice) {
  if (device && hasStudioTitle(layout.size.width, layout.size.height, device)) {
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
export type Frame = ReturnType<Typesetting["at"]> & {
  type: Typesetting; entry: number; progress: number; alpha: number;
  mark?: DOMRect | null; unfold?: number; wash?: number;
};

export function placeMasthead(pose: ReturnType<Typesetting["at"]>, mark: DOMRect, layout: HeroLayoutContextType, t: number) {
  const { viewport, pxTo3DWidth: unit } = layout;
  const size = mark.height * unit;
  const x = mark.x * unit - viewport.width / 2 - firstStart * size;
  const y = viewport.height / 2 - mark.y * unit;
  pose.x = lerp(pose.x, x, t);
  pose.surname = lerp(pose.surname, x + advance * size, t);
  pose.y = lerp(pose.y, y, t);
  pose.surnameY = lerp(pose.surnameY, y, t);
  pose.size = lerp(pose.size, size, t);
}
