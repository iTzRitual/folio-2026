import { PASSAGE } from "@/config/studyPassage";

const timing = PASSAGE.reveal;
export type Stop = keyof typeof PASSAGE.labels;
type Phase = "rest" | "charge" | "open" | "joining" | "dissolve";

export function sequence(stop: Stop, openingSeconds: number = timing.open) {
  let phase: Phase = "rest";
  let charge = 0;
  let amount = 0;
  let elapsed = 0;
  let ready = 0;
  let play = false;

  function reset() {
    phase = "rest";
    charge = amount = elapsed = ready = 0;
    play = false;
  }

  function begin(skip = false) {
    if (phase !== "rest") return;
    charge = skip ? 1 : 0;
    amount = 0;
    phase = skip ? "open" : "charge";
    play = stop === "ride";
  }

  function release() {
    if (phase === "charge") phase = "rest";
  }

  function cancel() {
    play = false;
    if (phase === "charge" || phase === "open") phase = "rest";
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
        charge = Math.min(1, charge + dt / timing.hold);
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
        if (ready >= timing.readyFrames || elapsed >= timing.timeout) {
          if (!arrived) play = false;
          phase = "dissolve";
        }
        break;
      case "dissolve":
        amount = reduced ? 0 : Math.max(0, amount - dt / timing.dissolve);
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
    get charge() { return charge; },
    get amount() { return amount; },
    get covered() { return phase === "dissolve" || phase === "joining"; },
  };
}
