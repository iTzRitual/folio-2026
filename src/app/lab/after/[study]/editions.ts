import type { PASSAGE } from "@/config/studyPassage";
import { bylineStudies, quoteStudies, type BylineStudy, type QuoteStudy } from "@/config/studyQuote";

export const titles = ["space", "signature", "interval", "counterpoint", "trace"] as const;
export const fields = ["plain", "halo", "raster", "studio", "wake", "ride"] as const;
export const screens = ["current", "core", "glass", "focus", "spectrum"] as const;
export const lines = ["original", "edit", "omit"] as const;

export interface EditionSpec {
  title: (typeof titles)[number];
  field: (typeof fields)[number];
  screen: (typeof screens)[number];
  line: (typeof lines)[number];
  transition?: keyof typeof PASSAGE.openingSeconds;
  cut?: keyof typeof PASSAGE.pieces;
  pullback?: boolean;
  quote?: QuoteStudy;
  byline?: BylineStudy;
  frames?: boolean;
}

const sheet: EditionSpec = { title: "space", field: "plain", screen: "current", line: "original" };
const trace: EditionSpec = { ...sheet, title: "trace" };
const studio: EditionSpec = { ...trace, field: "studio", line: "omit" };

const editions = new Map<string, EditionSpec>([
  ["core", { ...sheet, screen: "core" }],
  ["glass", { ...sheet, screen: "glass" }],
  ["focus", { ...sheet, screen: "focus" }],
  ["spectrum", { ...sheet, screen: "spectrum" }],
  ["signature", { ...sheet, title: "signature" }],
  ["interval", { ...sheet, title: "interval" }],
  ["counterpoint", { ...sheet, title: "counterpoint" }],
  ["trace", trace],
  ["halo", { ...trace, field: "halo" }],
  ["raster", { ...trace, field: "raster" }],
  ["studio", { ...trace, field: "studio", screen: "core" }],
  ["split", { ...studio, transition: "prism" }],
  ["sync", { ...studio, transition: "sync" }],
  ["fracture", { ...studio, transition: "fracture" }],
  ["burst", { ...studio, transition: "burst" }],
  ["phosphor", { ...studio, transition: "phosphor" }],
  ["impulse", { ...studio, transition: "impulse" }],
  ["tear", { ...studio, transition: "tear" }],
  ["eject", { ...studio, transition: "eject" }],
  ["recoil", { ...studio, transition: "recoil" }],
  ["wake", { ...trace, field: "wake", screen: "core" }],
  ["ride", { ...trace, field: "ride", screen: "core" }],
  ["cut", { ...trace, line: "edit", field: "halo", screen: "core" }],
  ["quiet", { ...trace, line: "omit" }],
]);

export function readEdition(id: string, count?: string | string[], camera?: string | string[]): EditionSpec | undefined {
  if (id === "frames") return { ...studio, transition: "eject", pullback: true, byline: "even", frames: true };
  const quote = quoteStudies.find(key => id === `read-${key}`);
  if (quote) return { ...studio, transition: "eject", pullback: true, quote };
  const byline = bylineStudies.find(key => id === `byline-${key}`);
  if (byline) return { ...studio, transition: "eject", pullback: true, byline };
  const known = editions.get(id);
  if (known && (id === "tear" || id === "eject" || id === "recoil")) {
    const spec = { ...known };
    if (count === "18" || count === "81") spec.cut = count === "18" ? "fracture" : "burst";
    if (id === "eject" && camera === "pull") spec.pullback = true;
    return spec;
  }
  if (known) return known;
  const parts = id.split("-");
  if (parts.length !== 5 || parts[0] !== "mix") return;
  const title = titles.find(key => key === parts[1]);
  const field = fields.find(key => key === parts[2]);
  const screen = screens.find(key => key === parts[3]);
  const line = lines.find(key => key === parts[4]);
  if (title && field && screen && line) return { title, field, screen, line };
}
