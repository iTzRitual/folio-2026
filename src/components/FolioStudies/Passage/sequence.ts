import { PASSAGE } from "@/config/studyPassage";

const timing = PASSAGE.reveal;
export type Stop = keyof typeof PASSAGE.labels;
type Phase = "rest" | "charge" | "open" | "joining" | "dissolve";

export function studioEntry() {
  let state: "waiting" | "armed" | "playing" | "done" = "waiting";
  let complete: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout>;

  function arrive() {
    clearTimeout(timer);
    state = "done";
    const done = complete;
    complete = undefined;
    done?.();
    return true;
  }

  return {
    get pending() { return state !== "done"; },
    get playing() { return state === "playing"; },
    play(done: () => void) {
      if (state !== "waiting") return;
      state = "armed";
      complete = done;
      timer = setTimeout(arrive, (timing.automatic.hold + PASSAGE.openingSeconds.eject + timing.timeout) * 1000);
    },
    begin(motion: ReturnType<typeof sequence>, ready: boolean) {
      if (state !== "armed") return;
      if (!ready || motion.phase !== "rest") return arrive();
      state = "playing";
      motion.begin(false, timing.automatic);
    },
    arrive,
    dispose() {
      clearTimeout(timer);
      complete = undefined;
    },
  };
}

export function sequence(stop: Stop, openingSeconds: number = timing.open) {
  let phase: Phase = "rest";
  let charge = 0;
  let pace: typeof timing | typeof timing.automatic = timing;
  let residual = 0;
  let amount = 0;
  let elapsed = 0;
  let ready = 0;
  let play = false;

  function reset() {
    phase = "rest";
    charge = residual = amount = elapsed = ready = 0;
    play = false;
  }

  function begin(skip = false, profile: typeof pace = timing) {
    if (phase !== "rest") return;
    pace = profile;
    residual = charge;
    charge = skip ? 1 : 0;
    amount = 0;
    phase = skip ? "open" : "charge";
    play = stop === "ride";
  }

  function tension() {
    return phase === "charge" ? residual + (1 - residual) * charge : charge;
  }

  function release() {
    if (phase !== "charge") return;
    charge = tension();
    phase = "rest";
  }

  function cancel() {
    play = false;
    release();
    if (phase === "open") phase = "rest";
  }

  function step(delta: number, reduced: boolean, enabled: boolean, arrived: boolean, go: () => boolean) {
    const dt = Math.min(timing.step, Math.max(0, delta));
    if (!enabled && (phase === "charge" || phase === "open")) cancel();
    switch (phase) {
      case "rest":
        charge = Math.max(0, charge - dt / timing.retreat);
        amount = Math.max(0, amount - dt / timing.retreat);
        break;
      case "charge":
        charge = Math.min(1, charge + dt / pace.hold);
        if (charge === 1) phase = "open";
        break;
      case "open":
        amount = reduced ? 1 : Math.min(1, amount + dt / openingSeconds);
        if (amount === 1) {
          phase = "joining";
          elapsed = ready = 0;
          if (!go()) reset();
        }
        break;
      case "joining":
        elapsed += dt;
        ready = arrived ? ready + 1 : 0;
        if (ready >= pace.readyFrames || elapsed >= timing.timeout) {
          if (!arrived) play = false;
          phase = "dissolve";
        }
        break;
      case "dissolve":
        amount = reduced ? 0 : Math.max(0, amount - dt / pace.dissolve);
        if (amount === 0) reset();
        break;
    }
  }

  function enterRide() {
    if (phase !== "dissolve" || !play) return false;
    play = false;
    return true;
  }

  return {
    begin, release, cancel, reset, step, enterRide,
    get phase() { return phase; },
    get automatic() { return phase !== "rest" && pace === timing.automatic; },
    get charge() { return charge; },
    get tension() { return tension(); },
    get amount() { return amount; },
    get covered() { return phase === "dissolve" || phase === "joining"; },
  };
}
