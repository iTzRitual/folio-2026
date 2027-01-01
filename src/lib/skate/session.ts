import type { Park } from "./park";
import { SKATE } from "@/config/skate";
import type { SkateAudio } from "./audio";
import { TrickBook } from "./book";
import { SkateLesson, type LessonMode } from "./lesson";
import { SkateGame } from "./game";
import { isShift, rideKeys, rideShortcut } from "./keyboard";
import { SkatePad } from "./pad";
import { PadSampler } from "./padSampler";
import { PARK_LANDINGS } from "./park";
import { readRecord, SkateScore } from "./score";
import { SkateSignal } from "./signal";

const { dropDuration, exitDuration, markerDuration } = SKATE.presentation;

export class SkateSession {
  private readonly ride: SkateGame;
  lesson?: SkateLesson;
  private lessonFrame?: (lesson: SkateLesson) => void;
  get game() { return this.lesson?.game ?? this.ride; }
  get controls() { return this.ride.input; }
  currentGame = () => this.game;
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
  private desktop: "keyboard" | "pointer";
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
  private touch = false;
  private readonly sampler: PadSampler;

  constructor(scene: boolean | Park, readonly audio: SkateAudio | undefined, keyboard = false) {
    this.device = this.desktop = keyboard ? "keyboard" : "pointer";
    this.score = new SkateScore(readRecord(), (record, tricks) => {
      this.book.bank(tricks);
      audio?.bank(record);
    });
    this.ride = new SkateGame(scene, event => {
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
    this.pad = new SkatePad(this.controls, connected => {
      if (!connected && this.usingPad) this.selectDevice(this.desktop);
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
    const touch = this.touch && !this.usingKeyboard;
    const lip = this.usingPad ? "RT" : touch ? "Lip" : "E";
    if (b.mode === "stall") return this.controls.held("lip") ? `Release ${lip} to drop in` : `Tap ${lip} to drop in`;
    if (b.mode === "dropIn") return "Drop In";
    if (b.mode === "loop") return "Skylight";
    if (b.wallRide) return "Wallride";
    if (b.sliding) return "Slide";
    if (b.braking) return "Brake";
    if (b.nitro) return "Nitro";
    if (b.pumpTime > 0) return "Pump";
    const ramp = this.game.rampMove;
    if (ramp === "air") return `Hold ${this.usingPad || touch ? lip : "RMB or G"} to grind`;
    if (ramp === "climb" && !this.controls.charging && !this.controls.held("lip"))
      return `Hold ${this.usingPad ? "RB" : touch ? "Crouch" : "Space"} to exit`;
    return b.boost > .25 ? "Boost" : "";
  }

  get meter() {
    if (this.lesson) return 0;
    if (this.score.status === "landing") return this.score.remaining / this.score.grace;
    if (this.score.status === "active" && this.score.count) return 1;
    return Math.max(this.game.board.charge, this.game.board.boost);
  }

  selectDevice(device: SkateSession["device"]) {
    if (device !== "pad") {
      if (this.usingPad) this.pad.reset();
      this.sampler.discard();
      this.desktop = device;
    } else if (!this.usingPad) this.controls.clear(false, true);
    if (device === this.device) return;
    this.device = device;
    this.notify();
  }

  onLessonFrame(paint: (lesson: SkateLesson) => void) {
    this.lessonFrame = paint;
    return () => { this.lessonFrame = undefined; };
  }

  private resetLessonInput() {
    this.sampler.discard();
    this.pad.reset();
    this.controls.clear();
    this.resets++;
    this.focused = false;
    this.notify();
  }

  startLesson = (mode: LessonMode = "replay") => {
    if (this.leaving) return;
    this.rebuild.remaining = 0;
    this.lesson = new SkateLesson(this.ride.park, mode, event => {
      this.audio?.event(event, 1);
      if (event.type === "land" && this.usingPad) this.pad.pulse(44, .25);
    });
    this.resetLessonInput();
    if (this.paused) this.togglePause();
  };

  replayLesson = () => {
    if (!this.lesson || this.leaving) return;
    this.lesson.restart();
    this.resetLessonInput();
    if (this.paused) this.togglePause();
  };

  skipLesson = () => {
    if (!this.lesson || this.leaving) return;
    this.lesson.finish();
    this.lesson = undefined;
    this.resetLessonInput();
    if (this.paused) this.togglePause();
  };

  toggleMarker = () => {
    if (this.lesson || this.leaving || this.paused || !this.started) return;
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
    if (this.lesson || this.leaving || this.paused || !this.started) return;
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
    } else this.unbind = this.controls.bind();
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
    this.touch = !!window.matchMedia?.("(pointer: coarse)").matches;
    const key = (event: KeyboardEvent) => {
      if (!rideShortcut(event, this.controls.held("manual")) || event.repeat || this.leaving) return;
      const { code } = event;
      const riding = isShift(code) || Object.hasOwn(rideKeys, code) || /^Key[CFIJKLOU]$/.test(code);
      const navigating = code === "Tab" || code === "KeyP" || code === "Escape"
        || (this.paused && (code.startsWith("Arrow") || code === "Space" || code === "Enter"));
      if (navigating || (!this.paused && riding)) this.selectDevice("keyboard");
      if (event.code === "Escape") this.leave();
      else if (event.code === "KeyP") this.togglePause();
      else if (this.lesson && code === "KeyB") this.skipLesson();
      else if (this.lesson && code === "KeyR") this.replayLesson();
      else if (this.paused && (event.code === "ArrowRight" || event.code === "ArrowLeft"))
        this.showGuide(this.guide + (event.code === "ArrowRight" ? 1 : -1));
      else if (!this.paused && event.code === "KeyC") this.toggleFocus();
      else if (!this.paused && event.code === "KeyF") this.toggleMarker();
      else return;
      event.stopPropagation();
      event.preventDefault();
    };
    const pointer = (event: PointerEvent) => {
      if (typeof Element !== "undefined" && event.target instanceof Element && event.target.closest("button")) return;
      if (!this.leaving && !event.defaultPrevented && (event.button === 0 || event.button === 2)) this.selectDevice("pointer");
    };
    const away = () => { if (!this.paused) this.togglePause(); };
    const visibility = () => { if (document.hidden) away(); };
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", pointer, true);
    window.addEventListener("blur", away);
    document.addEventListener("visibilitychange", visibility);
    this.unbind = this.controls.bind();
    const stopSampling = this.sampler.bind();
    return () => {
      stopSampling();
      this.unbind?.();
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointerdown", pointer, true);
      window.removeEventListener("blur", away);
      document.removeEventListener("visibilitychange", visibility);
    };
  }

  private sampleLesson = (remaining: number) => {
    this.sampler.consume(remaining);
    if (this.paused || this.leaving) return false;
    if (this.usingPad && this.pad.cancelHeld && this.controls.pressed("down")) {
      this.skipLesson();
      return false;
    }
    return true;
  };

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
    const { lesson } = this;
    if (lesson) {
      const { phase, waitingForFlip } = lesson;
      lesson.update(dt, this.controls, this.sampleLesson, reduced);
      if (!this.lesson) return;
      if (lesson.done) {
        if (lesson.mode !== "replay") Object.assign(this.ride.board, lesson.game.board);
        this.skipLesson();
        return;
      }
      this.audio?.ride(lesson.game.board, lesson.game.park);
      this.lessonFrame?.(lesson);
      if (lesson.phase !== phase || waitingForFlip !== lesson.waitingForFlip) {
        if (phase !== lesson.phase && (lesson.phase === "try" || lesson.phase === "watch")) this.resets++;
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
