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

export function portraitFrame(layout: DetailsLayout, height: number, film: FilmFrame) {
  const { projectStage: stage, sections, portrait, bioImageWidth, bioImageHeight } = layout;
  if (!portrait) return;
  const { sheetWidth, copyRight } = portrait;
  const { fold } = film;
  const filmHeight = stage.previewWidth / CONFIG.projectPreview.ASPECT;
  const start = sections.projects.headingY;
  const clearance = stage.fontSize * P.clearanceEm;
  const turnEnd = sections.achievements.headingY - start - filmHeight - stage.fontSize;
  const turnStart = turnEnd - stage.step * P.turnRows;
  const turn = smoothstep(fold, turnStart, turnEnd);
  const develop = smoothstep(fold, turnStart, turnEnd + stage.step * P.exposureTail);
  const sideWidth = Math.min(sheetWidth * P.gutterWidth, sheetWidth - copyRight - clearance);
  const sideHeight = Math.min(filmHeight, height * P.gutterHeight);
  const base = Math.min(film.origin + height * (P.base - .5), fold + sheetWidth * P.maxDrop);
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
  const paneHeight = lerp(filmHeight * film.scale, lerp(scanHeight, bioImageHeight, close), turn);
  const pin = fold + filmHeight + stage.fontSize * CONFIG.cvProjects.FOLD_GAP_EM;
  const edge = lerp(pin, base, glide);
  const foot = lerp(film.top + filmHeight * film.scale, lerp(edge, land + bioImageHeight, close), turn);
  const zoom = lerp(P.detailZoom, 1, glide);
  const source = Math.max(width, lerp(sheetWidth * zoom, bioImageWidth, close)) * P.overscan;
  const centerX = lerp(P.detail[0], .5 + .5 * (1 / P.overscan - width / source), glide);
  const centerY = lerp(lerp(P.detail[1], P.eyes[1], glide * lerp(P.rise, 1, open)), .5, close);
  return { x, y: foot - paneHeight / 2, width, height: paneHeight, develop, turn, close, source, centerX, centerY };
}
