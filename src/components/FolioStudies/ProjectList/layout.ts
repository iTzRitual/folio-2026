import { INDEX as L, type ListStyle } from "@/config/studyLists";
import { projectCaptions, projectsData } from "@/data/content";
import { measureTextWidth } from "@/lib/textMetrics";

function divide(title: string) {
  const match = / |[a-z](?=[A-Z])/.exec(title);
  const pivot = match ? match.index + 1 : Math.ceil(title.length / 2);
  return [title.slice(0, pivot).trim(), title.slice(pivot)];
}

export function projectIndex(style: ListStyle, width: number, pitch: number, ready: boolean) {
  const lane = width * L.column;
  const bold = style !== "reverse";
  const tracking = L[style].tracking;
  const note = Math.min(pitch * L.noteMax, Math.max(L.noteMin, width * L.note));
  const measure = (value: string) => measureTextWidth(value, 100, tracking, ready, bold ? 800 : 300) / 100;
  const label = (value: string) => measureTextWidth(value, note, L.noteTracking, ready);
  const inset = style === "reverse" ? pitch * L.reverse.inset
    : style === "counter" ? lane * L.counter.column
    : style === "point" ? pitch * L.point.inset : 0;
  const right = style === "reverse" ? lane - pitch * L.reverse.inset : lane;
  const gap = note * .68;
  const data = projectsData.map((item, index) => {
    const { title } = item;
    const caption = projectCaptions[item.slug];
    const lite = "litepaper" in item;
    const intro = lite ? "+ " + caption : style === "splice" || style === "reverse" ? caption : "";
    const detail = lite || !caption ? item.role : caption;
    const year = item.year.replace(" — 20", "–");
    const number = String(index + 1).padStart(2, "0");
    const [head, tail] = style === "splice" ? divide(title) : [title, ""];
    const length = measure(title);
    const start = measure(head);
    const end = measure(tail);
    const spread = tail ? start + L.splice.cap + 2 * L.splice.space + end - length : 0;
    const extra = intro ? label(intro) + gap : 0;
    const date = style === "reverse" ? label(year) + gap : 0;
    const fit = (right - inset - extra - date) / (length + spread);
    return { item, index, number, head, tail, length, start, end, spread, intro, extra, detail, year, fit };
  });
  const em = Math.min(pitch * L[style].size, ...data.map(row => row.fit));
  const digit = Math.min(pitch * L.counter.number, (lane * L.counter.column - gap * 2) /
    Math.max(...data.map(row => measure(row.number))));
  return { style, data, pitch, lane, inset, right, gap, note, em, digit, tracking, bold };
}

export type IndexLayout = ReturnType<typeof projectIndex>;
export type IndexEntry = IndexLayout["data"][number];

export function indexRow(layout: IndexLayout, row: IndexEntry, value: number, before: number, growth = value) {
  const { style, pitch, em, gap, data } = layout;
  const expansion = style === "expand" ? pitch * L.expand.extra : 0;
  const base = pitch - expansion / data.length;
  const height = base + value * expansion;
  const y = row.index * base + before * expansion + (height - pitch) / 2;
  const size = style === "expand" ? em * (L.expand.secondary + (1 - L.expand.secondary) * growth) : em;
  const lift = style === "expand" || style === "point" ? value * pitch * L[style].lift
    : style === "counter" ? pitch * L.counter.lift : 0;
  const width = (row.length + value * row.spread) * size;
  const extraX = style === "splice" ? layout.right - row.extra + gap : layout.inset + width + gap;
  const extraY = style === "splice" ? size * L.splice.raised : lift;
  return { height, y, size, lift, width, extraX, extraY };
}
