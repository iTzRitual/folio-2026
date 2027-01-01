import { coursesData, experienceData, thesisAppendix } from "@/data/content";
import { DETAILS_SECTION_KEYS } from "@/data/detailsContent";
import { measureExperience } from "../experienceLayout";
import { measureQualifications } from "../qualificationsLayout";
import { appendixBounds } from "../appendixMotion";
import { keyStrip } from "../toolkitLayout";
import type { Box } from "./items";

export const pad = { x: 22, y: 133, width: 692, height: 692 * keyStrip.height / keyStrip.width };
export const skillRects = keyStrip.keys.map(key => {
  const scale = pad.width / keyStrip.width;
  return { x: pad.x + scale * key.left, y: pad.y + scale * key.top, width: key.width * scale, height: key.height * scale };
});

export const inset = 31;
export const sidebarItem = (index: number) => ({
  x: 24, y: 92 + 62 * index + 39 * Math.max(0, index - DETAILS_SECTION_KEYS.length + 1), width: 262, height: 58,
});
export const measure = 736 - 2 * inset;
type Article = "experience" | "achievements" | "education" | "courses";

type Qualifications = ReturnType<typeof measureQualifications>;
type Body = ReturnType<typeof measureExperience> | Qualifications[keyof Qualifications];

function compose(section: Article, ready: boolean) {
  function bodyAt(em: number): Body {
    return section === "experience" ? measureExperience(measure, em, false, ready)
      : measureQualifications(measure, em, ready)[section];
  }
  let em = { experience: 21, achievements: 32, education: 20, courses: 22 }[section];
  let body = bodyAt(em);
  while (em > 14 && (body.height > 437 || ("lower" in body && body.marks[1].y !== body.marks[2].y))) {
    em -= .5;
    body = bodyAt(em);
  }
  const top = 103 + Math.max(0, 437 - body.height) * .32;
  const targets: { id: string; box: Box }[] = [];
  let expanded: Box | undefined;
  const add = (id: string, r: Box) => targets.push({ id, box: { ...r, x: r.x + inset, y: r.y + top } });
  if ("lower" in body) {
    for (const [i, mark] of body.marks.entries()) {
      if (!("href" in experienceData[i])) continue;
      const right = i === 1 ? body.marks[2].x : measure;
      add("row-" + i, { x: mark.x, y: mark.y - 6, width: right - mark.x, height: mark.size + 12 });
    }
  } else {
    for (const [i, link] of body.links.entries()) {
      const index = section === "courses" ? coursesData.findIndex(course => course.href === link.href) : i;
      if (link.appendix) {
        const box = link.appendix;
        add("appendix", box);
        const r = appendixBounds(box, true);
        expanded = { x: inset + box.x + r.left, y: top + box.y + r.top, width: r.width, height: r.height };
      }
      const box = link.thesis
        ? { x: 0, y: link.heading.y, width: measure, height: link.action.y + link.action.height - link.heading.y }
        : { ...link.action, width: measure - link.action.x };
      add("row-" + index, box);
    }
  }
  return { body, top, targets, expanded };
}

export const appendix = { id: "appendix", label: thesisAppendix.project.title + " · " + thesisAppendix.description, href: thesisAppendix.href };
const pages = new Map<Article, ReturnType<typeof compose>>();

export function article(section: Article) {
  const cached = pages.get(section);
  if (cached) return cached;
  const ready = typeof document !== "undefined" && document.fonts.status === "loaded";
  const page = compose(section, ready);
  if (ready) pages.set(section, page);
  return page;
}
