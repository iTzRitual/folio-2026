import { cardSpec, processes, title } from "../content/catalog";
import { tempName } from "../engine/battle";
import { payload } from "../engine/transaction";
import type { GameEvent, RunState } from "../engine/types";
import { describe, tempDetail } from "../input/choices";
import { logPageSize, type Controller } from "../input/controller";
import { cardFace, footer, titleStrip } from "./elements";
import { chip } from "./market";
import { format, pad, short, type Painter } from "./painter";

function top(p: Painter, name: string, right: string) {
  const m = p.portrait, x = m ? 18 : 74;
  p.text(name, x, m ? 44 : 68, m ? 18 : 30, p.colors.mint, "left", true, m ? 201 : 690);
  p.text(right, p.w - x, m ? 44 : 68, m ? 12 : 20, p.colors.normal, "right", true, m ? 158 : 713);
  p.rule(x, m ? 73 : 112, p.w - x * 2);
}

function entries(s: RunState, deck: boolean) {
  const b = s.battle;
  if (deck) return s.deck.map(c => {
    const spec = cardSpec(c);
    const status = !b ? "DECK" : b.hand.includes(c.id) ? "IN HAND" : b.spent.includes(c.id) ? "SPENT" :
      b.exiled.includes(c.id) ? "EXILED" : b.discard.includes(c.id) ? "DISCARD" : "DRAW";
    const note = c.patch || (spec.burn ? "Burns on use" : spec.forkable ? "Forkable" : "Single effect");
    return { name: title(c), mark: c.id.toUpperCase(), status, detail: spec.detail,
      next: spec.cpu + " CPU / " + spec.ram + " RAM / " + note };
  });
  const ports = s.slots.map((r, i) => {
    const mark = "P" + pad(i + 1);
    if (!r) return { mark, name: "Empty port", status: "OPEN", next: "RESIDENT", detail: "Install a chip here in Market." };
    const status = b?.locked[r.id] ? "OFFLINE " + b.locked[r.id] : b?.corrupt[r.id] ? "CORRUPT " + b.corrupt[r.id] :
      b?.shields[r.id] ? "GUARDED" : b?.once.includes(r.id) ? "SPENT" : b?.used[r.id] ? "USED" : "READY";
    const factor = processes[r.kind].loop;
    const loop = factor === 1 ? "LOOP +6 BASE" : "LOOP x" + factor;
    const next = [r.patch, "Order " + ((b?.order.indexOf(i) ?? i) + 1), loop].filter(Boolean).join(" / ");
    return { mark, name: title(r), status, next, detail: describe(r, s) };
  });
  const ram = [0, 1, 2].map(i => {
    const t = b?.ram.find(v => v.slot === i);
    const mark = "R" + pad(i + 1);
    if (!t) return { mark, name: "Free RAM", status: "OPEN", next: "TEMPORARY", detail: "Only temporary processes occupy this slot." };
    return { mark, name: tempName(t), status: t.ttl + " " + t.unit + (t.ttl > 1 ? "s" : ""),
      next: t.unit === "pulse" ? "Ticks on SEND." : "Ticks after the protocol acts.", detail: tempDetail(t) };
  });
  return [...ports, ...ram];
}

export function inspect(p: Painter, ui: Controller) {
  const m = p.portrait;
  const { mint, normal, dim, ink } = p.colors;
  const s = ui.state!;
  const b = s.battle;
  const deck = ui.page.page === 1;
  const list = entries(s, deck);
  const item = list[ui.cursor];
  const count = m ? 6 : p.compact ? 5 : 9;
  const start = Math.floor(ui.cursor / count) * count;
  top(p, deck ? "DECK  /  " + s.deck.length : "PROCESSES", s.credits + " CR / " + s.mode.toUpperCase());
  const x = m ? 21 : 120;
  const width = m ? 348 : 635;
  const topY = m ? 116 : 186;
  const pitch = m ? 48 : p.compact ? 104 : 61;
  list.slice(start, start + count).forEach(({ mark, name, status, detail }, i) => {
    const n = start + i;
    const active = ui.cursor === n;
    const y = topY + pitch * i;
    const color = active ? ink : status === "OPEN" ? dim : normal;
    if (active) p.fill(x, y - pitch * .363, width, pitch * .726, mint);
    p.text(mark, x + 12, y, m ? 13 : 20, color);
    p.text(name, x + width * .19, y, m ? 14 : 22, color, "left", true, width * .423);
    p.text(status, x + width - 12, y, m ? 13 : 19, color, "right", true, width * .325);
    p.hit("pick:" + n, mark + ". " + name + ". " + status + ". " + detail, x + width / 2, y, width, pitch);
  });
  const cy = m ? 420 : p.compact ? 735 : 776;
  p.text(pad(ui.cursor + 1) + " / " + pad(list.length), x, cy, m ? 14 : 19, normal);
  p.key("tab", m ? deck ? "View ports" : "View deck" : deck ? "[C] View ports" : "[C] View deck", x + width * .744, cy, width * .512);
  const right = m ? 21 : 903;
  const span = m ? 348 : 648;
  if (item) {
    if (!m) {
      if (deck) p.at(1231, 307, 1.28, () => cardFace(p, s.deck[ui.cursor], 0));
      else {
        const part = s.slots[ui.cursor];
        if (part) p.at(1231, 307, 1.38, () => chip(p, part));
        else p.center("[" + item.name + "]", 1231, 307, 33);
      }
    }
    p.text(item.name, right, m ? 477 : 509, m ? 17 : 26, mint, "left", true);
    p.text(item.next, right, m ? 511 : 554, m ? 13 : 19, normal, "left", true, span);
    p.paragraph(item.detail, right, m ? 542 : 600, span, m ? 13.5 : 21, m ? 18 : 29, normal);
  }
  titleStrip(p, b ? "PAYLOAD" : "RUN SEED", right, m ? 647 : 723, span, m ? 13 : 19);
  p.center(b ? format(b.base) + " x " + format(b.mult) : s.seed, right + span / 2, m ? 682 : 766, m ? 15 : 23, mint, true, span);
  p.center(b ? "= " + format(payload(b)) : s.stats.wins + " WINS   /   " + s.stats.cycles + " CYCLES", right + span / 2, m ? 721 : 806,
    m ? 17 : 24, mint, true, span);
  footer(p, [["prev", "Previous"], ["next", "Next"], ["back", m ? "Back" : "[Esc] Back", true]], true);
}

function change(e: GameEvent) {
  const x = e.after;
  if (x.credits !== e.before.credits) return x.credits + " CR";
  if (x.base !== e.before.base || x.mult !== e.before.mult) return short(x.base) + " x " + short(x.mult) + " = " + short(payload(x));
  if (x.cpu !== e.before.cpu) return x.cpu + " CPU";
  if (e.port !== undefined) return "PORT " + pad(e.port + 1);
  if (e.slot !== undefined) return "RAM " + pad(e.slot + 1);
  return e.kind.toUpperCase();
}

export function reactionLog(p: Painter, ui: Controller) {
  const m = p.portrait;
  const { mint, normal, dim } = p.colors;
  const pages = Math.max(1, Math.ceil(ui.reactions.length / logPageSize));
  const page = ui.page.page;
  const entries = ui.logEntries;
  top(p, "REACTION LOG", "PAGE " + (pages - page) + " / " + pages);
  const x = m ? 20 : 88;
  const y = m ? 109 : 172;
  if (!entries.length) p.center("No reactions recorded yet.", p.w / 2, p.h / 2, m ? 15 : 26);
  entries.forEach((event, i) => {
    const cy = y + i * (m ? 77 : p.compact ? 81 : 85);
    const label = change(event);
    const loud = ["scale", "mult", "base", "win", "lose", "store"].includes(event.kind);
    const color = loud ? mint : normal;
    p.text(pad(event.seq), x, cy, m ? 12 : 18, dim, "left", false, m ? 27 : 72);
    p.text(event.source, m ? 49 : 169, cy, m ? 13.5 : 20, color, "left", true, m ? 133 : 249);
    p.text(label, p.w - x, cy, m ? 12 : 21, color, "right", true, m ? 182 : 424);
    if (m) p.paragraph(event.message, x, cy + 22, 348, 12.5, 15, normal);
    else p.text(event.message, 454, cy, 19.5, normal, "left", false, 657);
    p.rule(x, cy + (m ? 55 : 39), p.w - x * 2);
  });
  const last = entries.at(-1);
  if (last && m) p.text("RESULT  " + format(payload(last.after)), 19, 736, 14, mint, "left", true, 351);
  const keys: Parameters<typeof footer>[1] = [];
  if (page + 1 < pages) keys.push(["next", "Earlier"]);
  if (page > 0) keys.push(["prev", "Later"]);
  keys.push(["back", m ? "Back" : "[Esc] Back", true]);
  footer(p, keys, true);
}
