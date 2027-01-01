import { MathUtils } from "three";
import type { SupportPose } from "./support";
import { SKATE } from "@/config/skate";
import { SKATE_LESSON } from "@/config/skateLesson";
import { SkateGame, type SkateEvent } from "./game";
import type { SkateFlick, SkateInput } from "./input";
import { X, Z } from "./klodzkoPlan";
import type { Park } from "./park";
import { spawnBoard } from "./ride";

const { key, demo, shot, rounds, assist } = SKATE_LESSON;
const { tick, maxFrame } = SKATE.ride;
type Phase = "watch" | "try" | "retry" | "zoom" | "photo" | "land" | "next";
export type LessonMode = "first" | "preview" | "replay";

export function lessonMode({ search, pathname }: Pick<Location, "search" | "pathname">): LessonMode | undefined {
  const params = new URLSearchParams(search);
  if (params.get("lesson") === "1") return "preview";
  if (params.has("lesson") || params.has("line") || params.has("alamosa") || pathname !== "/") return;
  try {
    if (localStorage.getItem(key)) return;
  } catch {}
  return "first";
}

export class SkateLesson {
  readonly game: SkateGame;
  round = 0;
  phase: Phase = "watch";
  elapsed = 0;
  frame = 0;
  done = false;
  private readonly before: SupportPose;
  private readonly between: SupportPose;
  private clock = 0;
  private motion = 0;
  private landing = 0;
  private hit = false;
  private target = 0;

  constructor(park: Park, readonly mode: LessonMode, play: (event: SkateEvent) => void) {
    this.game = new SkateGame(park, event => {
      if (event.type === "trick" && event.name === this.current.title) this.hit = true;
      if (event.type === "pop" || event.type === "land") play(event);
    });
    this.before = { ...this.game.board.support };
    this.between = { ...this.before };
    this.restart();
  }

  get pose() { return this.phase === "zoom" ? this.between : this.game.board.support; }
  get current() { return rounds[this.round]; }
  get waitingForFlip() { return this.phase === "try" && this.round === 1 && this.frame > 0; }
  get zoom() {
    if (this.phase === "zoom") return this.elapsed / shot.ease;
    if (this.phase === "photo") return 1;
    return this.phase === "land" ? Math.max(0, 1 - this.elapsed / shot.release) : 0;
  }
  get shutter() {
    const { shutter } = SKATE_LESSON.camera;
    if (this.phase === "next" && this.round < rounds.length - 1) return MathUtils.smootherstep(this.elapsed, shot.between - shutter, shot.between);
    if (this.round && this.phase === "watch" && this.landing) return MathUtils.smootherstep(this.landing, demo.settle - shutter, demo.settle);
    if (this.round && (this.phase === "watch" || (this.phase === "try" && !this.frame))) return 1 - MathUtils.smootherstep(this.elapsed, 0, shutter);
    return 0;
  }
  get exposure() {
    if (this.phase !== "photo") return 0;
    return Math.max(0, Math.min(1, this.elapsed / shot.fade, (shot.hold + 2 * shot.fade - this.elapsed) / shot.fade));
  }

  private enter(phase: Phase) {
    this.elapsed = 0;
    this.phase = phase;
    this.motion = 0;
  }

  restart(watch = true) {
    const { game } = this;
    const [x, z, degrees] = this.current.position;
    const spawn = { x: X(x), z: Z(z), yaw: degrees * Math.PI / 180 };
    game.input.clear();
    game.reset();
    Object.assign(game.board, spawnBoard({ ...game.park, spawn }));
    this.frame = this.landing = 0;
    this.hit = false;
    this.enter(watch ? "watch" : "try");
  }

  finish() {
    if (this.done) return;
    this.done = true;
    if (this.mode === "first") {
      try { localStorage.setItem(key, "1"); } catch {}
    }
  }

  update(dt: number, input: SkateInput, sample: (remaining: number) => boolean, reduced: boolean) {
    this.clock += Math.min(maxFrame, dt);
    while (this.clock >= tick && !this.done) {
      this.clock -= tick;
      if (!sample(this.clock)) {
        this.clock = 0;
        return;
      }
      if (input.pressed("reset")) this.restart();
      else this.step(input, reduced);
      if (this.phase === "try" && !this.frame && !this.elapsed) input.clear();
      input.finishTick();
    }
  }

  private pop(move: SkateFlick) {
    const { board, input } = this.game;
    board.charge = assist.charge;
    if (this.round) {
      board.speed = assist.speed;
      board.vx = Math.cos(board.heading) * board.speed;
      board.vz = -Math.sin(board.heading) * board.speed;
    }
    input.flick(move, false);
    this.advance();
  }

  private advance() {
    Object.assign(this.before, this.game.board.support);
    this.game.update(tick);
    this.frame++;
  }

  private fly(speed: number) {
    this.motion += speed;
    if (this.motion >= 1) {
      this.motion--;
      const { board } = this.game;
      if (board.mode === "ride") {
        const drag = Math.exp(-tick * assist.brake);
        board.vx *= drag;
        board.vz *= drag;
        board.speed *= drag;
      }
      this.advance();
    }
    return this.game.board.mode !== "air";
  }

  private step(input: SkateInput, reduced: boolean) {
    this.elapsed += tick;
    const { game, phase, elapsed, frame } = this;

    if (phase === "watch") {
      if (elapsed < demo.lead) return;
      if (elapsed < demo.lead + demo.hold) {
        game.input.set("jump", true);
        game.update(tick);
      } else if (!frame) {
        this.pop(this.current.move);
      } else if (this.fly(reduced ? 1 : demo.speed)) {
        this.landing += tick;
        if (this.landing >= demo.settle) this.restart(false);
      }
    } else if (phase === "try") {
      const move = input.trick;
      if (!frame) {
        if (!move) {
          if (input.charging) game.input.set("jump", true);
          else if (game.input.charging) game.input.cancelJump();
          if (input.charging || game.board.charge) game.update(tick);
          return;
        }
        this.pop(move);
        this.elapsed = 0;
        if (input.nose || (move !== this.current.move && !(this.round && move === "ollie"))) return this.enter("retry");
        if (move !== this.current.move) return;
      } else if (move === "kickflip" && !input.nose) {
        game.input.flick(move, false);
      } else {
        if (elapsed >= assist.secondInput || move) return this.enter("retry");
        if (frame < assist.flipTick && frame < elapsed * assist.flipTick / assist.secondInput) this.advance();
        return;
      }
      Object.assign(this.between, game.board.support);
      this.target = this.current.frame + frame;
      this.enter("zoom");
    } else if (phase === "retry") {
      if (this.fly(1) && elapsed >= assist.retry) this.restart(false);
    } else if (phase === "zoom") {
      const start = this.target - this.current.frame + 1;
      const progress = Math.min(1, elapsed / (reduced ? this.current.frame * tick : shot.ease));
      const until = MathUtils.lerp(start, this.target, reduced ? progress : 1 - (1 - progress) ** 2);
      while (this.frame < until) this.advance();
      const f = until + 1 - this.frame;
      const { before, between } = this, after = game.board.support;
      between.x = MathUtils.lerp(before.x, after.x, f);
      between.y = MathUtils.lerp(before.y, after.y, f);
      between.z = MathUtils.lerp(before.z, after.z, f);
      between.yaw = MathUtils.lerp(before.yaw, after.yaw, f);
      between.pitch = MathUtils.lerp(before.pitch, after.pitch, f);
      between.roll = MathUtils.lerp(before.roll, after.roll, f);
      if (progress === 1) this.enter("photo");
    } else if (phase === "photo") {
      if (elapsed >= shot.hold + 2 * shot.fade) this.enter("land");
    } else if (phase === "land") {
      if (!this.fly(reduced ? 1 : Math.min(1, elapsed / shot.release))) return;
      if (!this.hit || game.board.mode !== "ride") return this.restart(false);
      this.landing += tick;
      if (this.landing >= shot.settle) this.enter("next");
    } else if (this.round === rounds.length - 1) {
      game.input.set("left", game.board.heading < Math.PI);
      this.advance();
      if (elapsed >= shot.exit) this.finish();
    } else if (elapsed >= shot.between) {
      this.round++;
      this.restart();
    }
  }
}
