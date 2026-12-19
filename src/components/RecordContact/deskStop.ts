import type { VirtualScrollData } from "lenis";
import { rootScrollLock } from "@/lib/rootScrollLock";

export function createDeskStop() {
  let top = Infinity;
  let previousY = 0;
  let lastWheel = -Infinity;
  let previousDelta = 0;
  let heldAt = -Infinity;
  let touchUntil = 0;
  let approaching = false;

  function reset() {
    heldAt = -Infinity;
    touchUntil = 0;
    approaching = false;
  }

  function virtualScroll(data: VirtualScrollData, target: number) {
    const { event, deltaY } = data;
    if (event.type !== "wheel" || event.ctrlKey || !Number.isFinite(top) || rootScrollLock.active) return true;
    if (deltaY <= 0 || Math.abs(data.deltaX) > deltaY) {
      reset();
      return true;
    }
    const now = performance.now();
    const renewed = now-lastWheel > 125 || (deltaY > previousDelta * 1.45 && deltaY > 8);
    const sustained = now-heldAt > 130 && deltaY >= previousDelta && deltaY > 4;
    lastWheel = now;
    previousDelta = deltaY;
    if (now-heldAt < 480 && !renewed && !sustained) {
      event.preventDefault();
      return false;
    }
    if (target < top && target + deltaY >= top) {
      data.deltaY = top - target;
      approaching = true;
      heldAt = now;
    }
    return true;
  }

  function touch(event: TouchEvent) {
    reset();
    if (event.target instanceof Element && event.target.closest("[data-lenis-prevent]")) return;
    if (event.touches.length === 1 && window.scrollY < top - 1) touchUntil = Infinity;
  }

  function end() {
    if (touchUntil) touchUntil = performance.now() + 1300;
  }

  function listen() {
    const signal = new AbortController();
    const options = { passive: true, signal: signal.signal };
    window.addEventListener("touchstart",touch,options);
    window.addEventListener("touchend",end,options);
    window.addEventListener("touchcancel",reset,options);
    window.addEventListener("keydown",reset,options);
    window.addEventListener("pointerdown",reset,options);
    return () => {
      top = Infinity;
      reset();
      signal.abort();
    };
  }

  function measure(start: number) {
    if (top === start) return;
    top = start;
    previousY = window.scrollY;
    reset();
  }

  function read(onArrival: () => void) {
    const now = performance.now();
    let y = window.scrollY;
    const crossing = previousY < top - .5 && y >= top - .5;
    if (crossing && (approaching || now < touchUntil)) {
      onArrival();
      approaching = false;
      if (now < touchUntil) heldAt = now;
    }
    if (y > top && now < touchUntil && now-heldAt < 850) {
      window.scrollTo({top, behavior:"instant"});
      y = top;
    }
    previousY = y;
    return y;
  }

  return { virtualScroll, measure, listen, read };
}

export type DeskStop = ReturnType<typeof createDeskStop>;
