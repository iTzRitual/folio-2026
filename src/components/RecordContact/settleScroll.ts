import type Lenis from "lenis";
import { CONFIG } from "@/config/constants";
import { wrapScroll } from "@/lib/scrollLoop";
import { rootScrollLock } from "@/lib/rootScrollLock";

const { REST, REVEAL_VIEWPORTS } = CONFIG.workstation;

export function restingScroll(target: number, direction: number, start: number, desk: number, contact: number, step = false) {
  if (target <= start || target >= contact || target === desk) return;
  const [a, b] = target < desk ? [start, desk] : [desk, contact];
  if (step) return direction > 0 ? b : a;
  const threshold = direction === 0 ? .5 : direction > 0 ? REST.THRESHOLD : 1 - REST.THRESHOLD;
  return target < a + (b - a) * threshold ? a : b;
}

export function settleScroll(spacer: HTMLElement, getLenis: () => Lenis | undefined = () => undefined) {
  const signal = new AbortController();
  const options = { passive: true, signal: signal.signal };
  let timer = 0;
  let touching = false;
  let step = false;
  let direction = 0;
  let previousY = window.scrollY;

  function cancel() {
    window.clearTimeout(timer);
    step = false;
    direction = 0;
  }

  function settle() {
    const lenis = getLenis();
    if (touching || rootScrollLock.active) return;
    const desk = spacer.offsetTop - innerHeight;
    const start = Math.floor(desk - innerHeight * REVEAL_VIEWPORTS);
    const contact = desk + spacer.offsetHeight;
    const smooth = lenis?.isScrolling === "smooth";
    const raw = smooth ? lenis.targetScroll : window.scrollY;
    const target = lenis?.options.infinite ? wrapScroll(raw, lenis.limit) : raw;
    const end = restingScroll(target, direction, start, desk, contact, step);
    cancel();
    if (end === undefined) return;
    const y = lenis?.scroll ?? window.scrollY;
    if (!lenis) {
      window.scrollTo({ top: end, behavior: "smooth" });
      return;
    }
    const distance = target < desk ? desk - start : contact - desk;
    const duration = REST.MIN_SECONDS + REST.TRAVEL_SECONDS * Math.min(1, Math.abs(end - y) / distance);
    const slope = smooth && end !== y
      ? Math.min(2, Math.max(0, CONFIG.scrollTimeline.LENIS_DECAY * (target - y) * duration / (end - y)))
      : 0;
    lenis.scrollTo(end, {
      duration,
      easing: t => t * t * (3 - 2 * t) + slope * t * (1 - t) ** 2,
    });
  }

  function schedule() {
    window.clearTimeout(timer);
    if (!touching) timer = window.setTimeout(settle, REST.IDLE_MS);
  }

  const nested = (event: Event) => event.target instanceof Element && event.target.closest("[data-lenis-prevent]");
  window.addEventListener("wheel", event => {
    if (event.ctrlKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY) || rootScrollLock.active || nested(event)) return;
    step = false;
    direction = Math.sign(event.deltaY);
    schedule();
  }, options);
  window.addEventListener("touchstart", event => {
    if (nested(event)) return;
    touching = true;
    cancel();
  }, options);
  const release = (event: TouchEvent) => {
    if (!touching || event.touches.length) return;
    touching = false;
    schedule();
  };
  window.addEventListener("touchend", release, options);
  window.addEventListener("touchcancel", release, options);
  window.addEventListener("scroll", () => {
    const delta = window.scrollY - previousY;
    previousY = window.scrollY;
    if (!delta || rootScrollLock.active) return;
    if (touching) direction = Math.sign(delta);
    else if (getLenis()?.isScrolling !== "smooth") schedule();
  }, options);
  window.addEventListener("keydown", event => {
    if (event.metaKey || event.ctrlKey || event.altKey || rootScrollLock.active || nested(event)) return;
    if (!["ArrowDown", "ArrowUp", "PageDown", "PageUp", " ", "Home", "End"].includes(event.key)) return;
    if (event.target instanceof Element && event.target.closest("a, button, input, textarea, select, [contenteditable]")) return;
    cancel();
    step = event.key === "ArrowDown" || event.key === "ArrowUp";
    direction = step ? (event.key === "ArrowDown" ? 1 : -1) : 0;
    const lenis = getLenis();
    if (lenis?.isScrolling === "smooth") {
      lenis.stop();
      lenis.start();
    }
  }, options);
  window.addEventListener("resize", cancel, options);
  return () => {
    signal.abort();
    cancel();
  };
}
