import { addCard, addPort, Transaction } from "@/games/null/engine/transaction";
import { allocate, intentFor, openBattle } from "@/games/null/engine/battle";
import { dispatch, newRun } from "@/games/null/engine/run";
import { graph } from "@/games/null/network/graph";
import { protocols, type Protocol } from "@/games/null/content/protocols";
import type { Strain } from "@/games/null/content/strains";
import { type CardName, type ProcessName, starterPorts } from "@/games/null/content/catalog";
import type { Command, GameEvent, Mode, RunState } from "@/games/null/engine/types";
import type { Step } from "@/games/null/effects/timeline";

export const presets = [
  "SCANNER FIXED", "SCANNER RANDOM", "FULL RESIDENT SLOTS", "FULL TEMP RAM", "MARKET", "COMPILER",
  "MIGRATION", "KERNEL", "OVERLOAD", "EXTREME OVERFLOW", "DEFEAT", "FULL RUN", "MAP", "VICTORY", "EMPTY SLOTS",
] as const;
export type Preset = (typeof presets)[number];
export type Scenario = { state: RunState; events: GameEvent[]; steps?: Step[] };

const marketPorts: (ProcessName | null)[] = ["echo.sys", null, "buffer.sys", "cache.sys", "cell.sys", "cloak.sys"];
export const resonant: ProcessName[] = ["clone.sys", "echo.sys", "prism.sys", "mirror.sys", "twin.sys", "square.sys"];
const cascade: ProcessName[] = ["echo.sys", "clock.sys", "twin.sys", "amp.sys", "boost.sys", "mirror.sys"];

export function execute(s: RunState, command: Command) {
  const result = dispatch(s, command);
  if (!result.ok) throw new Error(result.error);
  return result;
}

function install(s: RunState, slots: (ProcessName | null)[]) {
  s.slots = Array(6).fill(null);
  slots.forEach((p, index) => { if (p) addPort(s, p, index); });
}

export function setHand(s: RunState, kinds: CardName[]) {
  const b = s.battle!;
  const cards = s.deck.slice();
  b.hand = kinds.map(kind => {
    const index = cards.findIndex(c => c.kind === kind);
    return index >= 0 ? cards.splice(index, 1)[0].id : addCard(s, kind).id;
  });
  b.marks = kinds.map(() => "EMPTY");
  b.draw = cards.map(c => c.id);
  b.spent = [];
  b.exiled = [];
  b.discard = [];
}

export function setCycle(s: RunState, cycle: number) {
  const b = s.battle!;
  b.cycle = Math.max(1, Math.min(b.limit, Math.round(cycle)));
  b.armed = false;
  delete b.closingBoost;
  b.intent = intentFor(s);
}

export function laboratoryBattle(seed: string, protocol: Protocol, fixed = false, ports = starterPorts): Scenario {
  const { state } = newRun(seed);
  state.credits = 96;
  state.network = graph(protocols[protocol].migration ? 5 : 4, [[[protocol, []]]]);
  state.battle = null;
  if (protocol === "CORRUPTOR" && !ports.includes("cache.sys")) {
    ports = ports.slice();
    ports[1] = "cache.sys";
  }
  if (protocol === "ROOT") ports = resonant;
  install(state, ports);
  const tx = new Transaction(state);
  openBattle(tx, protocol, fixed);
  if (protocol === "GARBAGE COLLECTOR") {
    allocate(tx, "buffer", 2);
    allocate(tx, "mirror", 2);
    tx.battle.intent = intentFor(state);
  }
  if (protocol === "ROOT") {
    setCycle(state, 8);
    Object.assign(tx.battle, { base: BigInt(4096), mult: BigInt(16) });
    setHand(state, ["FORK", "CACHE", "LOOP", "GUARD", "AMPLIFY"]);
  }
  return { state, events: tx.events };
}

export function migrationStage(s: RunState) {
  const state = structuredClone(s);
  state.network.current = "WATCHDOG";
  if (!state.network.visited.includes("WATCHDOG")) state.network.visited.push("WATCHDOG");
  const tx = new Transaction(state);
  openBattle(tx, "WATCHDOG", true);
  const b = tx.battle;
  b.limit = 3;
  setCycle(state, 3);
  b.base = BigInt(48);
  const hand: CardName[] = ["INJECT", "CELL*", "BRIDGE", "AMPLIFY", "FORK"];
  if (hand.every(kind => state.deck.some(c => c.kind === kind))) setHand(state, hand);
  return { state, events: tx.events };
}

function market(seed: string): Scenario {
  const { state } = newRun(seed);
  state.network = graph(5, [[["MARKET", ["COMPILER"]]], [["COMPILER", ["WATCHDOG"]]], [["WATCHDOG", []]]]);
  state.battle = null;
  state.phase = "market";
  state.credits = 128;
  install(state, marketPorts);
  state.stock = ["INJECT", "BRIDGE", "GUARD", "relay.sys", "amp.sys", "ghost.sys"];
  return { state, events: [] };
}

function compiler(seed: string) {
  let { state } = market(seed);
  state = execute(state, { type: "BUY", item: "BRIDGE" }).state;
  state = execute(state, { type: "BUY", item: "relay.sys", port: 1 }).state;
  state = execute(state, { type: "BUY", item: "amp.sys", port: 4, replace: state.slots[4]!.id }).state;
  state = execute(state, { type: "NEXT" }).state;
  return execute(state, { type: "VISIT", node: "COMPILER" });
}

function migration(seed: string) {
  let { state } = compiler(seed);
  state = execute(state, { type: "COMPILE", id: state.deck.find(c => c.kind === "BRIDGE")!.id, branch: "TWIN LINK" }).state;
  state = execute(state, { type: "COMPILE", id: state.slots[1]!.id, branch: "BROADCAST" }).state;
  state = execute(state, { type: "NEXT" }).state;
  return migrationStage(state);
}

export function preset(name: Preset, seed: string, mode: Mode = "signal", strain: Strain = "CLASSIC"): Scenario {
  switch (name) {
    case "FULL RUN": return newRun(seed, mode, { strain });
    case "SCANNER FIXED": return laboratoryBattle(seed, "SCANNER", true);
    case "SCANNER RANDOM": return laboratoryBattle(seed, "SCANNER");
    case "FULL RESIDENT SLOTS": return laboratoryBattle(seed, "SCANNER", true, cascade);
    case "EMPTY SLOTS": return laboratoryBattle(seed, "SCANNER", true, []);
    case "EXTREME OVERFLOW": return laboratoryBattle(seed, "ROOT");
    case "KERNEL": return laboratoryBattle(seed, "KERNEL");
    case "MARKET": return market(seed);
    case "COMPILER": return compiler(seed);
    case "MIGRATION": return migration(seed);
    case "FULL TEMP RAM": {
      let { state } = migration(seed);
      state = execute(state, { type: "PLAY", id: state.battle!.hand[1]! }).state;
      return execute(state, { type: "PLAY", id: state.battle!.hand[2]!, targets: ["A", "B"] });
    }
    case "MAP": {
      const { state } = newRun(seed, mode, { strain });
      state.battle = null;
      state.phase = "map";
      state.credits = 96;
      return { state, events: [] };
    }
    case "OVERLOAD":
    case "VICTORY":
    case "DEFEAT": {
      const { state } = laboratoryBattle(seed, "KERNEL", true, cascade);
      setCycle(state, 8);
      const b = state.battle!;
      b.base = BigInt(name === "OVERLOAD" ? 48 : name === "VICTORY" ? 120 : 102);
      b.mult = BigInt(name === "OVERLOAD" ? 2 : 8);
      setHand(state, ["INJECT", "FORK", "AMPLIFY"]);
      if (name === "OVERLOAD") return { state, events: [] };
      b.cpu = 0;
      b.armed = true;
      return execute(state, { type: name === "DEFEAT" ? "END" : "OVERLOAD" });
    }
  }
}
