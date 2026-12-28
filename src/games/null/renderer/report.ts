import { title } from "../content/catalog";
import { encounterSpec } from "../content/protocols";
import { handOf } from "../engine/battle";
import { playError } from "../engine/legality";
import { payload } from "../engine/transaction";
import type { Host, RunState } from "../engine/types";
import type { Controller } from "../input/controller";
import { banner, grid, phage, pulse } from "./art";
import { footer, titleStrip } from "./elements";
import { format, hash, meter, out, pad, short, type Painter } from "./painter";

const skull = [
  "      .-#########-.      ",
  "   .-'###+++++++###'-.   ",
  "  / ###/         \\### \\  ",
  " | ##    X     X    ## | ",
  "  \\ ##       ^     ## /  ",
  "   '-##.   /   \\ .##-'   ",
  "      '\\#|#|#|#|#/'      ",
  "   . :  '-------'  : .   ",
  "  :      .  #  .      :  ",
];

function globe(p: Painter, cx: number, cy: number, scale: number) {
  const { mint, white, dim, normal } = p.colors;
  const time = Math.floor(p.time * 14) / 14;
  p.at(cx, cy, scale, () => {
    for (let j = -9; j <= 9; j++) {
      let row = "";
      for (let i = -14; i <= 14; i++) {
        const u = i / 14, v = j / 9;
        const z2 = 1 - u * u - v * v;
        if (z2 < 0) { row += " "; continue; }
        const phi = Math.atan2(u, Math.sqrt(z2)) + time * .64;
        const lat = v * 3.6;
        const level = Math.sin(phi * 3 + lat * .4) * .46 + Math.cos(phi * 5 + lat * 2.4) * .28 + Math.sin(lat * 2 - phi) * .37;
        row += z2 < .11 ? "*" : level > .64 ? "@" : level > .55 ? "#" : level > .36 ?
          (hash(i + 11 * j) > .5 ? "1" : "0") : i % 4 === 0 || j % 3 === 0 ? "." : " ";
      }
      p.center(row, 0, j * 15, 17, j < -4 ? mint : normal);
    }
    for (let i = 0; i < 114; i++) {
      const t = i * Math.PI * 2 / 114;
      const x = 245 * Math.cos(t);
      const y = 40 * Math.sin(t) - .31 * x;
      if (Math.sin(t) > 0 || Math.abs(x) > 134) {
        p.center((i + Math.floor(time * 21)) % 15 ? "." : "+", x, y, 16, Math.sin(t) > 0 ? white : dim);
      }
    }
  });
}

function remote(p: Painter, host: Host, x: number, y: number, scale: number, focused = false) {
  const { white, normal, mint, dim } = p.colors;
  p.at(x, y, scale, () => {
    p.center("HOST " + host.id, 0, -131, 22, mint);
    p.box(-137, -103, 274, 206, host.online ? normal : dim, true);
    p.rect(-125, -91, 250, 182, normal, 1, []);
    if (focused) p.corners(0, 0, 298, 229, white);
    if (host.online) phage(p, 0, -7, .413);
    else p.center("X", 0, -12, 63, dim);
    p.center("____|____|____", 0, 118, 20, normal);
    p.center("==============", 0, 128, 20, normal);
    if (host.online) p.badge("ONLINE", 0, 167, 130, 35, 20);
    else p.center("OFFLINE", 0, 167, 21, normal);
    p.center("PAYLOAD " + short(host.payload), 0, 213, 21, normal);
  });
}

function context(p: Painter, s: RunState, caption: string) {
  const m = p.portrait;
  const { mint, normal } = p.colors;
  const left = m ? 18 : 77;
  const y = m ? 38 : 65;
  p.text("NULL_  /  " + caption, left, y, m ? 14 : 22, mint, "left", true, m ? 230 : 583);
  p.text((m ? "NET " : "NETWORK ") + pad(s.network.number) + (m ? "" : "   /   " + s.mode.toUpperCase()), p.w - left, y, m ? 13 : 20, normal, "right", true);
  p.rule(left, y + (m ? 26 : 39), p.w - left * 2);
}

function stats(p: Painter, values: [string, string][], y: number) {
  const { mint, normal, dim } = p.colors;
  const m = p.portrait;
  const start = m ? 21 : 165;
  const w = p.w - start * 2;
  p.rule(start, y - (m ? 19 : 54), w);
  values.forEach(([label, amount], i) => {
    const cx = start + w * (i + .5) / values.length;
    const px = cx - w / (2 * values.length);
    const top = y + i * 36;
    if (m) {
      p.text(label, start, top + 8, 13, normal, "left", true);
      p.text(amount, p.w - start, top + 8, 16, mint, "right", true, 235);
    } else {
      p.center(label, cx, y - 10, 20, normal);
      p.center(amount, cx, y + 51, amount.length > 18 ? 31 : 39, mint, true, w / values.length - 32);
      if (i) p.line([[px, y - 33], [px, y + 79]], dim);
    }
  });
  p.rule(start, y + (m ? 114 : 104), w);
}

function illustration(p: Painter, s: RunState, age: number) {
  const m = p.portrait;
  const cx = p.w / 2;
  const y = m ? 219 : 253;
  const b = s.battle!;
  const { normal, dim, mint } = p.colors;
  const report = s.report!;
  if (report.secret) {
    globe(p, cx, y, m ? .653 : .92);
    if (!m) for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      const x = cx + side * (342 + 161 * i);
      phage(p, x, y, .327);
      p.center("[#]", x, y + 101, 19, mint);
    }
  } else if (b.hosts.length) {
    const offset = m ? 92 : 329;
    for (const host of b.hosts) remote(p, host, cx + (host.id === "A" ? -1 : 1) * offset, m ? 184 : 228, m ? .546 : .69);
    if (!m) {
      p.corners(cx, y, 262, 168, dim);
      p.center("[ X ]", cx, y - 41, 27);
      p.center("SOURCE", cx, y + 4, 20, normal);
      p.center("ERASED", cx, y + 43, 21);
    } else p.center("[X] SOURCE ERASED", cx, 339, 13, mint);
  } else {
    const failed = report.status === "HALTED";
    if (failed) p.glyph(skull, cx, y, m ? 17 : 26, mint);
    else phage(p, cx, y, m ? .49 : .66);
    for (const dir of [-1, 1]) {
      if (failed) {
        const x = cx + dir * (m ? 146 : 462);
        const gap = m ? 13 : 33;
        const length = m ? 21 : 214;
        p.rule(x - gap - length, y, length, dim);
        p.rule(x + gap, y, length, dim);
        p.center("/ /", x, y, m ? 10 : 22, normal);
      } else {
        const copies = m ? [139] : [257, 421, 538];
        copies.forEach((offset, i) => {
          const progress = p.low ? 1 : out((age - 86 - i * 75) / 210);
          const scale = m ? .196 : .388 * .69 ** i;
          p.fade(progress, () => phage(p, cx + dir * offset, y, scale * (.9 + progress * .1)));
        });
        if (!m) p.center(dir < 0 ? "<<<-----" : "----->>>", cx + dir * 673, y, 22, normal);
      }
    }
  }
}

export function recovery(s: RunState) {
  const b = s.battle!;
  const spec = encounterSpec(b.protocol, !!b.deep5, s.mode === "signal" && (s.rules ?? 1) >= 3 && s.slots.some(p => p?.kind === "boost.sys"));
  if (b.hosts.length) {
    const live = b.hosts.find(h => h.online);
    const missing = b.hosts.find(h => !h.online);
    if (b.protocol === "QUARANTINE" && b.pulses > (live ? 1 : 0)) {
      return "A stored copy was erased. SEND to A and B on consecutive cycles.";
    }
    if (live && missing) {
      const linked = s.history.findLastIndex(c => c.type === "PLAY" && c.targets?.length === 2);
      if (s.history.at(-1)?.type === "SEND" && s.slots.some(r => r?.patch === "BROADCAST") &&
        linked > s.history.findLastIndex(c => c.type === "VISIT")) {
        return "Only " + live.id + " booted. Link A and B, then choose BROADCAST to send both copies.";
      }
      if (b.protocol === "NETWORK SPLIT") {
        return "Only " + live.id + " booted. Rebuild " + b.threshold + " payload after the first SEND, then target " + missing.id + ".";
      }
      return "Only " + live.id + " booted. SEND to " + live.id + " by cycle " + (b.limit - 1) + ", then reserve 3 CPU for DIRECT to " + missing.id + ".";
    }
    if (payload(b) >= b.threshold) return "No copies sent. Use SEND on two different hosts before the purge.";
    return spec.hint;
  }
  if (b.protocol === "LEECH" && b.threshold > spec.threshold) {
    return "LEECH raised the target by " + (b.threshold - BigInt(spec.threshold)) + ". Spend spare CPU before ending each cycle.";
  }
  if (b.protocol === "ROOT" && b.passes === 1) return "LOOP ran one pass. Wait for all six resonant ports to come online.";
  if (b.protocol === "SIEVE") return "Play INJECT, then AMPLIFY in the first hand. Use OVERLOAD at " + b.threshold + ".";
  const hand = handOf(s);
  const open = { ...s, phase: "battle" as const };
  const choices = b.base ? ["AMPLIFY", "INJECT", "BURST"] : ["INJECT", "BURST"];
  for (const kind of choices) {
    const card = hand.find(c => c?.kind === kind && !playError(open, c));
    if (!card) continue;
    const stat = kind === "AMPLIFY" ? "MULT" : "BASE";
    const cost = b.cpu ? b.cpu + " CPU unused in cycle " + b.cycle : title(card) + " cost 0 CPU";
    return cost + ". Play " + title(card) + " to raise " + stat + " before closing.";
  }
  return spec.hint;
}

function score(value: bigint) {
  return String(value).length > 20 ? short(value) : format(value);
}

function receipt(p: Painter, s: RunState) {
  const b = s.battle!;
  const r = s.report!;
  const { mint, normal, dim } = p.colors;
  const m = p.portrait;
  const cx = p.w / 2;
  const y = m ? 688 : p.compact ? 800 : 819;
  const size = m ? 14 : p.compact ? 25 : 22;
  if (r.status === "HALTED") {
    const hint = recovery(s);
    p.paragraph(hint, cx, m ? 663 : y, m ? 334 : 1410, size, m ? 23 : 26, mint, "center", true);
    return hint;
  }
  const peak = b.bestGain ? "Peak gain · " + b.bestSource + " +" + score(b.bestGain) : "";
  const reward = r.reward ? "+" + r.reward + " CR  /  BALANCE " + s.credits + " CR" :
    r.secret ? "A copy survived beyond the network." : "";
  if (reward && peak) {
    if (!m) p.line([[cx, y - 16], [cx, y + 16]], dim);
    p.center(reward, m ? cx : cx - 322, m ? y - 20 : y, size, mint, true, m ? 348 : 598);
    p.center(peak, m ? cx : cx + 322, m ? y + 20 : y, size, normal, true, m ? 348 : 598);
  } else p.center(peak || reward || "BALANCE " + s.credits + " CR", cx, y, size, mint, true, m ? 348 : 1320);
  return peak;
}

export function report(p: Painter, ui: Controller) {
  const s = ui.display!;
  const b = s.battle!;
  const r = s.report!;
  const m = p.portrait;
  const { normal } = p.colors;
  const lost = r.status === "HALTED";
  const migration = b.hosts.length > 0;
  const value = payload(b);
  const cx = p.w / 2;
  context(p, s, b.protocol);
  const age = p.reduced || !ui.settings.speed ? Infinity : ui.age * ui.settings.speed;
  illustration(p, s, age);
  const word = lost ? "TERMINATED" : r.status;
  banner(p, word, cx, m ? 405 : 476, m ? 339 : r.secret || lost ? 1116 : 980, out(age / 422));
  p.center(r.reason, cx, m ? 461 : 582, m ? 13 : p.compact ? 24 : 21, normal, true, m ? 345 : 1370);
  const values: [string, string][] = migration ? [
    ["HOST A", score(b.hosts[0].payload) + " / " + format(b.threshold)],
    ["COPIES LIVE", b.hosts.filter(h => h.online).length + " / 2"],
    ["HOST B", score(b.hosts[1].payload) + " / " + format(b.threshold)],
  ] : r.secret ? [
    ["ACTIVATIONS", String(b.activations)], ["FINAL PAYLOAD", score(value)], ["PASSES", String(b.passes)],
  ] : [
    ["FINAL PAYLOAD", score(value) + " / " + format(b.threshold)],
    [lost ? "SHORTFALL" : "SURPLUS", score(lost ? b.threshold - value : value - b.threshold)],
    ["CYCLES", pad(b.cycle) + " / " + pad(b.limit)],
  ];
  stats(p, values, m ? 511 : 667);
  const note = receipt(p, s);
  const keys: Parameters<typeof footer>[1] = [["log", m ? "Log" : "[L] Reaction log"]];
  if (lost) keys.push(["retry", m ? "Retry" : "[R] Retry seed", true, "Retry seed. " + note]);
  else keys.push(["inspect", m ? "Inspect" : "[I] Inspect", false, note ? "Inspect. " + note : undefined]);
  keys.push(["ok", (m ? "" : "[Enter] ") + (r.final ? "Run report" : migration ? "Choose copy" : "Continue"), !lost]);
  footer(p, keys, true);
}

export function inherit(p: Painter, ui: Controller) {
  const s = ui.display!;
  const m = p.portrait;
  const { mint, normal, dim } = p.colors;
  const cx = p.w / 2;
  context(p, s, "INHERIT");
  p.center("CHOOSE A LIVE COPY", cx, m ? 112 : 173, m ? 22 : 36);
  p.center("Your build travels with you.", cx, m ? 153 : 228, m ? 14 : 20, normal);
  s.battle!.hosts.forEach((host, i) => {
    const selected = ui.cursor === i;
    const x = cx + (i ? 1 : -1) * (m ? 93 : 328);
    const y = m ? 287 : 394;
    remote(p, host, x, y, m ? .535 : .73, selected);
    const label = i ? "[B] COMPILER" : "[A] MARKET";
    const dy = m ? 463 : 633;
    if (selected) p.badge(label, x, dy, m ? 154 : 279, m ? 30 : 39, m ? 15 : 23);
    else p.center(label, x, dy, m ? 15 : 23, normal);
    const text = i ? "3 patches" : "+32 CR";
    p.center(text, x, dy + (m ? 44 : 52), m ? 17 : 24, selected ? mint : normal);
    p.hit("pick:" + i, "Continue as " + host.id + " via " + label + ". " + text, x, y + 69, m ? 174 : 450, m ? 349 : 474);
    if (selected && !m) pulse(p, [[cx, 450], [x, 450]], p.time * .82 % 1.8);
  });
  p.rule(m ? 18 : 291, m ? 551 : 735, m ? 354 : 1098, dim);
  const message = (ui.cursor ? "Take host B and gain an extra upgrade." : "Take host A and recover 32 credits for Market.") +
    " The other copy stays behind. The paths never reconnect.";
  p.paragraph(message, cx, m ? 603 : 781, m ? 323 : 1153, m ? 15 : 20, m ? 23 : 29, normal, "center");
  footer(p, [["next", m ? "Switch" : "[A / B] Switch copy"], ["ok", m ? "Inherit" : "[Enter] Inherit", true]], true);
}

export function complete(p: Painter, ui: Controller) {
  const s = ui.display!;
  const { mint, normal, dim } = p.colors;
  const m = p.portrait;
  const x = m ? 30 : 181;
  const cx = p.w / 2;
  const status = s.report!.secret ? "ROOT ACCESS" : s.report!.status;
  context(p, s, "RUN REPORT");
  const w = m ? 330 : 721;
  const head = m ? 115 : 188;
  p.text(status, x, head, m ? 27 : 43, mint, "left", true, w);
  p.text((s.strain ?? "CLASSIC") + "   /   " + s.seed, x, head + (m ? 47 : 66), m ? 15 : 19, normal, "left", true, w);
  const rows = [
    ["Fights won", s.stats.wins],
    ["Cycles", s.stats.cycles],
    ["Cards played", s.stats.cards],
    ["Activations", s.stats.activations],
    ["Burned", s.burned.length],
    ["Copies booted", s.stats.copies],
    ["Credits spent", s.stats.spent],
  ];
  const top = m ? 197 : 307;
  p.rule(x, top, w);
  rows.forEach(([label, n], i) => {
    const cy = top + (i + 1) * (m ? 36 : 53);
    p.text(label, x, cy, m ? 15 : 22, normal);
    p.text(n, x + w, cy, m ? 17 : 25, mint, "right", true);
  });
  const y = m ? 518 : 755;
  titleStrip(p, "PEAK PAYLOAD", x, y, w, m ? 14 : 20);
  p.center(score(s.stats.peak), x + w / 2, y + (m ? 48 : 56), m ? 22 : 34, mint, true, w);
  if (m) {
    const trace = s.history.flatMap(c => c.type === "VISIT" ? [c.node] : c.type === "INHERIT" ? ["COPY " + c.host] : []);
    p.paragraph(["SIEVE", ...trace].join(" > "), cx, 621, 325, 13, 22, dim, "center", true);
  } else {
    if (!p.low) grid(p, 1064, 181, 464, 545, 45);
    p.corners(1296, 456, 491, 541, dim);
    if (s.report!.secret) globe(p, 1296, 452, .93);
    else if (s.report!.status === "HALTED") p.glyph(skull, 1296, 452, 25, mint);
    else phage(p, 1296, 452, 1.14);
    p.center("DECK " + pad(s.deck.length) + "  " + meter(s.slots.filter(Boolean).length / 6, 6), 1296, 779, 22, normal);
  }
  const embedded = ui.options.embedded;
  const primary = embedded ? "Desktop" : "Menu";
  const keys: Parameters<typeof footer>[1] = [
    ["ok", m ? primary : "[Enter] " + primary, !!embedded],
    ["retry", m ? "Retry" : "[R] Retry seed"], ["new", m ? "New run" : "[N] New run", !embedded],
  ];
  if (embedded) keys.push(["home", "Menu"]);
  footer(p, keys, true);
}
