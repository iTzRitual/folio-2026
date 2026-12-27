import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import { OPTIC } from "@/config/studyOptic";
import { RELAY } from "@/config/studyRelay";
import { projectsData } from "@/data/content";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { fitCvFilm } from "@/lib/cvPreview";
import { projectProjection } from "@/lib/projectGallery";
import { measureTextWidth } from "@/lib/textMetrics";

const { lerp, smoothstep } = MathUtils;
const S = RELAY.strip;
const C = CONFIG.cvProjects;

function clearance(layout: DetailsLayout, ready: boolean) {
  const { bodyFontSize, bodyColumnOffset, bodyMaxWidth, skillsInset, sectionLines } = layout;
  const longest = Math.max(...sectionLines.experience.map(text =>
    measureTextWidth(text, bodyFontSize, CONFIG.detailsLayout.LETTER_SPACING, ready)));
  const right = bodyColumnOffset + bodyMaxWidth - skillsInset;
  const room = right - bodyColumnOffset - longest;
  const padding = bodyFontSize * S.clearance;
  const inset = Math.max(0, bodyFontSize * S.minimum + padding * 2 - room);
  return { inset, center: right - (room + inset) / 2, available: room + inset - padding * 2 };
}

export function experienceInset(layout: DetailsLayout, ready: boolean) {
  return ready ? clearance(layout, ready).inset : 0;
}

export function stripLayout(layout: DetailsLayout, width: number, height: number, ready: boolean) {
  const { center, available } = clearance(layout, ready);
  const gap = S.gap * width;
  const tab = Math.max(S.minTab, width * S.tab);
  const strip = Math.min(width * S.width, height * S.height * CONFIG.projectPreview.ASPECT + (projectsData.length - 1) * (tab + gap));
  const opened = strip - (projectsData.length - 1) * (tab + gap);
  const h = Math.min(height * S.height, opened / CONFIG.projectPreview.ASPECT);
  const slit = Math.min(h * S.narrow, available);
  return {
    middle: height / 2, height: h, tab, gap, opened, center, slit, strip,
    start: layout.sideOutset + width - strip,
    y: height * S.top + h / 2,
    label: width * S.label,
    labelGap: height * S.labelGap,
  };
}

export function relayPath(
  strip: ReturnType<typeof stripLayout>, stage: DetailsLayout["projectStage"],
  p: number, fold: number, bottom: number, origin: number, shift: number, reduced: boolean,
) {
  const width = stage.previewWidth;
  const height = width / CONFIG.projectPreview.ASPECT;
  const fit = fitCvFilm(stage, stage.previewTop - shift - height / 2, height, fold, bottom);
  const margin = stage.fontSize * C.FOLD_GAP_EM;
  const previewStart = stage.previewStart ?? -stage.first;
  const free = bottom - margin - previewStart;
  const spread = strip.middle * 2 * S.spread;
  const expand = smoothstep(free, strip.height + margin, Math.max(height, strip.height) + spread);
  const join = reduced ? Number(expand >= 1) : expand;
  const pass = reduced ? join : smoothstep(p, ...S.gather);
  const descend = reduced ? join : smoothstep(p, ...S.descend);
  const start = origin + (strip.y - strip.middle) / projectProjection;
  const landing = bottom - margin - strip.height / 2;
  const y = lerp(start, landing, descend);
  const h = lerp(strip.height, height, join);
  const stripTop = y - strip.height / 2;
  const top = Math.min(bottom - margin - h, lerp(stripTop, fit.top, join));
  const opening = Math.min(join, smoothstep(Math.max(stripTop, top), previewStart, previewStart + spread));
  const scale = join < 1 ? 1 : MathUtils.clamp(1 + fit.room / height, 0, 1);
  return {
    x: lerp(strip.center, stage.previewX, opening),
    y: top + h * scale / 2,
    height: h * scale,
    width: lerp(strip.slit, width, opening) * scale,
    scale,
    pass, join, room: Math.min(stage.block - fold, fit.room + height * (1 - OPTIC.MIN_FOLD_SCALE)),
  };
}
