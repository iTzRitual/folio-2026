import { MathUtils } from "three";
import type { DetailsSectionKey } from "@/data/detailsContent";

const timings = {
  A: { out: 165, pause: 0, enter: 330 },
  B: { out: 180, pause: 185, enter: 345 },
  C: { out: 190, pause: 340, enter: 365 },
};
type Page = DetailsSectionKey | "tools" | "index";
const unit = (value: number) => MathUtils.clamp(value, 0, 1);

export class Passage {
  readonly variant: keyof typeof timings;
  page: Page = "projects";
  private requested?: Page;
  private started = 0;
  private amount = 1;
  leaving = false;
  emblem = 1;
  points?: Float32Array;

  attach(points: Float32Array) {
    this.points = points;
    return () => { this.points = undefined; };
  }

  constructor(variant: string | null) {
    this.variant = variant === "A" || variant === "C" ? variant : "B";
  }

  update(next: Page, now: number, reduced: boolean) {
    const { out, pause, enter } = timings[this.variant];
    const changed = this.requested !== next;
    if (reduced || !this.requested || next === "index") {
      const dirty = changed || this.amount !== 1;
      this.requested = this.page = next;
      this.leaving = false;
      this.amount = this.emblem = 1;
      return dirty;
    }
    if (changed) {
      this.requested = next;
      if (this.page === "index") this.started = now - out;
      else if (!this.leaving && this.amount > 0) this.started = now - out * (1 - this.amount);
    } else if (this.amount === 1 && !this.leaving) return false;
    const time = now - this.started;
    this.leaving = time < out;
    this.emblem = unit((time - out * .48) / (out * .52 + pause + enter * .36));
    if (!this.leaving) this.page = next;
    this.amount = this.leaving ? unit(1 - time / out) : unit((time - out - pause) / enter);
    return true;
  }

  reveal(y: number) {
    const delay = unit(y / 555) * .33;
    const t = unit((this.amount - (this.leaving ? .33 - delay : delay)) / .67);
    return 1 - (1 - t) ** 3;
  }

  get interactive() {
    return !this.leaving && this.amount > .3;
  }
}

export function drawEmblem(ctx: CanvasRenderingContext2D, motion: Passage, image: (src: string) => HTMLImageElement | null, light: boolean) {
  const t = motion.emblem;
  if (motion.variant === "A") return;
  const contour = motion.variant === "B" || !motion.points ? image("/folio-studies/contour.webp") : null;
  if (t <= 0 || t >= 1) return;
  const opacity = MathUtils.smoothstep(Math.min(t, 1 - t), 0, .28);
  ctx.save();
  ctx.translate(368, 262);
  ctx.globalAlpha = opacity;
  const points = motion.points;
  if (motion.variant === "C" && points) {
    const turn = .57 - 1.65 * t;
    const c = Math.cos(turn), s = Math.sin(turn);
    const scatter = Math.max(0, Math.abs(t - .46) * 2.45 - .38) ** 2;
    const size = 148 + t * 38;
    for (let layer = 0; layer < 3; layer++) {
      ctx.fillStyle = light ? ["#88868e", "#47495c", "#0c1124"][layer] : ["#56596a", "#afb7c7", "#f7fbff"][layer];
      for (let i = 0; i < points.length; i += 6) {
        const nz = c * points[i + 5] - s * points[i + 3];
        if (nz <= 0) continue;
        const lightness = nz + .52 * points[i + 4] - .22 * points[i + 3];
        if (layer !== (lightness < .46 ? 0 : lightness < .94 ? 1 : 2)) continue;
        const a = points[i] * c + points[i + 2] * s;
        const scale = size * (1 + scatter * (1 + (i % 71) / 30));
        const r = 1.7 + layer * .55;
        ctx.fillRect(a * scale, -points[i + 1] * scale, r, r);
      }
    }
  } else if (contour) {
    if (light) ctx.filter = "invert(1)";
    const size = 305 + 76 * t;
    const sweep = (1 - opacity) * (t < .5 ? 1 : -1);
    for (let i = 0; i < 32; i++) {
      const y = i / 32;
      const shift = sweep * (80 + y * 100 + 12 * Math.sin(i));
      ctx.drawImage(contour, 0, y * contour.height, contour.width, contour.height / 32,
        shift - size * .5, (y - .5) * size, size, size / 32 + .3);
    }
  }
  ctx.restore();
}
