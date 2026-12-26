import { FLIPS } from "@/config/skateTricks";

const bookKey = "folio.skate.landed.v1";

export const lines = [
  ["180 Spin", "Hold A / D through an ollie", "Hold LS ← / →"],
  ["360 Spin", "Hold A / D off a quarter", "Hold LS off a quarter"],
  ["Late Kickflip", "N … J", "A … X"],
  ["Late Heelflip", "N … U", "A … RS → + X"],
  ["Late Shove-it", "N … K", "A … B"],
  ["Late FS Shove-it", "N … H", "A … RS → + B"],
  ["Manual", "Hold M", "Hold LT"],
  ["Powerslide", "Tap A / D in air", "Tap LS ← / → in air"],
  ["50-50 Grind", "Land parallel to a rail or lip"],
  ["Boardslide", "Land across a rail"],
  ["Wallride", "Hold L on the back ramp", "Hold RT"],
  ["Quarter Air", "Pop off the quarter pipe"],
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
