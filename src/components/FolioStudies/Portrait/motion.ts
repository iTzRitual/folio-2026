import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import { PORTRAIT as P } from "@/config/studyPortrait";
import type { DetailsLayout } from "@/lib/detailsLayout";

const { lerp, smoothstep } = MathUtils;

interface FilmFrame {
  x: number;
  top: number;
  scale: number;
  fold: number;
  origin: number;
}

function panoramaBottom(height: number, fold: number, width: number) {
  return Math.min(height * P.base, fold + width * P.maxDrop);
}

export function portraitCopyLead(layout: DetailsLayout, height: number, heading: number, fold: number) {
  if (!layout.portrait) return 0;
  const { topInset, fontSize } = layout.projectStage;
  const rest = topInset + layout.bioImageY - layout.overflow;
  const start = panoramaBottom(height, fold, layout.portrait.sheetWidth) + fontSize * P.clearanceEm;
  if (heading >= start || heading <= rest) return 0;
  const progress = smoothstep(start - heading, 0, (start - rest) * P.copyTravel);
  return (heading - rest) * P.copyLead * progress;
}

export function portraitFrame(layout: DetailsLayout, height: number, film: FilmFrame) {
  const { projectStage: stage, sections, portrait, bioImageWidth, bioImageHeight } = layout;
  if (!portrait) return;
  const { sheetWidth, copyRight } = portrait;
  const { fold } = film;
  const filmHeight = stage.previewWidth / CONFIG.projectPreview.ASPECT;
  const start = sections.projects.headingY;
  const clearance = stage.fontSize * P.clearanceEm;
  const last = stage.first + (stage.rows - 1) * stage.step;
  const turnStart = last - stage.step / 2;
  const turnSpan = Math.min(stage.step * P.turnRows, filmHeight * P.turnFraction);
  const turnEnd = turnStart + turnSpan;
  const turn = smoothstep(fold, turnStart, turnEnd);
  const develop = smoothstep(fold, last, turnEnd + stage.step * P.exposureTail);
  const unfold = smoothstep(fold, turnEnd, turnEnd + stage.step * P.unfoldRows);
  const sideWidth = Math.min(sheetWidth * P.gutterWidth, sheetWidth - copyRight - clearance);
  const sideHeight = Math.min(filmHeight, height * P.gutterHeight);
  const top = film.origin - height / 2;
  const base = top + panoramaBottom(height, fold - top, sheetWidth);
  const pass = sections.courses.bottomY - start + clearance + sideHeight - (base - fold);
  const arrive = layout.bioImageY - start - clearance - (base - fold);
  const glide = smoothstep(fold, turnEnd, pass);
  const open = smoothstep(fold, pass, lerp(pass, arrive, P.sweep));
  const close = smoothstep(fold, lerp(pass, arrive, P.close), arrive);
  const land = film.origin + stage.topInset - height / 2 + layout.bioImageY - layout.overflow;

  const outer = lerp(sheetWidth, bioImageWidth, close);
  const left = (sheetWidth - sideWidth) * (1 - open);
  const width = lerp(stage.previewWidth * film.scale, outer - left, turn);
  const x = lerp(film.x, (left + outer) / 2, turn);
  const scanHeight = lerp(sideHeight, Math.min(height * P.panorama, sheetWidth * P.maxPanorama), open);
  const foldedHeight = Math.max(filmHeight * film.scale, (filmHeight - turnSpan) * turn);
  const paneHeight = lerp(foldedHeight, lerp(scanHeight, bioImageHeight, close), unfold);
  const edge = lerp(film.top + paneHeight, base, glide);
  const foot = lerp(edge, land + bioImageHeight, close);
  const zoom = lerp(P.detailZoom, 1, glide);
  const source = Math.max(width, lerp(sheetWidth * zoom, bioImageWidth, close)) * P.overscan;
  const centerX = lerp(P.detail[0], .5 + .5 * (1 / P.overscan - width / source), glide);
  const centerY = lerp(lerp(P.detail[1], P.eyes[1], glide * lerp(P.rise, 1, open)), .5, close);
  return { x, y: foot - paneHeight / 2, width, height: paneHeight, develop, turn, close, source, centerX, centerY };
}
