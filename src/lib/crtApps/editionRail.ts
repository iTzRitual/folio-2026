import { RAIL, railModes } from "@/config/studyRail";
import { projectsData } from "@/data/content";
import { projectProjection } from "../projectGallery";
import { createSpine } from "../rail/spine";
import { createCoast } from "../rail/coast";
import { inset } from "./editionLayout";
import type { Box } from "./items";
import type { PreviewSource } from "./safariPreview";

const { aspect, gap } = railModes.finite;
const half = .5 * aspect / (aspect + gap);
const width = 736;
const height = 265;
const middle = 244;
const grid = { mode: "finite", compact: false, height: height / projectProjection, width: (width - 2 * inset) / projectProjection, captions: true } as const;
const projectPitch = height * (aspect + gap);

export class Gallery {
  private path = createSpine();
  private coast = createCoast(projectsData.length, true);
  motion = this.coast.transport;
  get target() { return this.coast.destination; }
  get stride() {
    return Math.max(.5 * projectPitch, this.bounds(this.motion.active).width / (2 * half));
  }

  step(dir: number) { return this.coast.step(dir, this.target); }

  constructor() {
    this.motion.align(0, 0);
    this.path.refresh(grid, width, this.motion, 1);
  }

  update(dt: number, reduced: boolean) {
    const { position, bend } = this.motion;
    this.coast.advance(0, dt / 1000, reduced);
    return Math.abs(position - this.motion.position) > .00001 || bend !== this.motion.bend;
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
    return { x: left.x, y: 98, width: right.x - left.x, height: 372 };
  }

  hit(x: number, y: number) {
    if (y < 98 || y > 470) return null;
    return projectsData.findIndex((_, i) => {
      const r = this.bounds(i);
      return x >= r.x && x <= r.x + r.width;
    });
  }

  draw(ctx: CanvasRenderingContext2D, view: PreviewSource, ink: string, muted: string, progress: number, video?: HTMLVideoElement) {
    this.path.refresh(grid, width, this.motion, progress);
    const count = RAIL.surface.segments[0];
    const radius = height * RAIL.surface.rounding;
    const { position } = this.motion;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, progress * 2);
    projectsData.forEach((project, i) => {
      const offset = i - position;
      const bounds = this.bounds(i);
      if (bounds.width <= 1 || bounds.x >= width || bounds.x + bounds.width < 0) return;
      const still = view.image(project.slug === "folio-2026" ? "/media/projects/folio-2026/story/skull.webp" : project.preview);
      const movie = i === this.target && video && video.readyState >= 2 ? video : null;
      const source = movie ?? still;
      const steps = Math.max(12, Math.ceil(count * Math.min(1, bounds.width / projectPitch)));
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
        const w = movie ? movie.videoWidth : source.width;
        const h = movie ? movie.videoHeight : source.height;
        const sw = Math.min(w, h * aspect);
        const sh = sw / aspect;
        const rows = Math.abs(this.motion.bend) > .015 ? 6 : 1;
        for (let j = 0; j < steps; j++) {
          const a = points[j], b = points[j + 1];
          for (let k = 0; k < rows; k++) {
            const v = k / rows;
            const bow = Math.sin(Math.PI * v) * a.bow;
            const next = Math.sin(Math.PI * (k + 1) / rows) * a.bow;
            const y = a.y + (v - .5) * a.h;
            const slope = (next - bow) * rows / a.h;
            ctx.save();
            const tilt = (b.y - a.y + (v - .5) * (b.h - a.h)) / Math.max(.001, b.x - a.x);
            ctx.transform(1, tilt, slope, 1, a.x + bow, y);
            ctx.drawImage(source, (w - sw) / 2 + sw * j / steps, (h - sh) / 2 + sh * v, sw / steps, sh / rows,
              0, 0, b.x - a.x + .8, a.h / rows + 1);
            ctx.restore();
          }
        }
      }
      ctx.restore();
      if (bounds.width <= 80) return;
      const p = this.at(this.path.origin(offset));
      const scale = this.path.inkScale(this.path.origin(offset), 1);
      const alpha = Math.min(1, Math.max(0, (bounds.width - 80) / 125));
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.textAlign = "left";
      ctx.fillStyle = ink;
      ctx.font = "400 " + 29 * scale + "px " + view.font;
      ctx.letterSpacing = "-.8px";
      ctx.fillText(project.title + " ↗", p.x, p.y + .5 * p.h + 36 * scale, bounds.width - 12);
      ctx.fillStyle = muted;
      ctx.font = "300 " + 24 * scale + "px " + view.font;
      ctx.fillText(project.credit, p.x, p.y + .5 * p.h + 70 * scale, bounds.width - 14);
      ctx.restore();
    });
    ctx.restore();
  }
}
