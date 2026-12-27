import { CONFIG } from "@/config/constants";

export const LOOP_VARIANTS = ["drift", "orbit", "raster", "lens", "prism", "signal", "return"] as const;
export const DRIFT_VARIANTS = ["drift", "drift-slope", "drift-vinyl"] as const;
export type DriftVariant = typeof DRIFT_VARIANTS[number];
export type LoopVariant = typeof LOOP_VARIANTS[number] | DriftVariant;

export function isDrift(variant?: LoopVariant): variant is DriftVariant {
  return variant === "drift" || variant === "drift-slope" || variant === "drift-vinyl";
}

export function loopFamily(variant: LoopVariant) {
  return isDrift(variant) ? "drift" : variant;
}

export function loopFromId(id: string | null) {
  return LOOP_VARIANTS.find(choice => choice === id) ?? DRIFT_VARIANTS.find(choice => choice === id);
}

const C = CONFIG.scrollLoop;
export const LOOP_VIEWPORTS = C.CONTACT_HOLD_VIEWPORTS + C.TRANSITION_VIEWPORTS;

export function scrollTimeline(height: number, overflowViewports: number, loop: boolean, hold: number = C.CONTACT_HOLD_VIEWPORTS) {
  const transition = height * (CONFIG.scrollTimeline.VIEWPORTS - 1);
  const details = height * overflowViewports;
  const revealStart = transition + details;
  const reveal = height * CONFIG.workstation.REVEAL_VIEWPORTS;
  const desk = revealStart + reveal;
  const contact = desk + height * CONFIG.workstation.CONTACT_VH / 100;
  const loopStart = contact + height * hold;
  const limit = Math.round(contact + (loop ? height * LOOP_VIEWPORTS : 0));
  return { transition, details, revealStart, reveal, desk, contact, loopStart, limit };
}

export function wrapScroll(y: number, limit = 0) {
  return limit > 0 && (y < 0 || y >= limit) ? ((y % limit) + limit) % limit : y;
}

export function loopScrollDelta(previous: number, current: number, limit: number) {
  const delta = current - previous;
  return limit > 0 && Math.abs(delta) > limit / 2 ? delta - Math.sign(delta) * limit : delta;
}

export function loopProgress(y: number, start: number, limit: number) {
  if (y <= start || y >= limit) return 0;
  return (y - start) / (limit - start);
}

type PickupFrame = {
  from: number;
  current: number;
  target: number;
  limit: number;
  progress: number;
};

export class PickupGate {
  private remaining = 0;
  private edge = Infinity;

  setLoopStart(start: number) {
    const edge = Math.floor(start) - 1;
    if (this.edge !== edge) this.cancel();
    this.edge = edge;
  }

  cancel() {
    this.remaining = 0;
  }

  reverseOffset(scroll: number, ahead: number, progress: number) {
    if (progress >= CONFIG.workstation.PAPER.LIFT_END || scroll > this.edge + 1) return 0;
    return scroll + ahead > this.edge ? Math.max(0, ahead) : 0;
  }

  get waiting() {
    return this.remaining > 0;
  }

  advance({ from, current, target, limit, progress }: PickupFrame) {
    if (target < from || limit <= this.edge) {
      this.cancel();
      return;
    }
    if (Math.abs(from - this.edge) > 1) this.cancel();
    if (this.waiting && progress === 1) {
      const destination = Math.min(limit, target + this.remaining);
      this.cancel();
      return { destination, immediate: false };
    }
    if (current <= from || (!this.waiting && progress >= CONFIG.workstation.PAPER.LIFT_END)) return;
    const gap = this.edge - wrapScroll(from, limit);
    const distance = gap < -1 ? gap + limit : Math.max(0, gap);
    if (current - from <= distance) return;
    this.remaining = Math.min(limit - this.edge, this.remaining + target - from - distance);
    return { destination: this.edge, immediate: true };
  }
}
