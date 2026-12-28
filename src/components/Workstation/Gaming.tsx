import { createContext, useContext, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { CONFIG } from "@/config/constants";
import type { DisplayMesh, GameOptions, GameSession } from "@/games/null/api";
import { acquireRootScrollLock, rootScrollLock, type RootScrollLockLease } from "@/lib/rootScrollLock";
import { scrollTimeline } from "@/lib/scrollLoop";
import { createBoot } from "./gamingBoot";
import styles from "./gaming.module.css";

type Phase = "idle" | "opening" | "loading" | "playing" | "paused" | "closing" | "error";
const isActive = (phase: Phase) => phase !== "idle" && phase !== "error";
const timing = CONFIG.gaming;
const endings = { victory: "NULL_  CLEAR", defeat: "NULL_  HALTED", secret: "NULL_  GHOST" };
type Ending = keyof typeof endings | null;

type Session = {
  canvas: HTMLCanvasElement;
  onTV: boolean;
  mesh?: DisplayMesh;
  boot: ReturnType<typeof createBoot>;
  factory?: (canvas: HTMLCanvasElement, options: GameOptions) => GameSession;
  game?: GameSession;
  outcome: Ending;
  focus: Element | null;
  lock: RootScrollLockLease;
  offset: number;
  y: number;
  progress: number;
  ready: boolean;
  reduced: boolean;
};

class Gaming {
  private nodes?: { entry: HTMLDivElement; dialog: HTMLDialogElement; host: HTMLDivElement };
  session: Session | null = null;
  phase: Phase = "idle";
  private canLaunch = () => false;
  private onTV = false;
  private showOutcome = true;
  private overflow = 0;
  private echo?: { message: string; until: number };
  private startFrame = 0;
  private returnTo?: { target: HTMLElement; attempts: number };
  private restoreLauncher = false;
  private timeout = 0;

  constructor(private notify: (phase: Phase) => void, private freeze: (frozen: boolean) => void) {}

  private change(phase: Phase) {
    this.phase = phase;
    if (phase !== "playing" && phase !== "paused") this.freeze(false);
    this.notify(phase);
  }

  mount(entry: HTMLDivElement, dialog: HTMLDialogElement, host: HTMLDivElement) {
    this.nodes = { entry, dialog, host };
    return () => {
      this.finish();
      this.nodes = undefined;
    };
  }

  project(mesh: DisplayMesh, left: number, top: number, width: number, height: number) {
    if (!this.session || !this.nodes) return;
    this.session.mesh = mesh;
    Object.assign(this.nodes.host.style, {
      left: left + "px", top: top + "px", width: width + "px", height: height + "px",
    });
    if (this.session.game) {
      this.showScreen(1);
      this.freeze(true);
    }
  }

  showScreen(opacity: number) {
    const host = this.nodes?.host;
    if (host && host.style.opacity !== String(opacity)) host.style.opacity = String(opacity);
  }

  advance(delta: number, reduced: boolean, ready: boolean) {
    const run = this.session;
    if (!run) return;
    run.reduced ||= reduced;
    if (!ready) run.ready = false;
    const leaving = this.phase === "closing";
    if (!document.hidden && ready && (this.phase === "opening" || (leaving && run.ready))) {
      const duration = run.reduced ? timing.REDUCED_SECONDS : leaving ? timing.CLOSE_SECONDS : timing.OPEN_SECONDS;
      const step = Math.min(delta, timing.MAX_FRAME_SECONDS) / duration;
      run.progress = Math.max(0, Math.min(1, run.progress + (leaving ? -step : step)));
    }
  }

  bind(available: () => boolean, onTV: boolean) {
    this.onTV = onTV;
    this.canLaunch = available;
    return () => { this.canLaunch = () => false; };
  }

  refreshEntry() {
    const node = this.nodes?.entry;
    if (!node || this.session) return;
    const hidden = rootScrollLock.active || !this.canLaunch();
    if (node.hidden !== hidden) node.hidden = hidden;
    const request = this.returnTo;
    if (!request) return;
    const { target } = request;
    const active = document.activeElement;
    if (!target.isConnected || (active !== document.body && active !== target)) {
      this.returnTo = undefined;
      return;
    }
    if (hidden || document.hidden || target.closest("[hidden], [inert]")) return;
    if (active !== target) {
      request.attempts++;
      target.focus({ preventScroll: true });
    }
    if (document.activeElement !== document.body || request.attempts >= 8) this.returnTo = undefined;
  }

  toggleOutcome(enabled: boolean) {
    this.showOutcome = enabled;
    this.echo = undefined;
  }

  get status() {
    if (this.echo && performance.now() >= this.echo.until) this.echo = undefined;
    return this.echo?.message;
  }

  measure(overflow: number) {
    this.overflow = overflow;
    const run = this.session;
    if (!run) return;
    if (run.onTV) this.freeze(false);
    run.y = scrollTimeline(innerHeight, overflow, false).desk + run.offset * innerHeight;
    run.lock.update(run.y);
    if (rootScrollLock.y === run.y) window.scrollTo({ top: run.y, behavior: "instant" });
  }

  launch = () => {
    if (this.session || !this.nodes || rootScrollLock.active || !this.canLaunch()) return;
    const { host, dialog } = this.nodes;
    this.returnTo = undefined;
    this.echo = undefined;
    const canvas = document.createElement("canvas");
    canvas.tabIndex = -1;
    canvas.dataset.boot = "";
    canvas.setAttribute("aria-label", "NULL_");
    const y = window.scrollY;
    try {
      const run: Session = {
        canvas, onTV: this.onTV, boot: createBoot(canvas), focus: document.activeElement, y,
        offset: (y - scrollTimeline(innerHeight, this.overflow, false).desk) / innerHeight,
        progress: 0, ready: false, outcome: null,
        reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
        lock: acquireRootScrollLock(y, { preventNativeScroll: true }),
      };
      this.session = run;
      this.change("opening");
      host.replaceChildren(canvas);
      host.toggleAttribute("data-tv", run.onTV);
      host.style.opacity = "0";
      host.inert = true;
      dialog.showModal();
      run.boot(0, run.reduced);
      this.timeout = window.setTimeout(() => this.fail(run), timing.LOAD_TIMEOUT_MS);
      import("@/games/null").then(({ createNullGame }) => {
        if (this.session !== run || this.phase === "closing") return;
        window.clearTimeout(this.timeout);
        run.factory = createNullGame;
        this.start(run);
      }).catch(() => this.fail(run));
    } catch {
      this.finish("error");
    }
  };

  private fail(run: Session) {
    if (this.session === run && this.phase !== "closing") this.finish("error");
  }

  private start(run: Session) {
    if (this.phase !== "loading" || !run.factory || document.hidden || this.startFrame) return;
    this.startFrame = requestAnimationFrame(() => {
      this.startFrame = 0;
      if (this.session !== run || this.phase !== "loading" || !run.factory || document.hidden || !this.nodes) return;
      try {
        this.nodes.host.inert = false;
        delete run.canvas.dataset.boot;
        run.canvas.tabIndex = 0;
        run.canvas.focus({ preventScroll: true });
        run.game = run.factory(run.canvas, {
          embedded: true,
          projection: run.onTV ? () => run.mesh : undefined,
          onExit: () => { if (this.session === run) this.exit(); },
          onOutcome: outcome => {
            if (this.session === run && this.phase !== "closing") run.outcome = outcome;
          },
        });
        if (this.phase !== "loading") return;
        this.change("playing");
        run.game.start();
        if (!run.onTV) this.showScreen(1);
      } catch {
        this.fail(run);
      }
    });
  }

  visibility = () => {
    const run = this.session;
    if (!run) return;
    if (document.hidden && this.phase === "playing") {
      if (this.nodes) this.nodes.host.inert = true;
      this.change("paused");
      run.game?.pause();
    } else if (!document.hidden) {
      this.start(run);
    }
  };

  key = (event: KeyboardEvent) => {
    if (!this.session || this.phase === "playing" || event.defaultPrevented || event.isComposing ||
      event.altKey || event.ctrlKey || event.metaKey) return;
    const activation = this.phase === "closing" && !event.shiftKey && (event.key === "Enter" || event.key === " ");
    if (!activation && event.key !== "Escape") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (this.phase === "opening" || this.phase === "loading") this.exit();
  };

  resume = () => {
    const run = this.session;
    if (!run || this.phase !== "paused") return;
    this.change("playing");
    if (this.nodes) this.nodes.host.inert = false;
    run.canvas.focus({ preventScroll: true });
    run.game?.resume();
  };

  exit = () => {
    const run = this.session;
    if (!run || this.phase === "closing") return;
    const playing = this.phase === "playing";
    this.change("closing");
    window.clearTimeout(this.timeout);
    this.timeout = window.setTimeout(() => {
      if (this.session === run) this.finish("idle");
    }, timing.RETURN_TIMEOUT_MS);
    if (this.nodes) this.nodes.host.inert = true;
    if (playing) run.game?.pause();
    run.ready = false;
    if (!run.progress) this.finish("idle");
  };

  presented() {
    const run = this.session;
    if (!run) return;
    run.ready = true;
    if (this.phase === "opening" && run.progress === 1) {
      this.change("loading");
      this.start(run);
    } else if (this.phase === "closing" && run.progress === 0) {
      if (run.outcome && !run.reduced && this.showOutcome) {
        this.echo = { message: endings[run.outcome], until: performance.now() + timing.RESULT_MS };
      }
      this.finish("idle");
    }
  }

  dismiss = () => this.change("idle");

  restoreEntryFocus(target: HTMLButtonElement | null) {
    if (!target || !this.restoreLauncher) return;
    this.returnTo = { target, attempts: 0 };
    if (this.phase === "idle") this.restoreLauncher = false;
  }

  private finish(next?: "idle" | "error") {
    const run = this.session;
    this.restoreLauncher = !!(next === "error" && run && this.nodes?.entry.contains(run.focus));
    this.session = null;
    window.clearTimeout(this.timeout);
    cancelAnimationFrame(this.startFrame);
    this.returnTo = undefined;
    this.startFrame = 0;
    try {
      run?.game?.destroy();
    } finally {
      this.nodes?.host.replaceChildren();
      this.nodes?.host.removeAttribute("style");
      this.nodes?.dialog.close();
      if (run) {
        run.lock.release();
        if (next && !rootScrollLock.active) window.scrollTo({ top: run.y, behavior: "instant" });
        if (next && run.focus instanceof HTMLElement && run.focus !== document.body) {
          this.returnTo = { target: run.focus, attempts: 0 };
        }
      }
      if (next) this.change(next);
    }
  }
}

export const GamingContext = createContext<Gaming | null>(null);

export function useGaming(surface: RefObject<HTMLDivElement>) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [frozen, setFrozen] = useState(false);
  const [gaming] = useState(() => new Gaming(setPhase, setFrozen));
  const covered = (phase === "playing" || phase === "paused" || phase === "loading") && !gaming.session?.onTV;
  const suspended = covered || frozen;
  const active = isActive(phase);
  useLayoutEffect(() => {
    if (!covered) return;
    const node = surface.current;
    const { width, height } = node.getBoundingClientRect();
    node.style.setProperty("width", width + "px");
    node.style.setProperty("height", height + "px");
    return () => {
      node.style.removeProperty("width");
      node.style.removeProperty("height");
    };
  }, [covered, surface]);
  return { gaming, phase, suspended, active };
}

export function GamingLayer({ overflow, phase }: {
  overflow: number;
  phase: Phase;
}) {
  const gaming = useGamingController();
  const active = isActive(phase);
  const loading = phase === "opening" || phase === "loading";
  const entry = useRef<HTMLDivElement>(null!);
  const entryButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null!);
  const host = useRef<HTMLDivElement>(null!);
  useLayoutEffect(() => gaming.mount(entry.current, dialog.current, host.current), [gaming]);
  useLayoutEffect(() => {
    gaming.restoreEntryFocus(entryButton.current);
  }, [gaming, phase]);
  useLayoutEffect(() => {
    const measure = () => gaming.measure(overflow);
    measure();
    if (!active) return;
    window.addEventListener("resize", measure);
    window.addEventListener("keydown", gaming.key, true);
    document.addEventListener("visibilitychange", gaming.visibility);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("keydown", gaming.key, true);
      document.removeEventListener("visibilitychange", gaming.visibility);
    };
  }, [active, gaming, overflow]);
  return <>
    <div ref={entry} className={styles.entry} hidden>
      {phase === "error" ? <>
        <span role="alert">Couldn’t load NULL_.</span>
        <a href="/null" target="_blank" rel="noopener noreferrer">Open standalone</a>
        <button ref={entryButton} type="button" onClick={gaming.dismiss}>Dismiss</button>
      </> : <button ref={entryButton} type="button" className={styles.launch} onClick={gaming.launch}>Gaming · Launch NULL_</button>}
      <label className={styles.option}>
        <input type="checkbox" defaultChecked onChange={event => gaming.toggleOutcome(event.currentTarget.checked)} />
        Show result on return
      </label>
    </div>
    <dialog ref={dialog} className={styles.screen} aria-label="Gaming · NULL_" data-lenis-prevent=""
      data-phase={phase}
      onCancel={event => {
        event.preventDefault();
        if (gaming.phase === "opening" || gaming.phase === "loading") gaming.exit();
      }}>
      <div className={styles.host} ref={host} />
      {loading && <div className={styles.controls}>
        <span role="status" className="sr-only">Starting NULL_</span>
        <button ref={node => node?.focus({ preventScroll: true })} type="button" onClick={gaming.exit}>Cancel</button>
      </div>}
      {phase === "paused" && <div className={styles.controls}>
        <strong role="status">NULL_ / SESSION PAUSED</strong>
        <button ref={node => node?.focus({ preventScroll: true })} type="button" onClick={gaming.resume}>Resume</button>
        <button type="button" onClick={gaming.exit}>Back to desktop</button>
      </div>}
    </dialog>
  </>;
}

export function useGamingController() {
  const gaming = useContext(GamingContext);
  if (!gaming) throw new Error("Missing workstation gaming controller");
  return gaming;
}
