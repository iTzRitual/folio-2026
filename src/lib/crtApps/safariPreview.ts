import { CONFIG, THEMES, type Palette } from "@/config/constants";
import { CRT_APPS } from "@/config/crtApps";
import { featuredRail, RAIL, railModes } from "@/config/studyRail";
import { bioImage, headerContent, heroContent, projectsData, skillsData, thesisAppendix } from "@/data/content";
import { DETAILS_SECTION_HEADINGS, type DetailsSectionKey } from "@/data/detailsContent";
import { calculateDetailsLayout, type DetailsLayout } from "../detailsLayout";
import { paintProfile, profileMaps } from "../skillKeys";
import type { Box } from "./items";

export type PreviewSource = {
  section: DetailsSectionKey;
  preview?: number;
  image: (src: string) => HTMLImageElement | null;
  font: string;
};

type Picture = (src: string, x: number, y: number, width: number, height: number, radius: number) => void;

const { width: viewportWidth, height: viewportHeight } = CRT_APPS;
const rail = railModes[featuredRail.mode];
const pads = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
let layout: DetailsLayout | undefined;

function skillPad(image: PreviewSource["image"], light: boolean, pad: DetailsLayout["tools"]["pad"]) {
  const maps = light ? profileMaps.light : profileMaps.dark;
  const art = maps.map(image);
  if (!art.every(item => item !== null) || typeof document === "undefined") return;
  const cached = pads.get(art[0]);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(pad.width * 2);
  canvas.height = Math.round(pad.height * 2);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  paintProfile(ctx, art, skillsData.map((_, i) => Number(i === 0)), 0, 1, light, 1);
  pads.set(art[0], canvas);
  return canvas;
}

function drawPage(ctx: CanvasRenderingContext2D, view: PreviewSource, page: DetailsLayout, palette: Palette, picture: Picture) {
  const { section, font, image } = view;
  const { headingFontSize: heading, bodyFontSize: em, bodyColumnOffset: column, projectStage: stage } = page;
  const width = column + page.bodyMaxWidth;
  const text = (value: string, x: number, y: number, size: number, color: string = palette.textPrimary,
    tracking: number = CONFIG.detailsLayout.LETTER_SPACING, bold = false, right = false) => {
    ctx.font = (bold ? "800 " : "300 ") + size + "px " + font;
    ctx.letterSpacing = tracking * size + "px";
    ctx.textAlign = right ? "right" : "left";
    ctx.fillStyle = color;
    ctx.fillText(value, x, y + size / 2);
  };

  ctx.translate((viewportWidth - width) / 2, 0);
  const { coordinates, availability, themeOptions, themeSeparator, contact } = headerContent;
  const labels = [coordinates, availability, themeOptions.join(" " + themeSeparator + " "), headerContent.timeZone, contact.cvLabel];
  const header = CONFIG.header;
  labels.forEach((label, i) => text(label, width * header.SLOT_TS[i], header.MARGIN_Y_PX,
    width * header.FONT_SIZE, palette.textBody, header.LETTER_SPACING, false, i === labels.length - 1));
  const signature = width * CONFIG.heroLayout.TITLE_FONT_SIZE * CONFIG.title.TARGET_SCALE;
  const role = width * CONFIG.heroLayout.PROFESSION_FONT_SIZE;
  const center = stage.topInset / 2;
  text(heroContent.title, 0, center - signature / 2, signature, palette.textPrimary, CONFIG.detailsLayout.LETTER_SPACING, true);
  heroContent.professions.forEach((label, i) =>
    text(label, width, center + (i - 1) * role * 1.2, role, palette.textStacked, CONFIG.professionLabel.LETTER_SPACING, false, true));

  ctx.translate(0, stage.topInset);
  const title = DETAILS_SECTION_HEADINGS[section];
  if (section === "bio") {
    const { bio, bioImageY, bioImageWidth, bioImageHeight } = page;
    picture(bioImage.src, 0, bioImageY - page.sections.bio.headingY, bioImageWidth, bioImageHeight, CONFIG.detailsLayout.BIO_REVEAL_BLOCK_RADIUS_PX);
    text(title, bio.headingX, bio.headingInset, bio.headingSize);
    for (const line of bio.lines) text(line.text, line.x, bio.headingInset + line.y, bio.font, palette.textBody);
    return;
  }

  text(title, 0, 0, heading);
  if (section === "projects") {
    const { captions } = stage;
    const top = heading * RAIL.layout.head;
    const foot = em * RAIL.coast.label;
    const height = Math.min(width * rail.size / rail.aspect, page.usableHeight - top - foot - (captions?.height ?? 0));
    const film = height * rail.aspect;
    const left = (width - film) / 2;
    const y = top + height + foot;
    for (const offset of [-1, 0, 1]) {
      const project = projectsData.at(offset);
      if (!project) continue;
      const x = left + offset * (film + rail.gap * height);
      picture(project.preview, x, top, film, height, height * RAIL.surface.rounding);
      text(project.title + " ↗", x, y - em / 2, em);
    }
    captions?.rows[0].lines.forEach((line, i) =>
      text(line, left, y + captions.offset + i * captions.lineHeight, captions.size, palette.textBody));
    return;
  }

  ctx.translate(column, 0);
  if (section === "skills") {
    const { pad, content } = page.tools;
    const keys = skillPad(image, palette === THEMES.Light, pad);
    if (keys) ctx.drawImage(keys, 0, 0, pad.width, pad.height);
    for (const run of content[0]) text(run.text, run.x, run.y, run.size, palette[run.role], CONFIG.toolkit.TRACK);
    return;
  }

  const body = section === "experience" ? page.experience : page.qualifications[section];
  for (const mark of body.marks) picture(mark.logo, mark.x, mark.y, mark.size, mark.size, 0);
  for (const run of body.runs) {
    text(run.text, run.x, run.y, run.size, palette[run.role], run.tracking, "bold" in run && run.bold, run.right);
  }
  if ("links" in body) {
    for (const { label, thesis, cover, appendix } of body.links) {
      text("↗", label.x + label.width + label.size * .2, label.y, label.size);
      if (cover && thesis) picture("/theses/" + thesis.id + ".webp", cover.x, cover.y, cover.width, cover.height, 2);
      if (appendix) {
        const { x, y, width, height, size } = appendix;
        const { ASPECT, RADIUS } = CONFIG.qualifications.APPENDIX;
        picture(thesisAppendix.project.preview, x, y, width, width / ASPECT, RADIUS);
        text(thesisAppendix.label + " ↗", x, y + height - size, size);
      }
    }
  }
  if (section === "courses") {
    for (const { image: src, top, size } of page.qualifications.courses.sculptures) {
      const strip = image(src);
      if (!strip) continue;
      const n = strip.naturalWidth;
      const frame = Math.floor(strip.naturalHeight / n / 2);
      ctx.drawImage(strip, 0, frame * n, n, n, 0, top, size, size);
    }
  }
}

export function drawSafariPreview(ctx: CanvasRenderingContext2D, view: PreviewSource, open: Box, left: number, picture: Picture) {
  const progress = Math.min(1, view.preview ?? 0);
  if (progress <= 0) return;
  layout ??= calculateDetailsLayout({
    viewportWidth, viewportHeight, fontsReady: true, projectStops: rail.stops, projectCaptions: true,
  });
  const palette = typeof document !== "undefined" && document.documentElement.dataset.theme === "dark" ? THEMES.Dark : THEMES.Light;
  const right = open.x + open.width;
  const width = open.width + (open.x - left) * progress;
  const x = right - width;
  const y = CRT_APPS.titleBar + open.y * progress;
  const scale = width / viewportWidth;
  const { headingY, bottomY } = layout.sections[view.section];
  const pageHeight = Math.min(viewportHeight, layout.projectStage.topInset + bottomY - headingY + layout.sectionGap);
  const height = open.height + ((right - left) * pageHeight / viewportWidth - open.height) * progress;
  const radius = open.height / 2 + (CRT_APPS.radius / 2 - open.height / 2) * progress;

  ctx.save();
  ctx.globalAlpha *= Math.min(1, progress * 3);
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = palette.bg;
  ctx.save();
  ctx.shadowColor = "#0004";
  ctx.shadowBlur = 24 * progress;
  ctx.shadowOffsetY = 8 * progress;
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "#0002";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.clip();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha *= progress;
  drawPage(ctx, view, layout, palette, picture);
  ctx.restore();
}
