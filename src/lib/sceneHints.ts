import { SCENE_HINTS, type SceneTarget } from "@/config/sceneHints";

const destination = (key: SceneTarget) => key === "player" || key === "cabinetPlayer" ? "record" : key === "rightSpeaker" ? "leftSpeaker" : key;

export function createHintHistory(storage: () => Pick<Storage, "getItem" | "setItem">, name: string) {
  const used = new Set<string>();
  let loaded = false;
  const seen = (key: SceneTarget) => {
    if (!loaded) {
      loaded = true;
      try {
        const ids = storage().getItem(name);
        if (ids) for (const id of ids.split(",")) used.add(id);
      } catch {}
    }
    return used.has(destination(key));
  };
  return {
    seen,
    mark(key: SceneTarget) {
      if (seen(key)) return;
      used.add(destination(key));
      try { storage().setItem(name, [...used].join(",")); } catch {}
    },
  };
}

export const discovered = createHintHistory(() => window.sessionStorage, "folio:scene-actions");

export function createScanClock() {
  const { lead, period, start, speed, maxStep } = SCENE_HINTS;
  let time = -lead;
  let entered = false;
  return {
    get time() { return time; },
    get radius() { return ((Math.max(0, time) % period) - start) * speed; },
    advance(dt: number) {
      entered = true;
      time += Math.min(maxStep, dt);
    },
    leave() {
      if (!entered) return;
      entered = false;
      time = Math.max(time, Math.floor(Math.max(time, 0) / period) * period + period * .5);
    },
  };
}
