import { processSpec, title } from "../content/catalog";
import { virus } from "../content/glyphs";
import { relayContact } from "../effects/timeline";
import { isLink, tempName } from "../engine/battle";
import type { RunState } from "../engine/types";
import { describe, tempDetail } from "../input/choices";
import type { Controller } from "../input/controller";
import { phage, pointAlong, pulse, sparks } from "./art";
import type { Circuit } from "./layout";
import { clamp, hash, pad, short, type Painter } from "./painter";
import type { Choice } from "./readout";

function socket(p: Painter, ui: Controller, s: RunState, info: Choice, g: Circuit, i: number) {
  const b = s.battle!;
  const m = p.portrait, f = ui.busy ? ui.frame : undefined;
  const { mint, white, normal, dim, faint, bg } = p.colors;
  const [x, y] = g.port(i), w = g.portW, h = g.portH;
  const r = s.slots[i];
  const attack = f?.event.kind === "attack" || f?.event.kind === "block";
  const skipped = f?.event.port === i && f.event.kind === "skip";
  const credits = r && f && f.event.source === r.kind && ["mult", "base", "scale", "cpu", "copy"].includes(f.event.kind);
  const flash = !skipped && (f?.event.port === i || !!credits || !!(r && f?.event.kind === "play" && f.event.targets?.includes(r.id)));
  const saved = info.receipt?.protectedPorts?.includes(i) || (info.receipt?.event.port === i && info.receipt.event.kind === "block") ||
    (f?.event.kind === "block" && f.arrived && f.event.port === i);
  const path = g.link(i);
  const target = r && b.intent.targets.includes(r.id);
  const aim = info.aiming && r ? ui.targets.indexOf(r.id) : -1;
  const selected = r && (info.target === r.id || p.hover === "inspect:" + i);
  const protectedPort = r && !!b.shields[r.id];
  const lock = r && b.locked[r.id];
  const broken = r && b.corrupt[r.id];
  const hit = attack && flash;
  const lit = selected || flash || protectedPort || saved;
  const size = m ? 12 : p.compact ? 23 : g.migration ? 18 : 21;
  const tagged = target && !protectedPort && !saved && !lock && !broken;
  const active = r && !lock;
  const stroke = flash ? white : lit || aim >= 0 ? mint : active ? normal : faint;
  const damaged = f?.event.kind === "lose" && f.u > .1 + (2 - i % 3) * .145;
  const dead = !b.source || damaged;
  const firing = f && !g.migration && ["charge", "win", "reward"].includes(f.event.kind);
  const alpha = dead ? .17 : firing ? f.event.kind === "charge" ? 1 - .86 * clamp(f.u * 1.8) : .14 :
    !r ? .68 : info.aiming && aim < 0 ? .54 : 1;
  p.fade(alpha, () => {
    p.line(path.slice(0, 3), active ? dim : faint, m ? 1 : 1.65);
    p.line(path.slice(2), lit ? mint : dim, m ? 1 : 1.45, [5, 6]);
    p.center("+", ...path[1], m ? 8 : 17, lit ? mint : dim);
    if (!m && !g.migration && i % 3 === 1) p.center(i < 3 ? ">" : "<", ...path[3], 18, dim);
    if (lock) {
      p.fill(path[1][0] - 8, y - 10, 16, 20, bg);
      p.center("X", path[1][0], y, (m ? 11 : 22) * (skipped ? 1.55 : 1), skipped ? white : mint);
    } else if (flash && f?.event.kind === "process" && !p.reduced) pulse(p, path, f.u, m ? 9 : 18);
    else if (!f && active && !p.low && !p.reduced) {
      const t = (p.time * .67 + i * 1.07) % 6;
      if (t <= 1) p.center("+", ...pointAlong(path, t), m ? 10 : 18, mint);
    }
    if (!r) {
      p.corners(x, y, w, h, faint, m ? 5 : 11);
      p.center(m ? "--" : "[ empty ]", x, y, m ? 12 : 17, faint, false);
      return;
    }
    const process = processSpec(r);
    const queued = b.protocol === "SCHEDULER";
    const tag = lock ? "OFFLINE " + lock : broken ? "Draw -1 [" + broken + "]" :
      protectedPort ? "GUARDED" : tagged ? b.intent.action === "ROTATE" ? "MOVE LAST" : b.intent.action === "CORRUPT" ? "OVERWRITE" :
        b.intent.action === "ISOLATE" ? "ISOLATE" : "SCAN TARGET" : "";
    const status = skipped ? "SKIPPED" : saved ? "BLOCKED" : tag;
    if (flash && !attack) {
      p.fade(p.reduced ? .11 : .11 + .16 * (1 - f!.u), () => p.fill(x - w / 2, y - h / 2, w, h, mint));
    }
    p.box(x - w / 2, y - h / 2, w, h, stroke, (protectedPort || saved) && !m);
    if (lit || aim >= 0 || tagged) p.corners(x, y, w + (m ? 6 : 22), h + (m ? 6 : 16), lit || tagged ? white : dim);
    const top = m ? 8 : g.migration ? 11 : 13;
    const name = m ? title(r).replace(".sys", "") : title(r);
    const prefix = aim >= 0 ? "[" + (aim + 1) + "] " : queued ? (b.order.indexOf(i) + 1) + " " : "";
    p.center(prefix + name, x, y - top, size, flash ? white : lock ? dim : mint, true, w - 9);
    const fitStatus = m || g.migration || lock || broken || saved || (hit && f.arrived);
    const label = fitStatus && status ? status : r.patch || process.label;
    const labelSize = m ? 10.5 : p.compact ? 20 : g.migration ? 15.5 : 17.5;
    if (saved) p.badge("BLOCKED", x, y + top + 2, m ? 60 : 121, m ? 14 : 23, m ? 10.5 : p.compact ? 19 : 16);
    else p.center(label, x, y + top + 1, labelSize, lit ? mint : normal, true, w - (m ? 5 : 16));
    if (!fitStatus && status) p.center(status, x, y + h / 2 + 19, p.compact ? 21 : 16, normal);
    if (!g.migration && !m && !info.aiming && (tagged || selected || queued)) {
      p.center(tagged ? "[!]" : "[P" + pad(i + 1) + "]", x + (i < 3 ? -168 : 168), y, 22, mint);
    }
    if (aim >= 0) p.hit("pick:" + aim, "Target " + (aim + 1) + ". " + name, x, y, w + 5, Math.max(h + 7, 44 / p.sy));
    else if (!info.aiming && !f) p.hit("inspect:" + i, "Inspect " + title(r) + ". " + describe(r, s), x, y, w, Math.max(h, 44 / p.sy));
  });
}

function hosts(p: Painter, ui: Controller, s: RunState, info: Choice, g: Circuit) {
  const b = s.battle!;
  const m = p.portrait;
  const { mint, normal, dim, white, faint } = p.colors;
  const f = ui.busy ? ui.frame : undefined;
  const via = f?.event.via ?? info.route?.via;
  const end = via && (f?.event.targets?.[0] ?? info.route?.command.hosts[0]);
  for (const host of b.hosts) {
    const id = host.id;
    const [x, y] = g.host(id);
    const path = g.hostPath(id);
    const flashed = f?.event.targets?.includes(id) && !f.event.card;
    const linked = b.ram.some(t => isLink(t) && t.target === id);
    const aim = info.aiming ? ui.targets.indexOf(id) : -1;
    const marked = aim >= 0 && ui.destination.includes(id);
    const filled = host.payload >= b.threshold;
    const hop = via === id;
    const outline = linked || marked || flashed || host.online || end === id ? mint : dim;
    const w = m ? 103 : 165, h = m ? 60 : 130;
    const checking = flashed && f?.event.kind === "boot" && !f.arrived;
    const name = checking ? "BOOTING" : host.online ? "ONLINE" : filled ? "STORED" : !b.source ? "OFFLINE" : hop ? "RELAY" : end === id ? "VIA " + via : linked ? "LINKED" : marked ? "MARKED" : "READY";
    p.line(path, linked || end === id ? normal : faint, m ? 1 : 1.8, linked ? [] : [5, 6]);
    if (via && f?.event.kind === "charge" && !p.reduced) {
      if (hop && Math.abs(f.u - relayContact) < .105) p.corners(x, y, w + 9, h + 9, white);
    } else if (flashed && f?.event.kind === "charge" && !p.reduced) pulse(p, path, f.u, m ? 13 : 24, 1.3);
    else if (linked && !p.reduced) {
      const n = m ? 7 : 20;
      for (let i = 0; i < n; i++) {
        const part = (i / n + p.time * .24) % 1;
        p.center(part > .89 ? m ? "v" : "^" : part < .105 ? "v" : id === "A" ? "<" : ">", ...pointAlong(path, part), m ? 9 : 16, mint);
      }
    }
    if (!m) p.center("HOST " + id, x, y - 101, p.compact ? 24 : 21, mint);
    p.box(x - w / 2, y - h / 2, w, h, outline);
    if (marked || id === info.target || flashed || info.route?.command.hosts.includes(id)) p.corners(x, y, w + (m ? 7 : 16), h + (m ? 7 : 16), white);
    if (m) {
      p.center(id + " " + (filled ? short(host.payload, 5) : "/ " + short(b.threshold)), x, y - 10, 13, mint, true, w - 12);
      if (linked || marked || filled || end === id) p.badge(name, x, y + 11, 72, 17, 11);
      else p.center(name, x, y + 11, 11, normal);
    } else {
      p.rect(x - w / 2 + 8, y - h / 2 + 8, w - 16, h - 16, dim, 1.5, []);
      p.center("___|___|___", x, y + 77, 18, normal);
      p.center("=========", x, y + 86, 18, normal);
      if (host.online) p.glyph(virus.compact, x, y - 7, 11.5, white, 10.5);
      else if (filled) {
        p.center(short(host.payload), x, y - 12, 31, mint, true, w - 25);
        p.center("PER HOST", x, y + 29, p.compact ? 21 : 15, normal);
      } else {
        p.glyph([" /-|_|-\\ ", " \\_____/ "], x, y, 21, normal);
        p.center(b.source ? "READY" : name, x, y + 40, p.compact ? 19 : 14, dim);
      }
      if (linked || marked || filled || end === id) p.badge(name, x, y + 113, p.compact ? 118 : 99, 28, p.compact ? 21 : 17);
      else p.center(b.source ? "DIRECT" : name, x, y + 113, p.compact ? 21 : 16, dim);
    }
    if (flashed && f?.event.kind === "boot" && f.arrived && host.online) sparks(p, x, y, (f.u - f.contact) / (1 - f.contact), m ? 63 : 155);
    if (aim >= 0) p.hit("pick:" + aim, (marked ? "Unmark " : "Link ") + "host " + id, x, y, w + 8, h + 14);
    else if (!f && !info.aiming && !filled) p.hit("host:" + id, "Review transfer routes to " + id, x, y, w, h);
  }
  if (via && end && f && !p.reduced) {
    const path = g.hostPath(via);
    const destination = g.hostPath(end);
    pulse(p, path, f.u / relayContact, m ? 13 : 24, 1.3);
    pulse(p, [path[3], path[2], destination[2], destination[3]], (f.u - relayContact) / (1 - relayContact), m ? 13 : 24, 1.3);
  }
}

function ram(p: Painter, ui: Controller, s: RunState, info: Choice, g: Circuit) {
  const b = s.battle!;
  const f = ui.busy ? ui.frame : undefined;
  const m = p.portrait, y = g.ramY;
  const { mint, normal, dim, faint, white } = p.colors;
  if (!m) {
    p.rule(448, y - 40, 1160);
    p.rule(448, y + 40, 1160);
    p.center("TEMP RAM", 500, y - 14, p.compact ? 22 : 18, normal);
    if (b.ram.length === 3) p.badge("FULL", 500, y + 15, 65, 26, p.compact ? 21 : 17);
    else p.center(b.ram.length + " / 3", 500, y + 14, p.compact ? 22 : 18, dim);
  }
  for (let i = 0; i < 3; i++) {
    const [x] = g.ram(i);
    const temp = b.ram.find(t => t.slot === i);
    const h = m ? 48 : 51;
    const w = m ? 111 : 294;
    const lit = f?.event.slot === i || f?.allocation === i || info.full || p.hover === "inspect:" + (6 + i);
    const aimed = temp && info.aiming ? ui.targets.indexOf(temp.id) : -1;
    const tagged = temp && b.intent.targets.includes(temp.id);
    const selected = temp && info.target === temp.id;
    const color = lit || tagged || selected ? mint : temp ? normal : faint;
    const label = temp && temp.ttl + " " + temp.unit + (temp.ttl > 1 ? "s" : "");
    const flash = f && f.event.slot === i && ["temp", "expire"].includes(f.event.kind);
    const scale = flash && !p.reduced ? f.event.kind === "temp" ? .79 + .21 * clamp(f.u * 2) : 1 - .18 * f.u : 1;
    p.at(x, y, scale, () => {
      if (lit || tagged || aimed >= 0) p.corners(0, 0, w + (m ? 5 : 12), h + (m ? 6 : 12), selected ? white : color, m ? 6 : 11);
      if (temp) p.box(-w / 2, -h / 2, w, h, color);
      else p.corners(0, 0, w, h, color, m ? 5 : 9);
      if (m) {
        p.center(temp ? (aimed >= 0 ? "[" + (aimed + 1) + "] " : "") + tempName(temp) : "RAM " + pad(i + 1),
          0, -9, 12, temp ? mint : dim, true, w - 6);
        p.center(tagged ? "[MARKED]" : label || "[ free ]", 0, 10, 11, temp ? normal : dim, false);
      } else {
        const detail = p.compact ? 21 : 16;
        p.center(aimed >= 0 ? "[" + (aimed + 1) + "]" : pad(i + 1), -120, 0, detail, temp ? normal : dim, true, 31);
        p.center(temp ? tempName(temp) : "[ empty ]", temp ? -33 : 0, 0, p.compact ? 23 : temp ? 20 : 17, temp ? mint : dim, !!temp, 140);
        if (temp) p.center(tagged ? "MARKED" : label!, 89, 0, detail, tagged ? white : normal, p.compact, 95);
      }
    });
    if (flash) sparks(p, x, y, f.u, m ? 58 : 133, 16, i + 8, m ? 11 : 17);
    if (f?.event.slot === i && f.event.kind === "process" && !p.reduced) pulse(p, g.tempPath(i), f.u, m ? 10 : 18);
    if (temp && aimed >= 0) p.hit("pick:" + aimed, "Target " + (aimed + 1) + ". " + tempName(temp), x, y, w, Math.max(h, 44 / p.sy));
    else if (temp && !f && !info.aiming) p.hit("inspect:" + (6 + i), "Inspect " + tempName(temp) + ". " + tempDetail(temp), x, y, w, Math.max(h, 44 / p.sy));
  }
}

export function board(p: Painter, ui: Controller, s: RunState, info: Choice, g: Circuit) {
  const b = s.battle!;
  const m = p.portrait;
  const { x, y, migration } = g;
  const f = ui.busy ? ui.frame : undefined;
  const kind = f?.event.kind;
  const { mint, normal, dim } = p.colors;
  const residents = s.slots.filter(Boolean).length + " / 6";
  if (m) {
    p.center(info.receipt?.text ?? "RESIDENT  " + residents, x, 131, 12, info.receipt ? mint : dim, true, 250);
    if (!migration) {
      p.rule(128, 370, 244);
      p.center("DRAW " + pad(b.draw.length) + "  /  DISCARD " + pad(b.discard.length), x, 391, 12, normal);
    } else p.center((b.source ? "STORED " : "ONLINE ") + b.hosts.filter(h => b.source ? h.payload >= b.threshold : h.online).length + " / 2", x, 400, 11, normal);
  } else if (!migration) p.center("RESIDENT   " + residents, x, 59, p.compact ? 24 : 20, mint);
  if (!m && info.receipt) p.center(info.receipt.text, migration ? 962 : 666, 60, p.compact ? 22 : 18, mint, true, 430);
  for (let i = 0; i < 6; i++) socket(p, ui, s, info, g, i);
  const age = f?.u ?? 0;
  let alive = b.source ? 1 : 0;
  if (!p.reduced && (kind === "lose" || kind === "erase")) alive *= 1 - clamp(age * (kind === "lose" ? 1.65 : 1 / f!.contact));
  const energy = p.reduced ? 0 : kind === "charge" ? clamp(age * 2) : kind === "process" || kind === "play" ?
    clamp(age * 1.24 - .45) : ["base", "mult", "scale", "copy", "temp"].includes(kind ?? "") ? 1 - age : 0;
  const noise = f?.extreme ? clamp((f.circuit - 8) / 28) : 0;
  if (migration) hosts(p, ui, s, info, g);
  if (alive) phage(p, x, y, g.scale, energy, p.reduced ? 0 : noise, alive);
  if (!alive && !b.source) p.badge("ERASED", x, y, m ? 62 : 174, m ? 21 : 47, m ? 12 : 27);
  if (kind === "base" || kind === "mult" || kind === "scale" || kind === "cpu") {
    sparks(p, x, y, age, g.scale * 156, 16, f!.event.seq);
  }
  if (noise > .42 && !p.reduced) {
    for (let i = 0; i < (p.low ? 4 : 15); i++) {
      const cy = y + (hash(i + f!.circuit) - .5) * 314 * g.scale;
      const shift = (hash(i * 42 + Math.floor(p.time * 17)) - .5) * 188 * g.scale;
      p.fade(.58 * noise, () => p.center("110:#|0#  //  " + pad(f!.circuit), x + shift, cy, 15 * g.scale, mint));
    }
  }
  ram(p, ui, s, info, g);
}
