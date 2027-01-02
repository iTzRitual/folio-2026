import type Lenis from "lenis";
import { portraitDesk } from "@/lib/mobileComposition";
import { CONFIG } from "@/config/constants";
import { wrapScroll } from "@/lib/scrollLoop";
import { rootScrollLock } from "@/lib/rootScrollLock";

const { REST, REVEAL_VIEWPORTS } = CONFIG.workstation;

export function sceneStops(spacer: HTMLElement) {
  const desk = spacer.offsetTop - innerHeight;
  const bio = Math.floor(desk - innerHeight * REVEAL_VIEWPORTS);
  return { bio, desk, cv: desk + Math.max(1, spacer.offsetHeight) };
}

type Stops = ReturnType<typeof sceneStops>;

export function moveScene(lenis: Lenis, stops: Stops, to: keyof Stops, seconds: number = REST.VISIT_SECONDS, slope = 0) {
  const from = lenis.scroll < stops.desk ? "bio" : "cv";
  const fraction = (lenis.scroll - stops.desk) / (stops[from] - stops.desk);
  const ease = (t: number) => t * t * (3 - 2 * t) + slope * t * (1 - t) ** 2;
  let time = 0;

  function play(target: number) {
    const start = time;
    const progress = ease(start);
    lenis.scrollTo(target, {
      userData: { resizeScene },
      duration: seconds * (1 - start),
      easing: t => {
        time = start + t * (1 - start);
        return (ease(time) - progress) / (1 - progress);
      },
    });
  }

  function resizeScene(next: Stops) {
    const origin = next.desk + fraction * (next[from] - next.desk);
    const target = next[to];
    const y = origin + (target - origin) * ease(time);
    const finished = Math.abs(y - target) <= 1;
    lenis.stop();
    window.scrollTo({ top: finished ? target : y, behavior: "instant" });
    lenis.resize();
    lenis.start();
    if (!finished) play(target);
  }

  play(stops[to]);
}

export function activeTravel(lenis?: Lenis) {
  const resize = lenis?.userData.resizeScene;
  if (lenis?.isScrolling === "smooth" && typeof resize === "function") return (next: Stops) => resize(next);
}

export function restingScroll(target: number, direction: number, start: number, desk: number, contact: number, mode: "step" | "free" | "settle" = "settle") {
  if (mode === "free" && target < desk) return;
  if (target <= start + 1 || target >= contact - 1 || Math.abs(target - desk) <= 1) return;
  const [a, b] = target < desk ? [start, desk] : [desk, contact];
  if (mode === "step") return direction > 0 ? b : a;
  const threshold = direction === 0 ? .5 : direction > 0 ? REST.THRESHOLD : 1 - REST.THRESHOLD;
  return target < a + (b - a) * threshold ? a : b;
}

export function settleScroll(
  spacer: HTMLElement,
  getLenis: () => Lenis | undefined = () => undefined,
  cameraReturning?: () => boolean,
  reduced = false,
) {
  const signal = new AbortController();
  const options = { passive: true, signal: signal.signal };
  let timer = 0;
  let touching = false;
  let touchStart = 0;
  let carry = 0;
  let step = false;
  let direction = 0;
  let previousY = window.scrollY;

  function cancel() {
    window.clearTimeout(timer);
    cancelAnimationFrame(carry);
    step = false;
    direction = 0;
  }

  function settle() {
    const lenis = getLenis();
    if (touching || rootScrollLock.active || activeTravel(lenis)) return cancel();
    const stops = sceneStops(spacer);
    const { bio: start, desk, cv: contact } = stops;
    const smooth = lenis?.isScrolling === "smooth";
    const raw = smooth ? lenis.targetScroll : window.scrollY;
    const target = lenis?.options.infinite ? wrapScroll(raw, lenis.limit) : raw;
    const mode = step ? "step" : portraitDesk(innerWidth, innerHeight) ? "free" : "settle";
    const end = restingScroll(target, direction, start, desk, contact, mode);
    cancel();
    if (end === undefined) return;
    if (!lenis) {
      window.scrollTo({ top: end, behavior: reduced ? "instant" : "smooth" });
      return;
    }
    if (!smooth && Math.abs(lenis.scroll - target) > 1) lenis.resize();
    const y = lenis.scroll;
    const distance = target < desk ? desk - start : contact - desk;
    const duration = REST.MIN_SECONDS + REST.TRAVEL_SECONDS * Math.min(1, Math.abs(end - y) / distance);
    const slope = smooth && end !== y
      ? Math.min(2, Math.max(0, CONFIG.scrollTimeline.LENIS_DECAY * (target - y) * duration / (end - y)))
      : 0;
    moveScene(lenis, stops, end === desk ? "desk" : end === contact ? "cv" : "bio", duration, slope);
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
    touchStart = window.scrollY;
    touching = true;
    cancel();
  }, options);
  const release = (event: TouchEvent) => {
    if (!touching || event.touches.length) return;
    touching = false;
    const distance = window.scrollY - touchStart;
    const forward = Math.sign(distance);
    if (event.type !== "touchend" || direction !== forward || rootScrollLock.active ||
      Math.abs(distance) < innerHeight * CONFIG.mobile.PHONE.SWIPE_VIEWPORTS || !portraitDesk(innerWidth, innerHeight)) {
      schedule();
      return;
    }
    const stops = sceneStops(spacer);
    if (window.scrollY <= stops.bio || window.scrollY >= stops.desk || touchStart > stops.desk + 1) {
      schedule();
      return;
    }
    carry = requestAnimationFrame(() => {
      const lenis = getLenis();
      if (!lenis || touching || rootScrollLock.active || activeTravel(lenis)) return;
      const y = lenis.scroll;
      if (y <= stops.bio || y >= stops.desk) return;
      const to = forward > 0 ? "desk" : "bio";
      const fraction = Math.abs(stops[to] - y) / (stops.desk - stops.bio);
      moveScene(lenis, stops, to, REST.MIN_SECONDS + REST.TRAVEL_SECONDS * fraction, 2);
    });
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
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || rootScrollLock.active || nested(event)) return;
    if (!["ArrowDown", "ArrowUp", "PageDown", "PageUp", " ", "Home", "End"].includes(event.key)) return;
    if (event.target instanceof Element && event.target.closest("a, button, input, textarea, select, [contenteditable]")) return;
    cancel();
    const lenis = getLenis();
    const up = event.key === "ArrowUp" || event.key === "PageUp" || (event.key === " " && event.shiftKey);
    if (up && lenis) {
      const stops = sceneStops(spacer);
      const distance = lenis.scroll - stops.desk;
      const atDesk = Math.abs(distance) <= 1;
      const fromCV = distance > 1 && lenis.scroll <= stops.cv + 1;
      if (fromCV || (atDesk && (event.repeat || cameraReturning?.()))) {
        event.preventDefault();
        if (fromCV && !(activeTravel(lenis) && lenis.direction < 0)) {
          const fraction = distance / (stops.cv - stops.desk);
          moveScene(lenis, stops, "desk", REST.MIN_SECONDS + (REST.VISIT_SECONDS - REST.MIN_SECONDS) * fraction);
        }
        return;
      }
      if (atDesk && event.key !== "ArrowUp") {
        event.preventDefault();
        moveScene(lenis, stops, "bio", REST.MIN_SECONDS + REST.TRAVEL_SECONDS);
        return;
      }
    }
    step = event.key === "ArrowDown" || event.key === "ArrowUp";
    direction = step ? (event.key === "ArrowDown" ? 1 : -1) : 0;
    if (lenis?.isScrolling === "smooth") {
      lenis.stop();
      lenis.start();
    }
  }, { signal: signal.signal });
  window.addEventListener("resize", schedule, options);
  return () => {
    signal.abort();
    cancel();
  };
}
