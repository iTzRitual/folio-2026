import { branches, cardNames, functionNames, isProcess, limits, type Card, type Instance, type Offer } from "../content/catalog";
import { isProtocol, protocols, type NodeKind } from "../content/protocols";
import { strainNames } from "../content/strains";
import { dispatch, replay, runOptions } from "../engine/run";
import type { Battle, Command, GameEvent, Network, RunState, Temporary } from "../engine/types";

export const saveKeys = {
  run: "folio.null.run.v1", settings: "folio.null.settings.v1",
  lab: "folio.null.lab.v1", labSettings: "folio.null.lab.settings.v1",
};

export type Settings = {
  muted: boolean;
  volume: number;
  speed: 0 | 1 | 2;
  crt: number;
  reduced: boolean;
  contrast: boolean;
  echoes: boolean;
  taught: boolean;
};

export function defaults(reduced: boolean): Settings {
  return { muted: false, volume: 0.4, speed: 1, crt: 0.85, reduced, contrast: false, echoes: true, taught: false };
}

const maxLength = 512_000;
const maxHistory = 2047;
const operandDigits = 256;
const operands = new Set(["base", "mult", "threshold"]);
const products = new Set(["payload", "bestGain", "peak"]);

export function encode(value: unknown, indent?: number) {
  return JSON.stringify(value, (_, v) => typeof v === "bigint" ? v.toString() : v, indent);
}

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error("Unrecognized or incomplete save.");
}

const isRecord = (v: unknown) => v !== null && typeof v === "object" && !Array.isArray(v);
const arrayOf = <T>(values: T[], valid: (item: T) => boolean) => Array.isArray(values) && values.every(valid);
const unique = (values: unknown[]) => new Set(values).size === values.length;
const validId = (id: unknown) => typeof id === "string" && id.length > 0 && !(id in Object.prototype);
const natural = (n: unknown) => Number.isSafeInteger(n) && Number(n) >= 0;
const big = (n: unknown) => typeof n === "bigint" && n >= BigInt(0);
const validPort = (port: number) => natural(port) && port < limits.resident;
const validHost = (v: unknown) => v === "A" || v === "B";
const validNode = (v: NodeKind) => isProtocol(v) || ["ORIGIN", "MARKET", "COMPILER", "CACHE"].includes(v);
const validOffer = (v: Offer) => isProcess(v) || functionNames.includes(v);
const validPatch = (item: Instance) => item.patch === undefined || !!branches[item.kind]?.some(p => p.name === item.patch);
const validCard = (card: Card) => isRecord(card) && validId(card.id) && cardNames.includes(card.kind) && validPatch(card);
const fitsHistory = (history: Command[]) => Array.isArray(history) && history.length <= maxHistory;

function validCommand(c: Command) {
  if (!isRecord(c)) return false;
  switch (c.type) {
    case "END": case "OVERLOAD": case "NEXT": case "REROLL": return true;
    case "PLAY": return validId(c.id) && (c.targets === undefined || arrayOf(c.targets, validId));
    case "SEND": return ["DIRECT", "LINK", "RELAY"].includes(c.mode) && arrayOf(c.hosts, validHost) && c.hosts.length > 0 && unique(c.hosts);
    case "VISIT": return validNode(c.node);
    case "BUY": return validOffer(c.item) && (c.port === undefined || validPort(c.port)) && (c.replace === undefined || validId(c.replace));
    case "REWIRE": return validId(c.id) && validPort(c.port);
    case "COMPILE": return validId(c.id) && typeof c.branch === "string";
    case "TAKE": return c.item === undefined || functionNames.includes(c.item);
    case "INHERIT": return validHost(c.host);
    default: return false;
  }
}

function checkNetwork(network: Network, map: boolean) {
  check(isRecord(network) && natural(network.number));
  const { current, nodes, visited } = network;
  check(arrayOf(nodes, n => isRecord(n) && validNode(n.kind) && natural(n.row) && natural(n.column)));
  const kinds = new Set(nodes.map(n => n.kind));
  const exists = (kind: NodeKind) => kinds.has(kind);
  check(kinds.size === nodes.length && arrayOf(visited, exists) && visited.includes(current) && unique(visited));
  check(nodes.every(n => arrayOf(n.next, exists) && unique(n.next)));
  if (map) check(nodes.find(n => n.kind === current)?.next.length);
}

function validTemporary(t: Temporary) {
  if (!isRecord(t) || !validId(t.id) || !natural(t.slot) || t.slot >= limits.ram) return false;
  if (!natural(t.created) || !natural(t.ttl) || !t.ttl) return false;
  if (t.used !== undefined && !natural(t.used)) return false;
  if (t.power !== undefined && t.power !== 1 && t.power !== 2) return false;
  if (t.kind !== "pack" && t.packed !== undefined) return false;
  if (t.kind === "bridge" || t.kind === "beacon") return t.unit === "pulse" && validHost(t.target);
  if (t.unit !== "cycle") return false;
  if (t.kind === "latch") return validId(t.target);
  if (t.target !== undefined) return false;
  if (t.kind === "pack") return t.packed !== undefined && isProcess(t.packed);
  return ["fork", "buffer", "mirror", "heat", "stack", "capacitor", "prism", "swarm"].includes(t.kind);
}

function checkBattle(b: Battle, ids: Set<string>) {
  check(isRecord(b) && isProtocol(b.protocol) && (b.deep5 === undefined || b.deep5 === true));
  check(big(b.base) && big(b.mult) && big(b.threshold) && b.threshold > BigInt(0) && big(b.bestGain));
  check(typeof b.bestSource === "string" && typeof b.armed === "boolean" && typeof b.source === "boolean");
  check(b.closingBoost === undefined || b.armed && (b.closingBoost === 2 || b.closingBoost === 3));
  check([b.cycle, b.limit, b.cpu, b.capacity, b.reward, b.burns, b.deferredBase, b.carry, b.debt,
    b.pulses, b.direct, b.activations, b.passes].every(natural));
  check(b.cycle >= 1 && b.cycle <= b.limit && b.limit <= 32);
  check(Array.isArray(b.hand) && [3, limits.hand].includes(b.hand.length));
  check(arrayOf(b.marks, mark => ["PLAYED", "BURNED", "EXILED", "DISCARDED", "EMPTY"].includes(mark)) && b.marks.length === b.hand.length);
  const piles = [b.draw, b.discard, b.spent, b.exiled];
  check(piles.every(Array.isArray));
  const cards = piles.flat().concat(b.hand.filter(id => id !== null));
  check(cards.length === ids.size && cards.every(id => ids.has(id)) && unique(cards));
  check(arrayOf(b.played, kind => cardNames.includes(kind)) && b.played.length <= limits.plays);
  check(b.lastCopy === undefined || validCard(b.lastCopy));
  check(arrayOf(b.once, validId));
  check(arrayOf(b.order, validPort) && b.order.length === limits.resident && unique(b.order));
  check(arrayOf(b.ram, validTemporary) && b.ram.length <= limits.ram && unique(b.ram.map(t => t.slot)) && unique(b.ram.map(t => t.id)));
  check(arrayOf(b.hosts, h => isRecord(h) && validHost(h.id) && big(h.payload) && typeof h.online === "boolean"));
  check(b.hosts.length === (protocols[b.protocol].migration ? 2 : 0) && unique(b.hosts.map(h => h.id)));
  for (const counts of [b.used, b.locked, b.corrupt]) {
    check(isRecord(counts) && Object.entries(counts).every(([id, count]) => validId(id) && natural(count)));
  }
  check(isRecord(b.shields) && Object.entries(b.shields).every(([id, shield]) => validId(id) && ["GUARD", "COUNTER", "LATCH"].includes(shield)));
  const intent = b.intent;
  check(isRecord(intent) && arrayOf(intent.targets, validId) && natural(intent.duration));
  check(intent.side === undefined || intent.side === 0 || intent.side === 1);
  check(["FILTER", "LOCK", "ISOLATE", "RECLAIM", "CORRUPT", "ROTATE", "DRAIN", "LIMIT", "PURGE",
    "QUARANTINE", "SPLIT", "TERMINATE", "IDLE"].includes(intent.action));
}

function parse(text: string) {
  check(text.length <= maxLength);
  const s = JSON.parse(text, (key, value) => {
    const digits = operands.has(key) ? operandDigits : products.has(key) ? operandDigits * 2 : 0;
    if (!digits) return value;
    check(typeof value === "string" && value.length <= digits && /^\d+$/.test(value));
    return BigInt(value);
  }) as RunState;
  check(isRecord(s) && s.version === 1 && (s.mode === "signal" || s.mode === "deep"));
  check(s.strain === undefined || strainNames.includes(s.strain));
  check(s.rules === undefined || s.rules === 2 || s.rules === 3 || s.rules === 4);
  check(s.deepRules === undefined || s.deepRules === 2);
  check(typeof s.seed === "string" && s.seed.length > 0 && s.seed.length <= 24);
  check(fitsHistory(s.history) && s.history.every(validCommand));
  check(arrayOf(s.deck, validCard) && s.deck.length < 400);
  const ids = new Set(s.deck.map(c => c.id));
  check(ids.size === s.deck.length && Array.isArray(s.slots) && s.slots.length === limits.resident);
  const residents = s.slots.filter(p => p !== null);
  check(residents.every(p => isRecord(p) && isProcess(p.kind) && validId(p.id) && !ids.has(p.id) && validPatch(p)));
  check(unique(residents.map(p => p.kind)) && unique(residents.map(p => p.id)));
  check([s.uid, s.seq, s.credits, s.patches].every(natural) && typeof s.rerolled === "boolean");
  const { stats, rng, report } = s;
  check(isRecord(stats) && big(stats.peak) && (stats.inherited === undefined || validHost(stats.inherited)));
  check([stats.wins, stats.cards, stats.cycles, stats.activations, stats.copies, stats.spent].every(natural));
  check(isRecord(rng) && [rng.draw, rng.shop, rng.map, rng.intent].every(natural));
  check(arrayOf(s.stock, validOffer) && unique(s.stock) && arrayOf(s.sold, validOffer) && unique(s.sold));
  if (s.phase === "market" || s.phase === "cache") check(s.stock.length > 0);
  if (s.phase === "cache") check(s.stock.every(item => !isProcess(item)));
  check(arrayOf(s.compiled, validId) && s.compiled.length + s.patches <= 3);
  check(arrayOf(s.burned, kind => cardNames.includes(kind)));
  check(["battle", "map", "market", "compiler", "cache", "report", "inherit", "complete"].includes(s.phase));
  checkNetwork(s.network, s.phase === "map");
  check((s.battle !== null) === ["battle", "report", "complete", "inherit"].includes(s.phase));
  check((report !== null) === ["report", "complete", "inherit"].includes(s.phase));
  if (s.battle !== null) checkBattle(s.battle, ids);
  if (report !== null) {
    check(isRecord(report) && ["HALTED", "INFECTED", "MIGRATED", "ROOT ACCESS"].includes(report.status));
    check(typeof report.reason === "string" && natural(report.reward) && typeof report.secret === "boolean" && typeof report.final === "boolean");
  }
  return s;
}

function restore(text: string, lab: boolean, previous?: RunState, log?: (events: GameEvent[]) => void) {
  const s = parse(text);
  if (lab) return s;
  if (previous && s.history.length === previous.history.length + 1) {
    const step = dispatch(previous, s.history.at(-1)!, false);
    if (step.ok && encode(step.state) === text) return step.state;
  }
  const { state, events } = replay(s.seed, s.mode, s.history, runOptions(s));
  check(encode(state) === encode(s));
  log?.(events);
  return state;
}

export function decode(text: string, lab = false, log?: (events: GameEvent[]) => void): RunState {
  return restore(text, lab, undefined, log);
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export class Saves {
  readonly lab: boolean;
  private readonly storage?: StorageLike;
  private readonly key: string;
  private readonly settingsKey: string;
  private systemReduced: boolean;
  private explicitMotion = false;
  private unsavedSettings: Partial<Settings> = {};
  private checkpoint?: string | null;
  private verified?: RunState;
  issue = "";
  current: RunState | null = null;
  recent: GameEvent[] = [];
  settings: Settings;

  constructor(lab: boolean, reduced: boolean, open: () => StorageLike = () => window.localStorage) {
    this.lab = lab;
    this.key = lab ? saveKeys.lab : saveKeys.run;
    this.settingsKey = lab ? saveKeys.labSettings : saveKeys.settings;
    this.systemReduced = reduced;
    this.settings = defaults(reduced);
    try {
      this.storage = open();
      this.checkpoint = this.storage.getItem(this.key);
    } catch {
      this.issue = "Storage blocked. Memory only.";
      return;
    }
    if (this.checkpoint !== null) {
      try {
        this.current = decode(this.checkpoint, lab, events => this.record(events));
        if (!lab) this.verified = structuredClone(this.current);
      } catch {
        this.issue = "Invalid save. Start a new run or reset in Settings.";
      }
    }
    this.readSettings();
  }

  private readSettings() {
    try {
      const prefs = this.storage?.getItem(this.settingsKey);
      if (!prefs) return;
      const { crt, volume, speed, muted, reduced, contrast, echoes, taught, explicitMotion } = JSON.parse(prefs);
      const unit = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1;
      if (unit(crt) && unit(volume) && [0, 1, 2].includes(speed)
        && [muted, reduced, contrast, echoes, taught].every(v => typeof v === "boolean")) {
        this.explicitMotion = explicitMotion === true || explicitMotion === undefined && reduced;
        this.settings = { crt, volume, speed, muted, reduced: this.explicitMotion ? reduced : this.systemReduced, contrast, echoes, taught };
      }
    } catch {
      this.issue ||= "Settings unavailable.";
    }
  }

  save(state: RunState | null) {
    this.current = state;
    if (!this.storage || this.checkpoint === undefined) return;
    try {
      if (state !== null && !fitsHistory(state.history)) {
        this.issue = "Save limit reached. Memory only.";
        return;
      }
      const text = state === null ? null : encode(state);
      const restored = text === null ? undefined : restore(text, this.lab, this.verified);
      this.verified = this.lab ? undefined : restored;
      if (this.storage.getItem(this.key) !== this.checkpoint) {
        this.checkpoint = undefined;
        this.verified = undefined;
        this.issue = "Save changed. Memory only. Reload.";
        return;
      }
      if (text === null) this.storage.removeItem(this.key);
      else this.storage.setItem(this.key, text);
      this.checkpoint = text;
      this.issue = "";
    } catch {
      this.issue = "Cannot save locally. Memory only.";
    }
  }

  record(events: GameEvent[], reset = false) {
    const log = reset ? events : [...this.recent, ...events];
    this.recent = log.slice(-128).map(e => e.snapshot ? { ...e, snapshot: undefined } : e);
  }

  configure(patch: Partial<Settings>, system = false) {
    if (system) {
      this.systemReduced = patch.reduced ?? this.systemReduced;
      if (!this.explicitMotion) this.settings = { ...this.settings, reduced: this.systemReduced };
      return;
    }
    this.readSettings();
    this.unsavedSettings = { ...this.unsavedSettings, ...patch };
    if (this.unsavedSettings.reduced !== undefined) this.explicitMotion = true;
    this.settings = { ...this.settings, ...this.unsavedSettings };
    try {
      this.storage?.setItem(this.settingsKey, encode({ ...this.settings, explicitMotion: this.explicitMotion }));
      this.unsavedSettings = {};
    } catch {
      this.issue ||= "Settings unavailable.";
    }
  }
}
