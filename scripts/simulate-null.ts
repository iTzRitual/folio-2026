import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { patchable } from "../src/games/null/compiler/patch";
import { branches, cardSpec, isProcess, limits, title, type Card, type CardName, type Offer } from "../src/games/null/content/catalog";
import type { NodeKind, Protocol } from "../src/games/null/content/protocols";
import { active, handOf, isLink } from "../src/games/null/engine/battle";
import { legalTargets, playError, routes, sendError } from "../src/games/null/engine/legality";
import { dispatch, newRun, preview, replay } from "../src/games/null/engine/run";
import { payload } from "../src/games/null/engine/transaction";
import type { Command, HostId, Mode, RunState } from "../src/games/null/engine/types";
import { price, rerollCost } from "../src/games/null/market/exchange";
import { currentNode } from "../src/games/null/network/graph";

const directory = "plans/null-evidence/balance";
const openings = ["cache-market", "security-market", "security-compiler", "firewall-compiler"] as const;
const bosses = ["KERNEL", "WATCHDOG"] as const;
const policies = ["power", "chain", "relay", "starter", "first", "noShop", "noCache", "noPatch", "range"] as const;
type Policy = typeof policies[number] | "pass";
type Plan = {
  policy: Policy;
  opening: typeof openings[number];
  boss: typeof bosses[number];
  gate: "QUARANTINE" | "NETWORK SPLIT";
  host: HostId;
  middle: number;
};

const priorities: Record<"power" | "chain" | "relay", Offer[]> = {
  power: ["cell.sys", "clock.sys", "square.sys", "PARITY", "CHECKSUM", "stack.sys", "buffer.sys", "twin.sys",
    "OVERCLOCK", "ZERO DAY", "INJECT", "AMPLIFY", "EJECT", "BURST", "MIRROR", "RECURSE", "PRISM", "STACK", "LOOP", "LATCH"],
  chain: ["twin.sys", "clock.sys", "stack.sys", "cell.sys", "RECURSE", "STACK", "PRISM", "FORK", "MIRROR", "SPLICE",
    "cache.sys", "LOOP", "OVERCLOCK", "EJECT", "prism.sys", "mirror.sys", "SWARM", "LATCH", "PARITY", "INJECT", "AMPLIFY", "CACHE", "REBOOT"],
  relay: ["BRIDGE", "relay.sys", "BEACON", "cell.sys", "clock.sys", "OVERCLOCK", "CAPACITOR", "EJECT", "stack.sys",
    "PARITY", "square.sys", "CHECKSUM", "INJECT", "AMPLIFY", "BURST", "FUSE", "LATCH", "buffer.sys"],
};

function chooseNode(s: RunState, plan: Plan) {
  const options = currentNode(s).next;
  if (options.length === 1) return options[0];
  if (options.includes(plan.boss)) return plan.boss;
  if (options.includes(plan.gate)) return plan.gate;
  if (s.network.number === 5) return options[plan.middle % options.length];
  if (options.includes("CACHE")) {
    if (plan.opening.startsWith("cache")) return "CACHE";
    if (plan.opening.startsWith("firewall")) return "FIREWALL";
    return options.find(node => node === "SCANNER" || node === "LEECH")!;
  }
  return plan.opening.endsWith("market") ? "MARKET" : "COMPILER";
}

const usesLinks = (p: Plan) => p.policy === "relay" || p.policy === "range";

function prepare(s: RunState, plan: Plan): Command {
  const { policy } = plan;
  if (s.phase === "map") return { type: "VISIT", node: chooseNode(s, plan) };
  if (s.phase === "inherit") return { type: "INHERIT", host: plan.host };
  if (s.phase === "report") return { type: "NEXT" };
  if (s.phase === "compiler") {
    if (!s.patches || policy === "starter" || policy === "noPatch") return { type: "NEXT" };
    const choices = patchable(s);
    const upgrades = policy === "chain" ? ["DAEMON", "GAIN", "HOT SWAP", "FAST"] :
      policy === "range" ? ["LONG RANGE", "PERSIST", "LIGHT"] : usesLinks(plan) ? ["BROADCAST", "TWIN LINK", "LIGHT"] : [];
    for (const branch of [...upgrades, "DEEP", "STEREO", "STEADY", "GAIN", "DENSE"]) {
      const item = choices.find(c => branches[c.kind]?.some(b => b.name === branch));
      if (item) return { type: "COMPILE", id: item.id, branch };
    }
    return { type: "NEXT" };
  }
  const wantsLink = usesLinks(plan) && (plan.boss === "WATCHDOG" || (s.mode === "deep" && s.network.number === 4));
  const order = priorities[wantsLink ? "relay" : policy === "chain" ? "chain" : "power"];
  const offers = order.filter(item => s.stock.includes(item) && !s.sold.includes(item));
  if (s.phase === "cache") {
    const item = offers[0];
    return item && !isProcess(item) && policy !== "starter" && policy !== "noCache" ? { type: "TAKE", item } : { type: "TAKE" };
  }
  assert.equal(s.phase, "market");
  if (policy === "starter" || policy === "noShop") return { type: "NEXT" };
  const boost = s.slots.findIndex(p => p?.kind === "boost.sys");
  const mirror = s.slots.findIndex(p => p?.kind === "mirror.sys");
  if (mirror >= 0 && boost > mirror) return { type: "REWIRE", id: s.slots[mirror]!.id, port: boost };
  for (const item of offers) {
    if (s.credits < price(item)) continue;
    if (!isProcess(item)) {
      if (item === "BRIDGE" && s.deck.some(c => c.kind === item)) continue;
      return { type: "BUY", item };
    }
    const port = s.slots.indexOf(null);
    if (port >= 0) {
      const offer = { type: "BUY", item, port } as const;
      if (preview(s, offer).ok) return offer;
      continue;
    }
    const replace = s.slots.findIndex(p => p && !p.patch && ["cache.sys", "buffer.sys", "prism.sys", "stack.sys"].includes(p.kind)
      && order.indexOf(p.kind) > order.indexOf(item));
    if (replace >= 0) {
      const offer = { type: "BUY", item, port: replace, replace: s.slots[replace]!.id } as const;
      if (preview(s, offer).ok) return offer;
    }
  }
  return !s.rerolled && s.credits >= rerollCost + price("INJECT") ? { type: "REROLL" } : { type: "NEXT" };
}

type Play = { card: Card; targets: string[] };
const scoring = new Set<CardName>(["INJECT", "AMPLIFY", "PARITY", "CHECKSUM", "BURST", "DIVIDE", "SPLICE", "ZERO DAY", "LOOP", "RECURSE"]);

function rank(s: RunState, plan: Plan, hand: Card[], { card, targets }: Play) {
  const b = s.battle!;
  const id = targets[0];
  const target = hand.find(c => c.id === id);
  const fork = b.ram.some(t => t.kind === "fork");
  const has = (kind: CardName) => hand.some(c => c.kind === kind);
  const lowBase = b.base < BigInt(12) * b.mult;
  const attacked = b.intent.targets.includes(id);
  const cheap = cardSpec(card).cpu === 0;
  const base = !b.base ? 10 : lowBase ? 8 : 6;
  const mult = lowBase ? 7 : 9;
  switch (card.kind) {
    case "INJECT": return base + Number(cheap);
    case "AMPLIFY": return mult + Number(fork);
    case "BURST": return base - Number(has("INJECT"));
    case "PARITY": return 10;
    case "CHECKSUM": return b.base && !(b.base % BigInt(24)) ? 11 : 6;
    case "ZERO DAY": return b.mult > BigInt(1) || b.cycle === b.limit ? 9 : 1;
    case "FORK": {
      const partner = hand.some(c => cardSpec(c).forkable && c.kind !== "CACHE" && cardSpec(c).cpu + cardSpec(card).cpu <= b.cpu);
      if (fork || !partner) return card.patch === "DAEMON" ? 4 : 0;
      if (plan.policy !== "chain" && has("INJECT") && has("AMPLIFY") && b.cpu === 3) return 3;
      return 12;
    }
    case "RECURSE": return b.lastCopy && scoring.has(b.lastCopy.kind) ? 9 : 0;
    case "GUARD": return !attacked ? 0 : b.intent.action === "ISOLATE" ? 8 : 5;
    case "LATCH": return attacked ? 13 : 1;
    case "FLUSH":
    case "EJECT":
      if (!target || scoring.has(target.kind)) return 0;
      if (target.kind === "GUARD" && !b.intent.targets.length) return 14;
      if (target.kind === "FORK" && fork) return 13;
      if (target.kind === "CACHE" || target.kind === "GUARD") return 5;
      return 2;
    case "CACHE": return cheap ? 12 : 4;
    case "CLEAN": return b.locked[id] || b.corrupt[id] ? 7 : 0;
    case "REBOOT": return s.slots.some(p => p?.id === id && p.kind === "echo.sys") && has("INJECT") ? 8 : 0;
    case "BRIDGE":
    case "BEACON": return b.hosts.length && usesLinks(plan) ? (card.patch === "TWIN LINK" ? 13 : 5) : 0;
    case "OVERCLOCK": return b.hosts.length && b.cpu >= 3 && !has("BRIDGE") ? 1 : 11;
    case "MIRROR": return has("AMPLIFY") && b.cpu >= 3 ? 11 : 3;
    case "SPLICE": return b.ram.some(t => t.id === id && t.kind === "fork") ? 3 : 8;
    case "STACK": return b.cpu > 1 ? 9 : 3;
    case "LOOP": return b.mult > BigInt(1) ? 10 : 4;
    case "PRISM": return has("INJECT") && b.cpu >= 3 ? 11 : 3;
    case "CAPACITOR": return b.cycle < b.limit ? 2 : 0;
    default: return cheap ? 7 : 3;
  }
}

function battleChoice(s: RunState, plan: Plan) {
  const b = s.battle!;
  const hand = handOf(s).filter((c): c is Card => !!c);
  const plays = hand.flatMap(card => playError(s, card) ? [] : legalTargets(s, card).map(targets => ({ card, targets })));
  const charged = payload(b) >= b.threshold;
  const closing = b.cycle === b.limit;
  const sends = routes(s).filter(route => route.cost <= b.cpu);
  if (plan.policy === "range") sends.sort((a, c) => Number(c.command.mode === "RELAY") - Number(a.command.mode === "RELAY"));
  const send = sends.find(r => !sendError(s, r) && (charged || preview(s, r.command).ok));
  const bonus = closing || (b.cycle + 1 === b.limit && active(s, "boost.sys")?.patch === "EARLY")
    || b.ram.some(t => t.kind === "swarm" || t.packed === "boost.sys");
  const overload = !b.hosts.length && (charged || (bonus && preview(s, { type: "OVERLOAD" }).ok));
  const choose = (): Command => {
    if (plan.policy === "pass" && b.protocol === "WATCHDOG") return { type: "END" };
    if (overload) return { type: "OVERLOAD" };
    if (b.protocol === "SIEVE" && b.cycle === 1 && b.played.length < 2) {
      const basic = plays.find(p => p.card.kind === (b.played.length ? "AMPLIFY" : "INJECT"));
      if (basic) return { type: "PLAY", id: basic.card.id };
    }
    if (send) {
      const link = plays.find(p => p.card.kind === "BEACON" || p.card.kind === "BRIDGE");
      if (usesLinks(plan) && send.command.mode === "DIRECT" && link && !b.ram.some(isLink)) {
        return { type: "PLAY", id: link.card.id, targets: link.targets };
      }
      return send.command;
    }
    let best: Play | undefined;
    let score = 0;
    for (const play of plays) {
      if (plan.policy === "first") {
        best = play;
        break;
      }
      const value = rank(s, plan, hand, play);
      if (value > score) {
        score = value;
        best = play;
      }
    }
    if (!best) return { type: "END" };
    return best.targets.length ? { type: "PLAY", id: best.card.id, targets: best.targets } : { type: "PLAY", id: best.card.id };
  };
  return { command: choose(), plays, hand, ready: !!send || overload, probe: closing && !send ? sends[0] : undefined };
}

function encounter(protocol: Protocol) {
  return {
    protocol, won: false, cycles: 0, plays: 0, endOnly: 0, playableNext: 0, noCard: 0, noStarter: 0, recovered: 0,
    noProgress: 0, emptyCpuOption: 0, emptyCpuPlay: 0, ramBlocked: 0, ramRecovered: 0, draws: 0,
    attacks: 0, blocks: 0, copies: 0, chains: 0, multiSource: 0, forkAmp: 0, longest: 0, maxEvents: 0,
    direct: 0, link: 0, relay: 0, broadcast: 0, booted: 0, sendProbes: 0, sendMismatch: 0,
    reward: 0, ratio: 0, payload: "0", threshold: "0",
  };
}
type Encounter = ReturnType<typeof encounter>;
type Probe = { before: number; command: Command; predicted: string | null; error: string; protocol: Protocol; cycle: number; cpu: number; payload: string };
type Counts = Record<string, number>;

function count(tally: Counts, label: string, value = 1) {
  tally[label] = (tally[label] ?? 0) + value;
}

function newTurn() {
  return { endOnly: false, ready: false, dry: false, progress: false, zero: false, ram: new Set<string>(), freed: false, probed: false };
}

function instruction(s: RunState, command: Command) {
  const b = s.battle;
  const label = (id: string) => {
    const port = s.slots.findIndex(p => p?.id === id);
    if (port >= 0) return "port " + (port + 1) + " " + title(s.slots[port]!);
    const t = b?.ram.find(t => t.id === id);
    if (t) return "RAM " + (t.slot + 1) + " " + t.kind;
    const c = s.deck.find(c => c.id === id);
    if (!c) return id;
    return b ? "key " + (b.hand.indexOf(id) + 1) + " " + title(c) : title(c) + " (" + id + ")";
  };
  switch (command.type) {
    case "PLAY": return ["PLAY " + label(command.id), ...(command.targets ?? []).map(label)].join(" > ");
    case "SEND": return "SEND " + command.mode + " > " + command.hosts.join(" + ");
    case "INHERIT": return "INHERIT " + command.host;
    case "VISIT": return "VISIT " + command.node;
    case "COMPILE": return "COMPILE " + label(command.id) + " > " + command.branch;
    case "BUY": return "BUY " + command.item + (command.port === undefined ? "" : " > port " + (command.port + 1)) + (command.replace ? " (replace)" : "");
    case "REWIRE": return "REWIRE " + command.id + " > port " + (command.port + 1);
    case "TAKE": return "TAKE " + (command.item ?? "nothing");
    default: return command.type;
  }
}

function simulate(seed: string, mode: Mode, plan: Plan, trace = false) {
  let { state: s, events } = newRun(seed, mode);
  const initialCredits = s.credits;
  const log = trace ? [...events] : [];
  const walkthrough: string[] = [];
  const battles: Encounter[] = [];
  const route: NodeKind[] = ["SIEVE"];
  const purchases: Offer[] = [];
  const offers: Offer[] = [];
  const patches: string[] = [];
  const bought = new Map<string, Offer>();
  const uses = new Set<Offer>();
  const outsideLoop = new Set<Offer>();
  const steps: Counts = {};
  const probes: Probe[] = [];
  let turn = newTurn();
  let fight = encounter("SIEVE");
  let free: Offer | undefined;
  let rerolls = 0;
  let packs = 0;
  const mark = (name: string) => { steps[name] ??= s.history.length + 1; };
  while (s.phase !== "complete") {
    if (s.history.length > 300) throw new Error("Run did not terminate for " + seed);
    const b = s.phase === "battle" ? s.battle : null;
    const choice = b ? battleChoice(s, plan) : undefined;
    const command = choice?.command ?? prepare(s, plan);
    if (trace) walkthrough.push([b ? b.protocol + " C" + b.cycle : s.phase, instruction(s, command)].join(" / "));
    if (b && choice) {
      if (!b.played.length) {
        if (b.cycle === 1) {
          fight = encounter(b.protocol);
          battles.push(fight);
        } else if (turn.endOnly && (choice.plays.length || choice.ready)) {
          fight.playableNext++;
        }
        fight.cycles++;
        turn = newTurn();
        turn.ready = choice.ready;
        turn.dry = !choice.ready && !choice.plays.some(p => scoring.has(p.card.kind));
        if (turn.dry) fight.noStarter++;
        if (!choice.plays.length) {
          fight.noCard++;
          if (!choice.ready) {
            turn.endOnly = true;
            fight.endOnly++;
            mark("endOnly");
          }
        }
      }
      if (choice.probe && !turn.probed) {
        const before = digest(s);
        const predicted = sendError(s, choice.probe);
        const rejected = dispatch(s, choice.probe.command, false);
        assert.ok(!rejected.ok, "Legal SEND excluded by the policy on " + seed + " in " + b.protocol);
        assert.equal(digest(s), before);
        probes.push({ before: s.history.length + 1, command: choice.probe.command, predicted, error: rejected.error,
          protocol: b.protocol, cycle: b.cycle, cpu: b.cpu, payload: String(payload(b)) });
        fight.sendProbes++;
        if (predicted !== rejected.error) fight.sendMismatch++;
        turn.probed = true;
        mark("shortSend");
      }
      if (!b.cpu && choice.plays.length && !turn.zero) {
        turn.zero = true;
        fight.emptyCpuOption++;
        if (command.type === "PLAY") {
          fight.emptyCpuPlay++;
          mark("zeroCpuPlay");
        }
      }
      if (!turn.ram.size && b.ram.length >= limits.ram - 1) {
        for (const card of choice.hand) {
          if (playError(s, card)?.startsWith("RAM FULL")) turn.ram.add(card.id);
        }
        if (turn.ram.size) {
          fight.ramBlocked++;
          mark("ramBlocked");
        }
      } else if (!turn.freed && choice.plays.some(p => turn.ram.has(p.card.id))) {
        fight.ramRecovered++;
        mark("ramRecovered");
        turn.freed = true;
      }
    }
    const result = dispatch(s, command, false);
    if (!result.ok) throw new Error(JSON.stringify({ seed, mode, plan, command, history: s.history, error: result.error }));
    const next = result.state;
    events = result.events;
    if (trace) log.push(...events);
    assert.ok(next.credits >= 0 && next.slots.length === limits.resident);
    assert.ok(!next.battle || (next.battle.cpu >= 0 && next.battle.ram.length <= limits.ram));
    assert.ok(events.length <= limits.effects);
    if (command.type === "VISIT" || command.type === "INHERIT") route.push(next.network.current);
    if (command.type === "BUY") purchases.push(command.item);
    if (command.type === "TAKE") free = command.item;
    if (command.type === "COMPILE") patches.push(command.branch);
    if (command.type === "REROLL") rerolls++;
    if (next.phase === "market" && (s.phase !== "market" || command.type === "REROLL")) offers.push(...next.stock);
    for (const e of events) {
      if (command.type === "BUY" && e.id && (e.kind === "purchase" || e.kind === "install")) bought.set(e.id, command.item);
      const item = e.id && bought.get(e.id);
      if (item && (e.kind === "play" || (e.kind === "process" && e.source === item))) {
        uses.add(item);
        if (!e.message.startsWith("Circuit ")) outsideLoop.add(item);
      }
      if (e.kind === "pack") {
        packs++;
        mark("pack");
      }
    }
    if (b) {
      let reactions = 0;
      const sources = new Set<string>();
      for (const e of events) {
        if (e.kind === "attack") fight.attacks++;
        if (e.kind === "block") {
          fight.blocks++;
          mark("block");
        }
        if (command.type !== "PLAY") continue;
        if (e.kind === "copy") fight.copies++;
        if (e.kind === "copy" || e.kind === "process") {
          reactions++;
          sources.add(e.source);
        }
        if (e.kind === "draw") fight.draws += e.count ?? 0;
        if (e.kind === "base" || e.kind === "mult" || e.kind === "scale") turn.progress = true;
      }
      if (command.type === "PLAY") {
        fight.plays++;
        fight.maxEvents = Math.max(fight.maxEvents, events.length);
        fight.longest = Math.max(fight.longest, reactions);
        if (reactions) {
          fight.chains++;
          mark("chain");
        }
        if (sources.size >= 2) {
          fight.multiSource++;
          mark("multiSource");
        }
        if (sources.has("fork.tmp") && sources.has("amp.sys")) {
          fight.forkAmp++;
          mark("forkAmp");
        }
        if (turn.dry && turn.progress) {
          fight.recovered++;
          turn.dry = false;
          mark("recovery");
        }
      } else {
        if (command.type === "SEND") {
          if (command.mode === "DIRECT") fight.direct++;
          if (command.mode === "LINK") fight.link++;
          if (command.mode === "RELAY") fight.relay++;
          mark(command.mode);
          if (command.hosts.length === 2) {
            fight.broadcast++;
            mark("broadcast");
          }
        }
        if (command.type === "END" && !turn.ready && !turn.progress) fight.noProgress++;
      }
      if (next.phase === "report") {
        const final = next.battle!;
        fight.won = next.report!.status !== "HALTED";
        fight.reward = next.report!.reward;
        fight.payload = String(payload(final));
        fight.threshold = String(final.threshold);
        fight.ratio = Number(fight.payload) / Number(final.threshold);
        fight.booted = final.hosts.filter(h => h.online).length;
      }
    }
    s = next;
  }
  const rewards = battles.reduce((n, fight) => n + fight.reward, 0);
  assert.equal(s.stats.cycles, battles.reduce((n, fight) => n + fight.cycles, 0));
  assert.equal(s.stats.cards, battles.reduce((n, fight) => n + fight.plays, 0));
  assert.equal(s.credits, initialCredits + rewards + (s.stats.inherited === "A" ? 32 : 0) - s.stats.spent);
  const last = battles.at(-1)!;
  const row = {
    seed, mode, ...plan, route, battles, status: s.report!.status, inherited: s.stats.inherited,
    won: last.won, reached: last.protocol === plan.boss, stopped: last.protocol,
    cycles: s.stats.cycles, cards: s.stats.cards, commands: s.history.length, events: s.seq,
    rewards, credits: s.credits, spent: s.stats.spent, rerolls, packs, free, purchases, offers, patches,
    used: [...uses], outsideLoop: [...outsideLoop], steps, probes,
  };
  return { row, state: s, log, walkthrough };
}
type Row = ReturnType<typeof simulate>["row"];

function schedule(index: number, mode: Mode) {
  const plans: Plan[] = [];
  const opening = openings[index % openings.length];
  for (const boss of bosses) for (const policy of policies) {
    if (policy === "noCache" && !opening.startsWith("cache")) continue;
    if (policy === "noPatch" && mode === "signal" && opening.endsWith("market")) continue;
    if (policy === "noShop" && mode === "signal" && opening.endsWith("compiler")) continue;
    if (policy === "range" && (mode === "signal" || boss === "KERNEL")) continue;
    plans.push({
      opening, boss, policy, gate: index % 8 < 4 ? "QUARANTINE" : "NETWORK SPLIT",
      host: index % 16 < 8 ? "A" : "B", middle: index % 3,
    });
  }
  return plans;
}

function group<T, V>(values: T[], key: (value: T) => string, summarize: (values: T[]) => V) {
  const groups = new Map<string, T[]>();
  for (const value of values) {
    const label = key(value);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(value);
  }
  return Object.fromEntries([...groups].map(([label, items]) => [label, summarize(items)]));
}

const sum = <T>(values: T[], get: (v: T) => number) => values.reduce((n, v) => n + get(v), 0);
const mean = <T>(values: T[], get: (v: T) => number) => values.length ? +(sum(values, get) / values.length).toFixed(2) : null;
const percent = (n: number, d: number) => d ? +(n * 100 / d).toFixed(2) : null;

function results(rows: Row[]) {
  const wins = rows.filter(r => r.won);
  const reached = rows.filter(r => r.reached);
  return {
    runs: rows.length, wins: wins.length, winPct: percent(wins.length, rows.length),
    reached: reached.length, bossWinPct: percent(wins.length, reached.length),
    cycles: mean(rows, r => r.cycles), winCycles: mean(wins, r => r.cycles),
    winCommands: mean(wins, r => r.commands), spent: mean(rows, r => r.spent), credits: mean(rows, r => r.credits),
  };
}

function distribution(values: number[]) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const at = (p: number) => sorted[Math.ceil(sorted.length * p) - 1];
  return { mean: mean(values, v => v), p10: at(0.1), p50: at(0.5), p90: at(0.9), max: at(1) };
}

function pace(rows: Row[]) {
  return {
    cycles: distribution(rows.map(r => r.cycles)),
    cardPlays: distribution(rows.map(r => r.cards)),
    commands: distribution(rows.map(r => r.commands)),
    events: distribution(rows.map(r => r.events)),
  };
}

function fights(items: Encounter[]) {
  const won = items.filter(f => f.won);
  const totals: Counts = {};
  for (const f of items) {
    for (const [key, value] of Object.entries(f)) {
      if (typeof value !== "number") continue;
      if (key === "longest" || key === "maxEvents") totals[key] = Math.max(totals[key] ?? 0, value);
      else if (key !== "ratio") count(totals, key, value);
    }
  }
  return {
    started: items.length, wins: won.length, winPct: percent(won.length, items.length),
    wonCycles: distribution(won.map(f => f.cycles)), totals,
    noStarterPct: percent(totals.noStarter, totals.cycles),
    recoveredPct: percent(totals.recovered, totals.noStarter),
    multiSourcePct: percent(totals.multiSource, totals.plays),
  };
}

function paired(rows: Row[]) {
  const power = new Map(rows.filter(r => r.policy === "power").map(r => [r.seed, r]));
  return group(rows.filter(r => r.policy !== "power"), r => r.policy, others => {
    const pairs = others.map(other => ({ bot: power.get(other.seed)!, other }));
    const both = pairs.filter(({ bot, other }) => bot.won && other.won);
    const gain = pairs.filter(({ bot, other }) => bot.won && !other.won).length;
    const loss = pairs.filter(({ bot, other }) => !bot.won && other.won).length;
    return {
      pairs: pairs.length, powerOnly: gain, otherOnly: loss, bothWin: both.length,
      neither: pairs.length - both.length - gain - loss, powerDeltaPoints: percent(gain - loss, pairs.length),
      cyclesSavedOnJointWins: mean(both, p => p.other.cycles - p.bot.cycles),
      commandsSavedOnJointWins: mean(both, p => p.other.commands - p.bot.commands),
    };
  });
}

function economy(rows: Row[]) {
  const stock: Record<string, Counts> = {};
  const patches: Counts = {};
  for (const r of rows) {
    for (const offer of new Set(r.offers)) {
      const item = stock[offer] ??= { price: price(offer), offered: 0, bought: 0, playedOrTriggered: 0, outsideLoop: 0 };
      item.offered++;
      if (r.purchases.includes(offer)) item.bought++;
      if (r.used.includes(offer)) item.playedOrTriggered++;
      if (r.outsideLoop.includes(offer)) item.outsideLoop++;
    }
    for (const name of r.patches) count(patches, name);
  }
  return {
    runs: rows.length, rewards: mean(rows, r => r.rewards), spent: mean(rows, r => r.spent),
    unspent: mean(rows, r => r.credits), purchased: mean(rows, r => r.purchases.length),
    rerolls: sum(rows, r => r.rerolls), packs: sum(rows, r => r.packs), free: rows.filter(r => r.free).length, patches, stock,
  };
}

function digest(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value, (_, v) => typeof v === "bigint" ? String(v) : v)).digest("hex");
}

function sources() {
  const files = ["engine/run", "engine/battle", "engine/legality", "engine/transaction", "engine/types", "engine/closing",
    "engine/resolve", "engine/play", "engine/attacks", "engine/reactions", "engine/random",
    "content/catalog", "content/protocols", "content/strains", "network/graph", "market/exchange", "compiler/patch"];
  return digest(files.map(file => readFileSync("src/games/null/" + file + ".ts", "utf8")));
}

function write(file: string, value: unknown) {
  writeFileSync(directory + "/" + file, typeof value === "string" ? value : JSON.stringify(value, null, 2) + "\n");
}

function csv(file: string, records: Record<string, string | number | boolean | undefined>[]) {
  const keys = Object.keys(records[0]);
  write(file, [keys.join(","), ...records.map(r => keys.map(k => JSON.stringify(r[k] ?? "")).join(","))].join("\n") + "\n");
}

function exportData(rows: Row[], engine: string) {
  const trial = (r: Row) => ({ seed: r.seed, mode: r.mode, boss: r.boss, policy: r.policy });
  csv("runs.csv", rows.map(r => ({
    ...trial(r), opening: r.opening, plannedGate: r.mode === "deep" ? r.gate : undefined,
    plannedHost: r.mode === "deep" ? r.host : undefined, inherited: r.inherited,
    route: r.route.join(" > "), status: r.status, cycles: r.cycles, plays: r.cards,
    commands: r.commands, events: r.events, rewards: r.rewards, spent: r.spent, credits: r.credits,
    cache: r.free, rerolls: r.rerolls, packs: r.packs, purchases: r.purchases.join("|"),
    playedOrTriggered: r.used.join("|"), offers: r.offers.join("|"), patches: r.patches.join("|"),
  })));
  csv("battles.csv", rows.flatMap(r => r.battles.map(b => ({ ...trial(r), ...b }))));
  const power = rows.filter(r => r.policy === "power");
  const main = rows.filter(r => ["power", "chain", "relay", "first", "starter"].includes(r.policy));
  const deep = power.filter(r => r.inherited);
  const byBuild = (r: Row) => cohort(r) + "/" + r.policy;
  write("summary.json", {
    engine, simulator: digest(readFileSync("scripts/simulate-null.ts", "utf8")), seeds: seedCount,
    firstSeed: rows[0].seed, lastSeed: rows.at(-1)!.seed, runs: rows.length,
    commandCount: sum(rows, r => r.commands), trialDigest: digest(rows),
    byBuild: group(rows, byBuild, results),
    pairedAgainstPower: group(rows, cohort, paired),
    byOpening: group(main, r => byBuild(r) + "/" + r.opening, results),
    deepAfterInheritance: group(deep, r => r.boss + "/" + r.gate + "/" + r.inherited, results),
    pace: group(power, cohort, set => ({ all: pace(set), wins: pace(set.filter(r => r.won)) })),
    allPostTutorial: fights(rows.flatMap(r => r.battles.slice(1))),
    postTutorial: group(main, r => r.policy, set => fights(set.flatMap(r => r.battles.slice(1)))),
    protocols: group(main, r => r.policy, set => group(set.flatMap(r => r.battles), f => f.protocol, fights)),
    economy: group(main.filter(r => !["starter", "first"].includes(r.policy)), r => r.mode + "/" + r.policy, economy),
    transfers: group(rows.filter(r => r.boss === "WATCHDOG"), r => r.mode + "/" + r.policy,
      set => fights(set.flatMap(r => r.battles.filter(f => f.protocol === "WATCHDOG")))),
    endings: group(rows, r => r.status, set => set.length),
  });
}

function representatives(rows: Row[]) {
  const selections: Record<string, Row> = {};
  const select = (name: string, match: (r: Row) => boolean) => {
    const row = rows.find(match);
    if (row) selections[name] = row;
  };
  for (const boss of bosses) {
    const label = boss.toLowerCase();
    const powerWin = (r: Row) => r.won && r.boss === boss && r.policy === "power";
    select("signal-" + label, r => powerWin(r) && r.mode === "signal" && r.opening === "cache-market");
    select("signal-" + label + "-compiler", r => powerWin(r) && r.mode === "signal" && r.opening === "security-compiler");
    for (const host of ["A", "B"]) {
      select("deep-" + label + "-" + host, r => powerWin(r) && r.inherited === host &&
        r.gate === (host === "A" ? "QUARANTINE" : "NETWORK SPLIT"));
    }
  }
  select("forkAmp", r => r.won && !!r.steps.forkAmp && r.policy === "chain" && r.mode === "signal");
  select("block", r => r.won && !!r.steps.block && r.mode === "signal" && r.route.includes("SCANNER"));
  select("recovery", r => r.won && !!r.steps.recovery && r.policy === "starter");
  select("zeroCpuPlay", r => r.won && !!r.steps.zeroCpuPlay && r.mode === "signal" && r.policy === "power");
  select("LINK", r => r.won && !!r.steps.LINK && r.mode === "signal");
  select("broadcast", r => r.won && !!r.steps.broadcast && r.inherited === "B");
  select("root-access", r => r.status === "ROOT ACCESS" && r.inherited === "A");
  for (const step of ["ramRecovered", "RELAY", "pack", "endOnly"]) select(step, r => !!r.steps[step] && r.won);
  select("corruptor", r => r.won && r.route.includes("CORRUPTOR"));
  select("reclaim", r => r.won && r.battles.some(f => f.protocol === "GARBAGE COLLECTOR" && f.attacks > 0));
  select("mirror", r => r.won && r.mode === "signal" && r.boss === "KERNEL" && r.purchases.includes("mirror.sys") &&
    r.battles.at(-1)?.cycles === 8 && r.outsideLoop.includes("mirror.sys"));
  select("send-mismatch", r => !!r.steps.shortSend && r.mode === "deep");
  select("send-mismatch-signal", r => !!r.steps.shortSend && r.mode === "signal");
  select("one-copy", r => !r.won && r.stopped === "WATCHDOG" && r.battles.at(-1)?.booted === 1);
  select("halted-kernel", r => !r.won && r.stopped === "KERNEL");
  const key = (r: Row) => cohort(r) + "/" + r.seed;
  const power = new Map(rows.filter(r => r.policy === "power").map(r => [key(r), r]));
  const pair = (label: string, policy: Policy, mode: Mode, botWins: boolean) => {
    const other = rows.find(r => r.policy === policy && r.mode === mode && r.won !== botWins && power.get(key(r))?.won === botWins);
    if (!other) return;
    selections[label + (botWins ? "-loss" : "-win")] = other;
    selections[label + (botWins ? "-win" : "-loss")] = power.get(key(other))!;
  };
  pair("paired", "first", "signal", true);
  pair("reversal", "first", "signal", false);
  pair("shop", "noShop", "deep", true);
  selections["pass-diagnostic"] = simulate("BAL-PASS", "signal", {
    policy: "pass", opening: "cache-market", boss: "WATCHDOG", host: "A", gate: "QUARANTINE", middle: 0,
  }).row;
  return selections;
}

function exportActions(rows: Row[]) {
  const cases = Object.entries(representatives(rows)).map(([label, row]) => {
    const { policy, opening, boss, host, gate, middle, seed, mode } = row;
    const { state, log, walkthrough, row: repeated } = simulate(seed, mode, { policy, opening, boss, host, gate, middle }, true);
    assert.deepEqual(repeated, row);
    const commands = state.history;
    const again = replay(seed, mode, commands);
    assert.deepEqual(again.state, state);
    assert.deepEqual(again.events, log);
    const file = "actions-" + label + ".json";
    if (!smoke) write(file, { seed, mode, commands });
    const sends = commands.flatMap((cmd, index) => cmd.type === "SEND" ? [{ at: index + 1, mode: cmd.mode, hosts: cmd.hosts }] : []);
    const encounters = row.battles.map(f => ({
      protocol: f.protocol, cycles: f.cycles, payload: f.payload, threshold: f.threshold, booted: f.booted, won: f.won,
    }));
    return {
      file, seed, mode, policy, boss, route: row.route, chosenHost: row.inherited ?? null, status: row.status,
      cycles: row.cycles, commandCount: commands.length, milestones: row.steps, sends, encounters,
      rejectedBeforeCommand: row.probes, walkthrough, digest: digest(again),
    };
  });
  if (!smoke) write("representatives.json", cases);
  console.log(cases.length, "matched policy reruns and exact state/event replays");
  return cases;
}

function verify() {
  const read = (file: string) => JSON.parse(readFileSync(directory + "/" + file, "utf8"));
  const cases: ReturnType<typeof exportActions> = read("representatives.json");
  for (const test of cases) {
    assert.match(test.file, /^actions-[a-zA-Z0-9-]+\.json$/);
    const record = read(test.file);
    assert.deepEqual(Object.keys(record), ["seed", "mode", "commands"]);
    const { seed, mode, commands } = record;
    const actual = replay(seed, mode, commands);
    assert.deepEqual(actual.state.history, commands);
    assert.equal(digest(actual), test.digest, test.file);
    assert.equal(actual.state.report?.status, test.status);
    assert.equal(actual.state.stats.inherited ?? null, test.chosenHost);
    for (const probe of test.rejectedBeforeCommand) {
      const { state } = replay(seed, mode, commands.slice(0, probe.before - 1));
      const route = routes(state).find(r => isDeepStrictEqual(r.command, probe.command));
      assert.ok(route);
      assert.equal(sendError(state, route), probe.predicted);
      assert.deepEqual(dispatch(state, probe.command, false), { ok: false, error: probe.error });
    }
  }
  console.log(cases.length, "saved logs matched their original state and event digests");
}

const cohort = (r: Row) => [r.mode, r.boss].join("/");
const smoke = process.argv.includes("--smoke");
const seedCount = smoke ? 16 : 384;

function measure() {
  const rows: Row[] = [];
  const started = performance.now();
  for (let index = 0; index < seedCount; index++) {
    const seed = "BAL-" + String(index + 1).padStart(4, "0");
    for (const mode of ["signal", "deep"] as const) {
      for (const plan of schedule(index, mode)) rows.push(simulate(seed, mode, plan).row);
    }
    if ((index + 1) % 32 === 0) console.log(index + 1, "seeds,", rows.length, "runs");
  }
  const seconds = (performance.now() - started) / 1000;
  console.log(rows.length, "runs in", seconds.toFixed(2), "seconds");
  console.table(group(rows.filter(r => ["power", "first", "chain", "relay", "starter"].includes(r.policy)),
    r => cohort(r) + "/" + r.policy, results));
  console.log(group(rows.flatMap(r => Object.keys(r.steps)), v => v, a => a.length));
  return rows;
}

if (process.argv.includes("--verify")) {
  verify();
} else {
  const engine = sources();
  const rows = measure();
  if (!smoke) {
    mkdirSync(directory, { recursive: true });
    exportData(rows, engine);
  }
  exportActions(rows);
  if (sources() !== engine) console.warn("Engine changed during measurement. Check the evidence against the latest sources.");
}
