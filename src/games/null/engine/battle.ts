import { limits, type Card, type ProcessName, type Resident } from "../content/catalog";
import { encounterSpec, kernelLocks, type Protocol } from "../content/protocols";
import { isInheritedNetwork } from "../network/graph";
import { roll, shuffle } from "./random";
import { requireRule, Transaction } from "./transaction";
import type { Battle, Intent, RunState, Temporary } from "./types";

export function active(s: RunState, kind: ProcessName) {
  return s.slots.find(p => p?.kind === kind && !s.battle?.locked[p.id]) ?? undefined;
}

export const handOf = (s: RunState) => s.battle?.hand.map(id => s.deck.find(c => c.id === id)) ?? [];
export const isLink = (temp: Temporary) => temp.kind === "bridge" || temp.kind === "beacon";
export const tempName = (t: Temporary) => t.packed ? t.packed.replace(".sys", ".tmp") : t.kind + (isLink(t) ? "." + t.target : ".tmp");
export const availableDraws = (b: Battle) => b.draw.length + b.discard.length;

export function draw(s: RunState, count: number, preferred = -1) {
  const b = s.battle!;
  let total = 0;
  while (count-- > 0) {
    const key = b.hand[preferred] === null ? preferred : b.hand.indexOf(null);
    if (key < 0 || !availableDraws(b)) break;
    if (!b.draw.length) {
      b.draw = shuffle(b.discard, s.rng, "draw");
      b.discard = [];
    }
    b.hand[key] = b.draw.shift()!;
    b.marks[key] = "EMPTY";
    total++;
  }
  return total;
}

export function removeHand(b: Battle, key: number, mark: Battle["marks"][number]) {
  const id = b.hand[key];
  requireRule(id, "This function has already left the hand.");
  if (mark === "EXILED") b.exiled.push(id);
  else if (mark !== "BURNED") b.spent.push(id);
  b.hand[key] = null;
  b.marks[key] = mark;
}

export function expire(tx: Transaction, temp: Temporary) {
  const b = tx.battle;
  if (!b.ram.includes(temp)) return;
  b.ram = b.ram.filter(t => t.id !== temp.id);
  if (temp.kind === "latch" && temp.target && b.shields[temp.target] === "LATCH") delete b.shields[temp.target];
  tx.emit("expire", tempName(temp), "RAM " + (temp.slot + 1) + " released.", { id: temp.id, slot: temp.slot, temp: { ...temp } });
}

export function allocate(tx: Transaction, kind: Temporary["kind"], ttl: number, data: Partial<Temporary> = {}) {
  const b = tx.battle;
  const slot = [0, 1, 2].find(i => !b.ram.some(t => t.slot === i));
  requireRule(slot !== undefined, "RAM FULL");
  const created = ++tx.state.uid;
  const temp: Temporary = {
    id: "t" + created, kind, slot, created, ttl,
    unit: kind === "bridge" || kind === "beacon" ? "pulse" : "cycle", ...data,
  };
  b.ram.push(temp);
  if (b.ram.length === limits.ram) tx.filledRam = true;
  b.ram.sort((a, b) => a.slot - b.slot);
  tx.emit("temp", tempName(temp), "Loaded into RAM " + (slot + 1) + ".", { id: temp.id, slot, temp: { ...temp }, targets: temp.target ? [temp.target] : [] });
  return temp;
}

export function trigger(tx: Transaction, p: Resident | Temporary, message: string, count = 1) {
  const b = tx.battle;
  b.activations += count;
  tx.state.stats.activations += count;
  const temp = "ttl" in p;
  tx.emit("process", temp ? tempName(p) : p.kind, message, temp
    ? { id: p.id, slot: p.slot, count }
    : { id: p.id, port: tx.state.slots.indexOf(p), count });
}

export function update(tx: Transaction, kind: "cpu" | "base" | "mult" | "scale", value: number | bigint, source: string) {
  const b = tx.battle;
  const amount = BigInt(value);
  if (kind === "scale") b.mult *= amount;
  else if (kind === "cpu") {
    b.cpu += Number(value);
    b.capacity = Math.max(b.cpu, b.capacity);
  } else b[kind] += amount;
  const msg = (kind === "scale" ? "x" : value >= 0 ? "+" : "") + value + " " + (kind === "scale" ? "MULT" : kind.toUpperCase());
  tx.emit(kind, source, msg, kind === "scale" ? { factor: Number(value) } : {});
}

export function repeatInject(tx: Transaction, card: Card, source: string) {
  update(tx, "base", card.patch === "DENSE" ? 18 : card.patch === "LIGHT" ? 8 : 12, source);
}

export function intentFor(s: RunState): Intent {
  const b = s.battle!;
  const intent = (action: Intent["action"], targets: string[] = [], duration = 0): Intent => ({ action, targets, duration });
  if (s.rules === 4 && b.protocol === "QUARANTINE" && b.hosts.some(h => h.payload >= b.threshold)) {
    return intent("QUARANTINE", b.hosts.filter(h => h.payload >= b.threshold).map(h => h.id));
  }
  if (b.cycle === b.limit) return intent(b.hosts.length ? "PURGE" : "TERMINATE");
  const online = b.order.map(i => s.slots[i]).filter((p): p is Resident => !!p && !b.locked[p.id]);
  switch (b.protocol) {
    case "SIEVE": return intent("FILTER");
    case "SCANNER": {
      const target = active(s, b.cycle === 1 ? "echo.sys" : "amp.sys") ?? online[0];
      if (target) return intent("LOCK", [target.id], 1);
      break;
    }
    case "FIREWALL": {
      if (b.cycle !== 1 && b.cycle !== 4) break;
      const left = online.filter(p => s.slots.indexOf(p) < 3).length;
      const primary = left > online.length - left ? 0 : 1;
      const side = b.cycle === 1 ? primary : 1 - primary;
      const targets = online.filter(p => Math.floor(s.slots.indexOf(p) / 3) === side).map(p => p.id);
      if (targets.length) return { ...intent("ISOLATE", targets, 2), side: side as 0 | 1 };
      break;
    }
    case "GARBAGE COLLECTOR":
      return intent("RECLAIM", [...b.ram].sort((a, c) => c.created - a.created).slice(0, 2).map(t => t.id));
    case "CORRUPTOR": {
      const target = active(s, "cache.sys");
      if (target && !b.corrupt[target.id]) return intent("CORRUPT", [target.id], 2);
      break;
    }
    case "SCHEDULER": {
      const sides = [0, 1].filter(side => online.filter(p => Math.floor(s.slots.indexOf(p) / 3) === side).length > 1);
      if (!sides.length) break;
      const side = sides[roll(s.rng, "intent", sides.length)];
      return { ...intent("ROTATE", [online.find(p => Math.floor(s.slots.indexOf(p) / 3) === side)!.id]), side: side as 0 | 1 };
    }
    case "LEECH": return intent("DRAIN");
    case "ROOT": {
      if (b.deep5 && b.cycle % 3 === 1 && online.length) {
        return intent("LOCK", [online[roll(s.rng, "intent", online.length)].id], 1);
      }
      break;
    }
    case "KERNEL": {
      const locks = kernelLocks(!!b.deep5, s.mode === "signal" && (s.rules ?? 1) >= 3);
      for (const [cycle, kind, duration] of locks) {
        if (b.cycle !== cycle) continue;
        const target = active(s, kind);
        if (target) return intent("LOCK", [target.id], duration);
      }
      return intent("LIMIT");
    }
    case "QUARANTINE": return intent("QUARANTINE", b.hosts.filter(h => h.payload >= b.threshold).map(h => h.id));
    case "NETWORK SPLIT": return intent("SPLIT");
    case "WATCHDOG": return intent("PURGE");
  }
  return intent("IDLE");
}

export function startCycle(tx: Transaction) {
  const b = tx.battle;
  b.played = [];
  b.used = {};
  b.shields = {};
  b.armed = false;
  delete b.closingBoost;
  b.cpu = b.capacity = Math.max(0, limits.cpu + b.carry - b.debt);
  b.carry = b.debt = 0;
  tx.state.stats.cycles++;
  for (const t of b.ram) if (t.kind === "latch" && t.target) b.shields[t.target] = "LATCH";
  b.intent = intentFor(tx.state);
  tx.emit("cycle", b.protocol, "Cycle " + b.cycle + " of " + b.limit);
  const cell = active(tx.state, "cell.sys");
  if (cell && (cell.patch !== "TURBO" || b.cycle === 1)) {
    trigger(tx, cell, "CPU refresh");
    update(tx, "cpu", cell.patch === "TURBO" ? 3 : 1, cell.kind);
  }
  if (b.deferredBase) {
    update(tx, "base", b.deferredBase, "buffer");
    b.deferredBase = 0;
  }
  const count = draw(tx.state, b.hand.length);
  tx.emit("deal", "DECK", "Drew " + count + " functions.", { count });
  if (b.protocol === "KERNEL" && b.cycle === 1) {
    for (const index of [0, 4]) if (b.hand[index]) removeHand(b, index, "DISCARDED");
    b.hand = b.hand.slice(1, 4);
    b.marks = b.marks.slice(1, 4);
    tx.emit("limit", "KERNEL", "Outer functions discarded. Three slots remain.");
  }
}

export function openBattle(tx: Transaction, protocol: Protocol, fixed = false) {
  const s = tx.state;
  const deep5 = !fixed && isInheritedNetwork(s);
  const spec = encounterSpec(protocol, deep5);
  const ids = s.deck.map(c => c.id);
  const order = fixed ? ids : shuffle(ids, s.rng, "draw");
  if (protocol === "SIEVE" && !fixed) {
    const basics = ["INJECT", "AMPLIFY"].map(kind => order.find(id => s.deck.find(c => c.id === id)?.kind === kind));
    basics.forEach((id, i) => {
      if (!id) return;
      const j = order.indexOf(id);
      [order[i], order[j]] = [order[j], order[i]];
    });
  }
  s.phase = "battle";
  s.report = null;
  s.battle = {
    ...(deep5 ? { deep5: true as const } : {}),
    protocol, cycle: 1, limit: spec.cycles, reward: spec.reward, threshold: BigInt(spec.threshold),
    base: BigInt(0), mult: BigInt(1), cpu: 0, capacity: limits.cpu,
    draw: order, hand: Array(limits.hand).fill(null), marks: Array(limits.hand).fill("EMPTY"),
    discard: [], spent: [], exiled: [], played: [], burns: 0,
    ram: [], order: [0, 1, 2, 3, 4, 5], locked: {}, corrupt: {}, shields: {}, used: {}, once: [],
    deferredBase: 0, carry: 0, debt: 0, armed: false,
    hosts: spec.migration ? [{ id: "A", payload: BigInt(0), online: false }, { id: "B", payload: BigInt(0), online: false }] : [],
    source: true, pulses: 0, direct: 0, activations: 0, passes: 0,
    intent: { action: "IDLE", targets: [], duration: 0 }, bestGain: BigInt(0), bestSource: "None",
  };
  if (deep5 && protocol === "GARBAGE COLLECTOR") {
    allocate(tx, "buffer", 2);
    allocate(tx, "mirror", 2);
  }
  startCycle(tx);
}
