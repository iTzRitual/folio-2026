import { INDEX_TYPE, type IndexType } from "@/config/studyIndexType";
import { PROJECTION } from "@/config/studyProjection";
import { INDEX, type ListStudy } from "@/config/studyLists";
import type { DetailsLayout } from "@/lib/detailsLayout";

export function sectionColumn(layout: DetailsLayout, width: number, style: ListStudy) {
  const c = INDEX.body;
  const em = layout.bodyFontSize;
  const inset = c.hanging[style] * em;
  const single = style === "splice" || style === "plain" || style === "reverse";
  const pitch = Math.min(layout.projectLineHeight, layout.bodyLineHeight * (single ? c.single : c.pitch));
  const left = layout.bodyColumnOffset - inset;
  return {
    first: layout.bodyTopOffset + em / 2, pitch, heading: layout.headingFontSize, inset: 0, type: undefined,
    left, pictureX: width * c.pictureX, pictureY: layout.projectStage.block * c.pictureY,
    limit: width * c.limit, body: { lane: width * c.end - left, em, inset, note: Math.max(c.minNote, em * c.note) },
  };
}

export type SectionRow = ReturnType<typeof sectionColumn>["body"];

export function projectSpacing(first: number, pitch: number, title: number, type?: IndexType) {
  const section = type?.section;
  if (!type || !section) {
    const heading = title * PROJECTION.heading * (type?.heading ?? 1);
    const inset = type ? pitch * INDEX_TYPE.kickerOffset : 0;
    return { first, pitch, heading, inset, type };
  }
  const rhythm = Math.min(pitch, Math.max(INDEX_TYPE.rowMin, pitch * section.rhythm));
  const size = Math.min(type.size, title * section.ratio / rhythm);
  return {
    first: first + (rhythm - pitch) / 2 + pitch * section.offset,
    pitch: rhythm, heading: title, inset: 0, type: { ...type, size },
  };
}
