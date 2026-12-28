import { cardSpec, functions, isProcess, packName, processes, processSpec, title, type Card, type Offer, type ProcessName, type Resident } from "../content/catalog";
import { chipArt } from "../content/glyphs";
import type { RunState } from "../engine/types";
import { describe, freePorts } from "../input/choices";
import type { Controller } from "../input/controller";
import { price, rerollCost } from "../market/exchange";
import { phage, pulse, sparks } from "./art";
import { cardFace, footer, header, inventory, row, titleStrip } from "./elements";
import { clamp, ease, lerp, out, pad, type Painter, type Point } from "./painter";

export function chip(p: Painter, item: Resident, selected = false) {
  const { mint, ink, normal, dim } = p.colors;
  const color = selected ? ink : mint;
  const edge = selected ? ink : normal;
  for (const sign of [-1, 1]) p.center("| | | | | | | | | | | | |", 0, sign * 63, 16, selected ? mint : dim, false);
  if (selected) p.fill(-152, -54, 304, 108, mint);
  p.box(-150, -52, 300, 104, edge, true);
  p.glyph(chipArt[item.kind], -89, 0, 15, edge);
  p.line([[-42, -31], [-42, 31]], edge);
  p.center(title(item), 52, -14, 23, color, true, 171);
  p.center(item.patch ?? processes[item.kind].label, 52, 19, 17.5, edge, false, 169);
}

function awning(p: Painter) {
  const { mint, dim, normal } = p.colors;
  const count = p.portrait ? 10 : 20;
  const pitch = p.portrait ? 35 : 57;
  const cy = p.portrait ? 89 : 139;
  const lit = Math.floor(p.time * 4) % (count * 3);
  for (let i = 0; i < count; i++) {
    const x = (p.portrait ? 195 : 1030) + (i - (count - 1) / 2) * pitch;
    const pattern = i % 2 ? [" /####/", "/####/ ", "\\___/  "] : [" /..../", "/..../ ", "\\___/  "];
    p.glyph(pattern, x, cy, p.portrait ? 9 : 15.5, lit === i ? mint : i % 2 ? normal : dim, p.portrait ? 8 : 13, false);
  }
}

function sidebar(p: Painter, s: RunState, item: Offer, mode: string, notice: string) {
  const { mint, normal, dim } = p.colors;
  const cache = s.phase === "cache";
  const sold = s.sold.includes(item);
  const delta = cache || sold ? 0 : price(item);
  const text = isProcess(item) ? processes[item].detail +
    (processes[item].loop > 1 ? " Resonant. LOOP x" + processes[item].loop + "." : "") : functions[item].detail;
  const funds = s.credits - delta;
  const note = notice || (sold ? "Sold. Select another item." : funds < 0 ? "Short by " + -funds + " CR." : "");
  const label = mode || (sold ? "SOLD" : isProcess(item) ? "PROCESS" : "FUNCTION");
  if (p.portrait) {
    const y = cache ? 445 : 593;
    p.rule(16, y, 358);
    p.text(item, 20, y + 24, 19, mint, "left", true, 154);
    p.text(cache ? "FREE" : s.credits + " CR > " + funds + " CR", 369, y + 24, 14, mint, "right", true);
    p.paragraph(text, 20, y + 54, 348, 13.5, 18, normal);
    p.text(note || (cache ? "Take one or leave all three." : "DECK " + s.deck.length + "  /  RESIDENT " + s.slots.filter(Boolean).length + " OF 6"),
      20, y + (cache ? 161 : 145), 13, note ? mint : dim, "left", true, 348);
    return;
  }
  p.text(cache ? "DECK" : "BALANCE", 52, 232, 19, normal, "left", true);
  p.text(cache ? s.deck.length + " CARDS" : s.credits + " CR", 352, 278, 42, mint, "right", true);
  p.rule(46, 316, 311);
  p.badge(label, 202, 357, 302, 36, 20);
  p.text(item, 52, 415, 28, mint, "left", true, 215);
  p.text(cache ? "FREE" : price(item) + " CR", 353, 415, 20, mint, "right", true);
  p.paragraph(text, 52, 465, 300, 18, 24, normal);
  p.rule(46, 590, 311);
  row(p, cache ? "IF TAKEN" : "AFTER BUY", cache ? s.deck.length + 1 + " cards" : funds + " CR", 625);
  if (note) p.paragraph(note, 52, 664, 301, 16.5, 22, mint);
  else if (!isProcess(item)) {
    const spec = functions[item];
    p.text(spec.cpu + " CPU  /  " + spec.ram + " RAM" + (spec.burn ? "  /  BURN" : ""), 52, 679, 17, normal);
  }
  inventory(p, s);
}

function shelf(p: Painter, ui: Controller, s: RunState) {
  const { mint, normal, dim } = p.colors;
  const m = p.portrait;
  const f = ui.busy && ui.frame;
  const cache = s.phase === "cache";
  const intro = f && f.event.kind === "reroll" ? f.u : 1;
  const cy = m ? cache ? 264 : 223 : cache ? 426 : 360;
  const pitch = m ? 121 : 365;
  const chipY = m ? 482 : p.compact ? 685 : 696;
  const labelSize = m ? 13 : 20;
  if (cache) {
    titleStrip(p, "RECOVER ONE FUNCTION", m ? 20 : 493, m ? 106 : 185, m ? 350 : 1075, m ? 15 : 23);
    if (!m) p.center("Take a free function or leave your deck as it is.", 1030, 705, 22, normal);
  } else {
    awning(p);
    titleStrip(p, "FUNCTIONS   /   ADD TO DECK", m ? 16 : 447, m ? 123 : 194, m ? 358 : 1165, labelSize);
    titleStrip(p, "PROCESSES   /   INSTALL IN A PORT", m ? 16 : 447, m ? 363 : 560, m ? 358 : 1165, labelSize);
  }
  s.stock.forEach((item, i) => {
    const resident = isProcess(item);
    const sold = s.sold.includes(item);
    const live = ui.cursor === i;
    const x = (m ? 195 : 1030) + (i % 3 - 1) * pitch;
    const y = resident ? chipY : cy;
    const moving = !!(f && f.event.kind === "purchase" && f.event.source === item && !p.reduced);
    const t = moving && f ? ease(f.u) : 0;
    const active = live && !sold;
    const emphasis = p.reduced ? 1 : out((ui.time - ui.selectedAt) / 130);
    const lift = active ? emphasis * (m ? 6 : 12) : 0;
    const scale = (resident ? 1 : m ? .6 : cache ? 1.37 : 1) * (1 + (active ? .077 * emphasis : 0));
    const dy = y - lift - Math.sin(t * Math.PI) * 92;
    const color = !sold && live ? mint : normal;
    const priceText = sold ? "SOLD" : cache ? "FREE" : price(item) + " CR";
    p.fade((sold ? .44 : 1) * (1 - intro * (1 - intro) * 3.8), () => {
      if (resident && m) {
        const color = active ? p.colors.ink : normal;
        if (active) p.fill(x - 54, y - 79, 108, 151, mint);
        p.box(x - 51, y - 77, 102, 147, color, true);
        p.glyph(chipArt[item], x, y - 39, 11, color);
        p.center(item, x, y + 6, 12.5, color, true, 93);
        p.center(processes[item].label, x, y + 27, 11, color, true, 89);
        p.center(priceText, x, y + 52, 13, color);
      } else {
        const xx = lerp(x, m ? 40 : 196, t);
        const yy = lerp(dy, m ? 717 : 801, t);
        p.at(xx, yy, scale * (1 - t * .95), () => {
          if (resident) chip(p, { kind: item, id: "" }, active);
          else cardFace(p, { kind: item, id: "" }, i + 1, active, sold ? "SOLD" : "");
        }, -.14 * Math.sin(t * Math.PI));
        if (moving) sparks(p, xx, yy, clamp((t - .54) * 2.25), 90);
        const y2 = y + (m ? cache ? 108 : 91 : resident ? 98 : cache ? 195 : 153);
        const label = resident ? "[" + (i + 1) + "] " + priceText : priceText;
        if (!m) p.box(x - 75, y2 - 18, 150, 36, dim);
        p.center(label, x, y2, m ? 14 : 19, color);
        if (active && !moving) p.corners(x, dy, scale * (resident ? 320 : 190), scale * (resident ? 141 : 231), mint);
      }
    });
    if (!f) p.hit("pick:" + i, item + ". " + priceText + ". " + describe({ kind: item, id: "" }), x, y + (m ? 5 : 17),
      m ? 114 : 333, m ? resident ? 178 : 192 : resident ? 231 : 324);
  });
}

function installRack(p: Painter, ui: Controller, s: RunState, incoming?: ProcessName) {
  const m = p.portrait;
  const f = ui.busy ? ui.frame : undefined;
  const { mint, normal, dim, ink, white, faint } = p.colors;
  const src = ui.page.selected[0];
  const full = s.slots.every(Boolean);
  const allowed = incoming ? freePorts(s) : s.slots.flatMap((r, i) => src ? src !== r?.id ? [i] : [] : r ? [i] : []);
  const x = m ? 195 : 1030, y = m ? 238 : 302;
  const dx = m ? 120 : 330, dy = m ? 91 : 128;
  const w = m ? 105 : 204, h = m ? 60 : 73;
  const slot = (i: number): Point => [x + (i < 3 ? -dx : dx), y + (i % 3 - 1) * dy];
  phage(p, x, y, m ? .331 : .864);
  for (let i = 0; i < 6; i++) {
    const [cx, cy] = slot(i);
    const side = i < 3 ? -1 : 1;
    const mid = x + (m ? 61 : 180) * side;
    const path: Point[] = [[cx - side * w / 2, cy], [mid, cy], [mid, y], [x + (m ? 29 : 69) * side, y]];
    const selected = ui.cursor === i;
    const old = s.slots[i];
    const active = selected || src && src === old?.id;
    const candidate = allowed.includes(i);
    const color = active ? mint : old ? normal : dim;
    const busy = selected && !!f && (f.event.kind === "pack" || f.event.kind === "install");
    const scale = busy && !p.reduced ? f!.event.kind === "pack" ? 1 - ease(f!.u * 1.55) : out((f!.u - .41) / .56) : 1;
    p.line(path, active ? mint : dim, m ? 1.2 : 1.6);
    p.center("+", ...path[1], m ? 12 : 17, color);
    if (active && !p.reduced) pulse(p, path, p.time * .86 % 1.6, m ? 10 : 16);
    const item = busy && f?.event.kind === "install" ? f.to.slots[i] : old;
    p.at(cx, cy, scale, () => {
      if (active && item) p.fill(-w / 2, -h / 2, w, h, mint);
      if (item) p.box(-w / 2, -h / 2, w, h, active ? ink : color);
      if (!item || active || candidate && !full) p.corners(0, 0, w + 9, h + 8, active ? white : candidate ? mint : faint);
      const n = pad(i + 1);
      const text = item ? title(item) : "EMPTY";
      const tint = item && active ? ink : color;
      p.center(m ? n + " " + text.replace(".sys", "") : text, 0, item ? -11 : 0, m ? 13 : 20, tint, true, w - 10);
      if (item) p.center(item.patch || processSpec(item).label, 0, 15, m ? 11 : 16, tint, false, w - 10);
    });
    if (!m) p.center("[" + pad(i + 1) + "]", cx + side * 162, cy, 19, color);
    if (candidate && !f) p.hit("pick:" + i, "Port " + pad(i + 1) + " " + (old ? title(old) : "empty"), cx, cy, w + 7, Math.max(h + 8, 44 / p.sy));
  }
  if (f && !p.reduced) {
    const t = ease(f.u);
    const port = f.event.port ?? 0;
    const [tx, ty] = slot(port);
    if (f.event.kind === "pack" && f.event.card) {
      const px = lerp(tx, m ? 52 : 215, t);
      const py = lerp(ty, m ? 743 : 807, t) - Math.sin(t * Math.PI) * 133;
      p.at(px, py, (.32 + .44 * Math.sin(Math.PI * t)) * (m ? .63 : 1), () => cardFace(p, f.event.card!, 0, true));
      sparks(p, px, py, f.u, 132);
    } else if (f.event.kind === "install") {
      const start: Point = f.event.key !== undefined ? slot(f.event.key) : [m ? 195 : 1400, m ? 639 : 678];
      const px = lerp(start[0], tx, t), py = lerp(start[1], ty, t);
      p.corners(px, py, w * (1.3 - t * .3), h, white);
      sparks(p, tx, ty, f.u * 2 - 1, w);
    }
  }
}

export function install(p: Painter, ui: Controller) {
  const s = ui.display!;
  const m = p.portrait;
  const { mint, normal, dim } = p.colors;
  const rewire = ui.screen === "rewire";
  const item = !rewire ? ui.offer as ProcessName : undefined;
  const prior = s.slots[ui.cursor];
  const full = s.slots.every(Boolean);
  const packed: Card | null = prior && { kind: packName(prior.kind), id: "" };
  const id = "PORT " + pad(ui.cursor + 1);
  const selected = s.slots.find(r => r?.id === ui.page.selected[0]);
  const heading = rewire ? "REWIRE" : full ? "REPLACE PROCESS" : "INSTALL PROCESS";
  header(p, s, heading, m ? s.credits + " CR   /   RESIDENT " + s.slots.filter(Boolean).length + " OF 6" : "RESIDENT   " + s.slots.filter(Boolean).length + " / 6");
  if (item && !m) sidebar(p, s, item, full ? "NO FREE SLOT" : "INSTALL", full ? "Charged 0 CR until confirmed." : "Choose any free port.");
  if (rewire && !m) {
    p.text("REWIRE", 52, 241, 31, mint, "left", true);
    p.badge("NO COST", 201, 309, 298, 33, 18);
    p.paragraph("Move a resident to another port. If both ports are occupied, their chips trade places.", 52, 382, 294, 19, 30, normal);
    p.paragraph("Port order determines activation order. Put boost before mirror.", 52, 562, 294, 19, 30, mint);
    inventory(p, s);
  }
  installRack(p, ui, s, item);
  const line = m ? 407 : 521;
  p.rule(m ? 16 : 448, line, m ? 358 : 1161);
  if (item) {
    const gap = s.credits - price(item);
    if (m) {
      p.badge(prior ? "NO FREE SLOT" : "FREE PORT", 86, 437, 136, 25, 13);
      p.text("PAY " + price(item) + " CR > " + gap + " CR", 368, 437, 14, mint, "right", true, 193);
      if (packed && prior) {
        p.text("OUT  " + title(prior) + (prior.patch ? "  /  LOSE " + prior.patch : ""), 19, 482, 14, mint, "left", true, 350);
        p.paragraph(processSpec(prior).detail, 19, 504, 352, 12.5, 16, normal);
        p.text("PACK " + packed.kind + "   /   0 CPU + 1 RAM", 19, 558, 14, mint, "left", true, 350);
        p.paragraph(cardSpec(packed).detail, 19, 582, 350, 12.5, 16, normal);
      } else p.at(195, 547, .88, () => chip(p, { kind: item, id: "" }, true));
      p.text("IN   " + item + "  >  " + id, 19, 648, 14, mint, "left", true, 349);
      p.paragraph(processes[item].detail, 19, 674, 348, 13, 17, normal);
      p.center("CHARGED 0 CR  /  AWAITING CONFIRMATION", 195, 741, 12, dim);
    } else if (packed && prior) {
      p.text("OUT  /  " + id, 490, 576, 20, mint, "left", true);
      p.center("PACK  /  SINGLE USE", 1015, 576, 20);
      p.center("IN  /  " + id, 1427, 576, 20);
      p.at(623, 661, .89, () => chip(p, prior));
      p.center("==>", 802, 666, 27);
      p.at(1015, 678, .698, () => cardFace(p, packed, 0));
      p.at(1427, 661, 1, () => chip(p, { kind: item, id: "" }, true));
      p.paragraph((prior.patch ? "Lose " + prior.patch + ". " : "Removed. ") + processSpec(prior).detail, 489, 751, 318, 16, 20, normal);
      p.paragraph("0 CPU / 1 RAM. " + processes[prior.kind].recover, 1015, 782, 361, 16, 20, normal, "center");
      p.paragraph(processes[item].detail, 1427, 750, 356, 16, 20, normal, "center");
    } else {
      p.at(723, 682, 1.21, () => chip(p, { kind: item, id: "" }, true));
      p.text("MOUNT   /   " + item, 986, 619, 26, mint, "left", true);
      p.text(id + "   /   FREE", 986, 683, 22, normal);
      p.paragraph(processes[item].detail, 986, 744, 570, 19, 24, normal);
    }
  } else {
    const x = m ? 195 : 1030;
    const picked = selected || prior;
    p.center(selected ? title(selected) + "  >  " + id : "CHOOSE A PROCESS", x, line + 54, m ? 18 : 28);
    if (picked) p.at(x, line + (m ? 150 : 147), m ? .88 : 1, () => chip(p, picked, true));
    p.paragraph(selected && prior ? "Swap with " + title(prior) + ". Both retain their upgrades." : "Ports trigger in order. Put boost before mirror. No credits spent.",
      x, line + (m ? 241 : 251), m ? 332 : 900, m ? 14 : 20, m ? 22 : 27, normal, "center");
  }
  const action = item ? full ? "Confirm swap" : "Install" : selected ? "Confirm move" : "Pick up";
  footer(p, [["back", m ? "Cancel" : "[Esc] Cancel"], ["next", m ? "Port" : "[1-6] Select port"], ["ok", (m ? "" : "[Enter] ") + action, true]]);
}

export function market(p: Painter, ui: Controller) {
  if (ui.screen === "install" || ui.screen === "rewire") return install(p, ui);
  const s = ui.display!;
  const m = p.portrait;
  const cache = s.phase === "cache";
  const item = s.stock[ui.cursor] ?? s.stock[0];
  const warn = item === "mirror.sys" && s.slots.some(r => r?.kind === "boost.sys") ? "Rewire boost before mirror." : "";
  header(p, s, cache ? "CACHE" : "MARKET", m ? "" : cache ? "ENTRY  /  FREE" : "3 FUNCTIONS   /   3 PROCESSES");
  shelf(p, ui, s);
  sidebar(p, s, item, "", ui.notice || warn);
  if (ui.busy) return;
  const buy = cache ? "Take" : isProcess(item) ? "Install" : "Buy";
  if (cache) footer(p, [["leave", m ? "Skip" : "[N] Skip"], ["next", m ? "Next" : "Next card"], ["ok", m ? "Take" : "[Enter] Take", true]]);
  else footer(p, [["leave", m ? "Leave" : "[N] Leave"], ["rewire", m ? "Rewire" : "[W] Rewire"], ...(!s.rerolled ? [["reroll", m ? "Refresh " + rerollCost : "[R] Refresh " + rerollCost + " CR"] as [string, string]] : []),
    ["ok", (m ? "" : "[Enter] ") + buy, !s.sold.includes(item) && s.credits >= price(item)]]);
}
