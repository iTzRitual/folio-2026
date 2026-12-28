import { FLIPS } from "@/config/skateTricks";
import { MANUAL_TRICKS, RAIL_TRICKS } from "@/config/skateGrind";

const bookKey = "folio.skate.landed.v1";

export const lines = [
  ["180 Spin", "spin"],
  ["360 Spin", "fullSpin"],
  ["Late Kickflip", "kickflip"],
  ["Late Heelflip", "heelflip"],
  ["Late Shove-it", "shove"],
  ["Late FS Shove-it", "frontShove"],
  [MANUAL_TRICKS.manual.name, "manual"],
  [MANUAL_TRICKS.noseManual.name, "noseManual"],
  ["Powerslide", "slide"],
  [RAIL_TRICKS.grind.name, "grind"],
  [RAIL_TRICKS.nosegrind.name, "nosegrind"],
  [RAIL_TRICKS.fiveO.name, "fiveO"],
  [RAIL_TRICKS.boardslide.name, "boardslide"],
  [RAIL_TRICKS.noseslide.name, "noseslide"],
  [RAIL_TRICKS.tailslide.name, "tailslide"],
  ["Kłodzko Three", "stairs"],
  ["Drop In", "dropIn"],
  ["Quarter Air", "quarter"],
] as const;

export const noseName = (name: string) => name === "Ollie" ? "Nollie" : "Nollie " + name;
const flips = ["Ollie", ...Object.values(FLIPS).map(move => move.name)];
const goals = new Set([...flips, ...flips.map(noseName), ...lines.map(([name]) => name)]);

function read() {
  const landed = new Set<string>();
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(bookKey) ?? "null");
    if (Array.isArray(saved)) for (const name of saved) if (goals.has(name)) landed.add(name);
  } catch {}
  return landed;
}

export class TrickBook {
  readonly landed = read();
  readonly size = goals.size;

  bank(tricks: Iterable<string>) {
    const previous = this.landed.size;
    for (const name of tricks) if (goals.has(name)) this.landed.add(name);
    if (previous === this.landed.size) return;
    try {
      for (const name of read()) this.landed.add(name);
      localStorage.setItem(bookKey, JSON.stringify([...this.landed]));
    } catch {}
  }
}
