import { compile } from "../compiler/patch";
import { legacyRelay, strains, type Strain } from "../content/strains";
import { isProtocol, type NodeKind } from "../content/protocols";
import { buy, openMarket, reroll, rewire, take } from "../market/exchange";
import { currentNode, inheritedNetwork, prepareRoute, startNetwork } from "../network/graph";
import { openBattle } from "./battle";
import { play } from "./play";
import { streams } from "./random";
import { armBoost } from "./closing";
import { endCycle, transfer } from "./resolve";
import { addCard, addPort, Rejection, requireRule, Transaction } from "./transaction";
import type { Command, Decision, GameEvent, HostId, Mode, RunState } from "./types";

export type RunOptions = { strain?: Strain; deepRules?: 1 | 2; rules?: 1 | RunState["rules"] };

export function runOptions(s: RunState): RunOptions {
  return { strain: s.strain, deepRules: s.deepRules ?? 1, rules: s.rules ?? 1 };
}

export function newRun(seed: string, mode: Mode = "signal", { strain = "CLASSIC", deepRules = 2, rules = 4 }: RunOptions = {}) {
  const clean = seed.trim().slice(0, 24) || "NULL";
  const rng = streams(clean);
  const { deck, ports } = strain === "RELAY" && rules === 1 ? legacyRelay : strains[strain];
  const state: RunState = {
    ...(rules === 1 ? {} : { rules }),
    ...(mode === "deep" && deepRules === 2 ? { deepRules: 2 as const } : {}),
    ...(strain === "CLASSIC" ? {} : { strain }),
    version: 1, seed: clean, mode, rng, seq: 0, uid: 0, phase: "battle",
    network: startNetwork(mode, rng), deck: [], slots: Array(ports.length).fill(null), credits: 64,
    stock: [], sold: [], rerolled: false, patches: 0, compiled: [], burned: [],
    battle: null, report: null,
    stats: { wins: 0, cards: 0, cycles: 0, peak: BigInt(0), activations: 0, copies: 0, spent: 0 },
    history: [],
  };
  deck.forEach(card => addCard(state, card));
  ports.forEach((p, i) => { if (p) addPort(state, p, i); });
  const tx = new Transaction(state);
  openBattle(tx, "SIEVE");
  return { state, events: tx.events };
}

function visit(tx: Transaction, node: NodeKind) {
  const s = tx.state;
  const from = s.network.current;
  s.network.current = node;
  if (!s.network.visited.includes(node)) s.network.visited.push(node);
  tx.emit("visit", from, "Connected to " + node + ".", { targets: [node] });
  if (isProtocol(node)) return openBattle(tx, node);
  if (node === "COMPILER") {
    s.phase = "compiler";
    s.patches = 2;
    s.compiled = [];
  } else if (node === "MARKET" || node === "CACHE") openMarket(tx, node === "CACHE");
  else s.phase = "map";
}

function next(tx: Transaction) {
  const s = tx.state;
  if (s.phase === "report") {
    const report = s.report!;
    if (s.mode === "deep" && s.network.number === 4 && report.status === "MIGRATED") {
      s.phase = "inherit";
      return;
    }
    if (report.final) {
      s.phase = "complete";
      return;
    }
    s.report = null;
    s.battle = null;
  } else if (s.phase === "market" || s.phase === "compiler") {
    prepareRoute(s);
    s.stock = [];
    s.sold = [];
    s.patches = 0;
    s.compiled = [];
  } else requireRule(false, "Cannot leave this node.");
  s.phase = "map";
}

function inherit(tx: Transaction, host: HostId) {
  const s = tx.state;
  requireRule(s.battle?.hosts.some(h => h.id === host && h.online), "Select a live copy.");
  s.stats.inherited = host;
  s.battle = null;
  s.report = null;
  s.network = inheritedNetwork(s, host);
  if (host === "A") s.credits += 32;
  tx.emit("inherit", host, host === "A" ? "Recovered 32 CR." : "Unlocked a third patch.");
  visit(tx, s.network.current);
  if (host === "B") s.patches++;
}

function apply(tx: Transaction, command: Command) {
  const s = tx.state;
  switch (command.type) {
    case "NEXT": return next(tx);
    case "PLAY":
      requireRule(s.phase === "battle", "No active hand.");
      play(tx, command.id, command.targets);
      if (tx.battle.cycle === tx.battle.limit && !tx.battle.cpu) armBoost(tx);
      return;
    case "END":
    case "OVERLOAD":
      requireRule(s.phase === "battle", "Cycle already closed.");
      return endCycle(tx, command.type === "OVERLOAD");
    case "SEND":
      requireRule(s.phase === "battle", "No active source.");
      return transfer(tx, command);
    case "VISIT":
      requireRule(s.phase === "map" && currentNode(s).next.includes(command.node), "No connection to this node.");
      return visit(tx, command.node);
    case "BUY":
      requireRule(s.phase === "market", "Market unavailable.");
      return buy(tx, command);
    case "REWIRE":
      requireRule(s.phase === "market", "Rewire ports at the market.");
      return rewire(tx, command.id, command.port);
    case "REROLL":
      requireRule(s.phase === "market", "Market unavailable.");
      return reroll(tx);
    case "COMPILE":
      requireRule(s.phase === "compiler", "Compiler unavailable.");
      return compile(tx, command.id, command.branch);
    case "TAKE":
      requireRule(s.phase === "cache", "Cache unavailable.");
      return take(tx, command.item);
    case "INHERIT":
      requireRule(s.phase === "inherit", "Select a copy after migration.");
      return inherit(tx, command.host);
    default: throw new Rejection("Unknown command.");
  }
}

export function dispatch(state: RunState, command: Command, snapshots = true): Decision {
  const draft: RunState = structuredClone({ ...state, history: [] });
  draft.history = state.history;
  const tx = new Transaction(draft, snapshots);
  try {
    apply(tx, command);
    draft.history = [...state.history, structuredClone(command)];
    return { ok: true, state: draft, events: tx.events };
  } catch (error) {
    if (error instanceof Rejection) return { ok: false, error: error.message };
    throw error;
  }
}

export function preview(state: RunState, command: Command) {
  const result = dispatch(state, command, false);
  if (!result.ok) return result;
  const events = result.events;
  const end = events.findIndex(e => e.kind === "cycle");
  const effects = end < 0 ? events : events.slice(0, end);
  return {
    ok: true as const,
    after: effects.at(-1)?.after,
    delivered: effects.find(e => e.kind === "charge")?.after,
    draws: effects.filter(e => e.kind === "draw").reduce((n, e) => n + (e.count ?? 0), 0),
    bonuses: effects.filter(e => e.kind === "base" || e.kind === "mult" || e.kind === "scale" || e.kind === "cpu")
      .map(e => ({ source: e.source, change: e.message })),
    sources: effects.filter(e => e.kind === "process").map(e => e.source),
    outcome: result.state.report,
  };
}

export function replay(seed: string, mode: Mode, commands: readonly Command[], options?: RunOptions) {
  let { state, events } = newRun(seed, mode, options);
  const log: GameEvent[] = [...events];
  for (const command of commands) {
    const result = dispatch(state, command, false);
    if (!result.ok) throw new Rejection(result.error);
    state = result.state;
    events = result.events;
    log.push(...events);
  }
  return { state, events: log };
}
