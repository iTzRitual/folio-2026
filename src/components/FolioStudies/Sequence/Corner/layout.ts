import { CONFIG } from "@/config/constants";
import { CORNER } from "@/config/studyCorner";
import { projectsData } from "@/data/content";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { measureTextWidth } from "@/lib/textMetrics";
import type { DetailsLayout } from "@/lib/detailsLayout";

const tracking = CONFIG.detailsLayout.LETTER_SPACING;
const { index: list, film } = CORNER;

export function cornerLayout(layout: DetailsLayout, width: number, ready: boolean) {
  const { projectStage: stage, bodyFontSize: em, headingFontSize: heading, sections } = layout;
  const measure = (str: string, size: number) => measureTextWidth(str, size, tracking, ready);
  const lead = heading * list.lead;
  const room = sections.achievements.headingY - sections.projects.headingY - stage.travel;
  const pitch = Math.min(em * list.pitch, (room - lead - em) / projectsData.length);
  const lengths = projectsData.map(item => measure(item.title, em));
  const lane = Math.max(...lengths) + em * (list.reach + list.recoil);
  const minimum = Math.max(lane, measure(DETAILS_SECTION_HEADINGS.projects, heading));
  const widthLimit = Math.min(width * film.width, width - minimum - film.gutter * em);
  const height = Math.min(stage.block * film.height, widthLimit / film.aspect, room - em * 1.65);
  const bottom = Math.max(height, lead + pitch * lengths.length);
  const edge = width - height * film.aspect;
  const x = (width + edge) / 2;
  const left = edge - list.gap * em - lane;
  const first = Math.max(lead, (bottom - pitch * lengths.length) / 2);
  const rows = projectsData.map((item, index) => ({
    item, index, length: lengths[index], y: first + pitch * (index + .5),
  }));
  return { rows, pitch, em, heading, height, bottom, x, left, lane };
}

export type CornerLayout = ReturnType<typeof cornerLayout>;
