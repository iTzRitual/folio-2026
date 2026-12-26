import type Lenis from "lenis";
import type { VirtualScrollData } from "lenis";
import { PickupGate, wrapScroll } from "@/lib/scrollLoop";
import { rootScrollLock } from "@/lib/rootScrollLock";

export function createDeskStop() {
  let top = Infinity;
  let contact = Infinity;
  let touchStop = Infinity;
  let previousY = 0;
  let lastWheel = -Infinity;
  let previousDelta = 0;
  let heldAt = -Infinity;
  let touchUntil = 0;
  let approaching = false;
  let pickup: { progress: number } | undefined;
  const gate = new PickupGate();

  function resetGesture() {
    heldAt = -Infinity;
    touchUntil = 0;
    approaching = false;
  }

  function reset() {
    resetGesture();
    gate.cancel();
  }

  function afterScroll(lenis: Lenis, from: number, target: number, loopStart?: number) {
    if (loopStart !== undefined) gate.setLoopStart(loopStart);
    if (!pickup || (!gate.waiting && target <= from)) return;
    const move = gate.advance({
      from, target, limit: lenis.limit, progress: pickup.progress,
      current: lenis.isScrolling === "smooth" ? lenis.animatedScroll : target,
    });
    if (!move) return;
    const { duration, easing } = lenis.options;
    lenis.scrollTo(move.destination, { immediate: move.immediate, programmatic: false, duration, easing });
  }

  function nativeScroll(lenis: Lenis) {
    if (lenis.isScrolling !== "native" || !lenis.options.infinite || rootScrollLock.active) return;
    afterScroll(lenis, lenis.animatedScroll - lenis.velocity, lenis.animatedScroll);
  }

  function virtualScroll(data: VirtualScrollData, lenis?: Lenis) {
    const { event, deltaY } = data;
    if (event.target instanceof Element && event.target.closest("[data-lenis-prevent]")) return true;
    if (event.type !== "wheel" || event.ctrlKey || !Number.isFinite(top) || rootScrollLock.active) return true;
    const limit = lenis?.options.infinite ? lenis.limit : 0;
    const target = wrapScroll(lenis?.targetScroll ?? window.scrollY, limit);
    if (deltaY <= 0 || Math.abs(data.deltaX) > deltaY) {
      if (deltaY < 0 && limit && lenis && pickup) {
        data.deltaY -= gate.reverseOffset(lenis.scroll, lenis.targetScroll - lenis.animatedScroll, pickup.progress);
      }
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
    const destination = target < top ? top : target < contact ? contact : limit + top;
    if (target < destination && target + deltaY >= destination) {
      data.deltaY = destination - target;
      approaching = destination !== contact;
      heldAt = now;
    }
    return true;
  }

  function touch(event: TouchEvent) {
    reset();
    if (event.target instanceof Element && event.target.closest("[data-lenis-prevent]")) return;
    touchStop = window.scrollY < top - 1 ? top : contact;
    if (event.touches.length === 1 && window.scrollY < touchStop - 1) touchUntil = Infinity;
  }

  function end() {
    if (touchUntil) touchUntil = performance.now() + 1300;
  }

  function listen(hand?: { progress: number }) {
    pickup = hand;
    const signal = new AbortController();
    const options = { passive: true, signal: signal.signal };
    window.addEventListener("touchstart",touch,options);
    window.addEventListener("touchend",end,options);
    window.addEventListener("touchcancel",reset,options);
    window.addEventListener("keydown",reset,options);
    window.addEventListener("pointerdown",reset,options);
    window.addEventListener("blur",reset,options);
    return () => {
      pickup = undefined;
      contact = top = Infinity;
      reset();
      signal.abort();
    };
  }

  function measure(start: number, end: number) {
    if (top === start && contact === end) return;
    contact = end;
    top = start;
    previousY = window.scrollY;
    reset();
  }

  function read(onArrival: () => void, lenis?: Lenis) {
    const now = performance.now();
    if (lenis?.options.infinite && window.scrollY > lenis.limit) lenis.resize();
    let y = lenis?.options.infinite ? wrapScroll(window.scrollY, lenis.limit) : window.scrollY;
    if (lenis && Math.abs(y - previousY) > lenis.limit / 2) resetGesture();
    const touching = now < touchUntil;
    if (previousY < top - .5 && y >= top - .5 && (approaching || touching)) {
      onArrival();
      approaching = false;
    }
    if (touching && previousY < touchStop - .5 && y >= touchStop - .5) heldAt = now;
    if (touching && y > touchStop && now-heldAt < 850) {
      if (lenis) lenis.scrollTo(touchStop, { immediate: true });
      else window.scrollTo({ top: touchStop, behavior: "instant" });
      y = touchStop;
    }
    previousY = y;
    return y;
  }

  return { virtualScroll, measure, listen, read, afterScroll, nativeScroll };
}

export type DeskStop = ReturnType<typeof createDeskStop>;
