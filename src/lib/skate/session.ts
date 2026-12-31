import type { Park } from "./park";
import { SKATE } from "@/config/skate";
import type { SkateAudio } from "./audio";
import { TrickBook } from "./book";
import { SkateGame } from "./game";
import { skateShortcut } from "./keyboard";
import { SkatePad } from "./pad";
import { PadSampler } from "./padSampler";
import { PARK_LANDINGS } from "./park";
import { readRecord, SkateScore } from "./score";
import { SkateSignal } from "./signal";
import { contact } from "./surface";

const { dropDuration, exitDuration, markerDuration } = SKATE.presentation;

export class SkateSession {
  readonly game: SkateGame;
  readonly score: SkateScore;
  readonly pad: SkatePad;
  readonly signal = new SkateSignal();
  readonly book = new TrickBook();
  guide = 0;
  readonly time = { current: 0 };
  readonly rebuild = { remaining: 0, end: SKATE.fall.end as number };
  gauge: SVGSVGElement | null = null;
  attachGauge = (node: SVGSVGElement | null) => { this.gauge = node; };
  pointer: SVGSVGElement | null = null;
  attachPointer = (node: SVGSVGElement | null) => { this.pointer = node; };
  paused = false;
  muted = false;
  private device: "pad" | "keyboard" | "pointer";
  get usingPad() { return this.device === "pad"; }
  get usingKeyboard() { return this.device === "keyboard"; }
  leaving = false;
  focused = false;
  message = "";
  private messageTime = 0;
  resets = 0;
  private unbind?: (mode?: "pause") => void;
  private readonly listeners = new Set<() => void>();
  private version = 0;
  private lastDisplay = "";
  private gripButton = "RMB";
  private readonly sampler: PadSampler;

  constructor(scene: boolean | Park, readonly audio: SkateAudio | undefined, keyboard = false) {
    this.device = keyboard ? "keyboard" : "pointer";
    this.score = new SkateScore(readRecord(), (record, tricks) => {
      this.book.bank(tricks);
      audio?.bank(record);
    });
    this.game = new SkateGame(scene, event => {
      if (event.type === "reset") {
        this.resets++;
        this.message = "";
        this.rebuild.remaining = event.fallEnd === undefined ? 0 : SKATE.fall.rebuild;
        this.rebuild.end = event.fallEnd ?? SKATE.fall.end;
      }
      this.score.accept(event);
      this.signal.accept(event);
      audio?.event(event, this.score.multiplier);
      if (!this.usingPad) return;
      if (event.type === "land") this.pad.pulse(44, Math.min(.5, .15 + (event.impact ?? 0) * .26));
      if (event.type === "grind") this.pad.pulse(74, .19);
      if (event.type === "bail") this.pad.pulse(125, .48);
    });
    this.pad = new SkatePad(this.game.input, connected => {
      if (!connected && this.usingPad) this.selectDevice("pointer");
    }, this.togglePause, this.leave, () => {
      this.selectDevice("pad");
    }, this.toggleFocus, this.toggleMarker, delta => this.showGuide(this.guide + delta), () => this.usingPad);
    this.sampler = new PadSampler(this.pad);
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };

  snapshot = () => this.version;

  private notify() {
    this.version++;
    this.listeners.forEach(fn => fn());
  }

  get started() { return this.time.current >= dropDuration; }

  get rideState() {
    const b = this.game.board;
    const grip = this.usingPad ? "RT" : this.usingKeyboard ? "G" : this.gripButton;
    if (b.mode === "stall") return this.game.input.held("grind") ? `Release ${grip} to drop in` : `Tap ${grip} to drop in`;
    if (b.mode === "dropIn") return "Drop In";
    if (b.mode === "loop") return "Skylight";
    if (b.wallRide) return "Wallride";
    if (b.sliding) return "Slide";
    if (b.braking) return "Brake";
    if (b.nitro) return "Nitro";
    if (b.pumpTime > 0) return "Pump";
    if (b.mode === "ride" && b.vy > 0 && !this.game.input.charging && !this.game.input.held("grind") &&
      contact(this.game.park, b)?.kind === "quarter") return `Hold ${grip} for drop in`;
    return b.boost > .25 ? "Boost" : "";
  }

  get meter() {
    if (this.score.status === "landing") return this.score.remaining / this.score.grace;
    if (this.score.status === "active" && this.score.count) return 1;
    return Math.max(this.game.board.charge, this.game.board.boost);
  }

  selectDevice(device: SkateSession["device"]) {
    if (device === this.device) return;
    if (this.usingPad) this.pad.reset();
    this.device = device;
    this.notify();
  }

  toggleMarker = () => {
    if (this.leaving || this.paused || !this.started) return;
    if (this.game.checkpoint) {
      this.game.clearCheckpoint();
      this.message = "Marker cleared";
    } else {
      this.message = this.game.saveCheckpoint()
        ? "Marker set · " + (this.usingPad ? "View" : "R") + " to retry"
        : "Land before marking";
    }
    this.messageTime = markerDuration;
    this.notify();
  };

  toggleFocus = () => {
    if (this.leaving || this.paused || !this.started) return;
    this.focused = !this.focused;
    this.notify();
  };

  showGuide(index: number) {
    this.guide = (index + 4) % 4;
    this.notify();
  }

  togglePause = () => {
    if (this.leaving) return;
    this.paused = !this.paused;
    if (this.paused) {
      this.sampler.stop();
      this.pad.reset();
      this.unbind?.("pause");
    } else this.unbind = this.game.input.bind();
    this.audio?.pause(this.paused);
    this.notify();
  };

  toggleMute = () => {
    this.muted = !this.muted;
    this.audio?.mute(this.muted);
    this.notify();
  };

  leave = () => {
    if (this.leaving) return;
    this.leaving = true;
    this.sampler.stop();
    this.focused = false;
    this.score.finish();
    this.audio?.pause(true);
    this.unbind?.();
    this.notify();
  };

  bind() {
    this.gripButton = window.matchMedia?.("(pointer: coarse)").matches ? "Grind" : "RMB";
    const key = (event: KeyboardEvent) => {
      const shift = event.code === "ShiftLeft" || event.code === "ShiftRight";
      if (!skateShortcut(event, shift) || event.repeat || this.leaving) return;
      const direct = event.code === "Tab" || /^Key[GIJKLOPU]$/.test(event.code);
      const shared = shift || event.code === "Space" || event.code.startsWith("Arrow") || /^Key[ACDFRSW]$/.test(event.code);
      if ((direct && (!this.paused || this.usingPad)) || (this.usingPad && shared)) this.selectDevice("keyboard");
      if (event.code === "Escape") this.leave();
      else if (event.code === "KeyP") this.togglePause();
      else if (this.paused && (event.code === "ArrowRight" || event.code === "ArrowLeft"))
        this.showGuide(this.guide + (event.code === "ArrowRight" ? 1 : -1));
      else if (!this.paused && event.code === "KeyC") this.toggleFocus();
      else if (!this.paused && event.code === "KeyF") this.toggleMarker();
      else return;
      event.stopPropagation();
      event.preventDefault();
    };
    const away = () => { if (!this.paused) this.togglePause(); };
    const visibility = () => { if (document.hidden) away(); };
    window.addEventListener("keydown", key, true);
    window.addEventListener("blur", away);
    document.addEventListener("visibilitychange", visibility);
    this.unbind = this.game.input.bind();
    const stopSampling = this.sampler.bind();
    return () => {
      stopSampling();
      this.unbind?.();
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("blur", away);
      document.removeEventListener("visibilitychange", visibility);
    };
  }

  private beforeTick = (remaining: number) => {
    this.sampler.consume(remaining);
    if (this.paused || this.leaving) return false;
    this.score.update(SKATE.ride.tick);
    return true;
  };

  update(dt: number, reduced: boolean) {
    if (this.leaving) {
      this.time.current = reduced ? 0 : Math.max(0, this.time.current - dt * dropDuration / exitDuration);
      return;
    }
    this.sampler.frame(this.paused, this.started);
    if (this.paused || this.leaving) return;
    if (!reduced) this.signal.update(dt, this.game.board, this.game.park);
    if (!this.started) {
      const was = this.time.current;
      this.time.current = reduced ? dropDuration : Math.min(dropDuration, was + dt);
      if (!reduced) PARK_LANDINGS.forEach((t, i) => {
        if (was < t && this.time.current >= t) this.audio?.drop(i);
      });
      if (this.started) {
        this.audio?.event({ type: "land", speed: 0 }, 0);
        this.notify();
      }
      return;
    }
    const { game, score } = this;
    if (this.messageTime > 0) {
      this.messageTime -= dt;
      if (this.messageTime <= 0) {
        this.message = "";
        this.notify();
      }
    }
    this.rebuild.remaining = Math.max(0, this.rebuild.remaining - dt);
    game.update(dt, this.beforeTick);
    if (this.paused || this.leaving) return;
    if (reduced || game.board.mode !== "ride" || game.board.wallRide) this.rebuild.remaining = 0;
    this.audio?.ride(game.board, game.park);
    const display = [this.resets, score.base, score.count, score.status, score.total, game.board.mode, this.rideState].join("/");
    if (display !== this.lastDisplay) {
      this.lastDisplay = display;
      this.notify();
    }
  }
}
