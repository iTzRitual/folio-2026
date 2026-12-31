import { DETAILS_SECTION_KEYS, type DetailsSectionKey } from "@/data/detailsContent";
import type { DetailsLayout } from "./detailsLayout";
import { scrollTimeline } from "./scrollLoop";

export interface ReadingPage {
  width: number;
  height: number;
  layout: DetailsLayout;
}

export function readingTarget({ height, layout }: ReadingPage, section: DetailsSectionKey, offset = 0, project?: number) {
  const { transition, revealStart } = scrollTimeline(height, layout.overflow / height, false);
  const { headingY, bodyY } = layout.sections[section];
  const stage = layout.projectStage;
  const y = project === undefined
    ? Math.max(headingY, bodyY + offset - layout.usableHeight)
    : headingY + project * stage.step - (stage.rail?.flow?.focus ?? 0);
  return Math.round(Math.min(revealStart, transition + y));
}

function lineOffset(lines: string[], next: string[], line: number) {
  const count = (text: string) => text.replace(/\s/g, "").length;
  const row = Math.floor(line);
  let letters = 0;
  for (let i = 0; i < row; i++) letters += count(lines[i] ?? "");
  for (let i = 0; i < next.length; i++) {
    letters -= count(next[i]);
    if (letters < 0) return i + line - row;
  }
  return next.length;
}

export function readingPosition(from: ReadingPage, to: ReadingPage, y: number, active = -1) {
  const old = from.layout;
  const next = to.layout;
  const a = scrollTimeline(from.height, old.overflow / from.height, false);
  const b = scrollTimeline(to.height, next.overflow / to.height, false);
  if (y <= a.transition) return y * b.transition / a.transition;
  if (y >= a.desk - 1) return;
  if (y > a.revealStart + 1) return b.revealStart + (y - a.revealStart) * b.reveal / a.reveal;
  if (Math.abs(y - a.transition - old.sections.bio.headingY) < 1) return b.transition + next.sections.bio.headingY;
  if (Math.abs(y - a.revealStart) <= 3) return Math.floor(b.revealStart) - 1;
  const at = y - a.transition;
  if (active >= 0 && from.width !== to.width) {
    const stage = next.projectStage;
    const start = old.sections.projects.headingY;
    const focus = old.projectStage.rail?.flow?.focus ?? 0;
    const local = at - start + focus;
    if (local >= -1 && local <= old.projectStage.travel + 1) {
      return b.transition + next.sections.projects.headingY + active * stage.step - (stage.rail?.flow?.focus ?? 0);
    }
  }
  const interpolate = (start: number, end: number, target: number, limit: number) =>
    b.transition + target + (limit - target) * (at - start) / Math.max(1, end - start);
  for (const [i, key] of DETAILS_SECTION_KEYS.entries()) {
    const section = old.sections[key];
    const dest = next.sections[key];
    const following = DETAILS_SECTION_KEYS[i + 1];
    const end = following ? old.sections[following].headingY : old.overflow;
    const limit = following ? next.sections[following].headingY : next.overflow;
    if (at >= end) continue;
    if (key === "projects") {
      const travel = section.headingY + old.projectStage.travel;
      const target = dest.headingY + next.projectStage.travel;
      if (at <= travel + 1) {
        return interpolate(section.headingY, travel, dest.headingY, target);
      }
      return interpolate(travel, end, target, limit);
    }
    if (at <= section.bodyY) return interpolate(section.headingY, section.bodyY, dest.headingY, Math.min(dest.bodyY, next.overflow));
    if (key === "experience" && at < section.bottomY) {
      const lower = section.bodyY + old.experience.lower;
      const target = dest.bodyY + next.experience.lower;
      return at <= lower
        ? interpolate(section.bodyY, lower, dest.bodyY, target)
        : interpolate(lower, section.bottomY, target, dest.bottomY);
    }
    if (key === "education" && at < section.bottomY) {
      const lower = section.bodyY + old.qualifications.education.links[1].heading.y;
      const target = dest.bodyY + next.qualifications.education.links[1].heading.y;
      return at <= lower
        ? interpolate(section.bodyY, lower, dest.bodyY, target)
        : interpolate(lower, section.bottomY, target, dest.bottomY);
    }
    if ((key === "achievements" || key === "skills") && at < section.bottomY) {
      return interpolate(section.bodyY, section.bottomY, dest.bodyY, dest.bottomY);
    }
    if (key === "bio") {
      return interpolate(section.bodyY, old.overflow, Math.min(dest.bodyY, next.overflow), next.overflow);
    }
    if (at < section.bottomY) {
      const line = (at - section.bodyY) / old.bodyLineHeight;
      const offset = from.width === to.width ? line : lineOffset(old.sectionLines[key], next.sectionLines[key], line);
      return b.transition + Math.min(next.overflow, dest.bodyY + offset * next.bodyLineHeight);
    }
    return interpolate(section.bottomY, end, dest.bottomY, limit);
  }
  return b.revealStart;
}
