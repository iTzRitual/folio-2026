import { appearance } from "@/lib/crtAppearance";
import type { AppItem } from "./items";

export type Toolbox = "today" | "archive" | null;

const bookmarks = {
  today: [
    ["Codex", "Code, tests and a second pair of eyes.", "https://openai.com/codex/", "#242429", ">_"],
    ["Claude", "Talking through the bits I’m stuck on.", "https://claude.ai/", "#bd512d", "✳"],
    ["Gemini", "One more angle before I commit.", "https://gemini.google.com/", "#315ee5", "✦"],
  ],
  archive: [
    ["Google", "Paste the exact error. In quotes.", "https://www.google.com/", "#2467c9", "G"],
    ["Stack Overflow", "Closed as a duplicate of tab 12.", "https://stackoverflow.com/", "#c5550b", "≋"],
    ["MDN", "The answer was here the whole time.", "https://developer.mozilla.org/", "#17171a", "m_"],
  ],
};

export function toolRows(mode: NonNullable<Toolbox>, phone: boolean) {
  return bookmarks[mode].map(([label, caption, href, color, glyph], i) => ({
    id: "bookmark-" + i, label, caption, href, color, glyph,
    x: phone ? 397 : 312, y: (phone ? 225 : 183) + i * (phone ? 169 : 128),
    width: phone ? 617 : 699, height: phone ? 164 : 122,
  }));
}

export function toolboxSwitch(mode: Toolbox, phone: boolean): AppItem {
  return {
    id: "archive", label: mode === "archive" ? "Back to today" : "Restore 47 tabs",
    ...(phone ? { x: 496, y: 16, width: 388, height: 100 } : { x: 808, y: 10, width: 215, height: 48 }),
  };
}

export function drawToolbox(ctx: CanvasRenderingContext2D, mode: NonNullable<Toolbox>, phone: boolean, active: (id: string) => boolean) {
  const palette = appearance(ctx);
  const old = mode === "archive";
  const family = old ? 'Menlo, monospace' : 'system-ui, sans-serif';
  const text = (value: string, x: number, y: number, size: number, weight: number, color: string, width: number) => {
    ctx.fillStyle = color;
    ctx.font = weight + " " + size + "px " + family;
    ctx.fillText(value, x, y, width);
  };
  const button = toolboxSwitch(mode, phone);
  ctx.save();
  ctx.fillStyle = active(button.id) ? "#006ad4" : palette.elevated;
  ctx.beginPath();
  ctx.roundRect(button.x, button.y, button.width, button.height, button.height / 2);
  ctx.fill();
  ctx.textAlign = "center";
  text(button.label, button.x + button.width / 2, button.y + button.height / 2, phone ? 38 : 22, 500, active(button.id) ? "#fff" : palette.ink, button.width - 22);
  ctx.textAlign = "left";
  const left = phone ? 412 : 327;
  text(old ? "Before AI" : "Daily drivers", left, phone ? 173 : 117, phone ? 48 : 38, 600, palette.ink, 550);
  if (!phone) text(old ? "47 tabs restored. 44 of them are the same question." : "Three tabs I keep pinned.", left, 158, 21, 400, palette.secondary, 673);
  for (const row of toolRows(mode, phone)) {
    const { x, y, width, height, id, label, caption, color, glyph } = row;
    ctx.fillStyle = active(id) ? palette.elevated : palette.divider;
    ctx.beginPath();
    ctx.roundRect(x, y, width, active(id) ? height : 1, active(id) ? 16 : 0);
    ctx.fill();
    const size = phone ? 88 : 72;
    const cy = y + height / 2;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x + 16, cy - size / 2, size, size, old ? 5 : size * .23);
    ctx.fill();
    ctx.strokeStyle = "#ffffff38";
    ctx.stroke();
    ctx.textAlign = "center";
    text(glyph, x + 16 + size / 2, cy, size * .55, 700, "#fff", size * .78);
    ctx.textAlign = "left";
    const tx = x + size + 38;
    text(label, tx, cy - (phone ? 25 : 16), phone ? 41 : 28, 600, palette.ink, width - size - 115);
    text(caption, tx, cy + (phone ? 28 : 20), phone ? 31 : 24, 400, palette.secondary, width - size - 70);
    text("↗", x + width - 49, cy - 19, phone ? 35 : 25, 500, palette.accent, 38);
  }
  ctx.restore();
}
