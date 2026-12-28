import type { Card } from "../content/catalog";
import type { Frame } from "../effects/timeline";
import type { preview } from "../engine/run";
import type { GameEvent, RunState } from "../engine/types";
import type { Controller } from "../input/controller";
import { targetIdName } from "../input/choices";

type Preview = Extract<ReturnType<typeof preview>, { ok: true }>;

export function playFeedback(s: RunState, card: Card, forecast: Preview) {
  const b = s.battle!;
  const inject = card.kind === "INJECT";
  const kind = inject ? "echo.sys" : "amp.sys";
  const port = s.slots.find(p => p?.kind === kind);
  const [direct, ...extras] = forecast.bonuses;
  if (!direct) return "";
  const parts: string[] = [direct.change];
  if (!forecast.sources.includes(kind)) {
    if (!port) parts.push(kind + " absent");
    else if (b.locked[port.id]) parts.push(kind + " OFFLINE " + b.locked[port.id]);
    else if (b.used[port.id]) parts.push(kind + " spent");
  }
  for (const { source, change } of extras) {
    const patch = source === kind && port?.patch ? " " + port.patch : "";
    const free = inject && source === kind ? " FREE" : "";
    const unit = change.replace(" BASE", "").replace(" MULT", "");
    parts.push(source + patch + " " + unit + free);
  }
  if (card.patch === "PULSE") parts.push("Exiled after play");
  return parts.length <= 4 ? parts.join(" / ") : parts.slice(0, 3).join(" / ") + " / +" + (parts.length - 3) + " more";
}

function recipient(s: RunState, event: GameEvent) {
  if (event.port !== undefined) return s.slots[event.port]?.kind;
  const id = event.targets?.[0];
  return id && targetIdName(s, id);
}

export function runningAction(f: Frame) {
  const { event, state, before } = f;
  if (f.arrived) return event.message;
  const target = recipient(state, event);
  switch (event.kind) {
    case "boot": return "Booting copy " + event.source + "...";
    case "erase": return "Erasing the source...";
    case "limit": return "Trimming the outer hand slots...";
    case "expire": return "Releasing memory...";
    case "discard": return "Discarding...";
    case "attack":
    case "block":
      switch (before?.intent.action) {
        case "RECLAIM": return "Erasing marked memory...";
        case "ROTATE": return "Moving " + target + " to queue tail...";
        case "CORRUPT": return "Rewriting " + target + "...";
        case "ISOLATE": return "Isolating " + target + "...";
        case "DRAIN": return event.count ? "Draining idle CPU..." : "No idle CPU to drain.";
        case "QUARANTINE": return "Checking " + target + "...";
        default: return "Scanning " + target + "...";
      }
  }
  return event.message;
}

export type Receipt = { text: string; event: GameEvent; protectedPorts?: number[] };

function branchReceipt(log: GameEvent[], action: number, s: RunState, f: Frame | false | undefined) {
  const names: string[] = [];
  const protectedPorts: number[] = [];
  let event: GameEvent | undefined;
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i];
    if (e.action !== action) break;
    if (f && (e.seq > f.event.seq || e.seq === f.event.seq && !f.arrived)) continue;
    if (e.port === undefined || e.kind !== "attack" && e.kind !== "block") continue;
    event = e;
    const name = s.slots[e.port]?.kind.split(".")[0].toUpperCase() ?? "P" + (e.port + 1);
    if (e.kind === "block") protectedPorts.push(e.port);
    names.unshift(name + (e.kind === "block" ? " SAVED" : " OFFLINE"));
  }
  if (event) return { event, text: names.join(" / "), protectedPorts };
}

export function receipt(ui: Controller, s: RunState): Receipt | undefined {
  const f = ui.busy && ui.frame;
  if (!f && (ui.screen !== "battle" || ui.page.manual || ui.notice)) return;
  const log = f ? f.group : ui.events.length ? ui.events : ui.reactions;
  const action = f ? f.event.action : log.at(-1)?.action;
  if (action === undefined) return;
  if (s.battle!.protocol === "FIREWALL") {
    const branch = branchReceipt(log, action, s, f);
    if (branch) return branch;
  }
  if (f && !["deal", "cycle"].includes(f.event.kind)) return;
  let latest: Receipt | undefined;
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i];
    if (e.action !== action) break;
    if (f && e.seq >= f.event.seq) continue;
    if (e.kind === "block") return { event: e, text: e.source + " saved " + recipient(s, e) };
    if (e.kind === "attack") {
      const text = e.source === "LEECH" ? "LEECH / +" + (e.after.threshold - e.before.threshold) + " target" : e.message;
      return { event: e, text };
    }
    if (e.kind === "store") return { event: e, text: "STORED / " + e.targets?.join(" + ") };
    if (e.kind === "overflow") return { event: e, text: "LOOP / 36 activations" };
    if (!latest && ["base", "mult", "scale", "cpu"].includes(e.kind)) {
      const copied = log[i - 1]?.kind === "copy";
      latest = { event: e, text: e.source + " " + e.message + (copied ? " FREE" : "") };
    }
  }
  if (s.history.at(-1)?.type === "PLAY") return latest;
}
