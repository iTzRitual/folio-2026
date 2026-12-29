import { CONFIG } from "@/config/constants";
import { SPACE } from "@/config/studySpace";
import type { mobileComposition, StudioDevice } from "@/lib/mobileComposition";

type Page = ReturnType<typeof mobileComposition>;
type Ink = { firstStart: number; lastStart: number; lastEnd: number };

export function stackedTitle(width: number, height: number, page: Page, safe: StudioDevice["safe"], ink: Ink) {
  const { HEADER_TARGET: cue, SAFE_GAP, STACKED: spec } = CONFIG.mobile.STUDIO;
  const top = Math.max(page.top, safe.top + cue / 2);
  const bottom = Math.max(page.bottom, safe.bottom + cue / 2);
  const edge = Math.max(page.edge, safe.side + SAFE_GAP);
  const content = width - 2 * edge;
  const { firstStart, lastStart, lastEnd } = ink;
  const wide = width > height * spec.landscape && content > spec.minColumns;
  const area = height - top - bottom;
  const center = top + area * .49;
  const gap = Math.min(28, area * .045);
  const widthLimit = wide ? Math.min(content * .61, content - spec.cueColumn - gap * 2) : content;
  const size = Math.min(widthLimit / (lastEnd - lastStart), wide ? area * .285 : Math.min(area * .224, (area - cue) * .25));
  const line = size * (lastEnd - lastStart);
  const cap = size * SPACE.karla.cap;
  const pitch = size * spec.leading;
  const role = Math.max(13, Math.min(28, line * spec.role, area * .052));
  const roleGap = Math.max(role * 1.55, size * .5);
  const caption = roleGap + role * 1.68;
  const glassHeight = wide ? Math.min(content * .29, area * .57, size * 2.2)
    : Math.min(line * spec.glass, Math.max(48, area * .29));
  const column = wide ? Math.max(glassHeight, spec.cueColumn) + gap * 2 : 0;
  const left = (width - line - column) / 2;
  const right = left + line;
  const above = Math.max(pitch, glassHeight + gap + cue);
  const start = wide ? center - (cap + pitch + caption) / 2 : center + (above - cap - caption) / 2 - pitch;
  const glassX = wide ? right + (column + gap * 2) / 2 : right - Math.max(glassHeight * .48, 54);
  const glassY = wide ? center + cue / 2 : start + pitch - gap * .67 - glassHeight / 2;
  const surnameY = start + pitch + cap;
  return {
    page, edge, stacked: true, left, right, roleY: surnameY + roleGap, role, axis: false,
    x: left - firstStart * size, y: start + cap, size, surnameX: left - lastStart * size, surnameY,
    glassX: glassX - glassHeight * SPACE.glass.offsetX,
    glassY: glassY + glassHeight * SPACE.glass.offsetY,
    glassHeight,
  };
}
