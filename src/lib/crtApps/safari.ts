import { pagerSize, projectLabel, projectPages } from "./projectPager";
import { appendix, article, sidebarItem, skillRects } from "./editionLayout";
import { paintEdition } from "./editionPaint";
import { menuButton, menuRect, pageFrame, type SafariEdition } from "./edition";
import { galleryArea } from "./editionRail";
import { stackTitle, stackSubtitle, stackBack } from "./tiles";
import { appearance } from "@/lib/crtAppearance";
import {
  achievementsData, bioData, coursesData, educationData, experienceData, heroContent, projectsData, skillsData,
} from "@/data/content";
import { DETAILS_SECTION_HEADINGS, DETAILS_SECTION_KEYS, type DetailsSectionKey } from "@/data/detailsContent";
import { documents } from "./finder/files";
import { drawSafariPreview, sectionButton as open, type PreviewSource } from "./safariPreview";
import type { AppItem, Box } from "./items";

type Story = { title: string; caption: string; href?: string; date?: string };
type ReaderView = PreviewSource & {
  edition: SafariEdition;
  phone?: boolean;
  tools?: boolean;
  hover: string | null;
  focus: string | null;
};

const articles: Record<DetailsSectionKey, Story[]> = {
  experience: experienceData.map(item => ({
    title: item.company, date: item.duration, href: "href" in item ? item.href : undefined,
    caption: "story" in item ? item.story.map(part => part.lead + " " + part.focus).join(" ") : item.position,
  })),
  projects: projectsData.map(item => ({
    title: item.title, caption: item.credit, href: item.slug === "folio-2026" ? "/projects/folio-2026" : item.link,
  })),
  achievements: achievementsData.map(item => ({
    title: item.project, caption: item.name + "\n" + item.rank + " · " + item.year + "\n\n" + item.description, href: item.link,
  })),
  skills: skillsData.map(item => ({ title: item.label, caption: item.focus })),
  education: educationData.map(item => ({
    title: item.field, date: item.year, href: "/theses/" + item.file + ".pdf",
    caption: item.specialization + "\n" + item.institution + "\n\n" + item.title,
  })),
  courses: coursesData.map(item => ({
    title: "short" in item ? item.short : item.title, date: item.date, caption: item.issuer, href: item.href ?? undefined,
  })),
  bio: [{ title: heroContent.title, caption: bioData.join("\n\n") }],
};

const navigation: AppItem[] = DETAILS_SECTION_KEYS.map((section, index) => ({
  id: "section-" + section, label: DETAILS_SECTION_HEADINGS[section], section,
  ...sidebarItem(index),
}));
navigation.push({ id: "tools", label: "My toolbox", ...sidebarItem(DETAILS_SECTION_KEYS.length) });
const phoneOpen = { ...open, x: 544, y: 16, width: 340, height: 100 };

export function readerItems(section: DetailsSectionKey, edition: SafariEdition, phone = false, tools = false): AppItem[] {
  if (tools) return phone ? [{ ...stackBack, section }] : navigation;
  const items: AppItem[] = [];
  if (phone) items.push(menuButton);
  else {
    const index = DETAILS_SECTION_KEYS.indexOf(section);
    if (index > 0) items.push({ id: "previous", label: "Previous section", section: DETAILS_SECTION_KEYS[index - 1], x: 116, y: 10, width: 46, height: 48 });
    if (index < DETAILS_SECTION_KEYS.length - 1) items.push({ id: "next", label: "Next section", section: DETAILS_SECTION_KEYS[index + 1], x: 164, y: 10, width: 46, height: 48 });
    items.push(...navigation);
  }
  items.push({ ...(phone ? phoneOpen : open), label: "Scroll to section · " + DETAILS_SECTION_HEADINGS[section] });
  if (phone && edition.menu) {
    return [...items, ...navigation.map((item, i) => ({ ...item, ...menuRect(i) }))];
  }
  const { x, y, scale } = pageFrame(phone);
  const place = (r: Box) => ({ x: x + r.x * scale, y: y + r.y * scale, width: r.width * scale, height: r.height * scale });
  const add = (i: number, rect: Box) => {
    const row = articles[section][i];
    if (!row?.href) return;
    const target = section === "education" ? { file: documents[i + 1] } : { href: row.href };
    items.push({ id: "row-" + i, label: row.title, ...target, ...place(rect) });
  };
  switch (section) {
    case "projects":
      add(edition.project, galleryArea);
      for (const page of projectPages(edition.project, pagerSize(phone, edition.touch))) items.push({ ...page, ...place(page) });
      break;
    case "skills":
      skillsData.forEach(({ focus }, i) => items.push({ id: "key-" + i, label: focus, ...place(skillRects[i]) }));
      break;
    case "experience":
    case "education":
    case "achievements":
    case "courses":
      for (const { id, box } of article(section).targets) {
        if (id === appendix.id) items.push({ ...appendix, ...place(box) });
        else add(Number(id.slice(4)), box);
      }
  }
  return items;
}

export function readerText(section: DetailsSectionKey, edition: SafariEdition, tools = false) {
  if (tools) return [stackTitle, stackSubtitle];
  if (section === "skills") return [skillsData[edition.skill].line];
  if (section === "projects") return [projectLabel(edition.project)];
  return articles[section].map(row => [row.title, row.date, row.caption].filter(Boolean).join(" · "));
}

const system = 'system-ui, -apple-system, "Segoe UI", sans-serif';


export type PaintTools = (ctx: CanvasRenderingContext2D, active: (id: string) => boolean, image: PreviewSource["image"]) => void;

export function drawReader(ctx: CanvasRenderingContext2D, view: ReaderView, paintTools: PaintTools) {
  const { section, tools } = view;
  const { ink, selected: highlight, buttonText } = appearance(ctx);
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
    ctx.moveTo(-.29, -.06);
    ctx.lineTo(0, -.35);
    ctx.lineTo(.29, -.06);
    ctx.stroke();
    ctx.restore();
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
    sectionAction(phoneOpen);
    paintEdition(ctx, view, view.edition);
    return ctx.restore();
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
  ctx.fillStyle = ink;
  ctx.font = "300 20px " + system;
  ctx.fillText("Folio 2026  /  " + (tools ? "My toolbox" : DETAILS_SECTION_HEADINGS[section]), 510, 34);
  if (!tools) sectionAction(open);
  ctx.textAlign = "left";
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
  ctx.restore();
}
