import type { Card, CardName, FunctionName, Offer, ProcessName, Resident } from "../content/catalog";
import type { NodeKind, Protocol } from "../content/protocols";
import type { Strain } from "../content/strains";
import type { Streams } from "./random";

export type Mode = "signal" | "deep";
export type HostId = "A" | "B";
export type Host = { id: HostId; payload: bigint; online: boolean };
export type Phase = "battle" | "report" | "map" | "market" | "cache" | "compiler" | "inherit" | "complete";
export type Node = { kind: NodeKind; next: NodeKind[]; column: number; row: number };
export type Network = { number: number; current: NodeKind; nodes: Node[]; visited: NodeKind[] };

export type Command =
  | { type: "PLAY"; id: string; targets?: string[] }
  | { type: "END" | "OVERLOAD" | "NEXT" | "REROLL" }
  | { type: "SEND"; mode: "DIRECT" | "LINK" | "RELAY"; hosts: HostId[] }
  | { type: "VISIT"; node: NodeKind }
  | { type: "BUY"; item: Offer; port?: number; replace?: string }
  | { type: "REWIRE"; id: string; port: number }
  | { type: "COMPILE"; id: string; branch: string }
  | { type: "TAKE"; item?: FunctionName }
  | { type: "INHERIT"; host: HostId };

export type Temporary = {
  id: string;
  kind: "fork" | "buffer" | "mirror" | "bridge" | "beacon" | "heat" | "stack" | "capacitor" | "prism" | "swarm" | "latch" | "pack";
  slot: number;
  created: number;
  ttl: number;
  unit: "cycle" | "pulse";
  target?: string;
  packed?: ProcessName;
  used?: number;
  power?: number;
};

export type Intent = {
  action: "FILTER" | "LOCK" | "ISOLATE" | "RECLAIM" | "CORRUPT" | "ROTATE" | "DRAIN" | "LIMIT" | "PURGE" | "QUARANTINE" | "SPLIT" | "TERMINATE" | "IDLE";
  targets: string[];
  duration: number;
  side?: 0 | 1;
};

export type Battle = {
  deep5?: true;
  protocol: Protocol;
  cycle: number;
  limit: number;
  cpu: number;
  capacity: number;
  base: bigint;
  mult: bigint;
  threshold: bigint;
  reward: number;
  intent: Intent;
  hand: (string | null)[];
  marks: ("PLAYED" | "BURNED" | "EXILED" | "DISCARDED" | "EMPTY")[];
  draw: string[];
  discard: string[];
  spent: string[];
  exiled: string[];
  played: CardName[];
  burns: number;
  lastCopy?: Card;
  ram: Temporary[];
  order: number[];
  locked: Record<string, number>;
  corrupt: Record<string, number>;
  shields: Record<string, "GUARD" | "COUNTER" | "LATCH">;
  used: Record<string, number>;
  once: string[];
  deferredBase: number;
  carry: number;
  debt: number;
  armed: boolean;
  closingBoost?: 2 | 3;
  hosts: Host[];
  source: boolean;
  pulses: number;
  direct: number;
  bestGain: bigint;
  bestSource: string;
  activations: number;
  passes: number;
};

export type Report = {
  status: "HALTED" | "INFECTED" | "MIGRATED" | "ROOT ACCESS";
  reason: string;
  reward: number;
  final: boolean;
  secret: boolean;
};

export type RunState = {
  version: 1;
  rules?: 2 | 3 | 4;
  deepRules?: 2;
  strain?: Strain;
  seed: string;
  mode: Mode;
  rng: Streams;
  seq: number;
  uid: number;
  phase: Phase;
  network: Network;
  deck: Card[];
  slots: (Resident | null)[];
  credits: number;
  stock: Offer[];
  sold: Offer[];
  rerolled: boolean;
  patches: number;
  compiled: string[];
  burned: CardName[];
  battle: Battle | null;
  report: Report | null;
  stats: { wins: number; cards: number; cycles: number; peak: bigint; activations: number; copies: number; spent: number; inherited?: HostId };
  history: Command[];
};

export type EventKind = "visit" | "deal" | "limit" | "play" | "burn" | "draw" | "discard" | "cpu" | "base" | "mult" | "scale" | "shield" | "copy" | "process" | "skip" | "temp" | "expire" | "attack" | "block" | "cycle" | "charge" | "store" | "erase" | "boot" | "lose" | "win" | "reward" | "pack" | "install" | "purchase" | "compile" | "reroll" | "inherit" | "overflow";
export type Readings = { base: bigint; mult: bigint; cpu: number; credits: number; threshold: bigint };
export type EventDetail = {
  id?: string;
  via?: HostId;
  port?: number;
  slot?: number;
  key?: number;
  targets?: string[];
  count?: number;
  card?: Card;
  temp?: Temporary;
  factor?: number;
};
export type GameEvent = EventDetail & {
  seq: number;
  action: number;
  kind: EventKind;
  source: string;
  message: string;
  before: Readings;
  after: Readings;
  snapshot?: Battle;
};
export type Decision = { ok: true; state: RunState; events: GameEvent[] } | { ok: false; error: string };
export type SendCommand = Extract<Command, { type: "SEND" }>;
