import { CONFIG } from "@/config/constants";
import { SEQUENCE as S, type IndexSequence } from "@/config/studySequence";
import { projectsData } from "@/data/content";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { measureTextWidth } from "@/lib/textMetrics";

const tracking = CONFIG.detailsLayout.LETTER_SPACING;
const count = projectsData.length;

export function sequenceLayout(layout: DetailsLayout, width: number, ready: boolean, mode: IndexSequence) {
  const { bodyFontSize: base, bodyColumnOffset: indent, headingFontSize: heading, projectStage: stage } = layout;
  const { index: plan } = S;
  const span = width - indent;
  const available = layout.sections.achievements.headingY - layout.sections.projects.headingY - stage.travel;
  const horizontal = mode === "panorama";
  const labels = projectsData.map(item => ({
    item,
    title: item.title,
    measure: measureTextWidth(item.title, 100, tracking, ready) / 100,
  }));
  const units = labels.reduce((sum, label) => sum + label.measure, 0);
  const em = horizontal ? Math.min(base, span / (units + plan.gap * (count - 1))) : base;
  const gap = (span - em * units) / (count - 1);
  const folded = mode === "match";
  const pitch = em * (folded ? S.match.fold : plan.row);
  const top = horizontal ? em * S.panorama.filmTop : 0;
  const aspect = S[mode].aspect;
  const maxWidth = horizontal ? width * S.panorama.limit : span;
  const filmWidth = Math.min(maxWidth, Math.min(available - top - base * 1.65, stage.block * S[mode].height) * aspect);
  const filmHeight = filmWidth / aspect;
  const lane = width - filmWidth - em * S.match.foldInset;
  let cursor = indent;
  const rows = labels.map((label, index) => {
    const text = label.measure * em;
    const x = horizontal ? cursor : 0;
    const y = horizontal ? heading * .4 : heading * 2.26 + index * pitch;
    const hit = horizontal ? text : lane;
    cursor += text + gap;
    return { ...label, index, text, x, y, hit };
  });
  const x = horizontal ? width / 2 : width - filmWidth / 2;
  return { rows, em, pitch, tracking, horizontal, folded, heading, x, top, filmWidth, filmHeight, bottom: top + filmHeight };
}

export type SequenceLayout = ReturnType<typeof sequenceLayout>;
