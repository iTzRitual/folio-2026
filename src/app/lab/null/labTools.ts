import { cardSpec, type CardName, type ProcessName } from "@/games/null/content/catalog";
import type { Protocol } from "@/games/null/content/protocols";
import { handOf, intentFor } from "@/games/null/engine/battle";
import { playError } from "@/games/null/engine/legality";
import { dispatch, newRun, runOptions } from "@/games/null/engine/run";
import { addCard, addPort } from "@/games/null/engine/transaction";
import type { RunState } from "@/games/null/engine/types";
import type { Step } from "@/games/null/effects/timeline";
import { encode } from "@/games/null/saves/storage";
import { execute, laboratoryBattle, preset, resonant, setHand, type Scenario } from "./presets";

export const builds = {
  Replication: {
    ports: ["echo.sys", "cache.sys", "twin.sys", "clock.sys", "amp.sys", "boost.sys"],
    hand: ["FORK", "INJECT", "AMPLIFY", "RECURSE", "GUARD"],
  },
  Multiplier: {
    ports: ["echo.sys", "cell.sys", "square.sys", "amp.sys", "boost.sys", "mirror.sys"],
    hand: ["INJECT", "AMPLIFY", "CHECKSUM", "PARITY", "ZERO DAY"],
  },
  "Temporary processes": {
    ports: ["stack.sys", "buffer.sys", "prism.sys", "cell.sys", "echo.sys", "square.sys"],
    hand: ["STACK", "SWARM", "BUFFER", "INJECT", "SPLICE"],
  },
  "Memory management": {
    ports: ["cache.sys", "cell.sys", "stack.sys", "prism.sys", "clock.sys", "echo.sys"],
    hand: ["PRISM", "INJECT", "SPLICE", "CACHE", "RELOAD"],
  },
  Overclock: {
    ports: ["cell.sys", "buffer.sys", "clock.sys", "amp.sys", "echo.sys", "boost.sys"],
    hand: ["OVERCLOCK", "BURST", "AMPLIFY", "CAPACITOR", "INJECT"],
  },
  "Single-use functions": {
    ports: ["clone.sys", "cache.sys", "echo.sys", "square.sys", "amp.sys", "boost.sys"],
    hand: ["INJECT", "ZERO DAY", "FUSE", "CELL*", "AMPLIFY"],
  },
  "Distributed network": {
    ports: ["relay.sys", "ghost.sys", "echo.sys", "cell.sys", "amp.sys", "clock.sys"],
    hand: ["INJECT", "AMPLIFY", "CHECKSUM", "BRIDGE", "BEACON"],
  },
  "Infinite loop": {
    ports: resonant,
    hand: ["FUSE", "INJECT", "LOOP", "FORK", "AMPLIFY"],
  },
} satisfies Record<string, { ports: ProcessName[]; hand: CardName[] }>;

export type Build = "Standard" | keyof typeof builds;

export function fight(seed: string, opponent: Protocol, build: Build) {
  if (build === "Standard" || opponent === "ROOT") return laboratoryBattle(seed, opponent);
  const { ports, hand } = builds[build];
  const { state } = laboratoryBattle(seed, opponent, true, ports);
  setHand(state, hand.slice(0, state.battle!.hand.length));
  return { state, events: [] };
}

export function testResult(seed: string, name: "MIGRATION" | "OVERLOAD" | "EXTREME OVERFLOW"): Scenario {
  let { state } = preset(name, seed);
  const steps: Step[] = [];
  const cards: CardName[] = name === "MIGRATION" ? ["CELL*", "BRIDGE", "AMPLIFY"]
    : name === "OVERLOAD" ? ["INJECT", "FORK", "AMPLIFY"] : ["LOOP"];
  for (const kind of cards) {
    const card = handOf(state).find(c => c?.kind === kind);
    if (!card) throw new Error(kind + " is missing from the hand.");
    const step = execute(state, { type: "PLAY", id: card.id, targets: kind === "BRIDGE" ? ["A", "B"] : [] });
    steps.push({ from: state, to: step.state, events: step.events });
    state = step.state;
  }
  const result = execute(state, name === "MIGRATION"
    ? { type: "SEND", mode: "LINK", hosts: ["A", "B"] }
    : { type: "OVERLOAD" });
  steps.push({ from: state, to: result.state, events: result.events });
  return { state: result.state, events: steps.flatMap(step => step.events), steps };
}

export function replayWithSnapshots(current: RunState): Step[] {
  const unavailable = "Seed replay requires an unedited full run. Use Replay events for lab scenarios.";
  const run = newRun(current.seed, current.mode, runOptions(current));
  const steps: Step[] = [{ from: run.state, to: run.state, events: run.events }];
  for (const command of current.history) {
    const step = dispatch(run.state, command);
    if (!step.ok) throw new Error(unavailable);
    steps.push({ from: run.state, to: step.state, events: step.events });
    run.state = step.state;
  }
  if (encode(run.state) !== encode(current)) throw new Error(unavailable);
  return steps;
}

export function insertCard(state: RunState, kind: CardName, slot?: number) {
  if (state.deck.length >= 399) throw new Error("Deck is full.");
  const card = addCard(state, kind);
  const battle = state.battle;
  if (slot === undefined) {
    battle?.draw.unshift(card.id);
    return kind + " added to deck.";
  }
  if (!battle || state.phase !== "battle" || !(slot in battle.hand)) throw new Error("Choose an active hand slot.");
  const previous = battle.hand[slot];
  if (previous) battle.draw.unshift(previous);
  battle.hand[slot] = card.id;
  battle.marks[slot] = "EMPTY";
  battle.cpu = Math.max(battle.cpu, cardSpec(card).cpu);
  battle.capacity = Math.max(battle.capacity, battle.cpu);
  return kind + " in slot " + (slot + 1) + ". " + (playError(state, card) ?? "Ready to play.");
}

export function installProcess(state: RunState, kind: ProcessName, port: number) {
  if (state.slots.some(p => p?.kind === kind)) throw new Error(kind + " is already installed.");
  const old = state.slots[port];
  addPort(state, kind, port);
  const battle = state.battle;
  if (battle && state.phase === "battle") {
    if (old) {
      delete battle.locked[old.id];
      delete battle.corrupt[old.id];
      delete battle.used[old.id];
      delete battle.shields[old.id];
      battle.once = battle.once.filter(id => id !== old.id);
      battle.ram = battle.ram.filter(t => t.target !== old.id);
    }
    battle.intent = intentFor(state);
  }
  return kind + " installed in port " + (port + 1) + ".";
}
