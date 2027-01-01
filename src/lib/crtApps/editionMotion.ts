import { CONFIG } from "@/config/constants";
import { CRT_APPS } from "@/config/crtApps";
import { STUDY_REVEAL as timing } from "@/config/studyReveal";
import type { DetailsSectionKey } from "@/data/detailsContent";
import { wipePhase, wipeScale } from "../revealWipe";

type Page = DetailsSectionKey | "tools" | "index";
const delay = CONFIG.detailsTimings;
const stagger = timing.maxDelay - timing.lead * delay.HEADING_DELAY;
const span = timing.cover + timing.uncover + stagger;
const { exitRate } = CRT_APPS.reader;

export class Passage {
  page: Page = "projects";
  private requested?: Page;
  private last = 0;
  private elapsed = span;

  update(next: Page, now: number, reduced: boolean) {
    const changed = this.requested !== next;
    const dt = changed && !this.leaving ? 0 : Math.max(0, (now - this.last) / 1000);
    this.last = now;
    if (reduced || !this.requested || next === "index") {
      const dirty = changed || this.elapsed !== span;
      this.requested = this.page = next;
      this.elapsed = span;
      return dirty;
    }
    if (!changed && !this.leaving && this.elapsed === span) return false;
    this.requested = next;
    if (this.page === "index") this.elapsed = 0;
    if (this.leaving) {
      this.elapsed -= dt * exitRate;
      if (this.elapsed <= 0) {
        this.page = next;
        this.elapsed = -this.elapsed / exitRate;
      }
    } else {
      this.elapsed += dt;
    }
    this.elapsed = Math.min(span, this.elapsed);
    return true;
  }

  get leaving() { return this.page !== this.requested; }
  get interactive() { return !this.leaving && this.elapsed >= timing.cover + stagger; }

  phase(order: number) {
    if (this.elapsed === span) return 2;
    const lead = order < 0 ? 0 : Math.min(stagger,
      (delay.BODY_DELAY - delay.HEADING_DELAY + order * delay.BODY_STAGGER_STEP) * timing.lead);
    return wipePhase(this.elapsed - lead, timing.cover, timing.uncover);
  }

  reveal(y: number) {
    const phase = this.phase(y / 110);
    return phase < 1 ? 0 : 1 - wipeScale(phase, true);
  }
}

export function revealText(ctx: CanvasRenderingContext2D, phase: number, value: string, x: number, y: number,
  size: number, tint: string, max?: number) {
  if (phase <= 0) return;
  if (phase >= 2) return ctx.fillText(value, x, y, max);
  const width = Math.min(ctx.measureText(value).width, max ?? Infinity);
  const left = ctx.textAlign === "center" ? x - width / 2 : ctx.textAlign === "right" ? x - width : x;
  revealLine(ctx, phase, left, y, width, size, tint, () => ctx.fillText(value, x, y, max));
}

export function revealLine(ctx: CanvasRenderingContext2D, phase: number, x: number, y: number,
  width: number, height: number, tint: string, draw: () => void) {
  if (phase <= 0) return;
  if (phase >= 1) draw();
  if (phase >= 2) return;
  const block = CONFIG.detailsReveal;
  const w = width * block.BLOCK_WIDTH_MULT;
  const h = height * block.BLOCK_HEIGHT_MULT;
  const visible = w * wipeScale(phase, true);
  const left = x + (width - w) / 2 + (phase < 1 ? 0 : w - visible);
  ctx.save();
  ctx.fillStyle = tint;
  ctx.beginPath();
  ctx.roundRect(left, y - h / 2, visible, h, Math.min(block.BLOCK_RADIUS_PX, h / 4));
  ctx.fill();
  ctx.restore();
}
