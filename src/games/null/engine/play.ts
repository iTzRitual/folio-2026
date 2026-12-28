import { cardSpec, title, unpack, type Card } from "../content/catalog";
import { allocate, draw, expire, removeHand, update } from "./battle";
import { playError } from "./legality";
import { basicEffect, queueReactions, repeatLast, runCircuit } from "./reactions";
import { requireRule, Transaction } from "./transaction";

function applyCard(tx: Transaction, card: Card, key: number, targets: string[]) {
  const b = tx.battle;
  const { kind, patch } = card;
  const id = targets[0];
  const packed = unpack(kind);
  if (packed) {
    allocate(tx, "pack", 1, { packed });
    if (packed === "cell.sys") update(tx, "cpu", 1, kind);
    return;
  }
  if (cardSpec(card).forkable) {
    b.lastCopy = { ...card };
    basicEffect(tx, card, key, kind);
    return;
  }
  switch (kind) {
    case "GUARD":
    case "LATCH":
      b.shields[id] = kind === "LATCH" ? "LATCH" : patch === "COUNTER" ? "COUNTER" : "GUARD";
      if (kind === "LATCH") allocate(tx, "latch", 2, { target: id });
      tx.emit("shield", kind, "Port protected.", { targets, port: tx.state.slots.findIndex(p => p?.id === id) });
      break;
    case "FORK": allocate(tx, "fork", patch === "DAEMON" ? 3 : 1, { power: patch === "FAN OUT" ? 2 : 1 }); break;
    case "FLUSH":
    case "EJECT": {
      const dropped = b.hand.indexOf(id);
      removeHand(b, dropped, kind === "EJECT" ? "EXILED" : "DISCARDED");
      tx.emit("discard", kind, kind === "EJECT" ? "Exiled for this battle." : "Discarded one function.", { key: dropped, id });
      if (kind === "EJECT") update(tx, "cpu", 1, kind);
      else {
        const count = draw(tx.state, 1, dropped);
        tx.emit("draw", kind, "Replacement drawn.", { key: dropped, count });
      }
      break;
    }
    case "BUFFER": allocate(tx, "buffer", 2); break;
    case "MIRROR": allocate(tx, "mirror", 2); break;
    case "SPLICE":
    case "CLEAN": {
      const t = b.ram.find(t => t.id === id);
      if (t) {
        expire(tx, t);
        if (kind === "SPLICE") {
          update(tx, "base", 12 * t.ttl, kind);
          update(tx, "mult", 1, kind);
        }
      } else {
        delete b.locked[id];
        delete b.corrupt[id];
        tx.emit("process", kind, "Port restored.", { id, targets, port: tx.state.slots.findIndex(p => p?.id === id) });
      }
      break;
    }
    case "BRIDGE":
    case "BEACON":
      for (const target of targets) allocate(tx, kind === "BRIDGE" ? "bridge" : "beacon", patch === "PERSIST" ? 2 : 1, { target });
      break;
    case "ZERO DAY": update(tx, "scale", 2, kind); break;
    case "LOOP": runCircuit(tx); break;
    case "OVERCLOCK":
      allocate(tx, "heat", 1);
      b.debt++;
      update(tx, "cpu", 2, kind);
      break;
    case "RECURSE": repeatLast(tx, key); break;
    case "STACK": allocate(tx, "stack", 2); break;
    case "CAPACITOR": allocate(tx, "capacitor", 1); break;
    case "PRISM": allocate(tx, "prism", 2); break;
    case "REDIRECT":
      b.intent.targets = [id];
      b.intent.side = tx.state.slots.findIndex(p => p?.id === id) < 3 ? 0 : 1;
      tx.emit("shield", kind, "Attack redirected.", { id, targets });
      break;
    case "REBOOT":
      delete b.used[id];
      tx.emit("process", kind, "Port rearmed.", { id, targets, port: tx.state.slots.findIndex(p => p?.id === id) });
      break;
    case "SWARM": allocate(tx, "swarm", 2); break;
    case "RELOAD": {
      b.hand.forEach((value, i) => { if (value) removeHand(b, i, "DISCARDED"); });
      tx.emit("discard", kind, "Hand discarded.");
      const count = draw(tx.state, 3, key);
      tx.emit("draw", kind, "Drew " + count + " functions.", { count, key });
      break;
    }
    case "CHECKSUM":
      if (b.base && !(b.base % BigInt(24))) update(tx, "scale", 2, kind);
      else update(tx, "base", 12, kind);
      break;
    case "FUSE": update(tx, "cpu", Math.min(3, b.burns), kind); break;
    case "DIVIDE": {
      const lost = b.mult / BigInt(2);
      update(tx, "mult", -lost, kind);
      update(tx, "base", lost * BigInt(24), kind);
      break;
    }
  }
}

export function play(tx: Transaction, id: string, targets: string[] = []) {
  const b = tx.battle;
  const card = tx.state.deck.find(c => c.id === id);
  requireRule(card, "Function missing.");
  const error = playError(tx.state, card, targets);
  if (error) requireRule(false, error);
  const key = b.hand.indexOf(id);
  const spec = cardSpec(card);
  const previous = b.ram.slice();
  b.cpu -= spec.cpu;
  b.played.push(card.kind);
  tx.state.stats.cards++;
  removeHand(b, key, spec.burn ? "BURNED" : card.patch === "PULSE" || card.patch === "PASSIVE" ? "EXILED" : "PLAYED");
  tx.emit("play", title(card), "Execute for " + spec.cpu + " CPU.", { id, card: { ...card }, key, targets });
  if (spec.burn) {
    b.burns++;
    tx.state.deck = tx.state.deck.filter(c => c.id !== id);
    tx.state.burned.push(card.kind);
    tx.emit("burn", title(card), "Removed from this run.", { id, card: { ...card }, key });
  }
  tx.enqueue(() => applyCard(tx, card, key, targets));
  queueReactions(tx, card, key, previous);
  tx.resolve();
}
