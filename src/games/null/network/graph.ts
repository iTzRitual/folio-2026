import { processes } from "../content/catalog";
import { isProtocol, protocols, type NodeKind, type Protocol } from "../content/protocols";
import { roll, shuffle, type Streams } from "../engine/random";
import type { HostId, Mode, Network, Node, RunState } from "../engine/types";

type Link = [NodeKind, NodeKind[]];

export function graph(number: number, layers: Link[][]): Network {
  const nodes: Node[] = layers.flatMap((layer, column) =>
    layer.map(([kind, next], row) => ({ kind, next, column, row })));
  return { number, current: nodes[0].kind, nodes, visited: [nodes[0].kind] };
}

export function startNetwork(mode: Mode, rng: Streams): Network {
  const deep = mode === "deep";
  const finals: NodeKind[] = deep ? ["QUARANTINE", "NETWORK SPLIT"] : ["KERNEL", "WATCHDOG"];
  const security = deep && roll(rng, "map", 2) === 1 ? "LEECH" : "SCANNER";
  const nodes: Link[] = [
    ["CACHE", ["MARKET"]],
    [security, ["MARKET", "COMPILER"]],
    ["FIREWALL", ["COMPILER"]],
  ];
  if (roll(rng, "map", 2)) {
    nodes.reverse();
    finals.reverse();
  }
  return graph(4, [
    [["ORIGIN", nodes.map(n => n[0])]],
    nodes,
    nodes[0][0] === "CACHE" ? [["MARKET", finals], ["COMPILER", finals]] : [["COMPILER", finals], ["MARKET", finals]],
    finals.map(kind => [kind, []]),
  ]);
}

export function inheritedNetwork(s: RunState, host: HostId) {
  const first: NodeKind = host === "A" ? "MARKET" : "COMPILER";
  const other: NodeKind = first === "MARKET" ? "COMPILER" : "MARKET";
  const pool: NodeKind[] = ["GARBAGE COLLECTOR", "LEECH", "SCHEDULER"];
  if (s.slots.some(p => p?.kind === "cache.sys")) pool[1] = "CORRUPTOR";
  const middle = shuffle(pool, s.rng, "map");
  return graph(5, [
    [[first, middle]],
    middle.map(kind => [kind, [other]]),
    [[other, ["KERNEL", "WATCHDOG"]]],
    [["KERNEL", []], ["WATCHDOG", []]],
  ]);
}

export function isInheritedNetwork(s: RunState) {
  return s.mode === "deep" && s.deepRules === 2 && s.network.number === 5 && !!s.stats.inherited;
}

export function currentNode(s: RunState) {
  return s.network.nodes.find(n => n.kind === s.network.current)!;
}

export function revealRoot(s: RunState) {
  if (!isInheritedNetwork(s) || !s.deck.some(card => card.kind === "LOOP")) return;
  if (!s.slots.every(p => p && processes[p.kind].loop > 1)) return;
  const node = currentNode(s);
  if (!node.next.includes("KERNEL") || node.next.includes("ROOT")) return;
  node.next.push("ROOT");
  s.network.nodes.push({ kind: "ROOT", next: [], row: 2, column: node.column + 1 });
}

export function prepareRoute(s: RunState) {
  if (s.rules && s.network.number === 5 && s.stats.inherited && !s.slots.some(p => p?.kind === "cache.sys")) {
    const node = currentNode(s);
    const index = node.next.indexOf("CORRUPTOR");
    const encounter = s.network.nodes.find(n => n.kind === "CORRUPTOR");
    if (index >= 0 && encounter) {
      node.next[index] = "LEECH";
      encounter.kind = "LEECH";
    }
  }
  revealRoot(s);
}

export function encountersAhead(s: RunState) {
  const seen = new Set(s.network.visited);
  const pending = [...currentNode(s).next];
  const encounters: Protocol[] = [];
  for (const kind of pending) {
    if (seen.has(kind)) continue;
    seen.add(kind);
    const node = s.network.nodes.find(n => n.kind === kind);
    if (!node) continue;
    if (isProtocol(kind)) encounters.push(kind);
    pending.push(...node.next);
  }
  return encounters;
}

export function migrationAhead(s: RunState) {
  if (s.rules) return encountersAhead(s).some(kind => protocols[kind].migration);
  return s.network.nodes.some(n => isProtocol(n.kind) && protocols[n.kind].migration && !s.network.visited.includes(n.kind));
}
