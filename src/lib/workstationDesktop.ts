import { CONFIG } from "@/config/constants";

export const WINDOW_APPS = ["safari", "vscode", "finder", "music", "mail", "reader"] as const;
export type WindowAppId = typeof WINDOW_APPS[number];

export function windowDockId(app: WindowAppId) {
  return app === "reader" ? "safari" : app;
}

export function isWindowApp(id: string): id is WindowAppId {
  return WINDOW_APPS.some(app => app === id);
}

export function windowRecord<T>(value: (app: WindowAppId) => T): Record<WindowAppId, T> {
  return Object.fromEntries(WINDOW_APPS.map(id => [id, value(id)])) as Record<WindowAppId, T>;
}

type WindowAnimation = {
  closing?: boolean;
  from: number;
  to: number;
  elapsed: number;
  duration: number;
};

type WindowRuntime = {
  state: "open" | "closed" | "minimized" | "animating";
  amount: number;
  animation: WindowAnimation | null;
};

export interface DesktopPresentation {
  canPresent: (app: WindowAppId) => boolean;
  isVisible: (app: WindowAppId) => boolean;
  prepareAnimation: (app: WindowAppId) => void;
  present: (app: WindowAppId, amount: number, visible: boolean, reducedMotion: boolean) => void;
}

type RuntimeView = Readonly<Omit<WindowRuntime, "animation">> & {
  readonly animation: Readonly<WindowAnimation> | null;
};

export type DesktopSnapshot = {
  readonly windows: Readonly<Record<WindowAppId, RuntimeView>>;
  readonly visible: Readonly<Record<WindowAppId, boolean>>;
  readonly activeApp: WindowAppId | null;
  readonly pendingApp: WindowAppId | null;
  readonly userControlled: boolean;
};

export type DesktopReturn = {
  readonly snapshot: DesktopSnapshot;
  readonly sourceApp: Exclude<WindowAppId, "safari"> | null;
  readonly sourceAmount: number;
  readonly safariStartAmount: number;
};

const cloneRuntime = (runtime: RuntimeView): WindowRuntime => ({
  ...runtime,
  animation: runtime.animation ? { ...runtime.animation } : null,
});

export class WorkstationDesktop {
  private windows = windowRecord<WindowRuntime>(app => ({
    state: app === "safari" ? "open" : "closed", amount: app === "safari" ? 0 : 1, animation: null,
  }));
  private active: WindowAppId | null = "safari";
  private pending: WindowAppId | null = null;
  private userControlled = false;

  get runtimes(): Readonly<Record<WindowAppId, RuntimeView>> {
    return this.windows;
  }

  get activeApp() {
    return this.active;
  }

  get openApp() {
    return this.active && this.windows[this.active].state === "open" ? this.active : null;
  }

  get pendingApp() {
    return this.pending;
  }

  get animating() {
    return !!this.active && this.windows[this.active].animation !== null;
  }

  get secondary() {
    return this.active !== "safari" ? this.active : null;
  }

  readerReturnPhase(phone: boolean) {
    if (this.pending) return !phone && this.pending === "safari" ? "minimizing" : "cancelled";
    if (phone) {
      if (!this.active) return "ready";
      return this.active === "reader" && this.windows.reader.animation?.to === 1 ? "minimizing" : "cancelled";
    }
    if (this.active !== "safari" || this.windows.safari.animation?.to === 1) return "cancelled";
    return this.openApp === "safari" ? "ready" : "restoring";
  }

  syncSafariReveal(reveal: number, reducedMotion: boolean, presentation: DesktopPresentation) {
    const { BROWSER_REVEAL_START, GENIE_MINIMIZE_AT, GENIE_RESTORE_AT, RETURN_BRIDGE_REVEAL_BREAKPOINT } = CONFIG.workstation;
    const safari = this.windows.safari;
    const returningToPage = !this.userControlled && reveal <= RETURN_BRIDGE_REVEAL_BREAKPOINT;
    if (returningToPage || reveal < BROWSER_REVEAL_START) {
      if (this.userControlled || safari.state !== "open") {
        this.commitReturn(this.secondary, reducedMotion, presentation);
      }
      return;
    }
    if (this.userControlled) return;
    if (reducedMotion) {
      if (safari.state !== "minimized") {
        this.windows.safari = { state: "minimized", amount: 1, animation: null };
        this.active = null;
        presentation.present("safari", 1, false, true);
      }
      return;
    }

    if (!presentation.canPresent("safari")) return;
    const minimizing = safari.animation ? safari.animation.to === 1 : safari.state === "minimized";
    if (!minimizing && reveal >= GENIE_MINIMIZE_AT) {
      this.startAnimation("safari", 1, false, presentation);
    } else if (minimizing && reveal <= GENIE_RESTORE_AT) {
      this.startAnimation("safari", 0, false, presentation);
    }
  }

  private show(app: WindowAppId, reducedMotion: boolean, presentation: DesktopPresentation) {
    if (!presentation.canPresent(app)) return;
    const runtime = this.windows[app];
    this.active = app;
    if (runtime.amount > 0) {
      this.animateTo(app, 0, reducedMotion, presentation);
      return;
    }
    runtime.animation = null;
    runtime.amount = 0;
    runtime.state = "open";
    presentation.present(app, 0, true, false);
  }

  animateTo(app: WindowAppId, target: 0 | 1, reducedMotion: boolean, presentation: DesktopPresentation) {
    if (!presentation.canPresent(app)) return;
    this.userControlled = true;
    this.startAnimation(app, target, reducedMotion, presentation);
  }

  private startAnimation(app: WindowAppId, target: 0 | 1, reducedMotion: boolean, presentation: DesktopPresentation) {
    const runtime = this.windows[app];
    if (runtime.animation?.to === target) return;
    if (target === 0) this.active = app;
    presentation.prepareAnimation(app);
    const baseDuration = reducedMotion
      ? CONFIG.workstation.GENIE_REDUCED_DURATION
      : target === 1
        ? CONFIG.workstation.GENIE_DURATION
        : CONFIG.workstation.GENIE_RESTORE_DURATION;
    runtime.state = "animating";
    runtime.animation = {
      from: runtime.amount,
      to: target,
      elapsed: 0,
      duration: Math.max(CONFIG.workstation.GENIE_MIN_DURATION, baseDuration * Math.abs(target - runtime.amount)),
    };
    presentation.present(app, runtime.amount, true, reducedMotion);
  }

  switchTo(app: WindowAppId, reducedMotion: boolean, presentation: DesktopPresentation) {
    if (!presentation.canPresent(app)) return;
    this.userControlled = true;
    if (this.active === app) {
      if (this.windows[app].animation?.to === 1) {
        this.pending = null;
        this.show(app, reducedMotion, presentation);
      }
      return;
    }
    if (this.active) {
      const runtime = this.windows[this.active];
      if (presentation.isVisible(this.active) && runtime.state !== "closed" && runtime.state !== "minimized") {
        this.pending = app;
        this.animateTo(this.active, 1, reducedMotion, presentation);
        return;
      }
    }
    this.pending = null;
    this.show(app, reducedMotion, presentation);
  }

  close(app: WindowAppId, presentation: DesktopPresentation, reducedMotion = false) {
    if (this.active !== app || !presentation.isVisible(app)) {
      this.reset(app, presentation);
      return;
    }
    this.pending = null;
    this.animateTo(app, 1, reducedMotion, presentation);
    const animation = this.windows[app].animation;
    if (animation) animation.closing = true;
  }

  reset(app: WindowAppId, presentation: DesktopPresentation) {
    this.userControlled = true;
    if (this.active === app || this.pending === app) this.pending = null;
    this.windows[app] = { state: "closed", amount: 1, animation: null };
    if (this.active === app) this.active = null;
    presentation.present(app, 1, false, false);
  }

  update(delta: number, reducedMotion: boolean, presentation: DesktopPresentation) {
    for (const app of WINDOW_APPS) {
      const runtime = this.windows[app];
      const animation = runtime.animation;
      if (!animation) continue;
      animation.elapsed += delta;
      const time = Math.min(1, Math.max(0, animation.elapsed / animation.duration));
      runtime.amount = animation.from + (animation.to - animation.from) * time;
      presentation.present(app, runtime.amount, true, reducedMotion);
      if (time < 1) continue;
      runtime.animation = null;
      if (animation.to === 0) {
        runtime.state = "open";
        this.active = app;
        continue;
      }
      runtime.state = animation.closing ? "closed" : "minimized";
      presentation.present(app, runtime.amount, false, reducedMotion);
      if (this.active === app) this.active = null;
      const pending = this.pending;
      this.pending = null;
      if (pending) this.show(pending, reducedMotion, presentation);
    }
  }

  snapshot(presentation: DesktopPresentation): DesktopSnapshot {
    return {
      windows: windowRecord(app => cloneRuntime(this.windows[app])),
      visible: windowRecord(app => presentation.isVisible(app)),
      activeApp: this.active,
      pendingApp: this.pending,
      userControlled: this.userControlled,
    };
  }

  beginReturn(reducedMotion: boolean, presentation: DesktopPresentation): DesktopReturn | null {
    if (!this.userControlled) return null;
    const safari = this.windows.safari;
    const active = this.active;
    if (active === "safari" && safari.state === "open" && presentation.isVisible("safari")) return null;
    const sourceApp = this.secondary && presentation.isVisible(this.secondary) ? this.secondary : null;
    const result: DesktopReturn = {
      snapshot: this.snapshot(presentation),
      sourceApp,
      sourceAmount: sourceApp ? this.windows[sourceApp].amount : 1,
      safariStartAmount: active === "safari" ? safari.amount : 1,
    };
    safari.animation = null;
    if (sourceApp) {
      this.windows[sourceApp].animation = null;
      this.windows[sourceApp].state = "open";
    }
    presentation.present("safari", result.safariStartAmount, true, reducedMotion);
    return result;
  }

  restore(snapshot: DesktopSnapshot, reducedMotion: boolean, presentation: DesktopPresentation) {
    this.windows = windowRecord(app => cloneRuntime(snapshot.windows[app]));
    this.active = snapshot.activeApp;
    this.pending = snapshot.pendingApp;
    this.userControlled = snapshot.userControlled;
    for (const app of WINDOW_APPS) presentation.present(app, this.windows[app].amount, snapshot.visible[app], reducedMotion);
  }

  commitReturn(sourceApp: DesktopReturn["sourceApp"], reducedMotion: boolean, presentation: DesktopPresentation) {
    this.userControlled = false;
    this.windows.safari = { state: "open", amount: 0, animation: null };
    this.active = "safari";
    this.pending = null;
    presentation.present("safari", 0, true, reducedMotion);
    if (!sourceApp) return;
    this.windows[sourceApp] = { state: "minimized", amount: 1, animation: null };
    presentation.present(sourceApp, 1, false, reducedMotion);
  }
}
