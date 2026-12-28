import { limits, type Card, type CardName, type ProcessName, type Resident } from "../content/catalog";
import type { Battle, EventDetail, EventKind, GameEvent, Readings, RunState } from "./types";

export class Rejection extends Error {}

export function requireRule(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Rejection(reason);
}

export function readings(state: RunState): Readings {
  const b = state.battle;
  return { base: b?.base ?? BigInt(0), mult: b?.mult ?? BigInt(1), cpu: b?.cpu ?? 0, credits: state.credits, threshold: b?.threshold ?? BigInt(0) };
}

export function payload(b: Pick<Battle, "base" | "mult">) {
  return b.base * b.mult;
}

export const addCard = (s: RunState, kind: CardName): Card => {
  const card = { kind, id: "c" + ++s.uid };
  s.deck.push(card);
  return card;
};

export const addPort = (s: RunState, kind: ProcessName, port: number): Resident => {
  const item = { kind, id: "p" + ++s.uid };
  s.slots[port] = item;
  return item;
};

export class Transaction {
  readonly state: RunState;
  readonly events: GameEvent[] = [];
  filledRam = false;
  private prior: Readings;
  private readonly snapshots: boolean;
  private queue: (() => void)[] = [];

  constructor(state: RunState, snapshots = true) {
    this.state = state;
    this.prior = readings(state);
    this.snapshots = snapshots;
  }

  get battle() {
    const b = this.state.battle;
    requireRule(b, "No active battle.");
    return b;
  }

  enqueue(effect: () => void) {
    requireRule(this.queue.length < limits.effects, "Effect limit reached. Action cancelled.");
    this.queue.push(effect);
  }

  resolve() {
    for (const effect of this.queue) effect();
    this.queue.length = 0;
  }

  emit(kind: EventKind, source: string, message: string, detail: EventDetail = {}) {
    requireRule(this.events.length < limits.effects, "Effect limit reached. Action cancelled.");
    const s = this.state;
    const after = readings(s);
    const gain = payload(after) - payload(this.prior);
    if (s.battle && gain > s.battle.bestGain) {
      s.battle.bestGain = gain;
      s.battle.bestSource = source;
    }
    if (payload(after) > s.stats.peak) s.stats.peak = payload(after);
    this.events.push({
      seq: ++s.seq, action: s.history.length + 1, kind, source, message, before: this.prior, after,
      ...detail,
      ...(this.snapshots && s.battle ? { snapshot: structuredClone(s.battle) } : {}),
    });
    this.prior = after;
  }
}
