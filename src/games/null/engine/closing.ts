import { expire, tempName, trigger, update } from "./battle";
import type { Transaction } from "./transaction";

export function armBoost(tx: Transaction) {
  const b = tx.battle;
  const resident = !b.armed;
  b.armed = true;
  let factor: 1 | 2 | 3 = 1;
  const separate = tx.state.rules === 4;
  for (const t of b.ram.slice()) {
    if (t.packed !== "boost.sys") continue;
    trigger(tx, t, "Arm recovered boost");
    factor = 2;
    update(tx, "scale", factor, tempName(t));
    expire(tx, t);
  }
  for (const index of b.order) {
    const p = tx.state.slots[index];
    if (!p || b.locked[p.id]) continue;
    if (resident && p.kind === "boost.sys" && b.cycle === b.limit - Number(p.patch === "EARLY")) {
      factor = p.patch === "TRIPLE" ? 3 : 2;
      trigger(tx, p, "Arm closing boost");
      update(tx, "scale", factor, p.kind);
    }
    if (p.kind === "mirror.sys" && b.cycle === b.limit && factor > 1 && (separate ? !b.once.includes(p.id) : resident)) {
      if (separate) b.once.push(p.id);
      trigger(tx, p, "Repeat boost");
      update(tx, "scale", factor, p.kind);
    }
  }
  if (separate && factor !== 1) b.closingBoost = factor;
  const repeat = b.closingBoost ?? factor;
  const mirror = b.ram.find(t => t.packed === "mirror.sys");
  if (repeat > 1 && mirror) {
    trigger(tx, mirror, "Repeat boost");
    update(tx, "scale", repeat, tempName(mirror));
    expire(tx, mirror);
  }
}

export function closeBonuses(tx: Transaction) {
  const b = tx.battle;
  for (const t of b.ram) {
    if (t.kind === "swarm") {
      trigger(tx, t, "Absorb occupied memory");
      update(tx, "base", b.ram.length * 5, tempName(t));
    }
  }
  armBoost(tx);
}
