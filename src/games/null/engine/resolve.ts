import { protocols } from "../content/protocols";
import { attack } from "./attacks";
import { active, expire, isLink, removeHand, startCycle, trigger } from "./battle";
import { closeBonuses } from "./closing";
import { routes } from "./legality";
import { payload, requireRule, Transaction } from "./transaction";
import type { Battle, SendCommand } from "./types";

export const hasCopies = (b: Battle) => b.hosts.length === 2 && b.hosts.every(h => h.payload >= b.threshold);

function finish(tx: Transaction, success: boolean) {
  const s = tx.state;
  const b = tx.battle;
  const node = s.network.nodes.find(n => n.kind === s.network.current);
  const migrated = b.hosts.length > 0;
  const inherit = migrated && s.mode === "deep" && s.network.number === 4;
  const final = !success || (!node?.next.length && !inherit);
  const secret = success && final && (b.protocol === "ROOT" || b.passes === 6 || (s.mode === "deep" && s.stats.inherited && migrated && b.pulses === 1) || false);
  const online = b.hosts.filter(h => h.online).length;
  const reward = success ? b.reward : 0;
  const reason = migrated
    ? "Source erased. " + online + " / 2 copies online."
    : success ? b.protocol + " defeated." : "Cycle limit reached. Short by " + (b.threshold - payload(b)) + ".";
  if (success) s.stats.wins++;
  s.phase = "report";
  s.report = {
    status: !success ? "HALTED" : secret ? "ROOT ACCESS" : migrated ? "MIGRATED" : "INFECTED",
    reason, reward, final, secret,
  };
  tx.emit(success ? "win" : "lose", b.protocol, reason);
  if (reward) {
    s.credits += reward;
    tx.emit("reward", b.protocol, "+" + reward + " CR", { count: reward });
  }
}

function purge(tx: Transaction) {
  const b = tx.battle;
  b.source = false;
  b.ram = [];
  tx.emit("erase", b.protocol, "Source erased. Checking remote copies.");
  for (const host of b.hosts) {
    host.online = host.payload >= b.threshold;
    if (host.online) tx.state.stats.copies++;
    tx.emit("boot", host.id, host.online ? "Copy online." : "No bootable copy.", { targets: [host.id] });
  }
  finish(tx, b.hosts.every(h => h.online));
}

function nextCycle(tx: Transaction, sent: boolean) {
  const b = tx.battle;
  const banking = () => ({
    bank: active(tx.state, "buffer.sys"),
    steady: active(tx.state, "cell.sys")?.patch === "STEADY",
  });
  const closing = tx.state.rules ? banking() : undefined;
  attack(tx, sent);
  if (b.cycle === b.limit) {
    purge(tx);
    return;
  }
  const { bank, steady } = closing ?? banking();
  if (bank && b.cpu > 0) {
    trigger(tx, bank, "Save 6 BASE for next cycle");
    b.deferredBase += 6;
  }
  if (steady && b.cpu > 0) b.carry = 1;
  for (const t of b.ram.slice()) {
    if (t.packed === "buffer.sys") {
      trigger(tx, t, "Save 6 BASE for next cycle");
      b.deferredBase += 6;
    }
    if (t.kind === "capacitor" && b.cpu > b.carry) {
      const amount = Math.min(2, b.cpu - b.carry);
      b.carry += amount;
      trigger(tx, t, "Stored " + amount + " CPU");
    }
    if (t.unit === "cycle" && --t.ttl <= 0) expire(tx, t);
  }
  b.hand.forEach((id, i) => { if (id) removeHand(b, i, "DISCARDED"); });
  b.discard.push(...b.spent);
  b.spent = [];
  b.cycle++;
  startCycle(tx);
}

export function endCycle(tx: Transaction, overload: boolean) {
  const b = tx.battle;
  requireRule(!overload || !b.hosts.length, "Use SEND to move a copy.");
  closeBonuses(tx);
  if (b.hosts.length) return nextCycle(tx, false);
  if (!overload && b.cycle < b.limit) return nextCycle(tx, false);
  const win = payload(b) >= b.threshold;
  requireRule(win || !overload, "Need " + (b.threshold - payload(b)) + " more payload.");
  if (win) tx.emit("charge", "OVERLOAD", "Release full payload.");
  finish(tx, win);
}

export function transfer(tx: Transaction, command: SendCommand) {
  const b = tx.battle;
  const route = routes(tx.state).find(r => r.command.mode === command.mode &&
    command.hosts.length === r.command.hosts.length && r.command.hosts.every(h => command.hosts.includes(h)));
  requireRule(route, "Select a valid route to a distinct empty host.");
  requireRule(route.cost <= b.cpu, "Need " + route.cost + " CPU to send.");
  b.cpu -= route.cost;
  closeBonuses(tx);
  const snapshot = payload(b);
  requireRule(snapshot >= b.threshold, "Need " + (b.threshold - snapshot) + " more payload per host.");
  const relay = active(tx.state, "relay.sys");
  const packed = b.ram.find(t => t.packed === "relay.sys");
  if (command.mode !== "DIRECT") {
    if (relay) trigger(tx, relay, route.label);
    else if (packed) trigger(tx, packed, route.label);
  } else b.direct++;
  const targets = route.command.hosts;
  b.pulses++;
  tx.emit("charge", route.label, route.via ? route.note : "Sending full copies.", { targets, via: route.via });
  for (const h of b.hosts) if (targets.includes(h.id)) h.payload = snapshot;
  tx.emit("store", route.label, "Delivery confirmed. Stored on " + targets.join(" and ") + ".", { targets });
  const kept = new Set<string>();
  for (const t of b.ram.slice()) {
    if (!isLink(t) || !t.target) continue;
    if (route.extend && t.target === route.via) {
      trigger(tx, t, "LONG RANGE kept the link to " + route.via + " open.");
    } else if (--t.ttl <= 0) {
      expire(tx, t);
      continue;
    } else if (targets.some(id => t.target === id)) t.target = b.hosts.find(h => !h.payload)?.id ?? t.target;
    if (tx.state.rules === 4) {
      t.used = 1;
      if (kept.has(t.target)) expire(tx, t);
      else kept.add(t.target);
    }
  }
  if (packed && !relay && command.mode !== "DIRECT") expire(tx, packed);
  if (hasCopies(b)) return purge(tx);
  if (b.protocol === "NETWORK SPLIT" && b.cycle < b.limit) {
    b.base = BigInt(0);
    b.mult = BigInt(1);
    tx.emit("attack", b.protocol, protocols[b.protocol].rule);
  }
  nextCycle(tx, true);
}
