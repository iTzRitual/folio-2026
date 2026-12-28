import { INDEX_TYPE, type IndexType } from "@/config/studyIndexType";
import { PROJECTION } from "@/config/studyProjection";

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
