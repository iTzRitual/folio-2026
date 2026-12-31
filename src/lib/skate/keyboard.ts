import { FLIPS } from "@/config/skateTricks";

export type SkateFlick = "ollie" | keyof typeof FLIPS;

export const rideKeys = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  Space: "crouch", KeyG: "manual", KeyE: "lip", KeyR: "reset",
} as const;

export function isShift(code: string) {
  return code === "ShiftLeft" || code === "ShiftRight";
}

export function rideShortcut(event: KeyboardEvent, manual: boolean) {
  const { code } = event;
  const steer = manual && (code.startsWith("Arrow") || /^Key[ADSW]$/.test(code));
  return skateShortcut(event, isShift(code) || code === "KeyG" || steer);
}

export function skateShortcut(event: KeyboardEvent, allowShift = false) {
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || (event.shiftKey && !allowShift)) return false;
  return !(typeof Element !== "undefined" && event.target instanceof Element &&
    event.target.closest("[data-deck-player], input, textarea, select, [contenteditable], a[href]"));
}

export function flickKeys(move: SkateFlick) {
  if (move === "ollie") return "";
  const { spin, roll } = FLIPS[move];
  return (spin > 0 ? "U" : "O").repeat(Math.abs(spin)) + (roll < 0 ? "J" : "L").repeat(Math.abs(roll));
}

const moves = new Map((Object.keys(FLIPS) as (keyof typeof FLIPS)[]).map(move => [flickKeys(move), move]));

export function nextFlick(move: SkateFlick, code: string) {
  const key = code.slice(3);
  return moves.get(flickKeys(move) + key) ?? moves.get(key);
}
