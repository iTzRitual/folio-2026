import Lenis from "lenis";
import { CONFIG } from "@/config/constants";
import { pageScrollEasing } from "@/lib/pageScrollMotion";
import { acquireRootScrollLock, type RootScrollLockLease } from "@/lib/rootScrollLock";
import type { Flight } from "./flight";
import type { PostVariant } from "./types";

export function postHref(base: string, slug: string, variant: PostVariant) {
  return base + "/" + slug + (base === "/projects" ? "" : "?variant=" + variant);
}

export function navigation(
  dialog: HTMLDialogElement,
  frame: Flight,
  slugs: readonly string[],
  variant: PostVariant,
  base: string,
  activate: (slug: string) => void,
) {
  const match = () => {
    const current = location.pathname.replace(/\/$/, "");
    return slugs.find(item => current === base + "/" + item);
  };
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const title = document.title;
  let activeSlug = match() ?? slugs[0];
  let lock: RootScrollLockLease | undefined;
  let keyboard = false;
  let enteredFromRail = false;
  let reader: Lenis | undefined;

  function point(event: PointerEvent) {
    if (event.pointerType === "touch") return;
    const pointer = frame.reader.pointer ??= { x: 0, y: 0 };
    pointer.x = event.clientX / innerWidth;
    pointer.y = 1 - event.clientY / innerHeight;
  }

  function interruptWheel() {
    if (reader?.isScrolling !== "smooth") return;
    reader.stop();
    reader.start();
  }

  function stopReading() {
    dialog.removeEventListener("pointermove", point);
    frame.reader.pointer = null;
    dialog.removeEventListener("keydown", interruptWheel);
    dialog.removeEventListener("pointerdown", interruptWheel);
    reader?.destroy();
    reader = undefined;
  }

  function read() {
    dialog.dataset.state = "reading";
    if (variant !== "D" || reader || motion.matches) return;
    dialog.addEventListener("pointermove", point, { passive: true });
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
    if (!dialog.open || dialog.dataset.state !== "reading") return;
    if (motion.matches) stopReading();
    else read();
  }

  function finish() {
    stopReading();
    frame.cancel();
    dialog.querySelector("[data-post-screen] button")?.setAttribute("aria-label", "Pause preview");
    dialog.close();
    if (keyboard) document.querySelector<HTMLElement>('[data-featured-project="' + activeSlug + '"]')?.focus({ preventScroll: true });
    lock?.release();
    lock = undefined;
    document.title = title;
  }

  function show(slug: string, instant = false) {
    activeSlug = slug;
    activate(slug);
    if (!dialog.open) {
      if (!instant) lock = acquireRootScrollLock(window.scrollY, { preventNativeScroll: true });
      dialog.style.removeProperty("opacity");
      dialog.style.removeProperty("--ink");
      dialog.style.removeProperty("--settle");
      const options = new URLSearchParams(location.search);
      const style = options.get("reader");
      const effect = options.get("reveal");
      dialog.dataset.reader = style === "F" || style === "G" || style === "H" ? style : "E";
      if (effect === "1" || effect === "quote") dialog.dataset.reveal = effect === "quote" ? effect : "block";
      else delete dialog.dataset.reveal;
      dialog.showModal();
      dialog.scrollTop = 0;
      dialog.focus({ preventScroll: true });
      frame.prepare(dialog, slug, variant, instant || motion.matches, false);
    }
    dialog.dataset.state = "opening";
    document.title = dialog.querySelector("[data-post-title]")?.textContent + " · Natan Mokrzycki";
    frame.run(1, read, instant);
  }

  function hide() {
    if (!dialog.open || dialog.dataset.state === "closing") return;
    stopReading();
    dialog.querySelectorAll("video").forEach(film => film.pause());
    if (frame.phase === 1 && frame.live) frame.prepare(dialog, activeSlug, variant, motion.matches, true);
    dialog.dataset.state = "closing";
    frame.run(0, finish);
  }

  function back() {
    if (!dialog.open || dialog.dataset.state === "closing") return;
    if (enteredFromRail && history.state?.fromRail === activeSlug) history.back();
    else {
      if (base === "/projects") history.replaceState({ returnToProject: activeSlug }, "", "/" + location.search + "#projects");
      else history.replaceState(null, "", base + location.search);
      hide();
    }
  }

  function cancel(event: Event) {
    event.preventDefault();
    back();
  }

  function route() {
    const matched = match();
    if (matched) show(matched);
    else hide();
  }

  dialog.addEventListener("cancel", cancel);
  motion.addEventListener("change", syncMotion);
  window.addEventListener("popstate", route);
  const initial = match();
  if (initial) show(initial, true);

  return {
    enter(slug: string, focus: boolean) {
      if (dialog.open) return;
      keyboard = focus;
      enteredFromRail = true;
      const path = new URL(postHref(base, slug, variant), location.href);
      if (variant === "D") {
        const query = new URLSearchParams(location.search);
        const style = query.get("reader");
        if (style && ["E", "F", "G", "H"].includes(style)) path.searchParams.set("reader", style);
        const effect = query.get("reveal");
        if (effect === "1" || effect === "quote") path.searchParams.set("reveal", effect);
      }
      history.pushState({ fromRail: slug }, "", path);
      show(slug);
    },
    back,
    dispose() {
      dialog.removeEventListener("cancel", cancel);
      motion.removeEventListener("change", syncMotion);
      window.removeEventListener("popstate", route);
      if (dialog.open) finish();
    },
  };
}
