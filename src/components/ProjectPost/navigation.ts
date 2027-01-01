import { acquireRootScrollLock, type RootScrollLockLease } from "@/lib/rootScrollLock";
import type { Flight } from "./flight";
import type { PostVariant } from "./types";

export function navigation(dialog: HTMLDialogElement, frame: Flight, slug: string, variant: PostVariant, base: string) {
  const match = () => location.pathname.replace(/\/$/, "") === base + "/" + slug;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const title = document.title;
  let lock: RootScrollLockLease | undefined;
  let keyboard = false;

  function finish() {
    frame.cancel();
    dialog.querySelector("[data-post-screen] button")?.setAttribute("aria-label", "Pause preview");
    dialog.close();
    if (keyboard) document.querySelector<HTMLElement>('[data-featured-project="' + slug + '"]')?.focus({ preventScroll: true });
    lock?.release();
    lock = undefined;
    document.title = title;
  }

  function show(instant = false) {
    if (!dialog.open) {
      if (!instant) lock = acquireRootScrollLock(window.scrollY, { preventNativeScroll: true });
      dialog.style.removeProperty("opacity");
      dialog.style.removeProperty("--ink");
      dialog.style.removeProperty("--settle");
      dialog.showModal();
      dialog.scrollTop = 0;
      dialog.focus({ preventScroll: true });
      frame.prepare(dialog, slug, variant, instant || reduced(), false);
    }
    dialog.dataset.state = "opening";
    document.title = dialog.querySelector("[data-post-title]")?.textContent + " · Natan Mokrzycki";
    frame.run(1, () => { dialog.dataset.state = "reading"; }, instant);
  }

  function hide() {
    if (!dialog.open || dialog.dataset.state === "closing") return;
    dialog.querySelectorAll("video").forEach(film => film.pause());
    if (frame.phase === 1 && frame.live) frame.prepare(dialog, slug, variant, reduced(), true);
    dialog.dataset.state = "closing";
    frame.run(0, finish);
  }

  function back() {
    if (!dialog.open || dialog.dataset.state === "closing") return;
    if (history.state?.fromRail === slug) history.back();
    else {
      history.replaceState(null, "", base + location.search);
      hide();
    }
  }

  function cancel(event: Event) {
    event.preventDefault();
    back();
  }

  function route() {
    if (match()) show();
    else hide();
  }

  dialog.addEventListener("cancel", cancel);
  window.addEventListener("popstate", route);
  if (match()) show(true);

  return {
    enter(focus: boolean) {
      if (dialog.open) return;
      keyboard = focus;
      history.pushState({ fromRail: slug }, "", base + "/" + slug + "?variant=" + variant);
      show();
    },
    back,
    dispose() {
      dialog.removeEventListener("cancel", cancel);
      window.removeEventListener("popstate", route);
      if (dialog.open) finish();
    },
  };
}
