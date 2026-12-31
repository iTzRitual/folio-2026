import { useState } from "react";
import { lines } from "@/lib/skate/book";
import { moveLabel } from "@/lib/skate/gesture";
import { combos } from "@/lib/skate/guide";
import type { SkateSession } from "@/lib/skate/session";

export const flicks = ["ollie", "kickflip", "heelflip", "shove", "frontShove", "360", "front360"] as const;
export const ends = [false, true] as const;
export const pinLimit = 4;
const library = [
  ...flicks.flatMap(move => ends.map(nose => ({ name: moveLabel(move, nose), move, nose }))),
  ...combos.flatMap(combo => ends.map(nose => ({ name: moveLabel(combo[0], nose), combo, nose }))),
  ...lines.map(([name, timing]) => ({ name, timing })),
];
export type Hint = typeof library[number];
const byName = new Map(library.map(hint => [hint.name, hint]));
const defaults = library.filter(hint => "move" in hint && !hint.nose).slice(0, pinLimit);
const sessionPins = new WeakMap<SkateSession, readonly Hint[]>();
const storageKey = "folio.skate.pins.v1";

function readPins(run: SkateSession) {
  const cached = sessionPins.get(run);
  if (cached) return cached;
  const result: Hint[] = [];
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (Array.isArray(saved)) for (const name of saved) {
      const hint = byName.get(name);
      if (hint && !result.includes(hint)) result.push(hint);
      if (result.length === pinLimit) break;
    }
  } catch {}
  return result;
}

export function ridingHints(run: SkateSession) {
  const pinned = readPins(run);
  return [...pinned, ...defaults.filter(hint => !pinned.includes(hint))].slice(0, pinLimit)
    .map(hint => ({ hint, pinned: pinned.includes(hint) }));
}

export function usePins(run: SkateSession) {
  const [pinned, setPinned] = useState(() => readPins(run));
  function toggle(name: string) {
    const hint = byName.get(name);
    if (!hint) return;
    const next = pinned.includes(hint) ? pinned.filter(item => item !== hint) : [...pinned, hint];
    if (next.length > pinLimit) return;
    sessionPins.set(run, next);
    setPinned(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next.map(item => item.name))); } catch {}
  }
  return { pinned, toggle };
}
