import type Lenis from "lenis";
import type { VirtualScrollData } from "lenis";
import { CONFIG } from "@/config/constants";
import { PickupGate, wrapScroll } from "@/lib/scrollLoop";
import { rootScrollLock } from "@/lib/rootScrollLock";

const { DESK_STOP } = CONFIG.workstation;

export function createDeskStop() {
  let top = Infinity;
  let phone = Infinity;
  let contact = Infinity;
  let touchMin = -Infinity;
  let touchMax = Infinity;
  let previousY = 0;
  let lastWheel = -Infinity;
  let previousDelta = 0;
  let heldAt = -Infinity;
  let lastReturn: number | undefined;
  let touchUntil = 0;
  let approaching = false;
  let pickup: { progress: number } | undefined;
  const gate = new PickupGate();

  function cameraReturning() {
    return (pickup?.progress ?? 0) > DESK_STOP.ARRIVAL_FRACTION;
  }

  function resetGesture() {
    heldAt = -Infinity;
    lastReturn = undefined;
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
    if ((deltaY || event.type === "touchstart") && !event.ctrlKey && !rootScrollLock.active && lenis?.userData?.returningToHero) {
      lenis.scrollTo(lenis.animatedScroll, { immediate: true, programmatic: false });
    }
    if (event.type !== "wheel" || !deltaY || event.ctrlKey || !Number.isFinite(top) || rootScrollLock.active) return true;
    touchUntil = 0;
    const limit = lenis?.options.infinite ? lenis.limit : 0;
    const raw = lenis?.targetScroll ?? window.scrollY;
    if (deltaY < 0) {
      const offset = limit && lenis && pickup
        ? gate.reverseOffset(lenis.scroll, raw - lenis.animatedScroll, pickup.progress)
        : 0;
      const target = wrapScroll(raw - offset, limit);
      const arriving = (lenis?.scroll ?? window.scrollY) - top > (contact - top) * DESK_STOP.ARRIVAL_FRACTION;
      const momentum = lastReturn !== undefined && (arriving || event.timeStamp - lastReturn < DESK_STOP.WHEEL_IDLE_MS);
      if (target === top && !offset && (momentum || cameraReturning())) {
        lastReturn = event.timeStamp;
        event.preventDefault();
        return false;
      }
      reset();
      data.deltaY -= offset;
      if (target > top && Math.round(target + deltaY) <= top) {
        data.deltaY = top - target - offset;
        lastReturn = event.timeStamp;
      }
      return true;
    }
    lastReturn = undefined;
    if (Math.abs(data.deltaX) > deltaY) {
      reset();
      return true;
    }
    const target = wrapScroll(raw, limit);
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
    if (event.touches.length !== 1 || rootScrollLock.active) return;
    if (event.target instanceof Element && event.target.closest("[data-lenis-prevent]")) return;
    const start = window.scrollY;
    touchMin = start > top + 1 || (start >= top - 1 && cameraReturning()) ? top : -Infinity;
    touchMax = start < top - 1 ? top : start < contact - 1 ? contact : Infinity;
    if (phone < top && !(event.target instanceof Element && event.target.closest("[data-passage]"))) {
      if (start < phone - 1) touchMax = phone;
      if (start > phone + 1 && start <= top + 1) touchMin = Math.max(touchMin, phone);
    }
    touchUntil = Infinity;
  }

  function end() {
    if (touchUntil) touchUntil = performance.now() + DESK_STOP.TOUCH_INERTIA_MS;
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

  function measure(start: number, end: number, pause = start) {
    if (top === start && contact === end && phone === pause) return;
    phone = pause;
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
    if (touching && !rootScrollLock.active && !lenis?.userData.resizeScene) {
      const stop = Math.max(touchMin, Math.min(touchMax, y));
      if (y !== stop) {
        if (lenis) lenis.scrollTo(stop, { immediate: true });
        else window.scrollTo({ top: stop, behavior: "instant" });
        y = stop;
      }
    }
    previousY = y;
    return y;
  }

  return { virtualScroll, measure, listen, read, afterScroll, nativeScroll, cameraReturning, resetGesture };
}

export type DeskStop = ReturnType<typeof createDeskStop>;
