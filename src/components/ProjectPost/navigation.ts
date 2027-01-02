import Lenis from "lenis";
import { POST_MOTION } from "@/config/projectPost";
import { ENTRANCE } from "@/config/studyEntrance";
import { CONFIG } from "@/config/constants";
import { pageScrollEasing } from "@/lib/pageScrollMotion";
import { restoredPlace, trackReading } from "@/lib/readingEntry";
import { acquireRootScrollLock, type RootScrollLockLease } from "@/lib/rootScrollLock";
import type { Flight } from "./flight";
import type { PostVariant } from "./types";

export function postHref(base: string, slug: string, variant: PostVariant) {
  return base + "/" + slug + (base === "/projects" ? "" : "?variant=" + variant);
}

function restoreArticle(dialog: HTMLDialogElement) {
  const place = restoredPlace();
  if (place) {
    const sameSize = place.width === innerWidth && place.height === innerHeight;
    dialog.scrollTop = sameSize || place.progress === undefined ? place.y
      : place.progress * (dialog.scrollHeight - dialog.clientHeight);
    return;
  }
  const chapter = document.getElementById(location.hash.slice(1));
  if (chapter?.matches("article section h2") && dialog.contains(chapter)) {
    chapter.scrollIntoView({ block: "start", behavior: "instant" });
  }
}

export function navigation(dialog: HTMLDialogElement, frame: Flight, slug: string, variant: PostVariant, base: string) {
  const selected = () => dialog.dataset.project ?? slug;
  const match = () => location.pathname.replace(/\/$/, "") === base + "/" + slug;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const title = document.title;
  let lock: RootScrollLockLease | undefined;
  let keyboard = false;
  let enteredFromRail = false;
  let reader: Lenis | undefined;
  let loaded = false;
  let waitingSince = 0;
  let filmDeadline = 0;

  function point(event: PointerEvent) {
    if (event.pointerType === "touch") return;
    frame.pointer?.set(2 * event.clientX / innerWidth - 1, 1 - 2 * event.clientY / innerHeight);
  }

  function interruptWheel() {
    if (reader?.isScrolling !== "smooth") return;
    reader.stop();
    reader.start();
  }

  function stopReading() {
    dialog.removeEventListener("keydown", interruptWheel);
    dialog.removeEventListener("pointerdown", interruptWheel);
    reader?.destroy();
    reader = undefined;
  }

  function read() {
    frame.reader.arriving = false;
    dialog.dataset.state = "reading";
    if (variant !== "D" || reader || motion.matches) return;
    reader = new Lenis({
      wrapper: dialog,
      content: dialog.querySelector("article")!,
      autoRaf: true,
      duration: CONFIG.scrollTimeline.LENIS_DURATION,
      easing: pageScrollEasing,
      lerp: 0,
    });
    dialog.addEventListener("keydown", interruptWheel);
    dialog.addEventListener("pointerdown", interruptWheel);
  }

  function syncMotion() {
    if (!dialog.open) return;
    if (dialog.dataset.state !== "reading") {
      if (motion.matches) frame.run(frame.target, frame.target ? read : finish, true);
      return;
    }
    if (motion.matches) stopReading();
    else read();
  }

  function finish() {
    stopReading();
    frame.cancel();
    dialog.querySelector("[data-post-screen] button")?.setAttribute("aria-label", "Pause preview");
    dialog.close();
    if (keyboard) document.querySelector<HTMLElement>('[data-featured-project="' + selected() + '"]')?.focus({ preventScroll: true });
    lock?.release();
    lock = undefined;
    document.title = title;
  }

  function configure() {
    const options = new URLSearchParams(location.search);
    const published = base === "/projects";
    const style = options.get("reader") ?? (published ? "H" : null);
    const effect = options.get("reveal") ?? (published ? "1" : null);
    dialog.dataset.reader = style === "F" || style === "G" || style === "H" ? style : "E";
    if (effect === "1" || effect === "quote") dialog.dataset.reveal = effect === "quote" ? effect : "block";
    else delete dialog.dataset.reveal;
  }

  function discardEntry() {
    if (dialog.dataset.state === "preparing") {
      frame.cancel();
      delete dialog.dataset.state;
      dialog.removeAttribute("data-live");
    }
    lock?.release();
    lock = undefined;
    waitingSince = 0;
  }

  function show(direct = false) {
    const prepared = dialog.dataset.state === "preparing" && frame.live && !motion.matches;
    dialog.dataset.state = "opening";
    if (!dialog.open) {
      lock ??= acquireRootScrollLock(window.scrollY, { preventNativeScroll: true });
      dialog.style.removeProperty("opacity");
      dialog.style.removeProperty("--ink");
      dialog.style.removeProperty("--settle");
      if (!prepared) configure();
      dialog.showModal();
      dialog.scrollTop = 0;
      dialog.focus({ preventScroll: true });
      if (!prepared) frame.prepare(dialog, slug, variant, motion.matches, false);
      if (direct && base === "/projects") restoreArticle(dialog);
    }
    document.title = dialog.querySelector("[data-post-title]")?.textContent + " · Natan Mokrzycki";
    frame.run(1, read, direct && !frame.reader.arriving);
  }

  function hide() {
    if (!dialog.open || dialog.dataset.state === "closing") return;
    if (frame.reader.arriving) frame.run(1, read, true);
    stopReading();
    dialog.querySelectorAll("video").forEach(film => film.pause());
    if (frame.phase === 1 && frame.live) frame.prepare(dialog, selected(), variant, motion.matches, true);
    dialog.dataset.state = "closing";
    frame.run(0, finish);
  }

  function back() {
    if (!dialog.open || dialog.dataset.state === "closing") return;
    if (enteredFromRail && history.state?.fromRail === slug) history.back();
    else {
      if (base === "/projects") history.replaceState({ returnToProject: selected() }, "", "/" + location.search + "#projects");
      else history.replaceState(null, "", base + location.search);
      hide();
    }
  }

  function cancel(event: Event) {
    event.preventDefault();
    back();
  }

  function route() {
    if (!loaded) {
      discardEntry();
      return;
    }
    if (match()) show();
    else hide();
  }

  const stopTracking = trackReading(() => {
    if (base !== "/projects" || !dialog.open || !match() || selected() !== slug) return;
    const y = dialog.scrollTop;
    return { width: innerWidth, height: innerHeight, y, progress: y / Math.max(1, dialog.scrollHeight - dialog.clientHeight) };
  });
  dialog.addEventListener("cancel", cancel);
  dialog.addEventListener("pointermove", point, { passive: true });
  motion.addEventListener("change", syncMotion);
  window.addEventListener("popstate", route);

  return {
    prepareEntry(y: number): "waiting" | "ready" | undefined {
      if (loaded || !match()) return;
      if (!lock) {
        lock = acquireRootScrollLock(y, { preventNativeScroll: true });
        waitingSince = performance.now();
      } else lock.update(y);
      if (window.scrollY !== y) window.scrollTo({ top: y, behavior: "instant" });
      const now = performance.now();
      if (motion.matches || now - waitingSince >= ENTRANCE.stallMs) return "ready";
      if (dialog.dataset.state === "preparing") {
        const playing = frame.sheet?.hasAttribute("data-loop") || now >= filmDeadline;
        return frame.reader.joined && frame.inView && playing ? "ready" : "waiting";
      }
      if (!frame.available || !document.querySelector('[data-featured-project="' + slug + '"][data-active="true"]')) return "waiting";
      if (variant !== "D") return "ready";
      filmDeadline = now + POST_MOTION.arrival.filmWait;
      configure();
      dialog.dataset.state = "preparing";
      frame.prepare(dialog, slug, variant, false, false, true);
      return "waiting";
    },
    loaded() {
      if (loaded) return;
      loaded = true;
      if (match()) show(true);
    },
    align(y: number) {
      lock?.update(y);
      if (window.scrollY !== y) window.scrollTo({ top: y, behavior: "instant" });
    },
    enter(focus: boolean) {
      if (dialog.open) return;
      keyboard = focus;
      enteredFromRail = true;
      const path = new URL(postHref(base, slug, variant), location.href);
      if (variant === "D") {
        const query = new URLSearchParams(location.search);
        const style = query.get("reader");
        if (style && ["E", "F", "G", "H"].includes(style)) path.searchParams.set("reader", style);
        const effect = query.get("reveal");
        if (effect === "1" || effect === "quote" || effect === "0") path.searchParams.set("reveal", effect);
        const player = query.get("player");
        if (base === "/lab/case" && player) path.searchParams.set("player", player);
        const turn = query.get("turn");
        if (base === "/lab/case" && (turn === "roll" || turn === "wipe")) path.searchParams.set("turn", turn);
      }
      history.pushState({ fromRail: slug }, "", path);
      show();
    },
    back,
    dispose() {
      stopTracking();
      dialog.removeEventListener("cancel", cancel);
      dialog.removeEventListener("pointermove", point);
      motion.removeEventListener("change", syncMotion);
      window.removeEventListener("popstate", route);
      if (dialog.open) finish();
      else discardEntry();
    },
  };
}
