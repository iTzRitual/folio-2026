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

export function scrollTimeline(height: number, overflowViewports: number, loop: boolean) {
  const transition = height * (CONFIG.scrollTimeline.VIEWPORTS - 1);
  const details = height * overflowViewports;
  const revealStart = transition + details;
  const reveal = height * CONFIG.workstation.REVEAL_VIEWPORTS;
  const desk = revealStart + reveal;
  const contact = desk + height * CONFIG.workstation.CONTACT_VH / 100;
  const loopStart = contact + height * C.CONTACT_HOLD_VIEWPORTS;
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
