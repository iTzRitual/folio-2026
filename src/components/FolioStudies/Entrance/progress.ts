import { ENTRANCE } from "@/config/studyEntrance";

export function openingPercentHold() {
  let elapsed: number | null = null;
  return (printed: boolean, ms: number) => {
    if (!printed) return false;
    elapsed = elapsed === null ? 0 : elapsed + Math.min(Math.max(0, ms), ENTRANCE.frameLimitMs);
    return elapsed >= ENTRANCE.percentHoldMs;
  };
}

export function openingHandoff(end: number) {
  let stationary = 0;
  let previous = 0;
  return (progress: number, ms: number) => {
    stationary = progress > previous
      ? 0
      : stationary + Math.min(Math.max(0, ms), ENTRANCE.frameLimitMs);
    previous = progress;
    return progress >= end || stationary > ENTRANCE.stallMs;
  };
}

export function openingProgress(travelling = false, portfolioOnly = false) {
  let assets = 0;
  let workstation = portfolioOnly ? 1 : 0;
  let shown = 0;
  function advance(value: number, next: number) {
    return Number.isFinite(next) ? Math.min(1, Math.max(value, next)) : value;
  }
  return {
    advanceAssets(value: number) {
      assets = advance(assets, value);
    },
    advanceWorkstation(value: number) {
      workstation = advance(workstation, value);
    },
    step(ms: number, ready: boolean) {
      const dt = Math.max(0, Math.min(ENTRANCE.frameLimitMs, ms));
      const ceiling = travelling ? Math.min(1, shown + dt / ENTRANCE.crossingMs) : 1;
      if (ready && workstation === 1) {
        shown = Math.min(ceiling, shown + dt / ENTRANCE.completionMs);
      } else {
        const { weights } = ENTRANCE;
        const target = assets * weights.assets + (ready ? weights.scene : 0) + workstation * weights.workstation;
        const distance = Math.max(0, Math.min(ENTRANCE.completeAt, target) - shown);
        shown = Math.min(ceiling, shown + distance * -Math.expm1(-dt / ENTRANCE.followMs));
      }
      return shown;
    },
  };
}
