import { patched } from "../compiler/patch";
import { branches, cardSpec, isProcess, title, type Branch, type Card, type Instance, type Resident } from "../content/catalog";
import { virus } from "../content/glyphs";
import type { RunState } from "../engine/types";
import { describe, inDeck } from "../input/choices";
import type { Controller } from "../input/controller";
import { phage, pulse, sparks } from "./art";
import { cardFace, footer, header, row, titleStrip } from "./elements";
import { chip } from "./market";
import { clamp, meter, pad, type Painter, type Point } from "./painter";

function costs(item: Instance) {
  if (isProcess(item.kind)) return "RESIDENT / PERMANENT";
  const c = cardSpec(item as Card);
  const sum = c.cpu + " CPU / " + c.ram + " RAM";
  const age = item.kind === "BRIDGE" ? item.patch === "PERSIST" ? "2 PULSES" : "1 PULSE" :
    item.kind === "FORK" ? item.patch === "DAEMON" ? "3 CYCLES" : "1 CYCLE" : c.burn ? "1 USE" : "";
  return sum + (age && " / " + age);
}

function part(p: Painter, item: Instance, x: number, y: number, scale: number) {
  if (isProcess(item.kind)) p.at(x, y, scale * .8, () => chip(p, item as Resident));
  else p.at(x, y, scale, () => cardFace(p, item as Card, 0));
}

function patchCount(s: RunState) {
  return pad(s.patches) + " / " + pad(s.compiled.length + s.patches);
}

function log(p: Painter, s: RunState, item: Instance | undefined, edit?: Branch) {
  if (p.portrait) return;
  const { mint, normal, dim } = p.colors;
  row(p, "PATCHES", patchCount(s), 240);
  const max = s.compiled.length + s.patches;
  const width = 299 / Math.max(1, max);
  for (let i = 0; i < max; i++) {
    const x = 52 + i * width;
    p.box(x, 274, width - 8, 41, dim);
    p.center(meter(i < s.patches ? 1 : 0, max > 2 ? 5 : 8), x + (width - 8) / 2, 295, 20, i < s.patches ? mint : dim, true, width - 20);
  }
  p.rule(47, 349, 311);
  const preview = item?.patch && ![...s.deck, ...s.slots].some(i => i?.id === item.id && i.patch === item.patch);
  const existing = !item ? "EMPTY" : preview ? "PREVIEW ONLY" : item.patch ? "COMPILED" : branches[item.kind] ? s.patches ? "COST    1 PATCH" : "NO PATCHES LEFT" : "NO BRANCH";
  p.badge(existing, 202, 389, 298, 36, 20);
  if (item) {
    p.text(title(item), 52, 453, 27, mint, "left", true, 298);
    p.text(edit?.name || item.patch || ("ID  /  " + item.id.toUpperCase()), 52, 499, 19, mint, "left", true);
    p.paragraph(describe(edit ? patched(item, edit) : item, s), 52, 547, 301, 18, 24, normal);
  }
  p.rule(47, 671, 311);
  p.text("BUILD LOG", 52, 704, 17, normal, "left", true);
  for (let i = 0; i < max; i++) {
    const id = s.compiled[i];
    const part = [...s.deck, ...s.slots].find(item => item?.id === id);
    p.text(part ? "[+] " + title(part) + " / " + part.patch : "[ ] Patch " + pad(i + 1), 52, 742 + i * 36, 17.5, part ? mint : dim, "left", true, 300);
  }
  p.rule(47, 848, 311);
  p.key("inspect", "[I] Inspect", 120, 889, 154);
  p.key("log", "[L] Log", 281, 889, 150);
}

function catalog(p: Painter, ui: Controller, s: RunState) {
  const { mint, white, dim, normal, ink } = p.colors;
  const m = p.portrait;
  const tab = !!ui.page.page;
  const all = inDeck(s, tab);
  const item = all[ui.cursor];
  const count = m ? 6 : p.compact ? 5 : 7;
  const start = Math.floor(ui.cursor / count) * count;
  header(p, s, "COMPILER", m ? "PATCHES  " + patchCount(s) : "SELECT A COMPONENT");
  log(p, s, item);
  const cx = m ? 195 : 1030;
  const x = m ? 20 : 476;
  const w = m ? 350 : 540;
  const y = m ? 136 : 174;
  const top = m ? 201 : 264;
  const pitch = m ? 48 : p.compact ? 101 : 71;
  const label = (tab ? "PORTS" : "FUNCTIONS") + "   " + pad(item ? ui.cursor + 1 : 0) + "/" + pad(all.length);
  p.text(label, x, y, m ? 14 : 21, normal, "left", true);
  p.key("tab", m ? tab ? "> Cards" : "> Ports" : tab ? "[C] Cards" : "[C] Ports", x + w - (m ? 53 : 83), y, m ? 106 : 168);
  p.rule(x, y + (m ? 32 : 41), w);
  all.slice(start, start + count).forEach((value, i) => {
    const n = start + i;
    const cy = top + pitch * i;
    const selected = n === ui.cursor;
    const work = !value.patch && !!branches[value.kind];
    const color = selected ? ink : work ? mint : dim;
    const index = tab ? "P" + pad(s.slots.indexOf(value as Resident) + 1) : value.id.toUpperCase();
    const status = value.patch || (work ? "[A / B]" : "NO BRANCH");
    const size = m ? 14 : p.compact ? 25 : 21;
    if (selected) p.fill(x, cy - pitch * .366, w, pitch * .732, mint);
    p.text(index, x + 12, cy, size - 1, color, "left", false, w * .14);
    p.text(title(value), x + w * .19, cy, size, color, "left", true, w * .401);
    p.text(status, x + w - 12, cy, size - 2, selected ? ink : value.patch ? normal : color, "right", true, w * .36);
    p.hit("pick:" + n, index + " " + title(value) + ". " + status + ". " + describe(value, s), x + w / 2, cy, w, pitch);
  });
  const controlY = m ? 497 : 776;
  p.key("prev", "< Prev", x + w * .165, controlY, w * .33);
  p.center((all.length ? ui.cursor + 1 : 0) + " OF " + all.length, x + w / 2, controlY, m ? 13 : 17, dim);
  p.key("next", "Next >", x + w * .835, controlY, w * .33);
  if (item) {
    const target = m ? 195 : 1344;
    if (!m) {
      p.center(title(item), target, 197, 30, mint);
      part(p, item, target, 434, 1.53);
    }
    const age = costs(item);
    const branch = branches[item.kind];
    const pair = item.patch || (branch ? branch[0].name + "   /   " + branch[1].name : "NO BRANCH");
    if (m) {
      p.rule(16, 528, 358);
      p.text(title(item), 20, 553, 17, mint, "left", true, 116);
      p.text(age, 370, 553, 12, normal, "right", true, 229);
      p.paragraph(describe(item, s), 20, 585, 350, 13, 18, normal);
    }
    p.center(pair, target, m ? 672 : 685, m ? 14 : 23, white, true, m ? 347 : 518);
    if (!m) p.center(age, target, 623, 20, normal);
  } else p.center("No installed chips. Switch to cards.", cx, m ? 343 : 478, m ? 14 : 24);
  const message = ui.notice || (!s.patches ? "Patches spent. Test your build or disconnect." : "One branch per copy. Unused patches expire.");
  p.center(message, cx, m ? 728 : p.compact ? 818 : 830, m ? 13 : 19, normal, true, m ? 352 : 1030);
  const canEdit = !!item && !item.patch && !!branches[item.kind] && s.patches > 0;
  const keys: Parameters<typeof footer>[1] = [["leave", m ? "Leave" : "[N] Leave", !s.patches]];
  if (s.compiled.length) keys.push(["simulate", m ? "Test build" : "[S] Test build"]);
  if (canEdit) keys.push(["ok", m ? "Compare" : "[Enter] Compare branches", true]);
  else if (item) keys.push(["inspect", m ? "Inspect" : "[I] Inspect"]);
  footer(p, keys);
}

function diagram(p: Painter, item: Instance, branch: Branch, x: number, y: number, u: number, main: boolean) {
  const { normal, dim, mint, white, bg } = p.colors;
  const m = p.portrait;
  const routed = item.kind === "BRIDGE" || item.kind === "relay.sys";
  const wire = main ? mint : dim;
  const multiple = ["TWIN LINK", "BROADCAST", "FAN OUT", "WIDE", "DEEP", "STEREO", "PREFETCH"].includes(branch.name);
  const relay = branch.name === "LONG RANGE";
  const timed = branch.name === "PERSIST";
  const size = m ? 11 : 16;
  const span = m ? 121 : 252;
  const end = x + span;
  const amount = multiple ? 2 : 1;
  p.glyph(virus.compact, x - span, y, m ? 6.7 : 12, wire, m ? 6.5 : 10.5);
  for (let i = 0; i < amount; i++) {
    const dy = multiple ? (i ? 1 : -1) * (m ? 15 : 27) : 0;
    const mid = x + (m ? 5 : 12);
    const line: Point[] = [[x - span + (m ? 25 : 48), y], [x - span * .59, y],
      [x - span * .46, y + dy], [end - (m ? 14 : 30), y + dy]];
    p.line(line, wire, m ? 1 : main ? 2.5 : 1.5);
    const text = relay ? "HOP A" : routed ? "link." + (i + 1) : branch.label;
    const w = m ? 81 : 151;
    p.fill(mid - w / 2, y + dy - size, w, size * 2, bg);
    p.box(mid - w / 2, y + dy - size, w, size * 2, wire);
    p.center(text, mid, y + dy, size, main ? white : normal, true, w - 7);
    p.center(routed ? relay ? "[B]" : i ? "[B]" : "[A]" : "[+]", end, y + dy, size, wire);
    if (main && !p.reduced) {
      pulse(p, line, u, size, 1.7);
      if (timed) pulse(p, line, u - .48, size, 1.7);
    }
  }
}

function comparison(p: Painter, ui: Controller, s: RunState) {
  const item = ui.component!;
  const options = branches[item.kind]!;
  const m = p.portrait;
  const { mint, normal, dim, white } = p.colors;
  const f = ui.busy ? ui.frame : undefined;
  const chosen = options[ui.cursor];
  header(p, s, "COMPILER", m ? "1 PATCH  /  " + patchCount(s) + " LEFT" : (isProcess(item.kind) ? "PROCESS" : "FUNCTION") + "  /  " + item.id.toUpperCase());
  log(p, s, item, chosen);
  if (m) {
    p.text(title(item), 19, 129, 19, mint, "left", true, 128);
    p.text(costs(item), 371, 129, 12, normal, "right", true, 228);
    p.paragraph(describe(item, s), 19, 163, 352, 13, 16, normal);
  } else {
    titleStrip(p, "CHOOSE A BRANCH", 447, 156, 1161, 23);
    p.center("SOURCE", 602, 274, 19, normal);
    part(p, item, 602, 465, 1.27);
    p.center(costs(item), 602, 657, 18, normal, true, 310);
  }
  options.forEach((branch, i) => {
    const x = m ? 21 : 842;
    const y = m ? 239 + i * 246 : 213 + i * 278;
    const w = m ? 348 : 755;
    const h = m ? 222 : 236;
    const active = ui.cursor === i;
    const color = active ? mint : dim;
    if (!m) {
      const start = isProcess(item.kind) ? 765 : 713;
      const path: Point[] = [[start, 465], [782, 465], [782, y + h / 2], [x, y + h / 2]];
      p.line(path, color, active ? 2 : 1.4);
      if (active && !p.reduced) pulse(p, path, p.time * .89 % 1.69);
    }
    p.box(x, y, w, h, color);
    if (active) p.corners(x + w / 2, y + h / 2, w + 12, h + 13, mint);
    const name = "[" + "AB"[i] + "]";
    const before = patched(item, branch);
    const detail = describe(before, s);
    if (active) p.badge(name, x + (m ? 33 : 54), y + (m ? 26 : 40), m ? 39 : 53, m ? 24 : 30, m ? 14 : 20);
    else p.center(name, x + (m ? 33 : 54), y + (m ? 26 : 40), m ? 14 : 20, normal);
    p.text(branch.name, x + (m ? 67 : 99), y + (m ? 26 : 40), m ? 17 : 26, active ? white : normal, "left", true);
    p.text(costs(before), m ? x + 17 : x + w - 22, y + (m ? 55 : 40), m ? 13 : 16, color, m ? "left" : "right", true, m ? 315 : 364);
    p.paragraph(detail, x + (m ? 17 : 29), y + 85, w - (m ? 32 : 58), m ? 13 : 18, m ? 17 : 24, normal);
    const t = (ui.time - ui.selectedAt) * .00089 % 1.95;
    diagram(p, item, branch, x + w / 2, y + (m ? 172 : 170), t, active);
    if (f && active && !p.reduced) {
      const pos = x + w * f.u;
      p.fill(pos - 4, y, 4, h, white);
      p.fade(.22, () => p.fill(x, y, w * f.u, h, mint));
      sparks(p, pos, y + h / 2, f.u, h * .78);
    }
    p.hit("pick:" + i, name + " " + branch.name + ". " + costs(before) + ". " + detail, x + w / 2, y + h / 2, w, h);
  });
  if (!m) p.center(chosen.name + "   /   " + chosen.label, 1030, 789, 23, mint);
  footer(p, [["back", m ? "Back" : "[Esc] Back"], ["simulate", m ? "Test" : "[S] Simulate"], ["ok", m ? "Compile" : "[Enter] Compile", true]]);
}

function simulation(p: Painter, ui: Controller, s: RunState) {
  const { topic, steps, target, routed, paired } = ui.demo!;
  const m = p.portrait;
  const { mint, normal, dim } = p.colors;
  const cx = m ? 195 : 1030;
  header(p, s, "SIMULATION", "SANDBOX  /  NO PATCHES SPENT");
  log(p, s, target);
  p.center(topic, cx, m ? 132 : 169, m ? 22 : 32);
  const phase = p.reduced || !ui.settings.speed ? 1 : clamp(ui.age * ui.settings.speed / (410 * steps.length));
  const y = m ? 253 : 341;
  const k = m ? .42 : 1;
  const blocked = steps.at(-1)?.result === "BLOCKED";
  const deliveries = steps.flatMap((step, index) => step.events.flatMap(e => e.kind === "store"
    ? e.targets?.map(id => ({ id, at: (index + .7) / steps.length, via: step.events.find(event => event.via)?.via })) ?? [] : []));
  const split = paired || target.patch === "TWIN LINK" || deliveries.length === 2;
  const delivered = deliveries.filter(d => phase >= d.at).length;
  const label = blocked && phase === 1 ? "TEST BLOCKED" : routed ? deliveries.length === 2
    ? delivered === 2 && phase === 1 ? "2 / 2 ONLINE" : delivered + " / 2 STORED" : "TRANSFER TEST" : "REACTION TEST";
  p.at(cx, y, k, () => {
    phage(p, -290, 0, .54, p.reduced ? 0 : Math.sin(phase * Math.PI) * .85);
    for (let i = 0; i < (split ? 2 : 1); i++) {
      const h = split ? (i ? 1 : -1) * 62 : 0;
      const wire: Point[] = [[-201, 0], [-131, 0], [-71, h], [258, h]];
      p.line(wire, normal, 2.5);
      p.fill(-42, h - 23, 209, 46);
      p.box(-42, h - 23, 209, 46, mint);
      const id = split ? "AB"[i] : deliveries[0]?.id ?? "A";
      const delivery = deliveries.find(d => d.id === id);
      const ready = delivery && phase >= delivery.at;
      p.center(delivery?.via ? "via " + delivery.via : routed ? "link." + (i + 1) : target.kind, 62, h, 22);
      p.box(241, h - 52, 144, 104);
      if (blocked && phase >= .9) p.center("BLOCKED", 313, h, 21, normal);
      else if (ready) p.glyph(virus.compact, 313, h, 12, mint);
      else p.center(routed ? "HOST " + id : phase >= .9 ? "PASS" : "TEST", 313, h, 23, normal);
      if (!p.reduced) pulse(p, wire, delivery ? 1 + (phase - delivery.at) * steps.length : phase * 1.36, 23);
    }
  });
  p.badge(label, cx, m ? 356 : 498, m ? 170 : 261, m ? 29 : 37, m ? 15 : 21);
  const x = m ? 20 : 493;
  const top = m ? 407 : 557;
  const w = m ? 350 : 1075;
  p.rule(x, top - 23, w);
  const count = Math.ceil(phase * steps.length);
  steps.forEach((step, i) => {
    const y = top + i * (m ? 58 : 46);
    const color = i < count ? mint : dim;
    p.text(step.source, x, y, m ? 14 : 19, color, "left", true, m ? 195 : 236);
    p.text(step.detail, m ? x : x + 261, m ? y + 22 : y, m ? 12 : 17.5, i < count ? normal : dim, "left", false, m ? 345 : 521);
    p.text(i < count ? step.result : "...", x + w, y, m ? 14 : 19, color, "right", true, m ? 149 : 247);
  });
  footer(p, [["back", m ? "Back" : "[Esc] Back"], ["simulate", m ? "Replay" : "[S] Replay test", true]]);
}

export function compiler(p: Painter, ui: Controller) {
  const s = ui.display!;
  if (ui.screen === "patch") comparison(p, ui, s);
  else if (ui.screen === "simulation") simulation(p, ui, s);
  else catalog(p, ui, s);
}
