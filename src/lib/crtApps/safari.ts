import {
  achievementsData, bioData, contactMessages, coursesData, educationData, experienceData, heroContent, projectsData, skillsData,
} from "@/data/content";
import { DETAILS_SECTION_HEADINGS, DETAILS_SECTION_KEYS, type DetailsSectionKey } from "@/data/detailsContent";
import { documents } from "./finder/files";
import { drawSafariPreview, type PreviewSource } from "./safariPreview";
import type { AppItem, Box } from "./items";

type Story = { title: string; caption: string; image?: string; href?: string; date?: string };
type Article = { rows: Story[]; height: number };
type ReaderView = PreviewSource & {
  hover: string | null;
  focus: string | null;
};

const articles: Record<DetailsSectionKey, Article> = {
  experience: { height: 118, rows: experienceData.map(item => ({
    title: item.company, image: item.logo, date: item.duration, href: "href" in item ? item.href : undefined,
    caption: "story" in item ? item.story.map(part => part.lead + " " + part.focus).join(" ") : item.position,
  })) },
  projects: { height: 92, rows: projectsData.map(item => ({
    title: item.title, caption: item.credit, image: item.preview, href: item.slug === "folio-2026" ? "/projects/folio-2026" : item.link,
  })) },
  achievements: { height: 278, rows: achievementsData.map(item => ({
    title: item.project, caption: item.name + "\n" + item.rank + " · " + item.year + "\n\n" + item.description, href: item.link,
  })) },
  skills: { height: 66, rows: skillsData.map(item => ({ title: item.label, caption: item.focus })) },
  education: { height: 218, rows: educationData.map(item => ({
    title: item.field, date: item.year, image: "/theses/" + item.id + ".webp", href: "/theses/" + item.file + ".pdf",
    caption: item.specialization + "\n" + item.institution + "\n\n" + item.title,
  })) },
  courses: { height: 66, rows: coursesData.map(item => ({
    title: "short" in item ? item.short : item.title, date: item.date, caption: item.issuer, href: item.href ?? undefined,
  })) },
  bio: { height: 480, rows: [{ title: heroContent.title, caption: bioData.join("\n\n"), image: contactMessages.portrait }] },
};

const navigation = DETAILS_SECTION_KEYS.map((section, index) => ({
  id: "section-" + section, label: DETAILS_SECTION_HEADINGS[section], section,
  x: 24, y: 223 + 55 * index, width: 262, height: 52,
}));
const open = { id: "read", x: 815, y: 10, width: 203, height: 48 };
const rowRect = (section: DetailsSectionKey, index: number) => ({
  x: 312, y: 152 + index * articles[section].height, width: 702, height: articles[section].height,
});

export function readerItems(section: DetailsSectionKey): AppItem[] {
  const index = DETAILS_SECTION_KEYS.indexOf(section);
  const items: AppItem[] = [];
  if (index > 0) items.push({ id: "previous", label: "Previous section", section: DETAILS_SECTION_KEYS[index - 1], x: 116, y: 10, width: 46, height: 48 });
  if (index < DETAILS_SECTION_KEYS.length - 1) items.push({ id: "next", label: "Next section", section: DETAILS_SECTION_KEYS[index + 1], x: 164, y: 10, width: 46, height: 48 });
  items.push(...navigation, { ...open, label: "Open " + DETAILS_SECTION_HEADINGS[section] + " in portfolio" });
  articles[section].rows.forEach(({ href, title }, i) => {
    if (!href) return;
    const target = section === "education" ? { file: documents[i + 1] } : { href };
    items.push({ id: "row-" + i, label: title, ...target, ...rowRect(section, i) });
  });
  return items;
}

export function readerText(section: DetailsSectionKey) {
  return articles[section].rows.map(row => [row.title, row.date, row.caption].filter(Boolean).join(" · "));
}

const system = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const ink = "#161617";
const muted = "#45454b";

export function drawReader(ctx: CanvasRenderingContext2D, view: ReaderView) {
  const { section, font } = view;
  const active = (id: string) => view.hover === id || view.focus === id;
  const box = ({ x, y, width, height }: Box, color: string, radius = 14) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
  };
  const write = (value: string, x: number, y: number, size: number, bold = false, color = ink, face = font) => {
    ctx.font = (bold ? "800 " : "300 ") + size + "px " + face;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  const paragraph = (content: string, x: number, y: number, width: number, size: number, step: number) => {
    ctx.font = "300 " + size + "px " + font;
    ctx.fillStyle = muted;
    for (const text of content.split("\n")) {
      if (!text) {
        y += step * .65;
        continue;
      }
      let line = "";
      for (const word of text.split(" ")) {
        const more = line ? line + " " + word : word;
        if (line && ctx.measureText(more).width > width) {
          ctx.fillText(line, x, y);
          y += step;
          line = word;
        } else line = more;
      }
      ctx.fillText(line, x, y);
      y += step;
    }
  };
  const picture = (src: string | undefined, x: number, y: number, width: number, height: number, radius: number) => {
    if (!src) return;
    const image = view.image(src);
    const rect = { x, y, width, height };
    ctx.save();
    box(rect, "#dfdfe0", radius);
    ctx.clip();
    if (image) {
      const zoom = Math.max(width / image.naturalWidth, height / image.naturalHeight);
      const w = image.naturalWidth * zoom;
      const h = image.naturalHeight * zoom;
      ctx.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h);
    }
    ctx.restore();
  };
  ctx.save();
  ctx.fillStyle = "#efeeee";
  ctx.fillRect(0, 0, 1040, 644);
  ctx.textBaseline = "middle";
  const bar = ctx.createLinearGradient(0, 0, 0, 68);
  bar.addColorStop(0, "#fafafa");
  bar.addColorStop(1, "#dedfe2");
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, 1040, 68);
  ctx.fillStyle = "#0002";
  ctx.fillRect(0, 67, 1040, 1);
  box({ x: 244, y: 12, width: 532, height: 44 }, "#ffffffce", 22);
  for (const [i, id] of ["previous", "next"].entries()) {
    const x = 139 + i * 48;
    const dir = i ? 1 : -1;
    const index = DETAILS_SECTION_KEYS.indexOf(section) + dir;
    if (active(id)) box({ x: x - 22, y: 12, width: 44, height: 44 }, "#0001", 22);
    ctx.strokeStyle = DETAILS_SECTION_KEYS[index] ? ink : "#0003";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x - dir * 4, 25);
    ctx.lineTo(x + dir * 5, 34);
    ctx.lineTo(x - dir * 4, 43);
    ctx.stroke();
  }
  ctx.textAlign = "center";
  write("Folio 2026  /  " + DETAILS_SECTION_HEADINGS[section], 510, 34, 20, false, ink, system);
  box(open, active("read") ? "#0075ea" : "#ffffffd8", 24);
  write("Open section ↗", 916, 34, 21, false, active("read") ? "#fff" : ink, system);
  ctx.textAlign = "left";
  const [first, last] = heroContent.title.split(" ");
  write(first, 39, 130, 39, true);
  write(last, 39, 169, 39, true);
  for (const item of navigation) {
    const selected = section === item.section;
    if (selected || active(item.id)) box(item, selected ? ink : "#0001", 13);
    write(item.label, 42, item.y + 26, 25, false, selected ? "white" : ink);
  }
  write(DETAILS_SECTION_HEADINGS[section], 327, 118, 38);
  articles[section].rows.forEach((row, i) => {
    const r = rowRect(section, i);
    const y = r.y;
    if (row.href && active("row-" + i)) box(r, "#fff");
    if (row.href) write("↗", 965, y + (section === "projects" ? 45 : 26), 24, false, ink, system);
    if (row.date) {
      ctx.textAlign = "right";
      write(row.date, row.href ? 941 : 982, y + 26, 21, false, muted);
      ctx.textAlign = "left";
    }
    switch (section) {
      case "projects":
        picture(row.image, 328, y + 7, 138, 77, 9);
        write(row.title, 488, y + 30, 26, true);
        write(row.caption, 488, y + 60, 22, false, muted);
        break;
      case "experience":
        picture(row.image, 328, y + 13, 61, 61, 12);
        write(row.title, 406, y + 26, 25, true);
        paragraph(row.caption, 406, y + 56, 575, 21, 24);
        break;
      case "education":
        picture(row.image, 328, y + 14, 111, 157, 5);
        write(row.title, 461, y + 26, 26, true);
        paragraph(row.caption, 461, y + 58, 518, 21, 25);
        break;
      case "bio":
        picture(row.image, 327, y + 10, 78, 78, 39);
        write(row.title, 423, y + 50, 29, true);
        paragraph(row.caption, 327, y + 129, 663, 24, 31);
        break;
      case "achievements":
        write(row.title, 327, y + 45, 54, true);
        paragraph(row.caption, 327, y + 107, 600, 28, 36);
        break;
      case "skills":
        write(row.title, 327, y + 34, 26, true);
        write(row.caption, 470, y + 34, 25, false, muted);
        break;
      case "courses":
        write(row.title, 327, y + 23, 24, true);
        write(row.caption, 327, y + 48, 21, false, muted);
        break;
    }
  });
  if (view.preview) {
    drawSafariPreview(ctx, view, open, rowRect(section, 0).x, picture);
  }
  ctx.restore();
}
