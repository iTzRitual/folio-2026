import { CONFIG } from "@/config/constants";
import { SEQUENCE as S, type Sequence } from "@/config/studySequence";
import { projectCaptions, projectsData } from "@/data/content";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { measureTextWidth } from "@/lib/textMetrics";

const tracking = CONFIG.detailsLayout.LETTER_SPACING;
const count = projectsData.length;

export function sequenceLayout(layout: DetailsLayout, width: number, ready: boolean, mode: Sequence) {
  const { bodyFontSize: base, bodyColumnOffset: indent, headingFontSize: heading, projectStage: stage } = layout;
  const { index: plan } = S;
  const span = width - indent;
  const available = layout.sections.achievements.headingY - layout.sections.projects.headingY - stage.travel;
  const horizontal = mode === "panorama";
  const labels = projectsData.map(item => {
    const title = item.title;
    const lite = "litepaper" in item;
    const suffix = projectCaptions[item.slug] || item.role;
    const note = (lite ? "+ " : "") + suffix;
    const size = (word: string) => measureTextWidth(word, 100, tracking, ready) / 100;
    return { item, title, note, lite, measure: size(title), caption: size(note) };
  });
  const units = labels.reduce((sum, label) => sum + label.measure, 0);
  const em = horizontal ? Math.min(base, span / (units + plan.gap * (count - 1))) : base;
  const small = Math.max(plan.minNote, em * plan.note);
  const gap = (span - em * units) / (count - 1);
  const pitch = em * plan.row;
  let cursor = indent;
  const rows = labels.map((label, index) => {
    const text = label.measure * em;
    const x = horizontal ? cursor : 0;
    const y = horizontal ? heading * .4 : heading * 2.26 + index * pitch;
    const caption = Math.min(label.caption * small, horizontal ? Math.max(text + gap * .88, text) : indent - em);
    const offset = horizontal ? Math.min(0, width - x - caption) : 0;
    const size = caption / label.caption;
    const hit = horizontal ? Math.max(text, caption + offset) : indent - em * 2;
    cursor += text + gap;
    return { ...label, index, text, caption, x, y, offset, hit, size };
  });
  const top = horizontal ? em * S.panorama.filmTop : 0;
  const aspect = S[mode].aspect;
  const maxWidth = horizontal ? width * S.panorama.limit : span;
  const filmWidth = Math.min(maxWidth, Math.min(available - top - base * 1.65, stage.block * S[mode].height) * aspect);
  const filmHeight = filmWidth / aspect;
  const x = horizontal ? width / 2 : width - filmWidth / 2;
  return { rows, em, pitch, tracking, horizontal, heading, x, top, filmWidth, filmHeight, bottom: top + filmHeight };
}

export type SequenceLayout = ReturnType<typeof sequenceLayout>;
