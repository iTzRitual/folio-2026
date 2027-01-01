import { CONFIG } from "@/config/constants";

const C = CONFIG.scrollTimeline;

export function focusTravel(distance: number, height: number) {
  const { MIN_SECONDS, PER_VIEWPORT, MAX_SECONDS } = C.FOCUS;
  return Math.min(MAX_SECONDS, MIN_SECONDS + PER_VIEWPORT * Math.abs(distance) / height);
}

export function focusEasing(t: number) {
  return 1 - (1 - t) ** 3;
}

export function sectionTravel(distance: number, height: number) {
  const { MIN_SECONDS, TRAVEL_SECONDS } = CONFIG.workstation.REST;
  return MIN_SECONDS + TRAVEL_SECONDS * Math.sqrt(Math.abs(distance) / height);
}

export function sectionEasing(t: number) {
  return t * t * (3 - 2 * t);
}

export function pageScrollEasing(progress: number) {
  const time = Math.max(0, Math.min(1, progress)) * C.LENIS_DURATION;
  const tail = Math.max(0, Math.min(1, (time - C.LENIS_SETTLE_START) / (C.LENIS_DURATION - C.LENIS_SETTLE_START)));
  const settle = tail ** 3 * (tail * (tail * 6 - 15) + 10);
  return 1 - Math.exp(-C.LENIS_DECAY * time) * (1 - settle);
}
