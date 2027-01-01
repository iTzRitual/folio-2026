import { RAIL, railModes } from "@/config/studyRail";
import { projectsData } from "@/data/content";
import { projectProjection } from "../projectGallery";
import { createSpine } from "../rail/spine";
import { createCoast } from "../rail/coast";
import { Captions } from "./editionCaptions";
import { inset } from "./editionLayout";
import type { Box } from "./items";

export type GallerySource = {
  image: (src: string) => HTMLImageElement | null;
  font: string;
};

const { aspect, gap } = railModes.finite;
const half = .5 * aspect / (aspect + gap);
const width = 736;
const height = 265;
const middle = 244;
export const galleryArea = { x: 0, y: 98, width, height: 367 };
export const pagerTop = galleryArea.y + galleryArea.height;
export const galleryGrid = {
  mode: "finite", compact: false, fitActive: true, captions: true,
  height: height / projectProjection, width: (width - 2 * inset) / projectProjection,
} as const;
const projectPitch = height * (aspect + gap);
export const projectCover = (project: typeof projectsData[number]) =>
  project.slug === "magscan" ? "/media/projects/magscan/cover.webp" : project.preview;

export class Gallery {
  private path = createSpine();
  private captions = new Captions();
  private pointer = { x: -1, y: -1, index: -1 };
  private frame?: CanvasRenderingContext2D | null;
  private coast = createCoast(projectsData.length, true);
  motion = this.coast.transport;
  get target() { return this.coast.destination; }
  get pointing() { return this.pointer.index >= 0; }
  get stride() {
    return Math.max(.5 * projectPitch, this.bounds(this.motion.active).width / (2 * half));
  }

  step(dir: number) { return this.coast.step(dir, this.target); }

  select(index: number) {
    if (!projectsData[index] || index === this.target) return;
    this.step(index - this.target);
  }

  inspect(x: number, y: number) {
    const target = this.locate(x, y);
    const p = this.pointer;
    this.coast.inspect(x - p.x, y - p.y, target?.index ?? null, target?.label);
    p.index = target?.index ?? -1;
    p.x = x;
    p.y = y;
    if (!target || target.label) this.motion.aim(0, 0);
    else this.motion.aim((x - width * this.path.focus) / projectPitch, 2 * (middle - y) / height);
  }

  constructor() {
    this.motion.align(0, 0);
    this.path.refresh(galleryGrid, width, this.motion, 1);
  }

  preload(image: GallerySource["image"]) {
    projectsData.forEach((project, i) => {
      const bounds = this.bounds(i);
      if (bounds.x < width && bounds.x + bounds.width > 0) image(projectCover(project));
    });
  }

  update(dt: number, reduced: boolean, touch = false, focus = -1) {
    const { position, bend, focusX, focusY } = this.motion;
    this.coast.advance(0, dt / 1000, reduced);
    const arrows = this.captions.update(this.pointing ? this.coast.inspecting : focus, dt / 1000, reduced, touch);
    return arrows || Math.abs(position - this.motion.position) > .00001 || bend !== this.motion.bend ||
      Math.abs(focusX - this.motion.focusX) + Math.abs(focusY - this.motion.focusY) > .0001;
  }

  private at(t: number) {
    const sample = this.path.x;
    return {
      x: width / 2 + sample(t, 0) * height,
      y: middle - sample(t, 1) * height,
      h: height * sample(t, 2),
      bow: height * sample(t, 3),
    };
  }

  bounds(index: number): Box {
    const offset = index - this.motion.position;
    const left = this.at(offset - half), right = this.at(offset + half);
    return { ...galleryArea, x: left.x, width: right.x - left.x };
  }

  private sample(video: HTMLVideoElement) {
    if (this.frame === undefined) {
      const buffer = document.createElement("canvas");
      buffer.width = Math.ceil(height * aspect * 2);
      buffer.height = Math.ceil(buffer.width * video.videoHeight / video.videoWidth);
      this.frame = buffer.getContext("2d", { alpha: false });
    }
    if (!this.frame) return null;
    const { canvas } = this.frame;
    this.frame.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  hit(x: number, y: number) {
    return this.locate(x, y)?.index ?? null;
  }

  private locate(x: number, y: number) {
    if (y < galleryArea.y || y >= pagerTop || x < 0 || x >= width) return null;
    const localX = (x - width / 2) / height;
    const localY = (middle - y) / height;
    const dir = this.path.pick(localX, localY, this.motion.position);
    if (dir !== null) return { index: this.motion.active + dir, label: false };
    const item = projectsData.findIndex((_, i) => {
      const r = this.bounds(i);
      if (x < r.x || x >= r.x + r.width) return false;
      const t = i - this.motion.position + half * (2 * (x - r.x) / r.width - 1);
      const p = this.at(t);
      const bottom = p.y + p.h / 2;
      return y >= bottom - 6 && y < bottom + 83;
    });
    return item < 0 ? null : { index: item, label: true };
  }

  draw(ctx: CanvasRenderingContext2D, view: GallerySource, ink: string, muted: string, progress: number, video?: HTMLVideoElement) {
    this.path.refresh(galleryGrid, width, this.motion, progress);
    const count = RAIL.surface.segments[0];
    const radius = height * RAIL.surface.rounding;
    const { position } = this.motion;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, progress * 2);
    projectsData.forEach((project, i) => {
      const offset = i - position;
      const bounds = this.bounds(i);
      if (bounds.width <= 1 || bounds.x >= width || bounds.x + bounds.width < 0) return;
      const still = view.image(projectCover(project));
      const movie = i === this.target && video && video.readyState >= 2 ? this.sample(video) : null;
      const source = movie ?? still;
      const steps = Math.max(20, Math.ceil(count * 2 * Math.min(1, bounds.width / projectPitch)));
      const points = Array.from({ length: steps + 1 }, (_, j) => this.at(offset - half + 2 * half * j / steps));
      ctx.save();
      ctx.beginPath();
      for (const dir of [-1, 1]) {
        for (let j = 0; j <= steps; j++) {
          const p = points[dir === -1 ? j : steps - j];
          const edge = Math.min(j, steps - j) / steps * height * aspect;
          const inset = edge >= radius ? 0 : radius - Math.sqrt(edge * (2 * radius - edge));
          ctx.lineTo(p.x, p.y + dir * p.h * (.5 - inset / height));
        }
        const end = points[dir === -1 ? steps : 0];
        ctx.quadraticCurveTo(end.x + end.bow * 2, end.y, end.x, end.y - dir * end.h * (.5 - radius / height));
      }
      ctx.closePath();
      ctx.clip();
      if (source) {
        const { width: w, height: h } = source;
        const sw = Math.min(w, h * aspect);
        const sh = sw / aspect;
        const rows = Math.abs(this.motion.bend) > .015 ? 6 : 2;
        for (let j = 0; j < steps; j++) {
          const a = points[j], b = points[j + 1];
          const dx = b.x - a.x;
          if (dx <= .001 || b.x + Math.abs(b.bow) < 0 || a.x - Math.abs(a.bow) > width) continue;
          const dy = (a.h + b.h) / (2 * rows);
          const dw = dx + Math.min(.7, dx);
          const dh = dy + 1;
          for (let k = 0; k < rows; k++) {
            const v = k / rows;
            const bow = Math.sin(Math.PI * v) * a.bow;
            const next = Math.sin(Math.PI * (k + 1) / rows) * a.bow;
            const tilt = (b.y - a.y + (v + .5 / rows - .5) * (b.h - a.h)) / dx;
            const y = a.y + (v - .5) * a.h - (b.h - a.h) / (4 * rows);
            ctx.save();
            ctx.transform(1, tilt, (next - bow) / dy, 1, a.x + bow, y);
            ctx.drawImage(source, (w - sw) / 2 + sw * j / steps, (h - sh) / 2 + sh * v,
              sw / steps * dw / dx, sh / rows * dh / dy, 0, 0, dw, dh);
            ctx.restore();
          }
        }
      }
      ctx.restore();
      this.captions.draw(ctx, view.font, this.path, i, offset, width, height, middle, ink, muted, this.motion.active);
    });
    ctx.restore();
  }
}
