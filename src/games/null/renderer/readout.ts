import { cardSpec, processes, title } from "../content/catalog";
import { handOf, tempName } from "../engine/battle";
import { hasPlay, playError, routes } from "../engine/legality";
import { payload } from "../engine/transaction";
import type { Battle, RunState } from "../engine/types";
import { targetIdName } from "../input/choices";
import type { Controller } from "../input/controller";
import { bar, header, row } from "./elements";
import { playFeedback, receipt, runningAction } from "./feedback";
import { clamp, meter, pad, short, type Painter } from "./painter";

type Warning = [title: string, detail: string, short: string];

export function warning(s: RunState): Warning {
  const b = s.battle!;
  if (b.hosts.length && !b.source) {
    const live = b.hosts.filter(h => h.online).length + " / " + b.hosts.length + " online";
    return ["VERIFY COPIES", live + " after erasure.", "Source erased. " + live];
  }
  if (b.hosts.length && b.hosts.every(h => h.payload >= b.threshold)) {
    return ["COPIES STORED", "Erase source and test both hosts.", "Both stored. Check copies next"];
  }
  const { action, duration, side, targets } = b.intent;
  const target = targets[0] && targetIdName(s, targets[0]);
  const branch = side ? "Right" : "Left";
  const marked = b.ram.filter(t => targets.includes(t.id)).map(tempName).join(", ");
  switch (action) {
    case "FILTER": return ["FILTER ON", "One play per name this cycle.", "One play per name"];
    case "LOCK": {
      const period = duration + (duration === 1 ? " cycle" : " cycles");
      return ["LOCK PROCESS", target + "  /  " + period, "Lock " + target + " for " + period];
    }
    case "ISOLATE": return ["ISOLATE BRANCH", branch + " bus  /  " + duration + " cycles", "Cut " + branch.toLowerCase() + " bus for 2 cycles"];
    case "RECLAIM": return ["RECLAIM RAM", marked || "No marked processes.", marked ? "Erase " + marked : "No marked RAM"];
    case "CORRUPT": return ["OVERWRITE CACHE", "Draw -1  /  " + duration + " cycles", "Invert cache for 2 cycles"];
    case "ROTATE": return ["MOVE TO TAIL", target + "  /  " + branch + " bus", target + " moves to last"];
    case "DRAIN": return ["DRAIN CPU", "+12 target per idle CPU. Max +24.", "Idle CPU raises target by up to 24"];
    case "LIMIT": return ["LIMIT HAND", "3 slots  /  entire battle", "Hand capped at 3 slots"];
    case "PURGE": {
      const empty = b.hosts.filter(h => !h.payload).length;
      if (empty > b.limit - b.cycle + 1) return ["LAST PULSE", "Only a broadcast can save both hosts.", "Broadcast to A and B now"];
      if (empty === b.limit - b.cycle + 1) return ["SEND NOW", "Reserve 3 CPU for DIRECT or use a link.", "Send now. DIRECT needs 3 CPU"];
      if (empty === 1) {
        const host = b.hosts.find(h => !h.payload)!.id;
        return ["ONE COPY STORED", "Send to host " + host + " by cycle " + pad(b.limit) + ".", "Send to " + host + " by cycle " + pad(b.limit)];
      }
      return ["ERASE SOURCE", "Start DIRECT by cycle " + pad(b.limit - 1) + ". Store both copies.", "Start DIRECT by cycle " + pad(b.limit - 1)];
    }
    case "QUARANTINE": return ["QUARANTINE", target ? "Send now or lose " + target + "." : "Send on consecutive cycles.", target ? "Send now or lose " + target : "Send on consecutive cycles"];
    case "SPLIT": return ["SPLIT NETWORK", "Source resets after delivery.", "Payload resets after delivery"];
    case "TERMINATE": return ["LAST CYCLE", "Overload before termination.", "Overload or be terminated"];
    case "IDLE": return ["OBSERVING", "No attack this cycle.", "No attack this cycle"];
  }
}

export function selection(ui: Controller, s: RunState) {
  const b = s.battle!;
  const frame = ui.busy && ui.frame;
  const send = !!b.hosts.length;
  const route = !frame && ui.screen === "routes" ? routes(s)[ui.cursor] : undefined;
  const transmission = route ? ui.peek(route.command) : undefined;
  const delivery = transmission?.ok && transmission.delivered ? payload(transmission.delivered) : undefined;
  const primary = ui.primary;
  const card = route || ui.busy || primary !== "play" ? undefined : ui.card;
  const error = transmission && !transmission.ok ? transmission.error : card ? playError(s, card) : null;
  const aiming = !frame && ui.screen === "target";
  const blocked = !!error && !aiming;
  const full = error?.startsWith("RAM FULL");
  const spec = card && cardSpec(card);
  const target = aiming ? ui.targets[ui.cursor] : undefined;
  const ready = transmission ? transmission.ok : !frame && ui.canRelease;
  const preview = !blocked && card ? ui.peek({ type: "PLAY", id: card.id, targets: ui.destination }) : undefined;
  const after = preview?.ok ? preview.after : undefined;
  const projected = after ? payload(after) : undefined;
  const plays = !frame && hasPlay(s);
  let titleText = "", detail = "";
  if (frame) {
    const { event, circuit } = frame;
    titleText = event.source;
    detail = runningAction(frame);
    if (frame.extreme && circuit) {
      titleText = "CHAIN " + pad(circuit) + " / 36";
      detail = event.source + "   " + event.message;
    }
  } else if (route) {
    titleText = route.label;
    detail = ui.notice || error || (transmission?.ok && transmission.outcome?.status === "HALTED"
      ? "Last pulse. This route cannot save both copies." : route.note + " Ends the cycle.");
  } else if (ui.notice || (error && (plays || ui.page.armed >= 0 || full))) {
    titleText = blocked && card ? title(card) + " BLOCKED" : "SYSTEM";
    detail = ui.notice || error!;
  } else if (aiming) {
    titleText = ui.twin ? ui.destination.length + " / 2" : card?.kind === "FLUSH" ? "DISCARD" : "TARGET";
    detail = ui.twin ? "Mark both hosts. Confirm to open the two links." :
      targetIdName(s, target!) + "  /  " + (spec?.detail ?? "");
  } else if (primary === "release") {
    titleText = send ? "SEND READY" : "OVERLOAD READY";
    detail = send ? "Choose a route. Each send closes this cycle." : "Target reached. Confirm to fire before the next attack.";
  } else if (primary === "end") {
    titleText = "END CYCLE";
    detail = b.cycle === b.limit ? "Review final bonuses and close the connection." : "No legal moves. Refresh CPU and draw a new hand.";
  } else if (spec && card) {
    titleText = title(card);
    detail = spec.detail;
    if (preview?.ok && (card.kind === "INJECT" || card.kind === "AMPLIFY")) {
      detail = playFeedback(s, card, preview);
      if (b.protocol === "SIEVE" && b.cycle === 1 && card.kind === (b.base ? "AMPLIFY" : "INJECT")) {
        titleText = "[" + (ui.key + 1) + "] " + title(card);
        detail = "Play " + card.kind + ". " + detail;
      }
    }
    if (preview?.ok && (card.kind === "CACHE" || card.kind === "RELOAD")) detail = "Draw " + preview.draws + " now. " + detail;
    if (card.kind === "LOOP") {
      const resonant = s.slots.filter(p => p && processes[p.kind].loop > 1 && !b.locked[p.id]).length;
      detail = resonant === 6 ? "6 / 6 resonant. Six passes, 36 activations." :
        resonant + " / 6 resonant. One pass. LOOP is spent for this battle.";
    }
  }
  return { card, spec, error, full, blocked, aiming, target, ready, plays, titleText, detail, after, projected,
    send, route, delivery, primary, receipt: receipt(ui, s) };
}

export type Choice = ReturnType<typeof selection>;

function counter(b: Battle, ui: Controller) {
  const f = ui.busy && ui.frame;
  const animate = f && !ui.settings.reduced && ["mult", "base", "scale", "cpu"].includes(f.event.kind);
  const u = animate ? f.u : 1;
  const pulse = animate ? Math.sin(Math.PI * Math.min(1, u * 1.18)) : 0;
  const pop = 1 + .11 * pulse;
  const { base, mult } = b;
  const value = base * mult;
  return { base, mult, value, pop, basePop: animate && f.event.kind === "base" ? pop : 1,
    multPop: animate && f.event.kind !== "base" && f.event.kind !== "cpu" ? pop : 1 };
}

function output(ui: Controller, b: Battle, info: Choice) {
  const f = ui.busy && ui.frame;
  if (f) return ["mult", "base", "cpu", "scale"].includes(f.event.kind) ? f.event.message : f.event.source;
  if (info.route) return info.delivery === undefined ? "BLOCKED" : "SEND " + short(info.delivery);
  const margin = payload(b) - b.threshold;
  const surplus = margin ? "SURPLUS +" + short(margin) : "READY";
  if (info.ready && margin >= 0 && !info.send && !info.plays) return surplus;
  if (info.projected !== undefined && info.projected !== payload(b)) return "NEXT " + short(info.projected);
  if (info.ready) {
    if (info.send) return "SEND READY";
    const preview = ui.peek({ type: "OVERLOAD" });
    if (preview.ok && preview.after && payload(preview.after) > payload(b)) return "CLOSE " + short(payload(preview.after));
    return surplus;
  }
  return "";
}

function mobile(p: Painter, ui: Controller, s: RunState, info: Choice) {
  const b = s.battle!;
  const { mint, normal, dim, white } = p.colors;
  const { base, mult, value, basePop, multPop, pop } = counter(b, ui);
  const ratio = Number(value) / Number(b.threshold);
  const [, , hint] = warning(s);
  header(p, s, b.protocol);
  p.badge("C" + b.cycle + "/" + b.limit, 49, 88, 63, 26, 13);
  p.text(hint, 90, 88, 13.5, mint, "left", true, 284);
  p.rule(16, 113, 358);
  for (const x of [109, 112]) p.line([[x, 125], [x, 406]], dim, 1);
  p.center("BASE", 59, 141, 13, normal);
  p.center(short(base, 5), 59, 171, 29 * basePop, mint, true, 88);
  p.center("x MULT", 59, 209, 13, normal);
  p.center(short(mult, 5), 59, 238, 29 * multPop, mint, true, 89);
  p.rule(16, 264, 82);
  p.center(info.send ? "PER HOST" : "PAYLOAD", 59, 282, 13, normal);
  p.center(short(value, 6), 59, 307, 25 * pop, white, true, 87);
  p.center("/ " + short(b.threshold, 7), 59, 332, 15, normal, true, 88);
  p.center(meter(ratio, 8), 59, 353, 14, mint);
  const result = output(ui, b, info);
  if (result) p.center(result, 59, 373, 12, mint, true, 89);
  p.badge("CPU " + b.cpu + "/" + b.capacity, 58, 398, 87, 24, 14, b.cpu ? mint : dim);
  if (b.debt && b.cycle < b.limit) p.center("NEXT CPU -" + b.debt, 58, 420, 11.5);
}

export function readout(p: Painter, ui: Controller, s: RunState, info: Choice) {
  if (p.portrait) return mobile(p, ui, s, info);
  const b = s.battle!;
  const { mint, white, normal, dim } = p.colors;
  const f = ui.busy && ui.frame;
  const [action, detail] = warning(s);
  const cycling = "CYCLE  " + pad(b.cycle) + " / " + pad(b.limit);
  header(p, s, info.send ? "MIGRATION" : "", info.send ? "SOURCE    /    RESIDENT   " + s.slots.filter(Boolean).length + " / 6" : "");
  p.text(b.protocol, 52, 228, 30, mint, "left", true, b.reward ? 209 : 298);
  if (b.reward) p.text("+" + b.reward + " CR", 353, 228, 20, normal, "right", true);
  p.box(46, 262, 311, 145, dim);
  const alert = info.full || ui.notice && info.error;
  const headline = alert ? info.full ? "RAM FULL" : "BLOCKED" : info.primary === "release" ? info.titleText :
    b.intent.action === "FILTER" || b.intent.action === "LIMIT" ? "PROTOCOL RULE" : "END OF CYCLE " + pad(b.cycle);
  p.badge(headline, 201.5, 280, 313, 37, p.compact ? 23 : 19);
  p.text(alert ? info.titleText : action, 61, 330, 23, mint, "left", true, 279);
  const line = info.full ? "Need " + info.spec!.ram + " free RAM.\nNo CPU spent." : alert ? info.error! : detail;
  p.paragraph(line, 61, 367, 284, p.compact ? 21 : 18, 24, normal);
  p.rule(46, 434, 311);
  const { base, mult, value, pop, basePop, multPop } = counter(b, ui);
  const number = (label: string, n: bigint, x: number, scale: number) => {
    p.center(label, x, 466, p.compact ? 24 : 19, normal);
    p.corners(x, 519, 128, 69, scale > 1 ? white : dim, 12);
    p.center(short(n, 6), x, 521, 46 * scale, scale > 1 ? white : mint, true, 121);
  };
  number("BASE", base, 118, basePop);
  number("MULT", mult, 285, multPop);
  p.center("x", 201, 519, 29, normal);
  const reading = info.send ? p.compact ? "PER HOST" : "PAYLOAD / HOST" : "PAYLOAD";
  p.text(reading, 52, 591, p.compact ? 22 : 18, normal, "left", true);
  const label = output(ui, b, info);
  if (label) p.text(label, 353, 591, p.compact ? 22 : 18, mint, "right", true, p.compact ? 184 : info.send ? 136 : 198);
  p.text(short(value, 7), 50, 639, 45 * pop, mint, "left", true, 181);
  p.text("/ " + short(b.threshold), 353, 639, 27, normal, "right", true, 115);
  bar(p, 54, 684, 301, Number(value) / Number(b.threshold), 22);
  p.rule(46, 714, 311);
  row(p, "CYCLE", cycling.slice(7), 748);
  row(p, b.debt && b.cycle < b.limit ? "CPU / NEXT -" + b.debt : "CPU",
    meter(b.cpu / Math.max(1, b.capacity), Math.min(b.capacity, 7)) + " " + b.cpu + "/" + b.capacity, 785);
  if (info.send) {
    const alive = b.hosts.filter(h => h.online).length;
    const stored = b.hosts.filter(h => h.payload >= b.threshold).length;
    row(p, b.source ? "COPIES STORED" : "COPIES LIVE", (b.source ? stored : alive) + " / 2", 824);
  } else row(p, "DRAW / DISCARD", pad(b.draw.length) + " / " + pad(b.discard.length), 824);
  p.rule(46, 855, 311);
  if (!f) {
    p.key("inspect", "[I] Inspect", 120, 891, 161, false, p.compact ? 24 : 18);
    p.key("log", "[L] Log", 281, 891, 149, false, p.compact ? 24 : 18);
  } else {
    p.text("CHAIN", 53, 890, 18, dim);
    bar(p, 141, 890, 225, clamp(f.progress), 18);
  }
}

export function describeBattle(s: RunState, expanded = false) {
  const b = s.battle!;
  const [name, detail] = warning(s);
  if (expanded) return [
    b.protocol + "  /  Cycle " + b.cycle + " of " + b.limit,
    name + " · " + detail,
    b.base + " BASE x " + b.mult + " MULT",
    payload(b) + " / " + b.threshold + " PAYLOAD" + (b.hosts.length ? " per host" : ""),
    ...b.hosts.map(h => "Host " + h.id + " · " + h.payload + " stored"),
    b.cpu + " CPU" + (b.debt ? " (-" + b.debt + " next cycle)" : "") + "  /  " + b.ram.length + " of 3 RAM",
  ].join("\n");
  const cards = handOf(s).map((c, i) => c ? (i + 1) + " " + title(c) : "").filter(Boolean);
  return [b.protocol, "Cycle " + b.cycle + " of " + b.limit, name, detail,
    b.base + " base times " + b.mult + " multiplier. Payload " + payload(b) + " of " + b.threshold +
    (b.hosts.length ? " per host" : ""), ...b.hosts.map(h => "Host " + h.id + " stored " + h.payload),
    b.cpu + " CPU" + (b.debt ? ", next cycle minus " + b.debt : ""), (3 - b.ram.length) + " free RAM", cards.join(", ")].join(". ").replace(/\.\./g, ".");
}
