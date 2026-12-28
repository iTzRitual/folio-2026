import { cardSpec, title, type Card } from "../content/catalog";
import { cardArt } from "../content/glyphs";
import type { RunState } from "../engine/types";
import { currentNode } from "../network/graph";
import { meter, pad, type Painter } from "./painter";

type Key = [id: string, label: string, active?: boolean, accessible?: string];

export function footer(p: Painter, keys: Key[], full = false) {
  const x = p.portrait ? 10 : full ? 59 : 439;
  const w = p.w - x - (p.portrait ? 10 : 55);
  const y = p.portrait ? 802 : p.compact ? 886 : 902;
  p.rule(x + 5, p.portrait ? 769 : p.compact ? 834 : 870, w - 10);
  const size = p.portrait ? 13 : p.compact ? 25 : 18;
  const weights = keys.map(([, label]) => Math.max(p.portrait ? 6 : 9, label.length + 2));
  const unit = w / weights.reduce((sum, weight) => sum + weight, 0);
  let start = x;
  keys.forEach(([id, label, active, accessible], i) => {
    const width = weights[i] * unit;
    p.key(id, label, start + width / 2, y, width, active, size, accessible);
    start += width;
  });
}

export function header(p: Painter, s: RunState, caption: string, subtitle = "") {
  const { mint, normal, dim } = p.colors;
  if (p.portrait) {
    p.text(caption || "NULL_", 18, 35, 21, mint, "left", true, 181);
    p.key("inspect", "Build", 238, 35, 70);
    p.key("log", "Log", 297, 35, 48);
    p.key("pause", "[=]", 350, 35, 56, false, 16, "Pause and settings");
    p.rule(16, 61, 358);
    if (subtitle) p.text(subtitle, 18, 84, 13, normal, "left", false, 351);
    return;
  }
  p.line([[389, 30], [389, 916]], dim, 1.65);
  p.line([[394, 30], [394, 916]], dim, 1.25);
  p.text("NULL_", 52, 65, 42, mint, "left", true);
  p.key("pause", "[Esc] Menu", 288, 65, 151, false, p.compact ? 23 : 18);
  const node = s.battle?.protocol === "SIEVE" ? 0 : currentNode(s).column + 1;
  row(p, "NETWORK / NODE", pad(s.network.number) + " / " + pad(node), 122);
  if (s.phase !== "market" || caption === "REWIRE") row(p, "CREDITS", s.credits + " CR", 158);
  else row(p, "SPENT", s.stats.spent + " CR", 158);
  p.rule(46, 191, 311);
  if (caption) {
    p.text(caption, 449, 63, 34, mint, "left", true, 590);
    p.text(subtitle, 1612, 64, 20, normal, "right", true, 578);
    p.rule(447, 101, 1167);
  }
}

export function row(p: Painter, label: string, value: string | number, y: number, loud = true, width = 300) {
  const { mint, normal } = p.colors;
  const len = Math.min(width * .62, String(value).length * 13.45);
  p.text(label, 53, y, p.compact ? 22 : 19, normal, "left", false, width - len - 12);
  p.text(value, 53 + width, y, p.compact ? 24 : 22, loud ? mint : normal, "right", true, len + 1);
}

export function inventory(p: Painter, s: RunState) {
  if (p.portrait) return;
  p.rule(46, 726, 310);
  row(p, "RESIDENT", s.slots.filter(Boolean).length + " / 6", 765);
  row(p, "DECK", s.deck.length, 804);
  p.rule(46, 843, 310);
  p.key("inspect", "[I] Inspect", 120, 883, 154);
  p.key("log", "[L] Log", 281, 883, 152);
}

export function titleStrip(p: Painter, label: string, x: number, y: number, width: number, size = 20) {
  const center = x + width / 2;
  const w = Math.min(label.length * size * .603 + size * 2, width);
  p.rule(x, y, width);
  p.fill(center - w / 2, y - size * .65, w, size * 1.3);
  p.center(label, center, y, size, p.colors.normal, true, w - size);
}

export function cardFace(p: Painter, card: Card, index: number, invert = false, stamp = "", price?: string, copy = false) {
  const spec = cardSpec(card);
  const { bg, ink, mint, normal, dim, white } = p.colors;
  const color = invert ? ink : mint;
  const secondary = invert ? ink : normal;
  const border = invert ? ink : stamp ? dim : normal;
  const heavy = p.compact;
  p.fill(-86, -108, 172, 216, invert ? mint : bg);
  p.box(-84, -106, 168, 212, border, true);
  p.text(index ? String(index) : price || (spec.burn ? "*" : "+"), -71, -85, heavy ? 23 : 19, color, "left", true);
  p.text(copy ? "FREE" : spec.cpu + " CPU", 71, -85, heavy ? 22 : copy ? 20 : 16, color, "right", true);
  if (spec.ram) p.center("R" + spec.ram, -24, -85, heavy ? 20 : 14, secondary);
  p.center(title(card), 0, -61, heavy ? 25 : 20.5, color, true, 147);
  p.rule(-68, -45, 136, invert ? ink : dim);
  const art = cardArt[title(card)] ?? cardArt[card.kind] ?? cardArt.PACK;
  const offset = card.kind === "LOOP" ? 13 : 0;
  p.glyph(art, offset, 11, 14.6, secondary, 12.35, invert || heavy);
  p.rule(-68, 66, 136, invert ? ink : dim);
  p.center(spec.label, 0, 84, heavy ? 22 : 16.8, color, true, 143);
  if (card.patch) {
    p.fill(-62, 54, 124, 17, invert ? mint : bg);
    p.center(card.patch, 0, 58, heavy ? 16 : 12, color, true, 122);
  }
  if (stamp) p.badge(stamp, 0, 14, 163, 38, 21, stamp === "SOLD" ? normal : white);
}

export function cardLabel(card: Card, index: number) {
  const spec = cardSpec(card);
  return (index + 1) + ". " + title(card) + ". " + spec.cpu + " CPU. " +
    (spec.ram ? spec.ram + " RAM. " : "") + spec.detail;
}

export function chipSize(name: string) {
  return Math.min(20, 180 / (name.length * .602));
}

export function bar(p: Painter, x: number, y: number, width: number, level: number, size = 20) {
  const steps = Math.max(3, Math.floor(width / (size * .605)) - 2);
  p.text(meter(level, steps), x, y, size, p.colors.mint, "left", true, width);
}
