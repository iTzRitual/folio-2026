import { CONFIG, THEMES, type Palette } from "@/config/constants";
import { CRT_APPS } from "@/config/crtApps";
import { featuredRail, RAIL, railModes } from "@/config/studyRail";
import { bioImage, headerContent, heroContent, skillsData, thesisAppendix } from "@/data/content";
import { appearance } from "../crtAppearance";
import { Gallery, galleryArea, type GallerySource } from "./editionRail";
import { DETAILS_SECTION_HEADINGS, type DetailsSectionKey } from "@/data/detailsContent";
import { calculateDetailsLayout, type DetailsLayout } from "../detailsLayout";
import { paintProfile, profileMaps } from "../skillKeys";

export type PreviewSource = GallerySource & {
  section: DetailsSectionKey;
  preview?: number;
};

type Picture = (src: string, x: number, y: number, width: number, height: number, radius: number) => void;

const { width: viewportWidth, height: viewportHeight } = CRT_APPS;
const rail = railModes[featuredRail.mode];
const pads = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
let layout: DetailsLayout | undefined;
let gallery: Gallery | undefined;
export const sectionButton = { id: "read", x: 815, y: 10, width: 203, height: 48 };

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
    const top = heading * RAIL.layout.head;
    gallery ??= new Gallery();
    const scale = Math.min(viewportWidth / galleryArea.width, (viewportHeight - stage.topInset - top - em) / galleryArea.height);
    ctx.translate((width - galleryArea.width * scale) / 2, top - galleryArea.y * scale);
    ctx.scale(scale, scale);
    gallery.draw(ctx, view, palette.textPrimary, palette.textBody, 1);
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

export function previewFrame(section: DetailsSectionKey, amount: number) {
  const progress = 1 - (1 - amount) ** 3;
  const left = 322;
  const open = sectionButton;
  layout ??= calculateDetailsLayout({
    viewportWidth, viewportHeight, fontsReady: true, projectStops: rail.stops, projectCaptions: true,
  });
  const right = open.x + open.width;
  const width = open.width + (open.x - left) * progress;
  const x = right - width;
  const y = CRT_APPS.titleBar + 17 * progress;
  const { headingY, bottomY } = layout.sections[section];
  const pageHeight = Math.min(viewportHeight, layout.projectStage.topInset + bottomY - headingY + layout.sectionGap);
  const height = open.height + ((right - left) * pageHeight / viewportWidth - open.height) * progress;
  const radius = open.height / 2 + (CRT_APPS.radius / 2 - open.height / 2) * progress;
  return { x, y, width, height, radius, progress, layout };
}

export function drawSafariPreview(ctx: CanvasRenderingContext2D, view: PreviewSource, picture: Picture) {
  const { x, y, width, height, radius, progress, layout } = previewFrame(view.section, view.preview ?? 0);
  if (progress <= 0) return;
  const light = appearance(ctx).paper === "#efeeee";
  const palette = light ? THEMES.Light : THEMES.Dark;
  const scale = width / viewportWidth;
  const tip = sectionButton.x + sectionButton.width / 2;
  ctx.save();
  ctx.save();
  ctx.globalAlpha *= progress;
  ctx.fillStyle = light ? "#0b101840" : "#030408a8";
  ctx.fillRect(0, CRT_APPS.titleBar, viewportWidth, viewportHeight - CRT_APPS.titleBar);
  ctx.restore();
  ctx.globalAlpha *= Math.min(1, progress * 3);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(tip - 15, y);
  ctx.bezierCurveTo(tip - 7, y, tip - 4, y - 10, tip, y - 10);
  ctx.bezierCurveTo(tip + 4, y - 10, tip + 7, y, tip + 15, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
  ctx.fillStyle = palette.bg;
  ctx.save();
  ctx.shadowColor = light ? "#16172161" : "#000d";
  ctx.shadowBlur = 30 * progress;
  ctx.shadowOffsetY = 13 * progress;
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = light ? "#ffffffed" : "#ffffff61";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.clip();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha *= progress;
  drawPage(ctx, view, layout, palette, picture);
  ctx.restore();
}
