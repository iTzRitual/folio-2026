import { projectLabel } from "./projectPager";
import { paintEdition } from "./editionPaint";
import type { SafariEdition } from "./edition";
import { stackTitle, stackSubtitle, stackBack } from "./tiles";
import { appearance } from "@/lib/crtAppearance";
import {
  achievementsData, bioData, contactMessages, coursesData, educationData, experienceData, heroContent, projectsData, skillsData,
} from "@/data/content";
import { DETAILS_SECTION_HEADINGS, DETAILS_SECTION_KEYS, type DetailsSectionKey } from "@/data/detailsContent";
import { documents } from "./finder/files";
import { drawSafariPreview, sectionButton as open, type PreviewSource } from "./safariPreview";
import type { AppItem, Box } from "./items";

type Story = { title: string; caption: string; image?: string; href?: string; date?: string };
type Article = { rows: Story[]; height: number };
type ReaderView = PreviewSource & {
  edition?: SafariEdition | null;
  phone?: boolean;
  tools?: boolean;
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

const navigation: AppItem[] = DETAILS_SECTION_KEYS.map((section, index) => ({
  id: "section-" + section, label: DETAILS_SECTION_HEADINGS[section], section,
  x: 24, y: 211 + 52 * index, width: 262, height: 50,
}));
navigation.push({ id: "tools", label: "My toolbox", x: 24, y: 577, width: 262, height: 50 });
const rowRect = (section: DetailsSectionKey, index: number) => ({
  x: 312, y: 152 + index * articles[section].height, width: 702, height: articles[section].height,
});

const phoneMenu = navigation.map((item, index) => ({
  ...item, x: 24, y: 125 + 78 * index, width: 354, height: 78,
}));
const phoneOpen = { ...open, x: 544, y: 16, width: 340, height: 100 };
function phoneRow(section: DetailsSectionKey, index: number) {
  const height = Math.min(284, Math.floor(616 / articles[section].rows.length));
  return { x: 402, y: 125 + index * height, width: 601, height };
}

export function readerItems(section: DetailsSectionKey, phone = false, tools = false): AppItem[] {
  if (tools) return phone ? [{ ...stackBack, section }] : navigation;
  const index = DETAILS_SECTION_KEYS.indexOf(section);
  const items: AppItem[] = [];
  if (!phone && index > 0) items.push({ id: "previous", label: "Previous section", section: DETAILS_SECTION_KEYS[index - 1], x: 116, y: 10, width: 46, height: 48 });
  if (!phone && index < DETAILS_SECTION_KEYS.length - 1) items.push({ id: "next", label: "Next section", section: DETAILS_SECTION_KEYS[index + 1], x: 164, y: 10, width: 46, height: 48 });
  items.push(...(phone ? phoneMenu : navigation), { ...(phone ? phoneOpen : open), label: "Scroll to section · " + DETAILS_SECTION_HEADINGS[section] });
  articles[section].rows.forEach(({ href, title }, i) => {
    if (!href) return;
    const target = section === "education" ? { file: documents[i + 1] } : { href };
    items.push({ id: "row-" + i, label: title, ...target, ...(phone ? phoneRow : rowRect)(section, i) });
  });
  return items;
}

export function readerText(section: DetailsSectionKey, tools = false, edition?: SafariEdition | null) {
  if (tools) return [stackTitle, stackSubtitle];
  if (edition && section === "skills") return [skillsData[edition.skill].line];
  if (edition && section === "projects") {
    return [heroContent.title, ...heroContent.professions, projectLabel(edition.project)];
  }
  return articles[section].rows.map(row => [row.title, row.date, row.caption].filter(Boolean).join(" · "));
}

const system = 'system-ui, -apple-system, "Segoe UI", sans-serif';


export type PaintTools = (ctx: CanvasRenderingContext2D, active: (id: string) => boolean, image: PreviewSource["image"]) => void;

export function drawReader(ctx: CanvasRenderingContext2D, view: ReaderView, paintTools: PaintTools) {
  const { section, font, tools } = view;
  const selectedItem = tools ? "tools" : "section-" + section;
  const { ink, muted, selected: highlight, buttonText } = appearance(ctx);
  const active = (id: string) => view.hover === id || view.focus === id;
  const box = ({ x, y, width, height }: Box, color: string, radius = 14) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
  };
  const sectionAction = (r: Box) => {
    const over = active("read");
    const size = view.phone ? 34 : 20;
    const label = "Scroll to section";
    const center = r.y + r.height / 2;
    ctx.save();
    box(r, over ? "#006ad4" : highlight, r.height / 2);
    ctx.fillStyle = ctx.strokeStyle = over ? "#fff" : buttonText;
    ctx.font = "500 " + size + "px " + system;
    ctx.letterSpacing = "-0.03em";
    ctx.textAlign = "center";
    const x = r.x + r.width / 2 - size * .58;
    ctx.fillText(label, x, center);
    ctx.translate(x + ctx.measureText(label).width / 2 + size * .75, center);
    ctx.scale(size, size);
    ctx.lineWidth = .094;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(0, -.35);
    ctx.lineTo(0, .35);
    ctx.moveTo(-.29, .06);
    ctx.lineTo(0, .35);
    ctx.lineTo(.29, .06);
    ctx.stroke();
    ctx.restore();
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
  ctx.fillStyle = appearance(ctx).paper;
  ctx.fillRect(0, 0, 1040, 644);
  ctx.textBaseline = "middle";
  if (view.phone) {
    ctx.fillRect(0, 0, 1040, 780);
    ctx.textAlign = "left";
    if (tools) {
      paintTools(ctx, active, view.image);
      ctx.fillStyle = active(stackBack.id) ? highlight : appearance(ctx).elevated;
      ctx.beginPath();
      ctx.arc(88, 66, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = active(stackBack.id) ? buttonText : ink;
      ctx.lineWidth = 7;
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.stroke(new Path2D("M96 47 L78 66 L96 85"));
      return ctx.restore();
    }
    if (!view.edition) write("Folio 2026", 48, 66, 45, true, ink, system);
    sectionAction(phoneOpen);
    if (view.edition) {
      paintEdition(ctx, view, view.edition);
      return ctx.restore();
    }
    for (const item of phoneMenu) {
      const current = item.id === selectedItem;
      if (current) box(item, highlight, 21);
      ctx.font = "500 36px " + system;
      ctx.fillStyle = current ? buttonText : ink;
      ctx.fillText(item.label, 42, item.y + item.height / 2, item.width - 36);
    }
    articles[section].rows.forEach((row, i) => {
      const r = phoneRow(section, i);
      const y = r.y + r.height / 2;
      if (row.href && active("row-" + i)) box(r, appearance(ctx).elevated);
      if (i) box({ ...r, height: 2 }, appearance(ctx).divider);
      const cover = row.image && section !== "projects";
      if (cover) picture(row.image, 412, y - 45, 90, 90, 15);
      if (section === "projects") picture(row.image, 412, y - 39, 139, 78, 10);
      const x = section === "projects" ? 570 : cover ? 524 : 415;
      const subtitle = row.date || (section === "courses" || section === "skills" ? row.caption : "");
      ctx.font = "600 38px " + system;
      ctx.fillStyle = ink;
      ctx.fillText(row.title, x, y - (subtitle ? 22 : 0), (row.href ? 945 : 993) - x);
      if (subtitle) {
        ctx.fillStyle = muted;
        ctx.font = "400 31px " + system;
        ctx.fillText(subtitle, x, y + 22, 966 - x);
      }
      if (row.href) write("↗", 954, y, 35, false, ink, system);
      if (section === "bio" || section === "achievements") paragraph(row.caption.split("\n")[0], 415, y + 90, 564, 36, 44);
    });
    ctx.restore();
    return;
  }
  const bar = ctx.createLinearGradient(0, 0, 0, 68);
  bar.addColorStop(0, appearance(ctx).chrome);
  bar.addColorStop(1, appearance(ctx).chromeEnd);
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, 1040, 68);
  ctx.fillStyle = appearance(ctx).divider;
  ctx.fillRect(0, 67, 1040, 1);
  box({ x: 244, y: 12, width: 532, height: 44 }, appearance(ctx).elevated, 22);
  for (const [i, id] of (tools ? [] : ["previous", "next"]).entries()) {
    const x = 139 + i * 48;
    const dir = i ? 1 : -1;
    const index = DETAILS_SECTION_KEYS.indexOf(section) + dir;
    if (active(id)) box({ x: x - 22, y: 12, width: 44, height: 44 }, appearance(ctx).hover, 22);
    ctx.strokeStyle = DETAILS_SECTION_KEYS[index] ? ink : appearance(ctx).divider;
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
  write(tools ? "Folio 2026  /  My toolbox" : "Folio 2026  /  " + DETAILS_SECTION_HEADINGS[section], 510, 34, 20, false, ink, system);
  if (!tools) sectionAction(open);
  ctx.textAlign = "left";
  if (view.edition) {
    paintEdition(ctx, view, view.edition);
    const motion = view.edition.passage;
    if (motion.page === "tools") {
      const shown = motion.reveal(268);
      if (shown > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(304, 68, 736, 576 * shown);
        ctx.clip();
        paintTools(ctx, active, view.image);
        ctx.restore();
      }
    } else if (view.preview && !tools) drawSafariPreview(ctx, view, picture);
    return ctx.restore();
  }
  const [first, last] = heroContent.title.split(" ");
  write(first, 39, 130, 39, true);
  write(last, 39, 169, 39, true);
  for (const item of navigation) {
    const selected = item.id === selectedItem;
    if (selected || active(item.id)) box(item, selected ? highlight : appearance(ctx).hover, 13);
    write(item.label, 42, item.y + 26, 25, false, selected ? buttonText : ink);
  }
  if (tools) {
    paintTools(ctx, active, view.image);
    return ctx.restore();
  }
  write(DETAILS_SECTION_HEADINGS[section], 327, 118, 38);
  articles[section].rows.forEach((row, i) => {
    const r = rowRect(section, i);
    const y = r.y;
    if (row.href && active("row-" + i)) box(r, appearance(ctx).elevated);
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
    drawSafariPreview(ctx, view, picture);
  }
  ctx.restore();
}
