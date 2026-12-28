import type { GameOptions, GameSession, LabSession } from "./api";
import { cues, NullAudio } from "./audio/index";
import { CrtDisplay } from "./effects/crt";
import { Controller } from "./input/controller";
import { editSeed } from "./input/seed";
import { bindSurface } from "./input/surface";
import { Painter } from "./renderer/painter";
import { paint, rendering } from "./renderer/render";
import { Saves } from "./saves/storage";

const menuCues = ["ui-focus", "ui-confirm", "ui-back", "ui-denied", "card-deal", "card-select", "card-play"] as const;

function fonts(ready: () => void) {
  if (typeof FontFace === "undefined") return () => {};
  const faces = ["Regular", "Bold"].map((file, i) => new FontFace("NullMono", "url(/null/fonts/" + file + ".woff2)", {
    weight: i ? "700" : "400", display: "swap",
  }));
  let alive = true;
  void Promise.allSettled(faces.map(face => face.load())).then(results => {
    if (!alive) return;
    for (const result of results) if (result.status === "fulfilled") document.fonts.add(result.value);
    ready();
  });
  return () => {
    alive = false;
    for (const face of faces) document.fonts.delete(face);
  };
}

export function createNullGame(canvas: HTMLCanvasElement, options: GameOptions & { lab: true }): LabSession;
export function createNullGame(canvas: HTMLCanvasElement, options?: GameOptions): GameSession;
export function createNullGame(canvas: HTMLCanvasElement, options: GameOptions = {}): GameSession | LabSession {
  const parent = canvas.parentElement;
  const context = canvas.getContext("2d", { alpha: false });
  if (!parent || !context) throw new Error("NULL_ requires a mounted 2D canvas.");
  const p = new Painter(context);
  const crt = new CrtDisplay(canvas, options.projection);
  const audio = new NullAudio();
  const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const saves = new Saves(!!options.lab, preference.matches);
  const lifecycle = new AbortController();
  const signal = lifecycle.signal;
  let closeSeed: (() => void) | undefined;
  let surface: ReturnType<typeof bindSurface> | undefined;
  let disposeFonts: (() => void) | undefined;
  let observer: ResizeObserver | undefined;
  let started = false, gone = false, suspended = false, blurred = false;
  let painting = false, frozen = true;
  let frame = 0, wake = 0, last = 0;
  let screenStart = -1000;
  let lastScreen = "";
  let quality: "high" | "low" = "high";
  let slowFrames = 0, fastFrames = 0;
  let playback: Controller["playback"];
  let preloaded: typeof cues | undefined;
  let sized = false;
  const ui = new Controller(saves, audio, options, (seed, commit) => {
    closeSeed = editSeed(canvas, seed, commit, () => {
      closeSeed = undefined;
      if (enabled()) canvas.focus({ preventScroll: true });
      visibility();
    });
    visibility();
  });
  const enabled = () => started && !gone && !suspended && !document.hidden && !blurred && !closeSeed;

  function resize() {
    const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
    const cap = quality === "high" ? 2_550_000 : 1_310_000;
    const dpr = Math.min(Math.max(1, window.devicePixelRatio || 1), 2.5, Math.sqrt(cap / (width * height)));
    p.resize(width, height, dpr);
    sized = true;
  }

  function cancelFrame() {
    if (frame) cancelAnimationFrame(frame);
    if (wake) window.clearTimeout(wake);
    wake = frame = 0;
  }

  function schedule() {
    if (!enabled()) return;
    if (surface?.expanded && !ui.busy && ui.screen !== "boot") return;
    const active = ui.busy || ui.screen === "boot" || ui.screen === "simulation" && ui.age < 2840 ||
      ui.screen === "report" && ui.age < 755 || ui.time - ui.selectedAt < 168 || ui.time - ui.deniedAt < 152 ||
      ui.time - screenStart < 229;
    if (ui.settings.reduced && !ui.busy) return;
    if (!active && !ui.settings.crt && (["confirm", "inspect", "log"].includes(ui.screen) ||
      p.portrait && ["setup", "settings", "pause"].includes(ui.screen))) return;
    if (active) frame = requestAnimationFrame(animate);
    else wake = window.setTimeout(() => {
      wake = 0;
      if (enabled()) frame = requestAnimationFrame(animate);
    }, quality === "low" ? 63 : 27);
  }

  function adjust(dt: number) {
    if (!playback || !ui.busy || !dt || dt > 160) return;
    if (dt > 24) {
      slowFrames += 2;
      fastFrames = 0;
    } else {
      slowFrames = Math.max(0, slowFrames - 1);
      if (dt < 19) fastFrames++;
    }
    const next = slowFrames > 19 ? "low" : fastFrames > 180 ? "high" : quality;
    if (next !== quality) {
      quality = next;
      sized = false;
      fastFrames = slowFrames = 0;
    }
  }

  function draw() {
    const screen = rendering(ui);
    const expanded = surface?.expanded;
    if (screen !== lastScreen) {
      screenStart = ui.time;
      lastScreen = screen;
      p.hover = "";
    }
    if (frozen || expanded) screenStart = -Infinity;
    if (!sized) resize();
    paint(p, ui, quality === "low", ui.time - screenStart);
    crt.present(expanded ? 0 : ui.settings.crt, p.time, quality);
    surface?.sync();
  }

  function render(now: number, advance: boolean) {
    if (painting || !enabled()) return;
    painting = true;
    try {
      if (!advance && preloaded !== cues && !ui.settings.muted && ui.settings.volume) {
        const next = options.lab || ui.screen === ui.state?.phase ? cues : menuCues;
        if (preloaded !== next) audio.preload(next);
        preloaded = next;
      }
      const playing = ui.busy && playback === ui.playback;
      const dt = last && (advance || playing) ? Math.max(0, now - last) : 0;
      last = now;
      if (advance && playing && !surface?.expanded) adjust(dt);
      ui.tick(dt);
      if (!advance || !surface?.expanded || (!ui.busy && ui.screen !== "boot")) draw();
      playback = ui.busy ? ui.playback : undefined;
      schedule();
    } finally {
      painting = false;
    }
  }

  function animate() {
    frame = 0;
    render(performance.now(), true);
  }

  function redraw() {
    if (gone || painting) return;
    cancelFrame();
    render(performance.now(), false);
  }

  function visibility() {
    if (!started || gone) return;
    if (!document.hidden) disposeFonts ??= fonts(redraw);
    const stopped = !enabled();
    if (stopped && !lastScreen && !document.hidden) {
      if (ui.screen === "boot") ui.skip();
      draw();
    }
    if (stopped === frozen) return;
    frozen = stopped;
    if (stopped) {
      cancelFrame();
      audio.cancel();
      last = 0;
      if (closeSeed && !document.hidden) draw();
    } else {
      ui.resumeAudio();
      redraw();
    }
  }

  function start() {
    if (gone || started) return;
    started = true;
    surface = bindSurface(canvas, p, crt, ui, audio, enabled, redraw);
    observer = new ResizeObserver(() => {
      sized = false;
      redraw();
    });
    observer.observe(canvas);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && !suspended && !closeSeed) ui.background();
      if (!document.hidden) blurred = document.hasFocus?.() === false;
      visibility();
    }, { signal });
    window.addEventListener("pagehide", visibility, { signal });
    window.addEventListener("blur", () => { blurred = true; visibility(); }, { signal });
    window.addEventListener("focus", () => { blurred = false; visibility(); }, { signal });
    window.addEventListener("resize", () => { sized = false; redraw(); }, { signal });
    preference.addEventListener("change", () => {
      ui.configure({ reduced: preference.matches }, true);
      redraw();
    }, { signal });
    if (!suspended) canvas.focus({ preventScroll: true });
    blurred = document.hasFocus?.() === false;
    visibility();
  }

  const session: GameSession = {
    start,
    pause() {
      if (gone) return;
      suspended = true;
      closeSeed?.();
      visibility();
    },
    resume() {
      if (gone) return;
      suspended = false;
      visibility();
    },
    destroy() {
      if (gone) return;
      gone = true;
      cancelFrame();
      lifecycle.abort();
      observer?.disconnect();
      surface?.destroy();
      closeSeed?.();
      audio.destroy();
      disposeFonts?.();
      crt.destroy();
      canvas.width = canvas.height = 1;
    },
  };
  if (!options.lab) return session;
  const lab: LabSession = {
    ...session,
    inspect: () => ({
      state: ui.state, events: ui.events, queue: ui.playback?.queue() ?? [], settings: ui.settings, screen: ui.screen, quality,
    }),
    load(state, events) {
      if (gone) return;
      audio.unlock();
      ui.load(state, events);
      redraw();
    },
    replay(steps) {
      if (gone) return;
      audio.unlock();
      ui.replay(steps);
      redraw();
    },
    reset() {
      if (gone) return;
      ui.reset();
      redraw();
    },
    configure(patch) {
      if (gone) return;
      ui.configure(patch);
      redraw();
    },
    listen(id) {
      if (gone) return;
      audio.unlock();
      audio.play(id);
    },
    skip() {
      if (gone) return;
      ui.skip();
      redraw();
    },
  };
  return lab;
}
