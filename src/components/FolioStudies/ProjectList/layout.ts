import { INDEX as L, type ListStyle } from "@/config/studyLists";
import { INDEX_TYPE, type IndexType } from "@/config/studyIndexType";
import { projectCaptions, projectsData } from "@/data/content";
import { measureTextWidth } from "@/lib/textMetrics";
import { CONFIG } from "@/config/constants";
import type { SectionRow } from "../Projection/spacing";

function divide(title: string) {
  const match = / |[a-z](?=[A-Z])/.exec(title);
  const pivot = match ? match.index + 1 : Math.ceil(title.length / 2);
  return [title.slice(0, pivot).trim(), title.slice(pivot)];
}

export function projectLane(type?: IndexType) {
  return type?.section && type.weight !== 800 ? INDEX_TYPE.column : L.column;
}

export function projectIndex(style: ListStyle, width: number, pitch: number, ready: boolean, type?: IndexType, body?: SectionRow) {
  const lane = body?.lane ?? width * projectLane(type);
  const bold = !body && (type ? type.weight === 800 : style !== "reverse");
  const weight = type?.weight ?? (bold ? 800 : 300);
  const tracking = body ? CONFIG.detailsLayout.LETTER_SPACING
    : type?.section && bold ? L[style].tracking : type?.tracking ?? L[style].tracking;
  const noteTracking = type?.noteTracking ?? L.noteTracking;
  const minimum = type ? INDEX_TYPE.noteMin : L.noteMin;
  const note = body?.note ?? Math.min(pitch * L.noteMax, Math.max(minimum, width * L.note * (type?.noteScale ?? 1)));
  const measure = (value: string) => measureTextWidth(value, 100, tracking, ready, weight, type?.family) / 100;
  const label = (value: string) => measureTextWidth(value, note, noteTracking, ready);
  const inset = body ? body.inset : style === "reverse" ? pitch * L.reverse.inset
    : style === "counter" ? lane * L.counter.column
    : style === "point" ? pitch * L.point.inset : 0;
  const right = style === "reverse" ? lane - inset : lane;
  const gap = note * (body ? L.body.gap : type ? INDEX_TYPE.gap : .68);
  const paired = body ? style === "point" || style === "expand" : type?.caption === "pair";
  const dated = style === "reverse" || type?.caption === "caps";
  const margin = type ? lane * INDEX_TYPE.sideBearing : 0;
  const baseline = type?.section ? INDEX_TYPE.compactCaption : type ? INDEX_TYPE.captionOffset : style === "point" ? L.point.baseline
    : style === "expand" ? L.expand.baseline : L.counter.baseline;
  const data = projectsData.map((item, index) => {
    const { title } = item;
    const caption = projectCaptions[item.slug];
    const lite = "litepaper" in item;
    const intro = lite ? "+ " + caption : style === "splice" || (style === "reverse" && !body) ? caption : "";
    const description = lite || !caption ? item.role : caption;
    const year = item.year.replace(" — 20", "–");
    const credit = paired ? description + "\u2002/\u2002" + year : description;
    const detail = type?.caption === "caps" ? credit.toUpperCase() : credit;
    const number = String(index + 1).padStart(2, "0");
    const [head, tail] = style === "splice" ? divide(title) : [title, ""];
    const length = measure(title);
    const start = measure(head);
    const end = measure(tail);
    const spread = tail ? start + L.splice.cap + 2 * L.splice.space + end - length : 0;
    const extra = intro ? label(intro) + gap : 0;
    const date = dated ? label(year) + gap : 0;
    const fit = (right - inset - extra - date - margin) / (length + spread);
    return { item, index, number, head, tail, length, start, end, spread, intro, extra, detail, year, fit };
  });
  const em = Math.min(body?.em ?? pitch * (type?.size ?? L[style].size), ...data.map(row => row.fit));
  const digit = body ? body.em * L.body.figure : Math.min(pitch * L.counter.number, (lane * L.counter.column - gap * 2) /
    Math.max(...data.map(row => measure(row.number))));
  return {
    style, data, pitch, lane, inset, right, gap, note, em, digit, tracking, bold,
    type, weight, noteTracking, paired, dated, body, captionOffset: body ? em * L.body.caption : pitch * baseline,
  };
}

export type IndexLayout = ReturnType<typeof projectIndex>;
export type IndexEntry = IndexLayout["data"][number];

export function indexRow(layout: IndexLayout, row: IndexEntry, value: number, before: number, growth = value) {
  const { style, pitch, em, gap, data } = layout;
  const expansion = style === "expand" ? pitch * L.expand.extra : 0;
  const base = pitch - expansion / data.length;
  const height = base + value * expansion;
  const y = row.index * base + before * expansion + (height - pitch) / 2;
  const size = style === "expand" && !layout.body ? em * (L.expand.secondary + (1 - L.expand.secondary) * growth) : em;
  const lift = layout.body ? 0 : style === "expand" || style === "point" ? value * pitch * L[style].lift
    : style === "counter" ? pitch * L.counter.lift : 0;
  const width = (row.length + value * row.spread) * size;
  const extraX = style === "splice" ? layout.right - row.extra + gap : layout.inset + width + gap;
  const suffix = layout.type?.caption === "caps" ? size * INDEX_TYPE.suffixLift : 0;
  const raise = layout.body || (layout.type?.section && !layout.bold) ? INDEX_TYPE.raise : L.splice.raised;
  const extraY = style === "splice" ? size * raise : lift + suffix;
  return { height, y, size, lift: lift + (layout.type?.shift ?? 0) * size, width, extraX, extraY };
}
