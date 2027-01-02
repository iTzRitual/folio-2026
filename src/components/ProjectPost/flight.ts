import type { Vector2 } from "three";
import { POST_MOTION as timing } from "@/config/projectPost";
import type { ReaderView } from "@/context/WorkPreviewContext";
import type { PostVariant } from "./types";

export type Flight = ReturnType<typeof createFlight>;

export const clamp = (x: number) => Math.min(1, Math.max(0, x));

export function ramp(x: number, [start, end]: readonly [number, number]) {
  const t = clamp((x - start) / (end - start));
  return t * t * (3 - 2 * t);
}

function ease(x: number, period: readonly [number, number]) {
  const t = clamp((x - period[0]) / (period[1] - period[0]));
  const a = t * t;
  const b = (1 - t) ** 3;
  return a / (a + b);
}

function letters(node: HTMLElement | null) {
  if (!node || node.hidden) return;
  const text = Array.from(node.childNodes).find(item => item.nodeType === Node.TEXT_NODE) ?? node.firstChild;
  if (!text) return;
  const range = document.createRange();
  range.selectNodeContents(text);
  const rect = range.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const transform = getComputedStyle(node).transform;
  const matrix = new DOMMatrix(transform === "none" ? undefined : transform);
  return {
    x: rect.x,
    y: rect.y + rect.height * .5 - matrix.b * rect.width / (2 * Math.max(.01, matrix.a)),
    angle: Math.atan2(matrix.b, matrix.a),
    size: parseFloat(getComputedStyle(node).fontSize) * Math.abs(matrix.d),
    width: rect.width,
  };
}

function lift(source: HTMLElement | null, dest: HTMLElement, deep: boolean) {
  const original = deep ? undefined : letters(source);
  const style = dest.style;
  style.transform = "";
  const rect = dest.getBoundingClientRect();
  const scaleY = (original?.size ?? 0) / parseFloat(getComputedStyle(dest).fontSize);
  const scaleX = (original?.width ?? 0) / Math.max(1, rect.width);
  const match = !deep && original && original.y > 0 && original.y < innerHeight;
  const dx = match ? original.x - rect.x : 0;
  const dy = match ? original.y - (rect.top + rect.height / 2) : 0;
  return (t: number) => {
    const back = 1 - t;
    const stride = 1 - ramp(t, [0, .42]);
    const height = 1 - ramp(t, [.14, .8]);
    const zoom = 1 - ramp(t, [.4, .94]);
    style.opacity = String(match ? 1 : t);
    style.transform = t === 1 || !match ? "" :
      "translate3d(" + dx * stride + "px," + dy * height + "px,0) rotate(" + original.angle * back +
      "rad) scale(" + (1 + zoom * (scaleX - 1)) + "," + (1 + zoom * (scaleY - 1)) + ")";
  };
}

export function createFlight(project: number) {
  let draw: (phase: number) => void = () => {};
  let index: HTMLElement | null = null;
  let visibility = 1;
  let painted = -1;
  let tick = 0;
  let from = 0;
  let last = 0;
  let elapsed = 0;
  let duration = 0;
  let complete = () => {};
  const frame = {
    reader: {
      project, joined: false, arriving: false, wash: 0, progress: 0, prepare: null, mark: null, fold: { value: 0 },
      actions: new Map<string, HTMLElement>(),
    } as ReaderView,
    pointer: null as Vector2 | null,
    top: 0,
    available: false,
    inView: false,
    paused: false,
    select(index: number) {
      frame.reader.project = index;
      frame.paused = false;
    },
    togglePreview() {
      frame.paused = !frame.paused;
      return frame.paused;
    },
    live: false,
    variant: "A" as PostVariant,
    sheet: null as HTMLElement | null,
    origin: null as DOMRect | null,
    background: "#1d1d1d",
    progress: 0,
    bend: 0,
    wash: 0,
    ink: 1,
    slide: 0,
    opacity: 1,
    phase: 0,
    target: 0 as 0 | 1,
    syncMenu() {
      if (!index || visibility === painted) return;
      painted = visibility;
      index.parentElement!.style.opacity = String(visibility);
      index.style.transform = visibility === 1 ? "" : "translateY(" + (1 - visibility) * timing.signature.lift + "px)";
    },
    cancel() {
      cancelAnimationFrame(tick);
      if (index) {
        index.parentElement?.style.removeProperty("opacity");
        index.style.removeProperty("transform");
        index = null;
      }
      frame.reader.joined = false;
      frame.reader.arriving = false;
      frame.reader.mark = null;
      tick = 0;
      frame.live = false;
      frame.paused = false;
      frame.sheet = null;
      frame.origin = null;
      frame.phase = 0;
      frame.ink = 1;
      frame.slide = 0;
    },
    prepare(dialog: HTMLDialogElement, slug: string, variant: PostVariant, reduced: boolean, returning: boolean, direct = false) {
      const timingSet = timing[variant];
      const element = (selector: string) => dialog.querySelector<HTMLElement>(selector)!;
      index = variant === "D" && dialog.dataset.reader === "H" ? element("[data-post-index]") : null;
      visibility = 1;
      painted = -1;
      const arrival = direct && !!index && frame.available && !reduced;
      const signature = arrival ? timing.arrival : returning ? timing.signature.exit : timing.signature.enter;
      const paper = index && !returning ? [timing.paper[0], signature.menu[0]] as const : timing.paper;
      const link = document.querySelector<HTMLElement>('[data-featured-project="' + slug + '"]');
      const caption = document.querySelector<HTMLElement>('[data-project-caption="' + slug + '"]');
      const shot = element("[data-post-screen]");
      if (variant === "D" && frame.top) dialog.style.setProperty("--sheet-top", frame.top + "px");
      const rect = shot.getBoundingClientRect();
      const deep = returning && rect.bottom < innerHeight * .15;
      frame.origin = null;
      if (deep) {
        const middle = innerHeight / 2;
        const seen = Array.from(dialog.querySelectorAll("article figure img,article video")).map(x => x.getBoundingClientRect())
          .filter(box => box.top < innerHeight && box.bottom > 0);
        const area = (box: DOMRect) => box.width * (Math.min(box.bottom, innerHeight) - Math.max(box.top, 0));
        frame.origin = seen.sort((a, b) => area(b) - area(a))[0] ?? new DOMRect(innerWidth * .2, middle - innerHeight * .2, innerWidth * .6, innerHeight * .4);
      }
      frame.sheet = shot;
      frame.live = frame.available && !reduced && !!link;
      frame.variant = variant;
      frame.background = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
      dialog.toggleAttribute("data-live", frame.live);
      frame.reader.arriving = arrival && frame.live;
      const compact = innerHeight >= innerWidth * .92 || innerWidth <= 820;
      const title = lift(link, element("[data-post-title]"), deep || arrival);
      const subtitle = lift(caption, element("[data-post-credit]"), deep || arrival);
      const settle = timing.settleRem * parseFloat(getComputedStyle(document.documentElement).fontSize);
      const shots = Array.from(dialog.querySelectorAll<HTMLElement>("[data-post-still]"));
      draw = phase => {
        if (!frame.live) {
          dialog.style.opacity = String(phase);
          return;
        }
        frame.progress = arrival ? 1 : ease(phase, timingSet.sheet);
        frame.wash = arrival ? 1 : ramp(phase, paper);
        const cover = compact && variant !== "B" && variant !== "D" ? ramp(phase, [.12,.26]) * (1 - ramp(phase, [.39,.63])) : 0;
        frame.opacity = arrival ? ease(phase, timing.arrival.media) : deep ? 1 - ramp(phase, [.34, 1]) : 1 - cover * .89;
        frame.bend = Math.sin(Math.PI * frame.progress) * timingSet.bow;
        frame.ink = arrival ? ease(phase, timing.arrival.copy) : deep ? ramp(phase, [timing.paper[1], 1]) : ease(phase, timing.ink);
        frame.slide = settle * (1 - frame.ink);
        dialog.style.setProperty("--ink", String(frame.ink));
        dialog.style.setProperty("--settle", frame.slide + "px");
        frame.reader.wash = frame.wash;
        frame.reader.progress = index ? ease(phase, signature.name) : frame.progress;
        if (index) {
          visibility = ramp(phase, signature.menu);
          if (phase === 0 || phase === 1) frame.syncMenu();
        }
        title(arrival ? frame.ink : ramp(phase, timingSet.headline));
        subtitle(arrival ? frame.ink : ramp(phase, timingSet.credit));
        shots.forEach((still, i) => {
          const stagger = .26 + Math.min(i, 4) * .065;
          const amount = ease(phase, [stagger, stagger + .48]);
          still.style.opacity = String(amount);
          still.style.transform = "translate3d(" + (1 - amount) * -60 + "%," + (1 - amount) * 16 +
            "%,0) rotateY(" + (1 - amount) * -52 + "deg)";
        });
      };
      if (direct) draw(1);
    },
    run(target: 0 | 1, done: () => void, instant = false) {
      cancelAnimationFrame(tick);
      frame.target = target;
      complete = done;
      const mode = timing[frame.variant];
      const travel = frame.reader.arriving ? timing.arrival.duration : target ? mode.enter : mode.exit;
      duration = instant ? 0 : (frame.live ? travel : timing.reduced) * Math.abs(target - frame.phase);
      last = performance.now();
      elapsed = 0;
      from = frame.phase;
      advance(last);
    },
  };
  function advance(time: number) {
    const delta = Math.max(0, time - last);
    last += delta;
    elapsed += frame.live && !document.hidden ? Math.min(delta, timing.maxFrameMs) : delta;
    const t = duration ? clamp(elapsed / duration) : 1;
    frame.phase = from + (frame.target - from) * t;
    draw(frame.phase);
    if (t < 1) tick = requestAnimationFrame(advance);
    else complete();
  }
  return frame;
}
