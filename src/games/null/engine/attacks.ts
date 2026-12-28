import { active, expire, tempName, trigger, update } from "./battle";
import type { Transaction } from "./transaction";
import type { Battle, RunState } from "./types";

export function rotatedQueue(s: RunState) {
  const b = s.battle!;
  const port = s.slots.findIndex(p => p?.id === b.intent.targets[0]);
  const order = b.order.slice();
  if (port < 0) return order;
  const group = order.filter(i => Math.floor(i / 3) === Math.floor(port / 3) && i !== port);
  group.push(port);
  return order.map(i => Math.floor(i / 3) === Math.floor(port / 3) ? group.shift()! : i);
}

function protectedPort(tx: Transaction, id: string) {
  const b = tx.battle;
  const target = tx.state.slots.find(p => p?.id === id);
  if (!target) return false;
  const shield = b.shields[id];
  const cloak = active(tx.state, "cloak.sys");
  const packet = b.ram.find(t => t.packed === "cloak.sys");
  const single = b.intent.action !== "ISOLATE";
  if (shield) delete b.shields[id];
  else if (single && packet) {
    trigger(tx, packet, "Hide targeted port");
    expire(tx, packet);
  } else if (single && cloak && !b.once.includes(cloak.id)) {
    b.once.push(cloak.id);
    trigger(tx, cloak, "Hide targeted port");
  } else return false;
  tx.emit("block", shield || "CLOAK", "Blocked the attack on " + target.kind + ".", { id, targets: [id], port: tx.state.slots.indexOf(target) });
  if (shield === "COUNTER") update(tx, "base", 18, shield);
  if (shield === "LATCH") update(tx, "mult", 1, shield);
  return true;
}

function tick(status: Battle["locked"]) {
  for (const id of Object.keys(status)) if (--status[id] <= 0) delete status[id];
}

export function attack(tx: Transaction, sent: boolean) {
  const b = tx.battle;
  const { action, duration, targets } = b.intent;
  tick(b.locked);
  tick(b.corrupt);
  if (["LOCK", "ISOLATE", "CORRUPT", "ROTATE"].includes(action)) {
    for (const id of targets) {
      const port = tx.state.slots.findIndex(p => p?.id === id);
      if (port < 0) {
        tx.emit("skip", b.protocol, "No target.");
        continue;
      }
      if (protectedPort(tx, id)) continue;
      if (action === "CORRUPT") b.corrupt[id] = duration;
      else if (action === "ROTATE") b.order = rotatedQueue(tx.state);
      else b.locked[id] = duration;
      const label = action === "ROTATE" ? " moved to queue tail." : (action === "CORRUPT" ? " corrupted" : " offline") + " [" + duration + "].";
      tx.emit("attack", b.protocol, tx.state.slots[port]!.kind + label, { id, port, targets });
    }
  } else if (action === "DRAIN") {
    const count = Math.min(2, b.cpu);
    b.cpu -= count;
    b.threshold += BigInt(12 * count);
    tx.emit("attack", b.protocol, "Drained " + count + " CPU. Threshold +" + (count * 12) + ".", { count });
  } else if (action === "RECLAIM") {
    if (!targets.length) tx.emit("skip", b.protocol, "No marked processes.");
    for (const id of targets) {
      const t = b.ram.find(p => p.id === id);
      if (t) {
        tx.emit("attack", b.protocol, "Reclaimed " + tempName(t) + ".", { id, slot: t.slot, targets: [id] });
        expire(tx, t);
      } else tx.emit("skip", b.protocol, "No target. RAM already released.");
    }
  } else if (action === "QUARANTINE" && !sent) {
    for (const target of targets) {
      const host = b.hosts.find(h => h.id === target);
      if (!host?.payload) continue;
      const ghost = active(tx.state, "ghost.sys");
      const packet = b.ram.find(t => t.packed === "ghost.sys");
      if (packet || (ghost && !b.once.includes(ghost.id))) {
        if (tx.state.rules === 4) trigger(tx, packet ?? ghost!, "Protect copy " + target);
        if (packet) expire(tx, packet);
        else b.once.push(ghost!.id);
        tx.emit("block", "GHOST", "Saved copy " + target + ".", { targets: [target] });
      } else {
        host.payload = BigInt(0);
        tx.emit("attack", b.protocol, "Connection lost. Copy " + target + " erased.", { targets: [target] });
      }
    }
  }
}
