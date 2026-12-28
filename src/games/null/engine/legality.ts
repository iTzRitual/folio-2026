import { cardSpec, limits, type Card } from "../content/catalog";
import { active, availableDraws, handOf, isLink } from "./battle";
import { closeBonuses } from "./closing";
import { payload, Transaction } from "./transaction";
import type { HostId, RunState, SendCommand } from "./types";

export function legalTargets(s: RunState, card: Card): string[][] {
  const b = s.battle;
  if (!b) return [];
  const targets = (ids: string[]) => ids.map(id => [id]);
  const ports = s.slots.flatMap(p => p ? [p.id] : []);
  const aimed = b.intent.targets;
  const online = ports.filter(id => !b.locked[id]);
  const ram = b.ram.map(t => t.id);
  switch (cardSpec(card).target) {
    case "none": return [[]];
    case "resident":
      return targets(online.filter(id => !b.shields[id]).sort((a, c) => Number(aimed.includes(c)) - Number(aimed.includes(a))));
    case "clean": return targets([...ports.filter(id => b.locked[id] || b.corrupt[id]), ...ram]);
    case "temp": return targets(ram);
    case "other": return targets(b.hand.flatMap(id => id && id !== card.id ? [id] : []));
    case "spent": return targets(online.filter(id => b.used[id] > 0));
    case "redirect": return ["LOCK", "ROTATE"].includes(b.intent.action) ? targets(online.filter(id => !aimed.includes(id))) : [];
    case "host": {
      const hosts = b.hosts.filter(h => !h.payload && !b.ram.some(t => isLink(t) && t.target === h.id)).map(h => h.id);
      if (card.patch === "TWIN LINK") return hosts.length === 2 ? [hosts] : [];
      return targets(hosts);
    }
  }
}

export function playError(s: RunState, card: Card, targets?: string[]) {
  const b = s.battle;
  if (s.phase !== "battle" || !b || !b.hand.includes(card.id)) return "Function is not in hand.";
  const { kind } = card;
  const rule = cardSpec(card);
  if (b.protocol === "SIEVE" && b.played.includes(kind)) return "SIEVE / Already played this cycle.";
  if (kind === "LOOP" && b.once.includes("LOOP")) return "LOOP already ran this battle.";
  if (kind === "LOOP" && !s.slots.some(p => p && !b.locked[p.id])) return "No active circuits.";
  if (kind === "RECURSE" && !b.lastCopy) return "Play a forkable function first.";
  if (kind === "DIVIDE" && b.mult < BigInt(2)) return "Need at least 2 MULT.";
  if ((kind === "FLUSH" || kind === "CACHE" || kind === "RELOAD") && !availableDraws(b)) return "No cards available to draw.";
  const options = legalTargets(s, card);
  if (!options.length) {
    if (rule.target === "host") return b.hosts.length ? "No free host for this link." : "Needs a migration node.";
    if (rule.target === "other") return "Select another function in hand.";
    if (rule.target === "clean") return "No locked port or RAM to clear.";
    if (rule.target === "temp") return "RAM is empty.";
    if (rule.target === "spent") return "No used port to rearm.";
    if (rule.target === "redirect") return "No lock or queue move to redirect.";
    return "No unshielded active port.";
  }
  if (targets && !options.some(group => group.length === targets.length && group.every(id => targets.includes(id)))) return "Select all required targets.";
  const free = limits.ram - b.ram.length;
  if (rule.ram > free) return "RAM FULL / NEED " + rule.ram + " / FREE " + free;
  if (rule.cpu > b.cpu) return "LOW CPU / NEED " + rule.cpu + " / FREE " + b.cpu;
  if (b.played.length >= limits.plays) return "Play limit reached. End the cycle.";
  return null;
}

export const hasPlay = (s: RunState) => handOf(s).some(card => card && !playError(s, card));

export type Route = { command: SendCommand; cost: number; label: string; note: string; via?: HostId; extend?: boolean };

export function routes(s: RunState) {
  const b = s.battle;
  const choices: Route[] = [];
  if (!b?.hosts.length || !b.source) return choices;
  const relay = active(s, "relay.sys");
  const powered = relay || b.ram.some(t => t.packed === "relay.sys");
  const open = b.hosts.filter(h => !h.payload).map(h => h.id);
  const links = b.ram.filter(isLink);
  const linked = open.filter(id => links.some(t => t.target === id));
  const drop = links.length > 1 ? "Other one-pulse links will expire." : "Use the open link.";
  if (relay?.patch === "BROADCAST" && linked.length === 2) {
    choices.push({ command: { type: "SEND", mode: "LINK", hosts: linked }, cost: 0, label: "BROADCAST A + B", note: "Full power to both linked hosts." });
  }
  for (const id of open) {
    const link = links.find(t => t.target === id);
    if (link) {
      choices.push({ command: { type: "SEND", mode: "LINK", hosts: [id] }, cost: powered || link.kind === "beacon" ? 0 : 1, label: "LINK > " + id, note: drop });
    } else if (relay?.patch === "LONG RANGE" && links.length) {
      const via = b.hosts.find(h => h.id === links[0].target)?.id;
      if (!via) continue;
      const extend = links[0].ttl === 1 && (s.rules === 3 || s.rules === 4 && !links[0].used);
      const note = (s.rules ?? 1) < 3 ? "Two hops. Only the last host stores a copy." :
        extend || links[0].ttl > 1 ? "Store on " + id + " only. Keep the link to " + via + " for a free send." :
        "Two hops. Store on " + id + " only. Link to " + via + " expires.";
      choices.push({ command: { type: "SEND", mode: "RELAY", hosts: [id] }, cost: 0, via, extend, label: "VIA " + via + " > " + id, note });
    }
  }
  for (const id of open) {
    choices.push({ command: { type: "SEND", mode: "DIRECT", hosts: [id] }, cost: 3, label: "DIRECT > " + id, note: links.length ? "Bypass RAM. All links spend one pulse." : "No link or resident needed." });
  }
  return choices;
}

export function sendError(s: RunState, route: Route) {
  const b = s.battle;
  if (!b || s.phase !== "battle" || !b.hosts.length) return "No transfer available.";
  if (route.cost > b.cpu) return "Need " + route.cost + " CPU for this route.";
  if (payload(b) < b.threshold) {
    const tx = new Transaction(structuredClone({ ...s, history: [] }), false);
    tx.battle.cpu -= route.cost;
    closeBonuses(tx);
    const need = b.threshold - payload(tx.battle);
    if (need > 0) return "Need " + need + " more payload per host.";
  }
  return null;
}
