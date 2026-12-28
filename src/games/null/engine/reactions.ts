import { cardSpec, limits, processes, type Card, type Resident } from "../content/catalog";
import { draw, expire, repeatInject, tempName, trigger, update } from "./battle";
import { Transaction } from "./transaction";
import type { Temporary } from "./types";

export function basicEffect(tx: Transaction, card: Card, key: number, source: string) {
  const b = tx.battle;
  switch (card.kind) {
    case "INJECT": return repeatInject(tx, card, source);
    case "BURST": return update(tx, "base", 30, source);
    case "AMPLIFY": return update(tx, "mult", card.patch === "GAIN" ? 2 : 1, source);
    case "PARITY": return b.mult % BigInt(2) ? update(tx, "mult", 2, source) : update(tx, "base", 18, source);
    case "CACHE": {
      const cache = tx.state.slots.find(p => p?.kind === "cache.sys");
      const penalty = cache && !b.locked[cache.id] && b.corrupt[cache.id] && !b.used[cache.id] && source === "CACHE" ? 1 : 0;
      const count = draw(tx.state, (card.patch === "HOT SWAP" ? 1 : card.patch === "PREFETCH" ? 3 : 2) - penalty, key);
      tx.emit("draw", source, "Drew " + count + " functions.", { count, key });
      return;
    }
  }
}

function extraDraw(tx: Transaction, source: string) {
  const count = draw(tx.state, 1);
  tx.emit("draw", source, count ? "Drew one extra function." : "No room for an extra function.", { count });
}

function copy(tx: Transaction, card: Card, key: number, source: string) {
  tx.emit("copy", source, "Repeat " + card.kind + " for free.", { card: { ...card }, key });
  basicEffect(tx, card, key, source);
}

function packedReaction(tx: Transaction, t: Temporary, card: Card, key: number, forked: boolean) {
  const source = tempName(t);
  const run = (effect: () => void) => {
    trigger(tx, t, "Run recovered process");
    effect();
    expire(tx, t);
  };
  switch (t.packed) {
    case "echo.sys": if (card.kind === "INJECT") run(() => copy(tx, card, key, source)); break;
    case "amp.sys": if (card.kind === "AMPLIFY") run(() => update(tx, "mult", 1, source)); break;
    case "cache.sys": if (card.kind === "CACHE") run(() => extraDraw(tx, source)); break;
    case "clock.sys": run(() => update(tx, "cpu", 1, source)); break;
    case "stack.sys": if (cardSpec(card).ram) run(() => update(tx, "base", 8, source)); break;
    case "prism.sys": if (tx.filledRam) run(() => update(tx, "scale", 2, source)); break;
    case "twin.sys": if (forked) run(() => update(tx, "mult", 1, source)); break;
    case "square.sys": if ((t.used = (t.used ?? 0) + 1) >= 2) run(() => update(tx, "scale", 2, source)); break;
    case "clone.sys": if (cardSpec(card).burn) run(() => update(tx, "mult", 1, source)); break;
  }
}

function tempReaction(tx: Transaction, t: Temporary, card: Card, key: number, forked: boolean) {
  const b = tx.battle;
  if (!b.ram.includes(t)) return;
  const source = tempName(t);
  if (t.kind === "pack") return packedReaction(tx, t, card, key, forked);
  if (t.kind === "stack") {
    trigger(tx, t, "Stack another function");
    update(tx, "base", 4, source);
  }
  if (t.kind === "buffer" && card.kind === "INJECT" && t.used !== b.cycle) {
    t.used = b.cycle;
    trigger(tx, t, "Buffered INJECT");
    update(tx, "base", 6, source);
  }
  if (t.kind === "mirror" && card.kind === "AMPLIFY") {
    trigger(tx, t, "Reflect AMPLIFY");
    update(tx, "mult", 1, source);
    expire(tx, t);
  }
  if (t.kind === "prism" && (card.kind === "INJECT" || card.kind === "BURST")) {
    trigger(tx, t, "Split charge");
    copy(tx, card, key, source);
    if (b.ram.length > 1) update(tx, "mult", 1, source);
    expire(tx, t);
  }
}

function residentReaction(tx: Transaction, p: Resident, card: Card, key: number, forked: boolean) {
  const b = tx.battle;
  const count = b.used[p.id] ?? 0;
  const { kind, id } = p;
  const effect = (message: string, run: () => void, limit: "cycle" | "battle" | "none" = "cycle") => {
    if (b.locked[id]) {
      tx.emit("skip", kind, "Skipped. Port offline.", { id, port: tx.state.slots.indexOf(p) });
      return;
    }
    if (limit === "battle") {
      if (b.once.includes(id)) return;
      b.once.push(id);
    }
    if (limit === "cycle") b.used[id] = count + 1;
    trigger(tx, p, message);
    run();
  };
  switch (kind) {
    case "echo.sys":
      if (card.kind === "INJECT" && count < (p.patch === "WIDE" ? 2 : 1)) effect("Repeat INJECT", () => {
        copy(tx, card, key, kind);
        if (p.patch === "DEEP") copy(tx, card, key, kind);
      });
      break;
    case "amp.sys":
      if (card.kind === "AMPLIFY" && (!count || p.patch === "FEEDBACK")) {
        const unlimited = tx.state.rules === 4 && p.patch === "FEEDBACK";
        effect("Amplify signal", () => update(tx, "mult", p.patch === "STEREO" ? 2 : 1, kind), unlimited ? "none" : "cycle");
      }
      break;
    case "cache.sys":
      if (card.kind === "CACHE" && !count) effect(b.corrupt[id] ? "Corrupted. Drew one fewer." : "Draw bonus", () => {
        if (!b.corrupt[id]) extraDraw(tx, kind);
      });
      break;
    case "clock.sys":
      if (b.played.length === (p.patch === "FAST" ? 1 : p.patch === "LATE" ? 3 : 2)) effect("Recover CPU", () => update(tx, "cpu", p.patch === "LATE" ? 2 : 1, kind), "none");
      break;
    case "stack.sys":
      if (!count && cardSpec(card).ram) effect("RAM allocated", () => update(tx, "base", 8, kind));
      break;
    case "prism.sys":
      if (tx.filledRam) effect("Memory saturated", () => update(tx, "scale", 2, kind), "battle");
      break;
    case "twin.sys":
      if (forked && !count) effect("Fork amplified", () => update(tx, "mult", 1, kind));
      break;
    case "square.sys":
      if (b.played.length === 3) effect("Third function", () => update(tx, "scale", 2, kind), "battle");
      break;
    case "clone.sys":
      if (cardSpec(card).burn) effect("Function burned", () => update(tx, "mult", 1, kind), "none");
      break;
  }
}

export function queueReactions(tx: Transaction, card: Card, key: number, existing: Temporary[]) {
  const fork = cardSpec(card).forkable
    ? existing.filter(t => t.kind === "fork").sort((a, b) => a.created - b.created)[0] : undefined;
  if (fork) tx.enqueue(() => {
    trigger(tx, fork, "Copy " + card.kind);
    for (let i = 0; i < (fork.power ?? 1); i++) copy(tx, card, key, tempName(fork));
    expire(tx, fork);
  });
  if (card.kind === "PRISM*") tx.enqueue(() => {
    const t = tx.battle.ram.find(t => !existing.includes(t) && t.packed === "prism.sys");
    if (t) packedReaction(tx, t, card, key, !!fork);
  });
  for (const t of existing) {
    if (t.kind !== "fork") tx.enqueue(() => tempReaction(tx, t, card, key, !!fork));
  }
  for (const port of tx.battle.order) {
    const p = tx.state.slots[port];
    if (p) tx.enqueue(() => residentReaction(tx, p, card, key, !!fork));
  }
}

export function runCircuit(tx: Transaction) {
  const b = tx.battle;
  b.once.push("LOOP");
  const active = b.order.map(i => tx.state.slots[i]).filter((p): p is Resident => !!p && !b.locked[p.id]);
  const resonant = active.length === limits.resident && active.every(p => processes[p.kind].loop > 1);
  const total = resonant ? limits.resident : 1;
  for (let pass = 1; pass <= total; pass++) {
    b.passes = pass;
    for (const p of active) {
      const factor = processes[p.kind].loop;
      trigger(tx, p, "Circuit " + pass + " / " + total);
      if (factor > 1) update(tx, "scale", factor, p.kind);
      else update(tx, "base", 6, p.kind);
    }
  }
  if (resonant) tx.emit("overflow", "LOOP", "Resonance complete. Word size exceeded.");
}

export function repeatLast(tx: Transaction, key: number) {
  if (!tx.battle.lastCopy) return;
  copy(tx, tx.battle.lastCopy, key, "RECURSE");
  copy(tx, tx.battle.lastCopy, key, "RECURSE");
}
