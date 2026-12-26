import { SKATE } from "@/config/skate";
import type { SkateAudio } from "./audio";
import { SkateGame } from "./game";
import { SkatePad } from "./pad";
import { PARK_LANDINGS } from "./park";
import { readRecord, SkateScore } from "./score";

const { dropDuration, exitDuration, comboGrace } = SKATE.presentation;

export class SkateSession {
  readonly game: SkateGame;
  readonly score: SkateScore;
  readonly pad: SkatePad;
  readonly time = { current: 0 };
  paused = false;
  muted = false;
  usingPad = false;
  leaving = false;
  private unbind?: () => void;
  private listeners = new Set<() => void>();
  private version = 0;
  private lastDisplay = "";
  private canPoll = true;

  constructor(portrait: boolean, readonly audio: SkateAudio | undefined) {
    this.score = new SkateScore(readRecord(), record => audio?.bank(record));
    this.game = new SkateGame(portrait, event => {
      this.score.accept(event);
      audio?.event(event, this.score.multiplier);
      if (!this.usingPad) return;
      if (event.type === "land") this.pad.pulse(44, .24);
      if (event.type === "grind") this.pad.pulse(74, .19);
      if (event.type === "bail") this.pad.pulse(125, .48);
    });
    this.pad = new SkatePad(this.game.input, connected => {
      this.usingPad = connected;
      this.notify();
    }, this.togglePause, this.leave, () => {
      if (this.usingPad) return;
      this.usingPad = true;
      this.notify();
    });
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

  get meter() {
    if (this.score.status === "landing") return this.score.remaining / comboGrace;
    return this.game.board.charge;
  }

  togglePause = () => {
    if (this.leaving) return;
    this.paused = !this.paused;
    if (this.paused) {
      this.pad.reset();
      this.unbind?.();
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
    this.score.finish();
    this.audio?.pause(true);
    this.unbind?.();
    this.notify();
  };

  bind() {
    const key = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (this.usingPad) {
        this.usingPad = false;
        this.notify();
      }
      if (event.code === "Escape") this.leave();
      else if (event.code === "KeyP" || event.code === "KeyH") this.togglePause();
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
    return () => {
      this.unbind?.();
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("blur", away);
      document.removeEventListener("visibilitychange", visibility);
    };
  }

  update(dt: number, reduced: boolean) {
    if (this.leaving) {
      this.time.current = reduced ? 0 : Math.max(0, this.time.current - dt * dropDuration / exitDuration);
      return;
    }
    if (this.canPoll && typeof navigator.getGamepads === "function" && !document.hidden) {
      try { this.pad.poll(navigator.getGamepads(), performance.now(), this.paused); }
      catch { this.canPoll = false; }
    }
    if (this.paused || this.leaving) return;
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
    score.update(dt);
    game.update(dt);
    const { speed, mode } = game.board;
    this.audio?.roll(mode === "air" || mode === "bail" ? 0 : speed, mode === "grind");
    const display = [score.base, score.count, score.status, score.total, mode, Math.round(this.meter * 40)].join("/");
    if (display !== this.lastDisplay) {
      this.lastDisplay = display;
      this.notify();
    }
  }
}
