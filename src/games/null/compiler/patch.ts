import { branches, type Branch, type Instance } from "../content/catalog";
import { requireRule, Transaction } from "../engine/transaction";
import type { RunState } from "../engine/types";

export function patchable(s: RunState): Instance[] {
  return [...s.deck, ...s.slots].filter((item): item is NonNullable<typeof item> => !!item && !item.patch && !!branches[item.kind]);
}

export function patched(item: Instance, branch: Branch): Instance {
  return { ...item, patch: branch.name };
}

export function compile(tx: Transaction, id: string, branchName: string) {
  const s = tx.state;
  requireRule(s.patches > 0, "No patches left.");
  const item = patchable(s).find(candidate => candidate.id === id);
  requireRule(item, "Choose an unmodified card or process with a branch.");
  const branch = branches[item.kind]?.find(option => option.name === branchName);
  requireRule(branch, "Invalid branch.");
  item.patch = branch.name;
  s.patches--;
  s.compiled.push(id);
  tx.emit("compile", item.kind, branch.name + " installed.", { id, count: s.patches });
}
