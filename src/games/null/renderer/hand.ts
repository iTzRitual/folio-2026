import { cardSpec, title, type Card } from "../content/catalog";
import { cardArt } from "../content/glyphs";
import { handOf } from "../engine/battle";
import { playError } from "../engine/legality";
import type { RunState } from "../engine/types";
import { targetIdName } from "../input/choices";
import type { Controller } from "../input/controller";
import { pointAlong, sparks } from "./art";
import { cardFace, cardLabel, footer } from "./elements";
import type { Circuit } from "./layout";
import { clamp, ease, hash, lerp, out, short, type Painter, type Point } from "./painter";
import type { Choice } from "./readout";

function mini(p: Painter, card: Card, index: number, selected: boolean, stamp: string) {
  const { mint, normal, ink, dim } = p.colors;
  const on = selected && !stamp;
  const color = on ? ink : !stamp || selected ? mint : dim;
  const spec = cardSpec(card);
  if (on) p.fill(-33, -51, 66, 102, mint);
  p.box(-32, -50, 64, 100, color);
  p.text(index < 0 ? ">" : index + 1, -25, -36, 11.5, color, "left", true);
  p.text(spec.cpu + "c", 25, -36, 12, color, "right", true);
  p.rule(-26, -25, 52, color);
  const art = cardArt[title(card)] ?? cardArt[card.kind];
  p.glyph(art, card.kind === "LOOP" ? 6 : 0, 0, 5.85, color, 5.7);
  p.center(title(card), 0, 35, 11.5, on ? ink : selected ? mint : normal, true, 57);
  if (stamp) p.badge(stamp === "RAM FULL" ? "RAM!" : stamp, 0, 1, 62, 18, 11.5, selected ? mint : dim);
}

function flight(p: Painter, ui: Controller, s: RunState, g: Circuit) {
  const f = ui.busy && ui.frame;
  if (!f || p.reduced) return;
  const { event, u } = f;
  const { mint, dim, normal } = p.colors;
  const m = p.portrait;
  const count = s.battle!.hand.length;
  const from = g.card(event.key ?? 2, count);
  if (event.kind === "burn" || event.kind === "discard") {
    const keys = event.key === undefined ? f.before?.hand.flatMap((id, i) => id ? [i] : []) || [] : [event.key];
    for (const i of keys) {
      const [x, y] = g.card(i, count);
      const n = m || p.low ? 21 : 47;
      for (let j = 0; j < n; j++) {
        const rise = (event.kind === "burn" ? -1 : 1) * u * (.4 + hash(j * 29)) * (m ? 62 : 174);
        const dx = (hash(j * 71) - .5) * (m ? 57 : 156);
        const dy = (hash(j * 17) - .5) * (m ? 85 : 201);
        const char = (event.card?.kind || "X/%*#")[j % (event.card?.kind.length || 5)];
        p.fade(1 - u, () => p.center(char, x + dx * (1 + u), y + dy + rise, m ? 10 : 16, j % 3 ? normal : mint));
      }
    }
    return;
  }
  if ((event.kind !== "play" && event.kind !== "copy") || !event.card) return;
  const copied = event.kind === "copy";
  const lift = copied ? 0 : p.hand.height(event.key ?? 2, event.card.id);
  const origin: Point = copied && f.previous?.slot !== undefined ? g.ram(f.previous.slot)
    : [from[0], from[1] - (m ? 8 : p.compact ? 9 : 17) * lift];
  const targets = event.targets?.length ? event.targets : [undefined];
  for (const target of targets) {
    const end = f.allocation === undefined ? g.target(f.from, target) : g.ram(f.allocation);
    const side = origin[0] < g.x ? -1 : 1;
    const recoil = copied ? 0 : .18;
    const t = clamp((u - recoil) / (1 - recoil));
    const spread = end[1] > g.y + 110 && !m ? -261 : m ? -63 : -136;
    const point = (k: number) => {
      const a = ease(k), bend = Math.sin(k * Math.PI);
      const x = lerp(origin[0], end[0], a) + side * bend * (m ? 23 : 57);
      const y = lerp(origin[1], end[1], a) + bend * spread;
      const pose = copied ? .6 : lerp(1 + .06 * lift, .94, out(u / recoil));
      const scale = pose * (m ? .38 : g.handScale) * (1 - .93 * k * k);
      return { x, y, scale };
    };
    for (let i = p.low ? 3 : 6; i > 0; i--) {
      const k = t - i * .052;
      if (k <= 0) continue;
      const { x, y, scale } = point(k);
      p.fade(.64 - i * .089, () => p.corners(x, y, 168 * scale, 212 * scale, i > 3 ? dim : normal, scale * 70));
    }
    const { x, y, scale } = point(t);
    p.fade(1 - t ** 4, () => p.at(x, y, scale, () => {
      if (m && !copied) p.at(0, 0, 1 / .38, () => mini(p, event.card!, event.key ?? 0, true, ""));
      else cardFace(p, event.card!, (event.key ?? 0) + 1, !copied, "", undefined, copied);
    }, side * .14 * Math.sin(t * Math.PI)));
    if (copied && t < .58) p.badge("FREE", x, y, m ? 36 : 78, m ? 15 : 27, m ? 11 : 19);
    sparks(p, end[0], end[1], t * 3 - 2, m ? 50 : 138, 18, event.seq);
  }
}

function aimPath(p: Painter, ui: Controller, s: RunState, g: Circuit, info: Choice) {
  const shot = ui.busy && ui.frame?.event.kind === "play" && ui.frame.event.targets?.length ? ui.frame : undefined;
  if ((!info.aiming || !info.target) && !shot) return;
  const m = p.portrait;
  const hand = s.battle!.hand;
  const mark = shot?.event.targets ?? (ui.twin ? [...new Set([info.target!, ...ui.destination])] : [info.target!]);
  for (const id of mark) {
    const [x, y] = g.target(shot?.from ?? s, id);
    const [cx, cy] = g.card(shot?.event.key ?? ui.key, hand.length);
    const same = Math.abs(y - cy) < 1;
    const top = cy - (m ? 69 : p.compact ? 120 : 134);
    const sign = x < g.x ? -1 : 1;
    const side = m ? sign < 0 ? 9 : 381 : sign < 0 ? 422 : 1632;
    const host = s.battle!.hosts.some(h => h.id === id);
    const temp = y === g.ramY;
    const width = host ? m ? 57 : 91 : temp ? m ? 59 : 155 : g.portW / 2 + (m ? 5 : 12);
    const turn: Point[] = m && sign < 0 && !temp ? [[side, 413], [120, 413], [120, y]] : [[side, y]];
    const path: Point[] = same ? [[cx, top], [cx, top - 7], [x, top - 7], [x, top]] :
      [[cx, top], [side, top], ...turn, [x + width * sign, y]];
    const count = same ? 12 : m ? 48 : 68;
    const amount = p.reduced || shot ? 1 : out((ui.time - ui.selectedAt) / 90);
    for (let i = 0; i < count * amount; i++) {
      const [xx, yy] = pointAlong(path, (i + p.time * 8 % 1) / count);
      const mark = (i + Math.floor(p.time * 5)) % 8 === 0;
      p.center(mark ? "+" : ".", xx, yy, m ? 10 : 18, mark ? p.colors.mint : p.colors.normal);
    }
    p.center(same ? "v" : sign < 0 ? ">" : "<", ...path[path.length - 1], m ? 12 : 22, p.colors.white);
  }
}

function mobileInfo(p: Painter, ui: Controller, s: RunState, info: Choice) {
  const { mint, normal, white, dim } = p.colors;
  p.rule(16, 491, 358);
  const card = info.card;
  if (card && info.spec) {
    p.at(63, 559, .507, () => cardFace(p, card, ui.key + 1));
    p.text(title(card) + "   " + info.spec.cpu + " CPU" + (info.spec.ram ? "  " + info.spec.ram + " RAM" : ""), 122, 513, 15, mint, "left", true, 251);
    const description = info.error || ui.notice || info.detail;
    p.paragraph(description, 122, 539, 248, 12.5, 16, info.error ? white : normal);
    const target = info.target && targetIdName(s, info.target);
    const status = info.blocked ? "BLOCKED / No CPU spent." : info.aiming ?
      ui.twin ? "LINKS " + ui.destination.length + " / 2" : "TARGET > " + target :
      card.patch ?? (info.after ? "AFTER   " + short(info.after.base) + " x " + short(info.after.mult) + "    CPU " + info.after.cpu : "");
    p.text(status, 122, 606, 13, info.error ? mint : dim, "left", true, 245);
  } else {
    p.text(info.titleText, 18, 523, 18, mint, "left", true, 350);
    p.paragraph(info.detail, 18, 559, 350, 14, 20, normal);
  }
}

function strip(p: Painter, ui: Controller, info: Choice) {
  const { normal, mint, white } = p.colors;
  const y = p.compact ? 581 : 593;
  const label = info.titleText;
  const w = Math.max(100, Math.min(290, label.length * 11.2 + 30));
  const size = p.compact ? 22 : 18.5;
  const room = 1102 - w;
  const message = info.detail;
  const len = Math.min(room, message.length * size * .603);
  const x = 1030 - (w + 22 + len) / 2;
  if (label) p.badge(label, x + w / 2, y, w, 28, size, info.full ? white : mint);
  p.text(message, x + w + 22, y, size, ui.busy || info.error ? mint : normal, "left", true, room);
}

export function hand(p: Painter, ui: Controller, s: RunState, info: Choice, g: Circuit) {
  const b = s.battle!;
  const f = ui.busy ? ui.frame : undefined;
  const m = p.portrait;
  const { dim, mint, faint, white } = p.colors;
  const cards = handOf(s);
  const entering = f?.event.kind === "deal" || f?.event.kind === "draw";
  const chosen = f || info.primary !== "play" ? -1 : ui.key;
  const firing = f && !g.migration && ["charge", "win", "reward"].includes(f.event.kind);
  p.fade(f ? 1 - out(f.u) : 1, () => aimPath(p, ui, s, g, info));
  if (m) mobileInfo(p, ui, s, info);
  else strip(p, ui, info);
  if (entering) {
    p.c.save();
    p.c.beginPath();
    p.c.rect(0, 0, p.w, m ? 768 : p.compact ? 833 : 869);
    p.c.clip();
  }
  for (let i = 0; i < cards.length; i++) {
    const [x, y] = g.card(i, cards.length);
    const card = cards[i];
    const focused = chosen === i;
    const target = info.aiming && card ? ui.targets.indexOf(card.id) : -1;
    const aimed = target >= 0 && ui.cursor === target;
    const width = m ? 67 : 174 * g.handScale;
    const height = m ? 103 : 217 * g.handScale;
    if (!card) {
      if (f?.event.kind !== "play" || f.event.key !== i) p.hand.clear(i);
      p.corners(x, y, width, height, faint);
      if (b.marks[i] !== "EMPTY" && !(f?.event.key === i && f.event.kind === "play")) p.center(b.marks[i], x, y, m ? 11 : 17, dim, true, width - 5);
      continue;
    }
    const shouldDeal = entering && (!f.before || !f.before.hand.includes(card.id));
    const arrive = p.reduced || !shouldDeal ? 1 : clamp((f.u * 300 - i * 30) / 180);
    const cut = !p.reduced && f?.event.kind === "limit" && cards.length === 5 && (i === 0 || i === 4) ? ease((f.u - .29) / .45) : 0;
    const active = focused || aimed;
    const lift = p.hand.sample(i, card.id, active, ui.time, p.reduced);
    const scale = (m ? 1 : g.handScale) * (1 + lift * (m ? .035 : .06));
    const shake = focused && !p.reduced && ui.time - ui.deniedAt < 120 ? 5 * Math.sin((ui.time - ui.deniedAt) / 11) : 0;
    const dx = x + shake + cut * (i === 0 ? -155 : 155);
    const dy = y + (1 - out(arrive)) * 273 - (m ? 8 : p.compact ? 9 : 17) * lift + 140 * cut;
    const angle = p.reduced ? 0 : (1 - arrive) * (i - 3) * .075 + .35 * cut + .009 * lift * Math.sin(p.time * 2.4 + i);
    const discard = target >= 0 && info.card?.kind === "FLUSH";
    const key = info.aiming && info.card?.kind === "FLUSH" ? target : i;
    const blocked = f || discard ? null : playError(s, card);
    const filtered = !discard && b.protocol === "SIEVE" && b.played.includes(card.kind);
    const sweep = filtered && f?.event.kind === "play" && f.event.card?.kind === card.kind && !p.reduced ? f.u : 1;
    const stamp = discard && aimed ? "DISCARD" : filtered && sweep > .72 ? "FILTERED" : !blocked || !(active || m) ? "" :
      blocked.startsWith("RAM FULL") ? "RAM FULL" : blocked.startsWith("LOW CPU") ? "LOW CPU" : "BLOCKED";
    const intensity = firing ? f.event.kind === "charge" ? 1 - .74 * out(f.u * 1.8) : .26 :
      (blocked || filtered) && !active ? .53 : info.primary !== "play" ? .79 : 1;
    p.fade(intensity * clamp(arrive * 3) * (1 - cut), () => {
      p.at(dx, dy, scale, () => {
        if (m) mini(p, card, key, active, stamp);
        else cardFace(p, card, key + 1, active && !blocked && !stamp, stamp, key < 0 ? ">" : undefined);
        if (sweep < 1) {
          const w = m ? 60 : 161, h = m ? 97 : 208;
          p.fill(-w / 2, (sweep - .5) * h, w, m ? 2 : 4, white);
        }
      }, angle);
      if (active || target >= 0) p.corners(dx, dy, width + (m ? 5 : 27), height + (m ? 11 : 26), aimed ? white : active ? mint : dim);
      if (info.primary === "release" && ui.key === i && !blocked) p.corners(x, y, width + 5, height + 5, dim);
    });
    if (f) continue;
    if (info.aiming && target < 0) continue;
    p.hit("pick:" + (info.aiming ? target : i), (discard ? "Discard " : "") + cardLabel(card, key) + (blocked ? " " + blocked : ""),
      x, y - (m ? 5 : 10), m ? 72 : 195, height + (m ? 12 : 19));
  }
  if (entering) p.c.restore();
  flight(p, ui, s, g);
  if (f) return;
  const last = b.cycle === b.limit;
  const aim = info.spec?.target && info.spec.target !== "none";
  if (info.aiming) {
    footer(p, [["back", m ? "Back" : "[Esc] Cancel"], ["next", m ? "Next target" : "[Arrows] Target"],
      ["ok", (m ? "" : "[Enter] ") + (ui.twin && ui.destination.length < 2 ? "Mark host" : info.card?.kind === "FLUSH" ? "Discard" : "Execute"), true]]);
  } else {
    const end = (m ? "" : info.primary === "end" ? "[Enter/Space] " : "[Space] ") + (last ? "Close cycle" : "End cycle");
    const release = (m ? "" : info.primary === "release" ? "[Enter/O] " : "[O] ") + (info.send ? "Send" : "Overload");
    const execute = (m ? "" : "[Enter] ") + (aim ? "Target" : "Execute");
    footer(p, [...((m || p.touch) && info.primary === "play" || !cards.some(Boolean) ? [] :
      [["next", m || p.touch ? "Cards" : "[1-" + cards.length + "] Select", false, "Select next card"] as [string, string, boolean, string]]),
      ...(info.primary === "play" ? [["ok", execute, !info.blocked && info.plays] as [string, string, boolean]] : []),
      ["end", end, info.primary === "end"], ["release", release, info.primary === "release"]]);
  }
}
