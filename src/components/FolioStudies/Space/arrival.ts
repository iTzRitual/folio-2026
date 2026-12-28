import type { DeskStop } from "@/components/RecordContact/deskStop";
import { CONFIG } from "@/config/constants";
import { SPACE } from "@/config/studySpace";
import { mobileComposition } from "@/lib/mobileComposition";
import { rootScrollLock } from "@/lib/rootScrollLock";
import { loopScrollDelta, wrapScroll } from "@/lib/scrollLoop";

const { arrival, close } = SPACE;
const radius = close.fade * (CONFIG.scrollTimeline.VIEWPORTS - 1);

export function createArrival() {
  let previous = 0;
  let idleAt = Infinity;
  let lastWheel = -Infinity;

  function wheel(target: number, delta: number, limit: number, time: number) {
    const y = wrapScroll(target, limit);
    const returning = delta < 0 && y > 0 && y + delta <= 0;
    const tail = delta < 0 && y === 0 && time - lastWheel < arrival.idleMs;
    lastWheel = returning || tail ? time : -Infinity;
    if (returning) return -y;
    return tail ? 0 : delta;
  }

  function settle(target: number, position: number, limit: number, height: number, now: number, blocked: boolean) {
    const y = loopScrollDelta(0, wrapScroll(target, limit), limit);
    const reach = height * radius;
    if (blocked || !y || Math.abs(y) > reach) idleAt = Infinity;
    else if (previous !== y) {
      const returning = y < 0 || previous < 0 || previous > y;
      idleAt = returning ? now + arrival.idleMs : Infinity;
    }
    previous = y;
    if (now < idleAt || Math.abs(loopScrollDelta(0, position, limit)) > reach) return false;
    idleAt = Infinity;
    return true;
  }

  return { wheel, settle };
}

export function withHeroArrival(stop: DeskStop): DeskStop {
  const home = createArrival();
  let width = 0, height = 0, compact = false;
  function desktop() {
    if (width !== innerWidth || height !== innerHeight) {
      width = innerWidth;
      height = innerHeight;
      compact = mobileComposition(width, height).compact;
    }
    return !compact;
  }
  return {
    ...stop,
    virtualScroll(data, lenis) {
      if (!stop.virtualScroll(data, lenis)) return false;
      const { event, deltaY } = data;
      if (event.type !== "wheel" || event.ctrlKey || !deltaY || Math.abs(data.deltaX) > Math.abs(deltaY) ||
          !lenis?.options.infinite || !lenis.limit || rootScrollLock.active || !desktop()) return true;
      if (event.target instanceof Element && event.target.closest("[data-lenis-prevent]")) return true;
      data.deltaY = home.wheel(lenis.targetScroll, deltaY, lenis.limit, event.timeStamp);
      if (data.deltaY) return true;
      event.preventDefault();
      return false;
    },
    afterScroll(lenis, from, target, loopStart) {
      stop.afterScroll(lenis, from, target, loopStart);
      if (!lenis.limit || !desktop()) return;
      const blocked = lenis.isStopped || lenis.isLocked || !!lenis.isTouching || !!lenis.userData.heroArrival || rootScrollLock.active;
      if (home.settle(lenis.targetScroll, lenis.scroll, lenis.limit, height, performance.now(), blocked)) {
        lenis.scrollTo(0, {
          duration: arrival.seconds,
          easing: t => 1 - (1 - t) ** 3,
          userData: { heroArrival: true },
        });
      }
    },
  };
}
