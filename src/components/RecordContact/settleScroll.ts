import type Lenis from "lenis";
import { CONFIG } from "@/config/constants";
import { wrapScroll } from "@/lib/scrollLoop";
import { rootScrollLock } from "@/lib/rootScrollLock";

export function settleScroll(spacer: HTMLElement, getLenis?: () => Lenis | undefined) {
  const signal = new AbortController();
  const options = { passive: true, signal: signal.signal };
  let timer = 0;
  let frame = 0;
  let touching = false;
  let fromRecord = false;
  let tracking = false;

  function cancel() {
    window.clearTimeout(timer);
    cancelAnimationFrame(frame);
    tracking = false;
  }

  function settle() {
    tracking = false;
    const lenis = getLenis?.();
    const start = spacer.offsetTop - innerHeight;
    const distance = spacer.offsetHeight;
    const y = window.scrollY;
    const raw = lenis?.isScrolling === "smooth" ? lenis.targetScroll : y;
    const target = lenis?.options.infinite ? wrapScroll(raw, lenis.limit) : raw;
    const part = (target - start) / distance;
    if (rootScrollLock.active || part <= 0 || part >= 1 || y < start - 1) return;
    const threshold = CONFIG.workstation.CONTACT_THRESHOLD;
    const end = start + (part < (fromRecord ? 1 - threshold : threshold) ? 0 : distance);
    const duration = 310 + 460 * Math.abs(end - y) / distance;
    const began = performance.now();
    const tick = (now: number) => {
      if (rootScrollLock.active) return;
      const t = Math.min(1, Math.max(0, (now - began) / duration));
      const next = y + (end - y) * t * t * (3 - 2 * t);
      if (lenis) lenis.scrollTo(next, { immediate: true });
      else window.scrollTo({ top: next, behavior: "instant" });
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  function schedule() {
    if (!tracking || touching) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(settle, getLenis?.() ? 350 : 215);
  }

  function begin() {
    if (!tracking) fromRecord = window.scrollY > spacer.offsetTop - innerHeight + spacer.offsetHeight * .8;
    cancel();
    tracking = true;
  }

  window.addEventListener("wheel", event => {
    if (event.ctrlKey || !event.deltaY || rootScrollLock.active) return;
    if (event.target instanceof Element && event.target.closest("[data-lenis-prevent]")) return;
    begin();
    schedule();
  }, options);
  window.addEventListener("touchstart", event => {
    if (event.target instanceof Element && event.target.closest("[data-lenis-prevent]")) return;
    touching = true;
    if (event.touches.length === 1) begin();
    else cancel();
  }, options);
  window.addEventListener("touchend", () => {
    touching = false;
    schedule();
  }, options);
  window.addEventListener("scroll", () => {
    if (!getLenis?.()) schedule();
  }, options);
  window.addEventListener("touchcancel", () => {
    touching = false;
    cancel();
  }, options);
  window.addEventListener("keydown", cancel, options);
  window.addEventListener("pointerdown", cancel, options);
  window.addEventListener("resize", cancel, options);
  return () => {
    signal.abort();
    cancel();
  };
}
