import assert from "node:assert/strict";
import {
  cardSpec, functionNames, packName, processNames, unpack,
  type CardName, type FunctionName, type Offer, type ProcessName,
} from "../src/games/null/content/catalog";
import type { Protocol } from "../src/games/null/content/protocols";
import { allocate, handOf, openBattle } from "../src/games/null/engine/battle";
import { hasPlay, legalTargets, playError, routes, sendError } from "../src/games/null/engine/legality";
import { dispatch, newRun, preview, replay } from "../src/games/null/engine/run";
import { addCard, addPort, payload, Rejection, Transaction } from "../src/games/null/engine/transaction";
import type { Command, GameEvent, HostId, Mode, RunState, SendCommand } from "../src/games/null/engine/types";

let checks = 0;
let failures = 0;

function check(name: string, verify: () => void) {
  checks++;
  try {
    verify();
  } catch (error) {
    failures++;
    console.error(`FAIL ${name}`, error);
  }
}

const send = (mode: SendCommand["mode"], ...hosts: HostId[]): SendCommand => ({ type: "SEND", mode, hosts });
const sources = (events: GameEvent[], kind: GameEvent["kind"]) => events.filter(e => e.kind === kind).map(e => e.source);
const kinds = (events: GameEvent[]) => events.map(e => e.kind);

class Game {
  constructor(public state: RunState) {}

  get battle() {
    assert.ok(this.state.battle);
    return this.state.battle;
  }

  set cpu(value: number) {
    this.battle.cpu = this.battle.capacity = value;
  }

  card(kind: CardName) {
    const card = handOf(this.state).find(c => c?.kind === kind);
    assert.ok(card, `Missing ${kind} in hand`);
    return card;
  }

  port(index: number) {
    const port = this.state.slots[index];
    assert.ok(port, `Missing port ${index}`);
    return port.id;
  }

  play(kind: CardName, ...targets: string[]) {
    return this.step({ type: "PLAY", id: this.card(kind).id, targets });
  }

  end() {
    return this.step({ type: "END" });
  }

  reject(command: Command, reason?: RegExp) {
    const prior = structuredClone(this.state);
    const result = dispatch(this.state, command);
    assert.equal(result.ok, false, `Accepted ${JSON.stringify(command)}`);
    if (reason) assert.match(result.error, reason);
    assert.deepEqual(preview(this.state, command), result);
    assert.deepEqual(this.state, prior);
  }

  step(command: Command) {
    const prior = structuredClone(this.state);
    const result = dispatch(this.state, command);
    if (!result.ok) assert.fail(`${JSON.stringify(command)}: ${result.error}`);
    assert.deepEqual(this.state, prior);
    const { state, events } = result;
    assert.deepEqual(state.history, [...prior.history, command]);
    assert.equal(state.seq, prior.seq + events.length);
    assert.ok(events.length <= 128);
    events.forEach((event, i) => {
      assert.equal(event.seq, prior.seq + i + 1);
      assert.equal(event.action, state.history.length);
      if (i) assert.deepEqual(event.before, events[i - 1].after);
    });
    const b = state.battle;
    if (b) {
      const ids = [...b.hand.filter(Boolean), ...b.draw, ...b.discard, ...b.spent, ...b.exiled];
      assert.deepEqual(ids.sort(), state.deck.map(c => c.id).sort(), "Each unburned card must occupy exactly one zone");
      const instances = [...state.deck, ...state.slots, ...b.ram].flatMap(item => item ? [item.id] : []);
      assert.equal(new Set(instances).size, instances.length, "Duplicate instance ID");
      assert.ok(b.cpu >= 0 && b.cpu <= b.capacity);
      assert.ok(b.played.length <= 20);
      assert.ok(b.ram.every(t => t.ttl > 0));
      assert.deepEqual(b.ram.map(t => t.slot), [0, 1, 2].filter(slot => b.ram.some(t => t.slot === slot)));
    }
    this.state = state;
    return events;
  }
}

type Loadout<T> = T | readonly [kind: T, patch: string];

function game(
  cards: Loadout<CardName>[],
  ports: (Loadout<ProcessName> | null)[] = [],
  protocol: Protocol = "ROOT",
  mode: Mode = "signal",
) {
  const { state } = newRun("edge-cases", mode);
  state.deck = [];
  state.slots.fill(null);
  state.battle = null;
  for (const card of cards) {
    if (typeof card === "string") addCard(state, card);
    else addCard(state, card[0]).patch = card[1];
  }
  ports.forEach((port, index) => {
    if (typeof port === "string") addPort(state, port, index);
    else if (port) addPort(state, port[0], index).patch = port[1];
  });
  if (state.network.nodes.some(n => n.kind === protocol)) {
    state.network.current = protocol;
    state.network.visited.push(protocol);
  }
  openBattle(new Transaction(state), protocol, true);
  return new Game(state);
}

function market(...stock: Offer[]) {
  const g = game([]);
  g.state.phase = "market";
  g.state.battle = null;
  g.state.stock = stock;
  return g;
}

check("fixed deals, repeated previews and rejected actions leave all streams idle", () => {
  const g = game(["BRIDGE", "INJECT", "CACHE", "GUARD", "BURST", "EJECT"], ["echo.sys"], "WATCHDOG");
  assert.deepEqual(g.state.rng, newRun("edge-cases").state.rng);
  const prior = structuredClone(g.state);
  const command: Command = { type: "PLAY", id: g.card("INJECT").id };
  for (let i = 0; i < 3; i++) {
    for (const card of handOf(g.state)) {
      assert.ok(card);
      legalTargets(g.state, card);
      playError(g.state, card);
    }
    for (const route of routes(g.state)) sendError(g.state, route);
    assert.ok(hasPlay(g.state));
    const hint = preview(g.state, command);
    assert.ok(hint.ok);
    assert.deepEqual(hint.sources, ["echo.sys"]);
    assert.equal(hint.after?.base, BigInt(24));
    assert.equal(hint.after?.cpu, 2);
    assert.equal(hint.draws, 0);
    assert.equal(hint.outcome, null);
    g.reject(send("DIRECT", "A"), /payload/i);
  }
  assert.deepEqual(g.state, prior);
  const events = g.step(command);
  assert.deepEqual(g.state.rng, prior.rng);
  assert.deepEqual(kinds(events), ["play", "base", "process", "copy", "base"]);
  assert.deepEqual(events.map(e => e.snapshot?.base), [0, 12, 12, 12, 24].map(BigInt));
  assert.deepEqual(events.at(-1)?.snapshot, g.battle);
  const lean = dispatch(prior, command, false);
  assert.ok(lean.ok);
  assert.deepEqual(lean.state, g.state);
  assert.ok(lean.events.every(e => !e.snapshot));
});

const costs: Record<FunctionName, [cpu: number, ram: number, credits: number]> = {
  INJECT: [1, 0, 16], AMPLIFY: [2, 0, 28], GUARD: [1, 0, 18], FORK: [1, 1, 24],
  CACHE: [1, 0, 20], FLUSH: [0, 0, 12], BUFFER: [1, 1, 20], MIRROR: [1, 1, 26],
  CLEAN: [1, 0, 18], BURST: [2, 0, 24], BRIDGE: [2, 1, 24], "ZERO DAY": [0, 0, 36],
  LOOP: [3, 0, 52], OVERCLOCK: [0, 1, 26], SPLICE: [1, 0, 22], RECURSE: [2, 0, 32],
  PARITY: [1, 0, 23], STACK: [1, 1, 26], CAPACITOR: [0, 1, 21], PRISM: [2, 1, 33],
  REDIRECT: [0, 0, 19], REBOOT: [1, 0, 22], EJECT: [0, 0, 19], SWARM: [1, 1, 30],
  RELOAD: [1, 0, 23], BEACON: [1, 1, 32], CHECKSUM: [1, 0, 32], FUSE: [0, 0, 25],
  DIVIDE: [2, 0, 25], LATCH: [0, 1, 24],
};

const portPrices: Record<ProcessName, number> = {
  "echo.sys": 40, "amp.sys": 48, "boost.sys": 56, "cell.sys": 52, "cache.sys": 32,
  "relay.sys": 40, "buffer.sys": 32, "cloak.sys": 44, "ghost.sys": 56, "clock.sys": 46,
  "stack.sys": 38, "prism.sys": 54, "mirror.sys": 58, "twin.sys": 44, "square.sys": 62,
  "clone.sys": 49,
};

function checkPrice(item: Offer, credits: number, port?: number) {
  const g = market(item);
  const command: Command = { type: "BUY", item, port };
  g.state.credits = credits - 1;
  g.reject(command, /1 CR/);
  g.state.credits = credits;
  const events = g.step(command);
  assert.equal(g.state.credits, 0);
  assert.equal(g.state.stats.spent, credits);
  assert.equal(events.at(-1)?.count, -credits);
  assert.deepEqual(g.state.sold, [item]);
  assert.equal(port === undefined ? g.state.deck[0]?.kind : g.state.slots[port]?.kind, item);
  g.reject(command, /unavailable/i);
}

function preparePlay(g: Game, kind: CardName): string[] {
  switch (kind) {
    case "RECURSE": g.battle.lastCopy = { ...g.state.deck[1] }; break;
    case "DIVIDE": g.battle.mult = BigInt(2); break;
    case "GUARD":
    case "LATCH": return [g.port(0)];
    case "FLUSH":
    case "EJECT": return [g.state.deck[1].id];
    case "BRIDGE":
    case "BEACON": return ["A"];
    case "CLEAN":
    case "SPLICE": return [allocate(new Transaction(g.state), "buffer", 2).id];
    case "REDIRECT": return [g.port(1)];
    case "REBOOT": g.battle.used[g.port(0)] = 1; return [g.port(0)];
  }
  return [];
}

function checkPlay(kind: CardName, cpu: number, ram: number, burn: boolean) {
  const migration = kind === "BRIDGE" || kind === "BEACON";
  const g = game([kind, "INJECT", "GUARD", "BURST", "PARITY", "CACHE"], ["echo.sys", "amp.sys"], migration ? "WATCHDOG" : "SCANNER");
  const targets = preparePlay(g, kind);
  const card = g.card(kind);
  const spec = cardSpec(card);
  assert.deepEqual([spec.cpu, spec.ram, spec.burn], [cpu, ram, burn]);
  const command: Command = { type: "PLAY", id: card.id, targets };
  const invalid = targets.length ? [[], [targets[0], targets[0]], ["missing"]] : [["unexpected"]];
  for (const bad of invalid) {
    assert.ok(playError(g.state, card, bad));
    g.reject({ ...command, targets: bad }, /target/i);
  }
  if (targets.length) g.reject({ type: "PLAY", id: card.id }, /target/i);
  if (cpu) {
    g.cpu = cpu - 1;
    g.reject(command, /LOW CPU/);
  }
  g.cpu = cpu;
  assert.equal(playError(g.state, card, targets), null);
  if (ram) {
    const full = new Game(structuredClone(g.state));
    const tx = new Transaction(full.state);
    for (let i = 0; i < 3; i++) allocate(tx, "buffer", 2);
    full.reject(command, /RAM FULL/);
  }
  const events = g.step(command);
  const paid = events[0];
  assert.equal(paid.kind, "play");
  assert.deepEqual([paid.before.cpu, paid.after.cpu], [cpu, 0]);
  assert.equal(sources(events, "temp").length, ram);
  assert.equal(g.state.stats.cards, 1);
  assert.deepEqual(g.battle.played, [kind]);
  assert.equal(g.battle.burns, Number(burn));
  assert.deepEqual(g.state.burned, burn ? [kind] : []);
  assert.equal(g.state.deck.some(c => c.id === card.id), !burn);
  if (burn) assert.deepEqual(kinds(events).slice(0, 2), ["play", "burn"]);
}

check("every catalog entry has an independent cost case", () => {
  assert.deepEqual([...functionNames].sort(), Object.keys(costs).sort());
  assert.deepEqual([...processNames].sort(), Object.keys(portPrices).sort());
});

for (const kind of functionNames) {
  check(kind + " cost, targets and zone changes", () => {
    const [cpu, ram, credits] = costs[kind];
    checkPrice(kind, credits);
    checkPlay(kind, cpu, ram, ["ZERO DAY", "BEACON", "FUSE"].includes(kind));
  });
}

for (const kind of processNames) {
  check(kind + " installation and PACK cost", () => {
    checkPrice(kind, portPrices[kind], 5);
    const packed = packName(kind);
    assert.equal(packed, kind.replace(".sys", "*").toUpperCase());
    assert.equal(unpack(packed), kind);
    checkPlay(packed, 0, 1, true);
  });
}

check("original, oldest fork, existing RAM and residents resolve in queue order", () => {
  const g = game(["STACK", "FORK", "BUFFER", ["INJECT", "DENSE"], "RECURSE"], ["echo.sys", "twin.sys"]);
  g.battle.order = [1, 0, 2, 3, 4, 5];
  g.cpu = 6;
  g.play("STACK");
  assert.equal(g.battle.base, BigInt(0));
  g.play("FORK");
  g.play("BUFFER");
  assert.equal(g.battle.base, BigInt(8));
  const events = g.play("INJECT");
  assert.deepEqual(sources(events, "base"), ["INJECT", "fork.tmp", "stack.tmp", "buffer.tmp", "echo.sys"]);
  assert.deepEqual(sources(events, "process"), ["fork.tmp", "stack.tmp", "buffer.tmp", "twin.sys", "echo.sys"]);
  assert.deepEqual(sources(events, "copy"), ["fork.tmp", "echo.sys"]);
  assert.deepEqual([g.battle.base, g.battle.mult, g.battle.cpu], [BigInt(72), BigInt(2), 2]);
  assert.equal(g.battle.activations, 7);
  const last = g.battle.lastCopy;
  const repeats = g.play("RECURSE");
  assert.deepEqual(sources(repeats, "copy"), ["RECURSE", "RECURSE"]);
  assert.deepEqual(sources(repeats, "process"), ["stack.tmp"]);
  assert.deepEqual(g.battle.lastCopy, last);
  assert.equal(g.battle.base, BigInt(112));
  assert.equal(g.battle.cpu, 0);
});

check("slot reuse does not let a younger FORK jump ahead of FAN OUT", () => {
  const g = game(["BUFFER", ["FORK", "FAN OUT"], "CLEAN", "FORK", "PARITY"]);
  g.cpu = 6;
  g.play("BUFFER");
  g.play("FORK");
  const [buffer, first] = g.battle.ram;
  g.play("CLEAN", buffer.id);
  g.play("FORK");
  const second = g.battle.ram[0];
  assert.equal(second.slot, 0);
  assert.notEqual(second.id, buffer.id);
  const events = g.play("PARITY");
  assert.deepEqual(events.filter(e => e.kind === "expire").map(e => e.id), [first.id]);
  assert.deepEqual(sources(events, "copy"), ["fork.tmp", "fork.tmp"]);
  assert.equal(g.battle.mult, BigInt(7));
  assert.deepEqual(g.battle.ram, [second]);
  assert.deepEqual(sources(g.end(), "expire"), ["fork.tmp"]);
});

check("SIEVE filters repeated names, permits free copies and resets at refresh", () => {
  const g = game(["FORK", ["INJECT", "LIGHT"], "INJECT"], ["echo.sys"], "SIEVE");
  assert.equal(g.battle.intent.action, "FILTER");
  g.play("FORK");
  const events = g.play("INJECT");
  assert.deepEqual(sources(events, "copy"), ["fork.tmp", "echo.sys"]);
  assert.equal(g.battle.base, BigInt(24));
  assert.equal(g.battle.cpu, 2);
  g.reject({ type: "PLAY", id: g.card("INJECT").id }, /SIEVE/);
  assert.equal(hasPlay(g.state), false);
  g.end();
  assert.equal(g.battle.intent.action, "TERMINATE");
  assert.deepEqual(g.battle.played, []);
  assert.deepEqual(sources(g.play("INJECT"), "copy"), ["echo.sys"]);
});

check("RECURSE needs a prior forkable card and does not consume an armed FORK", () => {
  const g = game(["RECURSE", "BURST", "FORK", "PARITY"], ["echo.sys"]);
  g.cpu = 6;
  g.reject({ type: "PLAY", id: g.card("RECURSE").id }, /forkable/i);
  assert.deepEqual(sources(g.play("BURST"), "process"), []);
  g.play("FORK");
  g.play("RECURSE");
  assert.equal(g.battle.base, BigInt(90));
  assert.equal(g.battle.ram[0].kind, "fork");
  g.battle.mult = BigInt(2);
  g.play("PARITY");
  assert.equal(g.battle.base, BigInt(126));
  assert.equal(g.battle.mult, BigInt(2));
});

check("BUFFER fires once per cycle and expires before cycle three", () => {
  const g = game(["BUFFER", "INJECT", "INJECT"]);
  g.play("BUFFER");
  g.play("INJECT");
  g.play("INJECT");
  assert.equal(g.battle.base, BigInt(30));
  g.end();
  assert.equal(g.battle.ram[0].ttl, 1);
  g.play("INJECT");
  assert.equal(g.battle.base, BigInt(48));
  assert.deepEqual(sources(g.end(), "expire"), ["buffer.tmp"]);
  g.play("INJECT");
  assert.equal(g.battle.base, BigInt(60));
});

check("DAEMON lives three cycles and SPLICE pays only the remaining ticks", () => {
  const g = game([["FORK", "DAEMON"], "SPLICE"]);
  g.play("FORK");
  const [daemon] = g.battle.ram;
  assert.equal(daemon.ttl, 3);
  g.end();
  const idle = new Game(structuredClone(g.state));
  idle.end();
  assert.equal(idle.battle.ram[0].ttl, 1);
  assert.deepEqual(sources(idle.end(), "expire"), ["fork.tmp"]);
  g.play("SPLICE", daemon.id);
  assert.deepEqual([g.battle.base, g.battle.mult, g.battle.ram.length], [BigInt(24), BigInt(2), 0]);
});

check("CLEAN releases heat without forgiving debt, and capacitors cannot rebank a point", () => {
  const g = game(["OVERCLOCK", "CLEAN", "CAPACITOR", "CAPACITOR", "INJECT"], [["cell.sys", "STEADY"], "buffer.sys"]);
  assert.equal(g.battle.cpu, 4);
  g.play("OVERCLOCK");
  assert.deepEqual([g.battle.cpu, g.battle.capacity, g.battle.debt], [6, 6, 1]);
  g.play("CLEAN", g.battle.ram[0].id);
  assert.equal(g.battle.debt, 1);
  g.play("CAPACITOR");
  g.play("CAPACITOR");
  g.play("INJECT");
  assert.equal(g.battle.cpu, 4);
  g.end();
  assert.deepEqual([g.battle.cpu, g.battle.debt, g.battle.carry], [7, 0, 0]);
  assert.equal(g.battle.base, BigInt(18));
  assert.deepEqual(g.battle.ram, []);
  g.cpu = 0;
  g.end();
  assert.deepEqual([g.battle.cpu, g.battle.base], [4, BigInt(18)]);
});

check("SWARM counts occupied slots before expiry and only for its two closes", () => {
  const g = game(["SWARM", "MIRROR", "FORK"]);
  g.play("SWARM");
  g.play("MIRROR");
  g.play("FORK");
  g.end();
  assert.equal(g.battle.base, BigInt(15));
  assert.deepEqual(g.battle.ram.map(t => [t.kind, t.ttl]), [["swarm", 1], ["mirror", 1]]);
  g.end();
  assert.equal(g.battle.base, BigInt(25));
  assert.deepEqual(g.battle.ram, []);
  g.end();
  assert.equal(g.battle.base, BigInt(25));
});

check("PRISM copies BURST once, gains MULT only with company, and MIRROR waits for AMPLIFY", () => {
  for (const paired of [false, true]) {
    const g = game(["PRISM", "MIRROR", "BURST", ["AMPLIFY", "GAIN"]]);
    g.cpu = 7;
    g.play("PRISM");
    if (paired) g.play("MIRROR");
    assert.deepEqual(sources(g.play("BURST"), "copy"), ["prism.tmp"]);
    assert.equal(g.battle.base, BigInt(60));
    assert.equal(g.battle.mult, BigInt(paired ? 2 : 1));
    g.play("AMPLIFY");
    assert.equal(g.battle.mult, BigInt(paired ? 5 : 3));
    assert.deepEqual(g.battle.ram, []);
  }
});

check("burns feed FUSE up to three, trigger clone after scaling and never return", () => {
  const g = game(["FUSE", "ZERO DAY", "FUSE", "FUSE", "INJECT"], ["clone.sys"]);
  g.cpu = 0;
  g.play("FUSE");
  assert.equal(g.battle.cpu, 1);
  assert.deepEqual(sources(g.play("ZERO DAY"), "mult"), ["clone.sys"]);
  assert.equal(g.battle.mult, BigInt(5));
  g.play("FUSE");
  g.play("FUSE");
  assert.equal(g.battle.cpu, 7);
  assert.equal(g.battle.mult, BigInt(7));
  assert.deepEqual(g.state.burned, ["FUSE", "ZERO DAY", "FUSE", "FUSE"]);
  const rng = { ...g.state.rng };
  g.end();
  assert.deepEqual(g.state.rng, rng);
  assert.deepEqual(g.battle.hand.filter(Boolean), [g.card("INJECT").id]);
  openBattle(new Transaction(g.state), "ROOT", true);
  assert.equal(g.battle.burns, 0);
  assert.deepEqual(g.state.deck.map(c => c.kind), ["INJECT"]);
});

const packTriggers: [process: ProcessName, plays: FunctionName[], base: number, mult: number, cpu: number][] = [
  ["echo.sys", ["INJECT"], 24, 1, 2],
  ["amp.sys", ["AMPLIFY"], 0, 3, 1],
  ["clock.sys", ["INJECT"], 12, 1, 3],
  ["stack.sys", ["BUFFER"], 8, 1, 2],
  ["prism.sys", ["BUFFER", "STACK"], 0, 2, 1],
  ["twin.sys", ["FORK", "INJECT"], 24, 2, 1],
  ["square.sys", ["INJECT", "BURST"], 42, 2, 0],
  ["clone.sys", ["FUSE"], 0, 2, 5],
];

for (const [kind, plays, base, mult, cpu] of packTriggers) {
  check(kind + " PACK fires exactly on its qualifying play", () => {
    const packed = packName(kind);
    const g = game([packed, ...plays]);
    g.play(packed);
    const [temp] = g.battle.ram;
    assert.deepEqual([temp.packed, temp.ttl, temp.unit], [kind, 1, "cycle"]);
    for (const [i, play] of plays.entries()) {
      const fork = g.battle.ram.find(t => t.kind === "fork");
      const events = g.play(play);
      const fired = i === plays.length - 1;
      const triggers = fired ? [kind.replace(".sys", ".tmp")] : [];
      const expired = fired ? [temp.id] : [];
      if (kind === "twin.sys" && fired) {
        assert.ok(fork);
        triggers.unshift("fork.tmp");
        expired.unshift(fork.id);
      }
      assert.deepEqual(sources(events, "process"), triggers);
      assert.deepEqual(events.filter(e => e.kind === "expire").map(e => e.id), expired);
    }
    assert.deepEqual([g.battle.base, g.battle.mult, g.battle.cpu], [BigInt(base), BigInt(mult), cpu]);
  });
}

check("CACHE* adds one draw after CACHE fills its own slot first", () => {
  const g = game(["CACHE*", "INJECT", "CACHE", "GUARD", "LOOP", "FORK", "PARITY", "BURST"]);
  g.play("CACHE*");
  g.play("INJECT");
  const hint = preview(g.state, { type: "PLAY", id: g.card("CACHE").id });
  assert.ok(hint.ok);
  assert.equal(hint.draws, 3);
  const events = g.play("CACHE");
  assert.deepEqual(events.filter(e => e.kind === "draw").map(e => [e.source, e.count]), [["CACHE", 2], ["cache.tmp", 1]]);
  assert.deepEqual(handOf(g.state).map(c => c?.kind), ["PARITY", "BURST", "FORK", "GUARD", "LOOP"]);
  assert.deepEqual(g.battle.ram, []);
});

check("CELL* holds RAM, BUFFER* saves even with no CPU and unused packets expire", () => {
  const g = game(["CELL*", "BUFFER*", "AMP*", "INJECT"]);
  g.cpu = 0;
  g.play("CELL*");
  assert.equal(g.battle.cpu, 1);
  g.play("BUFFER*");
  g.play("AMP*");
  assert.equal(g.battle.ram.length, 3);
  g.play("INJECT");
  const events = g.end();
  assert.deepEqual(sources(events, "expire"), ["cell.tmp", "buffer.tmp", "amp.tmp"]);
  assert.deepEqual([g.battle.base, g.battle.mult, g.battle.cpu], [BigInt(18), BigInt(1), 3]);
  g.end();
  assert.equal(g.battle.base, BigInt(18));
});

check("BOOST* and MIRROR* stack on one nonfinal close only", () => {
  const g = game(["MIRROR*", "BOOST*"]);
  g.play("MIRROR*");
  g.play("BOOST*");
  assert.equal(g.battle.mult, BigInt(1));
  assert.deepEqual(sources(g.end(), "scale"), ["boost.tmp", "mirror.tmp"]);
  assert.equal(g.battle.mult, BigInt(4));
  g.end();
  assert.equal(g.battle.mult, BigInt(4));
});

check("CLEAN cancels a queued CLOCK* reaction and its burned card cannot be replayed", () => {
  const g = game(["CLOCK*", "CLEAN"]);
  const card = g.card("CLOCK*");
  g.play("CLOCK*");
  const [clock] = g.battle.ram;
  assert.deepEqual(kinds(g.play("CLEAN", clock.id)), ["play", "expire"]);
  assert.equal(g.battle.cpu, 2);
  g.reject({ type: "PLAY", id: card.id });
  g.end();
  assert.deepEqual(g.battle.ram, []);
  assert.deepEqual(g.state.deck.map(c => c.kind), ["CLEAN"]);
});

check("CLOAK* takes the first single hit before resident cloak", () => {
  const g = game(["CLOAK*"], ["echo.sys", "amp.sys", "cloak.sys"], "SCANNER");
  g.play("CLOAK*");
  assert.deepEqual(sources(g.end(), "process"), ["cloak.tmp"]);
  assert.deepEqual(g.battle.once, []);
  assert.deepEqual(sources(g.end(), "process"), ["cloak.sys"]);
  assert.deepEqual(g.battle.once, [g.port(2)]);
  assert.deepEqual(g.battle.locked, {});
});

check("GHOST* saves one quarantined copy, then a later missed send erases it", () => {
  const g = game(["GHOST*"], [], "QUARANTINE", "deep");
  g.battle.base = BigInt(96);
  g.step(send("DIRECT", "B"));
  g.play("GHOST*");
  assert.deepEqual(sources(g.end(), "block"), ["GHOST"]);
  assert.equal(g.battle.hosts[1].payload, BigInt(96));
  assert.deepEqual(g.battle.ram, []);
  assert.deepEqual(sources(g.end(), "attack"), ["QUARANTINE"]);
  assert.equal(g.battle.hosts[1].payload, BigInt(0));
});

check("RELAY* powers one otherwise unaffordable link", () => {
  const g = game(["RELAY*", "BRIDGE"], [], "WATCHDOG");
  g.battle.base = BigInt(120);
  g.cpu = 2;
  g.play("BRIDGE", "A");
  g.reject(send("LINK", "A"), /1 CPU/);
  g.play("RELAY*");
  const events = g.step(send("LINK", "A"));
  assert.deepEqual(sources(events, "process"), ["relay.tmp"]);
  assert.equal(events.find(e => e.kind === "charge")?.after.cpu, 0);
  assert.deepEqual(g.battle.ram, []);
  assert.equal(g.battle.direct, 0);
});

check("resident prism registers a full slot even when STACK* immediately releases its own slot", () => {
  const g = game(["BUFFER", "STACK*", "FORK"], ["prism.sys"]);
  g.play("BUFFER");
  g.play("STACK*");
  const events = g.play("FORK");
  assert.equal(events.find(e => e.kind === "temp")?.snapshot?.ram.length, 3);
  assert.equal(g.battle.base, BigInt(8));
  assert.equal(g.battle.mult, BigInt(2));
  assert.equal(g.battle.ram.length, 2);
});

check("a BOOST* played after final CPU depletion still fires at close without repeating boost.sys", () => {
  const g = game(["GUARD", "BURST", "BOOST*"], ["boost.sys"], "SIEVE");
  g.end();
  g.play("GUARD", g.port(0));
  g.play("BURST");
  g.play("BOOST*");
  g.end();
  assert.equal(g.battle.mult, BigInt(4));
  assert.equal(g.state.report?.status, "INFECTED");
});

check("FLUSH replaces the selected slot, RELOAD prefers its own, neither draws this cycle's spent cards", () => {
  const g = game(["FLUSH", "INJECT", "GUARD", "LOOP", "RELOAD", "FUSE", "BURST", "DIVIDE"]);
  const ids = g.state.deck.map(c => c.id);
  const rng = { ...g.state.rng };
  assert.deepEqual(legalTargets(g.state, g.card("FLUSH")), ids.slice(1, 5).map(id => [id]));
  for (const id of [ids[0], ids[5]]) g.reject({ type: "PLAY", id: ids[0], targets: [id] });
  g.play("FLUSH", ids[2]);
  assert.deepEqual(g.battle.hand, [null, ids[1], ids[5], ids[3], ids[4]]);
  assert.deepEqual(g.battle.marks, ["PLAYED", "EMPTY", "EMPTY", "EMPTY", "EMPTY"]);
  g.reject({ type: "PLAY", id: ids[2] }, /hand/i);
  assert.deepEqual(kinds(g.play("RELOAD")), ["play", "discard", "draw"]);
  assert.deepEqual(g.battle.hand, [ids[7], null, null, null, ids[6]]);
  assert.deepEqual([...g.battle.spent].sort(), ids.slice(0, 6).sort());
  assert.deepEqual(g.state.rng, rng);
});

check("exiles stay out through repeated partial reshuffles and return only next battle", () => {
  const g = game(["EJECT", "BURST", ["GUARD", "PASSIVE"], ["AMPLIFY", "PULSE"], "ZERO DAY", "CACHE", "FUSE"], ["echo.sys"]);
  const ids = g.state.deck.map(c => c.id);
  g.play("EJECT", ids[1]);
  assert.equal(g.battle.cpu, 4);
  g.play("GUARD", g.port(0));
  g.play("AMPLIFY");
  assert.equal(g.battle.cpu, 3);
  assert.equal(g.battle.mult, BigInt(2));
  g.play("ZERO DAY");
  assert.deepEqual(g.battle.marks, ["PLAYED", "EXILED", "EXILED", "EXILED", "BURNED"]);
  const rng = { ...g.state.rng };
  for (let i = 0; i < 4; i++) {
    g.end();
    assert.deepEqual(g.battle.exiled, ids.slice(1, 4));
    assert.deepEqual(g.battle.hand.filter(Boolean).sort(), [ids[0], ids[5], ids[6]].sort());
    assert.deepEqual(g.battle.draw, []);
    assert.deepEqual(g.battle.discard, []);
    g.reject({ type: "PLAY", id: ids[5] }, /draw/i);
  }
  assert.notEqual(g.state.rng.draw, rng.draw);
  assert.deepEqual({ ...g.state.rng, draw: rng.draw }, rng);
  openBattle(new Transaction(g.state), "ROOT", true);
  assert.deepEqual(g.battle.exiled, []);
  assert.deepEqual(g.battle.hand, [...ids.slice(0, 4), ids[5]]);
});

check("CACHE crosses a pile boundary, shuffles only old discard and leaves an undrawn tail", () => {
  const g = game(["AMPLIFY", "GUARD", "FORK", "MIRROR", "PARITY", "INJECT", "FUSE", ["CACHE", "PREFETCH"], "STACK", "BURST", "CLEAN"]);
  const ids = g.state.deck.map(c => c.id);
  const before = { ...g.state.rng };
  g.end();
  assert.deepEqual(g.state.rng, before);
  g.play("INJECT");
  g.play("FUSE");
  const command: Command = { type: "PLAY", id: ids[7] };
  const hint = preview(g.state, command);
  assert.ok(hint.ok);
  assert.equal(hint.draws, 3);
  assert.deepEqual(g.state.rng, before);
  const repeated = new Game(structuredClone(g.state));
  const events = g.step(command);
  assert.deepEqual(repeated.step(command), events);
  assert.deepEqual(repeated.state, g.state);
  assert.equal(g.battle.hand[2], ids[10]);
  assert.equal(g.battle.draw.length, 3);
  assert.deepEqual([...g.battle.hand.slice(0, 2), ...g.battle.draw].sort(), ids.slice(0, 5).sort());
  assert.deepEqual(g.battle.spent, [ids[5], ids[7]]);
  assert.notEqual(g.state.rng.draw, before.draw);
  assert.deepEqual({ ...g.state.rng, draw: before.draw }, before);
});

check("a full hand caps cache and forked draws without shuffling the next pile", () => {
  const g = game(["FORK", "CACHE", "INJECT", "PARITY", "BURST", "GUARD", "LOOP", "AMPLIFY"], ["cache.sys"]);
  const rng = { ...g.state.rng };
  g.play("FORK");
  const events = g.play("CACHE");
  assert.deepEqual(events.filter(e => e.kind === "draw").map(e => e.count), [2, 0, 0]);
  assert.deepEqual(g.battle.draw, [g.state.deck[7].id]);
  assert.deepEqual(g.state.rng, rng);
});

check("exhausted decks cannot draw from the current hand or offer empty swaps", () => {
  for (const kind of ["CACHE", "FLUSH", "RELOAD"] as const) {
    const g = game([kind, "INJECT"]);
    g.reject({ type: "PLAY", id: g.card(kind).id, targets: kind === "FLUSH" ? [g.card("INJECT").id] : [] }, /draw/i);
  }
  for (const kind of ["EJECT", "GUARD", "CLEAN", "SPLICE", "REDIRECT", "REBOOT", "BEACON", "BRIDGE", "LATCH"] as const) {
    const g = game([kind]);
    assert.deepEqual(legalTargets(g.state, g.card(kind)), [], kind);
    assert.equal(hasPlay(g.state), false, kind);
    g.reject({ type: "PLAY", id: g.card(kind).id });
  }
});

check("excluded ports stay invalid and CLEAN cannot release a replacement in the same RAM slot", () => {
  const g = game(["LATCH", "GUARD", "CLEAN", "SPLICE", "BUFFER"], ["amp.sys", "echo.sys", "boost.sys"], "SCANNER");
  const [amp, echo, boost] = [g.port(0), g.port(1), g.port(2)];
  g.battle.locked[boost] = 2;
  assert.deepEqual(legalTargets(g.state, g.card("GUARD")), [[echo], [amp]]);
  g.play("LATCH", echo);
  const latch = g.battle.ram[0];
  assert.deepEqual(legalTargets(g.state, g.card("GUARD")), [[amp]]);
  assert.deepEqual(legalTargets(g.state, g.card("CLEAN")), [[boost], [latch.id]]);
  for (const target of [echo, boost, latch.id]) g.reject({ type: "PLAY", id: g.card("GUARD").id, targets: [target] });
  for (const target of [amp, echo]) g.reject({ type: "PLAY", id: g.card("CLEAN").id, targets: [target] });
  g.play("SPLICE", latch.id);
  assert.deepEqual(g.battle.shields, {});
  g.play("BUFFER");
  assert.equal(g.battle.ram[0].slot, latch.slot);
  g.reject({ type: "PLAY", id: g.card("CLEAN").id, targets: [latch.id] });
  g.play("CLEAN", boost);
  assert.deepEqual(g.battle.locked, {});
});

check("REBOOT restores one used active port, cannot rearm a locked or unused port", () => {
  const g = game(["INJECT", "INJECT", "REBOOT", "INJECT"], ["echo.sys", "amp.sys"]);
  const id = g.port(0);
  g.cpu = 4;
  g.play("INJECT");
  g.play("INJECT");
  assert.equal(g.battle.base, BigInt(36));
  const reboot = g.card("REBOOT");
  assert.deepEqual(legalTargets(g.state, reboot), [[id]]);
  g.reject({ type: "PLAY", id: reboot.id, targets: [g.port(1)] });
  g.battle.locked[id] = 1;
  g.reject({ type: "PLAY", id: reboot.id, targets: [id] });
  delete g.battle.locked[id];
  g.play("REBOOT", id);
  g.play("INJECT");
  assert.equal(g.battle.base, BigInt(60));
});

check("SCANNER redirects one lock, skips offline reactions and refreshes the old target", () => {
  const g = game(["REDIRECT", "INJECT"], ["echo.sys", "amp.sys", "boost.sys"], "SCANNER");
  const [echo, amp, boost] = [g.port(0), g.port(1), g.port(2)];
  assert.deepEqual(g.battle.intent.targets, [echo]);
  assert.deepEqual(legalTargets(g.state, g.card("REDIRECT")), [[amp], [boost]]);
  g.reject({ type: "PLAY", id: g.card("REDIRECT").id, targets: [echo] });
  g.play("REDIRECT", boost);
  g.end();
  assert.deepEqual(g.battle.locked, { [boost]: 1 });
  assert.deepEqual(g.battle.intent.targets, [amp]);
  g.play("REDIRECT", echo);
  g.end();
  assert.deepEqual(g.battle.locked, { [echo]: 1 });
  assert.deepEqual(sources(g.play("INJECT"), "skip"), ["echo.sys"]);
  assert.equal(g.battle.base, BigInt(12));
});

check("LATCH shields two successive SCANNER hits, then expires", () => {
  const g = game(["LATCH"], ["echo.sys"], "SCANNER");
  g.play("LATCH", g.port(0));
  for (const mult of [2, 3]) {
    assert.deepEqual(sources(g.end(), "block"), ["LATCH"]);
    assert.equal(g.battle.mult, BigInt(mult));
    assert.deepEqual(g.battle.locked, {});
  }
  assert.deepEqual(g.battle.shields, {});
  assert.deepEqual(g.battle.ram, []);
});

check("FIREWALL isolates the majority for two cycles, bypasses cloak and switches sides", () => {
  const g = game([["GUARD", "COUNTER"]], ["echo.sys", "cloak.sys", "amp.sys", "boost.sys"], "FIREWALL");
  const [echo, cloak, amp, boost] = [g.port(0), g.port(1), g.port(2), g.port(3)];
  assert.deepEqual(g.battle.intent.targets, [echo, cloak, amp]);
  g.play("GUARD", amp);
  assert.deepEqual(sources(g.end(), "block"), ["COUNTER"]);
  assert.equal(g.battle.base, BigInt(18));
  assert.deepEqual(g.battle.locked, { [echo]: 2, [cloak]: 2 });
  assert.equal(g.battle.intent.action, "IDLE");
  g.end();
  assert.deepEqual(g.battle.locked, { [echo]: 1, [cloak]: 1 });
  g.end();
  assert.deepEqual(g.battle.locked, {});
  assert.deepEqual(g.battle.intent.targets, [boost]);
  g.end();
  assert.deepEqual(g.battle.locked, { [boost]: 2 });
});

check("GARBAGE COLLECTOR marks newest IDs, skips a freed target and leaves fresh RAM intact", () => {
  const g = game(["STACK", "BUFFER", "MIRROR", "CLEAN", "SWARM"], [], "GARBAGE COLLECTOR");
  g.play("STACK");
  g.play("BUFFER");
  g.play("MIRROR");
  const [stack, buffer, mirror] = g.battle.ram;
  assert.deepEqual(sources(g.end(), "skip"), ["GARBAGE COLLECTOR"]);
  assert.deepEqual(g.battle.intent.targets, [mirror.id, buffer.id]);
  g.play("CLEAN", mirror.id);
  g.play("SWARM");
  const swarm = g.battle.ram[2];
  const events = g.end();
  assert.deepEqual(sources(events, "skip"), ["GARBAGE COLLECTOR"]);
  assert.deepEqual(events.filter(e => e.kind === "attack").map(e => e.id), [buffer.id]);
  assert.deepEqual(events.filter(e => e.kind === "expire").map(e => e.id), [buffer.id, stack.id]);
  assert.deepEqual(g.battle.ram.map(t => t.id), [swarm.id]);
});

check("CORRUPTOR inverts the first cache bonus only, CLEAN restores it and GUARD prevents it", () => {
  const g = game(["GUARD", "CLEAN", "INJECT", "BURST", "FORK", "INJECT", "INJECT", "CACHE", "CACHE", "CLEAN",
    "BURST", "BURST", "FORK", "MIRROR", "STACK"], ["cache.sys"], "CORRUPTOR");
  const id = g.port(0);
  const guarded = new Game(structuredClone(g.state));
  guarded.play("GUARD", id);
  assert.deepEqual(sources(guarded.end(), "block"), ["GUARD"]);
  assert.deepEqual(guarded.battle.corrupt, {});
  g.end();
  assert.deepEqual(g.battle.corrupt, { [id]: 2 });
  const clean = new Game(structuredClone(g.state));
  clean.play("CLEAN", id);
  clean.play("INJECT");
  assert.deepEqual(clean.battle.corrupt, {});
  assert.deepEqual(clean.play("CACHE").filter(e => e.kind === "draw").map(e => e.count), [2, 1]);
  g.cpu = 4;
  g.play("INJECT");
  g.play("INJECT");
  assert.deepEqual(g.play("CACHE").filter(e => e.kind === "draw").map(e => e.count), [1]);
  assert.deepEqual(g.play("CACHE").filter(e => e.kind === "draw").map(e => e.count), [2]);
  g.end();
  assert.deepEqual(g.battle.corrupt, { [id]: 1 });
  g.end();
  assert.deepEqual(g.battle.corrupt, {});
});

check("SCHEDULER rotates only the chosen branch and accepts protection or cross-branch redirection", () => {
  const g = game(["GUARD", "REDIRECT"], ["boost.sys", "mirror.sys", "echo.sys", "amp.sys"], "SCHEDULER");
  assert.deepEqual(g.battle.intent.targets, [g.port(0)]);
  const guard = new Game(structuredClone(g.state));
  guard.play("GUARD", guard.port(0));
  guard.end();
  assert.deepEqual(guard.battle.order, [0, 1, 2, 3, 4, 5]);
  const redirect = new Game(structuredClone(g.state));
  redirect.play("REDIRECT", redirect.port(3));
  assert.equal(redirect.battle.intent.side, 1);
  redirect.end();
  assert.deepEqual(redirect.battle.order, [0, 1, 2, 4, 5, 3]);
  const rng = { ...g.state.rng };
  g.end();
  assert.deepEqual(g.battle.order, [1, 2, 0, 3, 4, 5]);
  assert.deepEqual(g.battle.intent.targets, [g.port(1)]);
  assert.notEqual(g.state.rng.intent, rng.intent);
  assert.deepEqual({ ...g.state.rng, intent: rng.intent, draw: rng.draw }, rng);
});

check("LEECH drains up to two CPU before banking, increasing the threshold by twelve each", () => {
  for (const [cpu, drained, target, bank] of [[0, 0, 500, 0], [1, 1, 512, 0], [2, 2, 524, 0], [3, 2, 524, 6]]) {
    const g = game([], ["buffer.sys"], "LEECH");
    g.cpu = cpu;
    const hit = g.end().find(e => e.kind === "attack");
    assert.equal(hit?.count, drained);
    assert.equal(hit?.after.cpu, cpu - drained);
    assert.deepEqual([g.battle.threshold, g.battle.base], [BigInt(target), BigInt(bank)]);
  }
});

check("KERNEL removes outer cards once and keeps a three-slot hand through reshuffle", () => {
  const g = game(["INJECT", "FORK", "MIRROR", "STACK", "AMPLIFY", "BURST", "CLEAN", "GUARD"], [], "KERNEL");
  const ids = g.state.deck.map(c => c.id);
  assert.deepEqual(g.battle.hand, ids.slice(1, 4));
  assert.deepEqual(g.battle.spent, [ids[0], ids[4]]);
  assert.equal(g.battle.intent.action, "LIMIT");
  g.end();
  assert.deepEqual(g.battle.hand, ids.slice(5));
  assert.deepEqual(g.battle.discard.slice(0, 2), [ids[0], ids[4]]);
  g.end();
  assert.equal(g.battle.hand.length, 3);
  assert.equal(g.battle.marks.length, 3);
});

check("SEND rejects nonexistent, duplicate, unlinked, undercharged and unaffordable routes atomically", () => {
  const ordinary = game([]);
  ordinary.reject(send("DIRECT", "A"));
  const g = game(["BRIDGE"], [], "WATCHDOG");
  g.reject({ type: "OVERLOAD" });
  g.battle.base = BigInt(119);
  g.reject(send("DIRECT", "A"), /1 more payload/i);
  g.battle.base = BigInt(120);
  for (const command of [send("DIRECT"), send("DIRECT", "A", "A"), send("DIRECT", "B", "A"),
    send("LINK", "A"), send("RELAY", "A"), send("LINK", "A", "B")]) {
    g.reject(command, /route/i);
  }
  g.play("BRIDGE", "B");
  assert.deepEqual(routes(g.state).map(r => [r.command, r.cost]), [
    [send("LINK", "B"), 1], [send("DIRECT", "A"), 3], [send("DIRECT", "B"), 3],
  ]);
  g.reject(send("DIRECT", "A"), /3 CPU/);
  g.reject(send("LINK", "A"));
  g.reject(send("RELAY", "B"));
  const events = g.step(send("LINK", "B"));
  assert.equal(events.find(e => e.kind === "charge")?.after.cpu, 0);
  assert.deepEqual(g.battle.hosts.map(h => h.payload), [BigInt(0), BigInt(120)]);
  assert.deepEqual(routes(g.state).map(r => r.command), [send("DIRECT", "A")]);
  g.reject(send("DIRECT", "B"));
  g.reject(send("LINK", "B"));
  g.reject({ type: "PLAY", id: g.card("BRIDGE").id, targets: ["B"] });
});

check("WATCHDOG purges the source and rejects survival with just one full copy", () => {
  const g = game(["BEACON"], [], "WATCHDOG");
  g.battle.base = BigInt(120);
  g.step(send("DIRECT", "A"));
  assert.deepEqual([g.battle.direct, g.battle.pulses, g.battle.source], [1, 1, true]);
  g.end();
  g.end();
  g.play("BEACON", "B");
  const events = g.end();
  assert.deepEqual(kinds(events).slice(-4), ["erase", "boot", "boot", "lose"]);
  assert.deepEqual(g.battle.hosts.map(h => h.online), [true, false]);
  assert.deepEqual([g.battle.source, g.state.stats.copies, g.state.credits], [false, 1, 64]);
  assert.deepEqual(g.battle.ram, []);
  assert.deepEqual(routes(g.state), []);
  assert.equal(g.state.report?.status, "HALTED");
  g.reject(send("DIRECT", "B"));
  g.step({ type: "NEXT" });
  assert.equal(g.state.phase, "complete");
});

check("CLEAN and SPLICE immediately invalidate a free relay and its former link", () => {
  const g = game(["RELAY*", "BRIDGE", "CLEAN", "SPLICE"], [], "WATCHDOG");
  g.cpu = 4;
  g.battle.base = BigInt(120);
  g.play("RELAY*");
  g.play("BRIDGE", "A");
  const [relay, bridge] = g.battle.ram;
  const link = routes(g.state).find(r => r.command.mode === "LINK");
  assert.ok(link);
  assert.equal(link.cost, 0);
  g.play("CLEAN", relay.id);
  assert.equal(routes(g.state).find(r => r.command.mode === "LINK")?.cost, 1);
  g.play("SPLICE", bridge.id);
  assert.deepEqual([g.battle.base, g.battle.mult], [BigInt(132), BigInt(2)]);
  assert.ok(routes(g.state).every(r => r.command.mode === "DIRECT"));
  g.reject(link.command, /route/i);
});

check("PERSIST counts pulses, retargets the empty host and supports consecutive quarantine sends", () => {
  const g = game([["BRIDGE", "PERSIST"], "BEACON"], [], "QUARANTINE", "deep");
  g.battle.base = BigInt(101);
  g.play("BRIDGE", "A");
  assert.deepEqual(legalTargets(g.state, g.card("BEACON")), [["B"]]);
  g.end();
  assert.deepEqual(g.battle.ram.map(t => [t.unit, t.ttl, t.target]), [["pulse", 2, "A"]]);
  g.step(send("LINK", "A"));
  assert.deepEqual(g.battle.ram.map(t => [t.ttl, t.target]), [[1, "B"]]);
  assert.deepEqual(g.battle.intent.targets, ["A"]);
  assert.deepEqual(legalTargets(g.state, g.card("BEACON")), []);
  const events = g.step(send("LINK", "B"));
  assert.deepEqual(kinds(events), ["charge", "store", "expire", "erase", "boot", "boot", "win", "reward"]);
  assert.deepEqual(g.battle.hosts.map(h => h.payload), [BigInt(101), BigInt(101)]);
  assert.deepEqual([g.battle.pulses, g.state.stats.copies, g.state.credits], [2, 2, 120]);
  assert.equal(g.state.report?.status, "MIGRATED");
  g.step({ type: "NEXT" });
  assert.equal(g.state.phase, "inherit");
  for (const host of ["A", "B"] as const) {
    const child = new Game(structuredClone(g.state));
    child.step({ type: "INHERIT", host });
    assert.equal(child.state.network.number, 5);
    assert.equal(child.state.stats.inherited, host);
    assert.equal(child.state.battle, null);
    assert.equal(child.state.report, null);
    assert.deepEqual([child.state.phase, child.state.credits, child.state.patches],
      host === "A" ? ["market", 152, 0] : ["compiler", 120, 3]);
    child.reject({ type: "INHERIT", host });
  }
});

check("TWIN LINK requires two free slots and distinct targets, BROADCAST stores two full copies", () => {
  const g = game(["BUFFER", "STACK", "CLEAN", ["BRIDGE", "TWIN LINK"]], [["relay.sys", "BROADCAST"]], "NETWORK SPLIT", "deep");
  g.cpu = 5;
  g.play("BUFFER");
  g.play("STACK");
  const card = g.card("BRIDGE");
  assert.deepEqual(legalTargets(g.state, card), [["A", "B"]]);
  g.reject({ type: "PLAY", id: card.id, targets: ["A", "B"] }, /NEED 2.*FREE 1/);
  g.play("CLEAN", g.battle.ram[0].id);
  for (const targets of [["A"], ["A", "A"], ["A", "B", "A"]]) g.reject({ type: "PLAY", id: card.id, targets });
  g.play("BRIDGE", "B", "A");
  assert.deepEqual([g.battle.ram.length, g.battle.cpu], [3, 0]);
  assert.deepEqual(routes(g.state).map(r => r.cost), [0, 0, 0, 3, 3]);
  const full = BigInt("900719925474099312345");
  g.battle.base = full;
  g.reject(send("LINK", "B", "B"));
  g.reject(send("RELAY", "A", "B"));
  g.step(send("LINK", "B", "A"));
  assert.deepEqual(g.battle.hosts.map(h => h.payload), [full, full]);
  assert.deepEqual([g.battle.pulses, g.battle.direct, g.state.stats.copies], [1, 0, 2]);
  assert.deepEqual([g.state.report?.status, g.state.report?.reward], ["MIGRATED", 64]);
});

check("LONG RANGE stores only at the destination, NETWORK SPLIT drains both source registers", () => {
  const g = game(["BRIDGE"], [["relay.sys", "LONG RANGE"]], "NETWORK SPLIT", "deep");
  g.battle.base = BigInt(32);
  g.battle.mult = BigInt(3);
  g.play("BRIDGE", "A");
  g.reject(send("RELAY", "A"));
  g.reject(send("LINK", "B"));
  assert.equal(routes(g.state).find(r => r.command.mode === "RELAY")?.cost, 0);
  const events = g.step(send("RELAY", "B"));
  assert.equal(events.find(e => e.kind === "charge")?.via, "A");
  assert.deepEqual(sources(events, "attack"), ["NETWORK SPLIT"]);
  assert.deepEqual(g.battle.hosts.map(h => h.payload), [BigInt(0), BigInt(96)]);
  assert.deepEqual([g.battle.base, g.battle.mult], [BigInt(0), BigInt(1)]);
  assert.deepEqual(g.battle.ram.map(t => [t.target, t.ttl]), [["A", 1]]);
  g.reject(send("DIRECT", "A"), /96 more payload/i);
  g.reject(send("LINK", "A"), /96 more payload/i);
  g.battle.base = BigInt(96);
  g.cpu = 0;
  g.step(send("LINK", "A"));
  assert.equal(g.state.report?.status, "MIGRATED");
});

check("LONG RANGE preserves the intermediate link for one more pulse only in new runs", () => {
  for (const rules of [2, 3] as const) {
    const g = game(["BEACON"], [["relay.sys", "LONG RANGE"]], "QUARANTINE", "deep");
    g.state.rules = rules;
    g.battle.base = BigInt(96);
    g.play("BEACON", "B");
    const events = g.step(send("RELAY", "A"));
    assert.deepEqual(events.find(e => e.kind === "store")?.targets, ["A"]);
    assert.equal(events.find(e => e.kind === "charge")?.via, "B");
    assert.equal(g.battle.ram.length, rules === 3 ? 1 : 0);
    g.cpu = 0;
    if (rules === 2) g.reject(send("LINK", "B"));
    else {
      g.step(send("LINK", "B"));
      assert.deepEqual([g.battle.pulses, g.battle.direct, g.battle.ram.length], [2, 0, 0]);
      assert.equal(g.state.report?.status, "MIGRATED");
    }
  }
});

check("BEACON is free to use and DIRECT bypass still consumes every one-pulse link", () => {
  const g = game(["BRIDGE", "BEACON"], [], "WATCHDOG");
  g.battle.base = BigInt(120);
  g.play("BRIDGE", "A");
  g.play("BEACON", "B");
  const direct = new Game(structuredClone(g.state));
  direct.end();
  const events = direct.step(send("DIRECT", "A"));
  assert.equal(events.find(e => e.kind === "charge")?.after.cpu, 0);
  assert.deepEqual(sources(events, "expire"), ["bridge.A", "beacon.B"]);
  g.reject(send("LINK", "A", "B"));
  g.reject(send("LINK", "A"), /1 CPU/);
  g.step(send("LINK", "B"));
  assert.deepEqual(g.battle.ram, []);
  assert.equal(g.battle.hosts[1].payload, BigInt(120));
  assert.deepEqual(g.state.burned, ["BEACON"]);
});

check("sendError allows an early DIRECT whose closing BOOST* reaches the threshold", () => {
  const g = game(["BOOST*"], [], "WATCHDOG");
  g.battle.base = BigInt(60);
  g.play("BOOST*");
  const route = routes(g.state)[0];
  const error = sendError(g.state, route);
  g.step(route.command);
  assert.equal(g.battle.hosts[0].payload, BigInt(120));
  assert.equal(error, null);
});

check("sendError rejects an undercharged final DIRECT just like dispatch", () => {
  const g = game([], ["boost.sys"], "WATCHDOG");
  g.end();
  g.end();
  g.end();
  g.battle.base = BigInt(59);
  const route = routes(g.state)[0];
  g.reject(route.command, /2 more payload/i);
  assert.ok(sendError(g.state, route));
});

check("failed final transfers roll back all closing effects and leave a single boost for END", () => {
  const g = game(["SWARM", "BOOST*"], ["boost.sys", "mirror.sys"], "WATCHDOG");
  g.end();
  g.end();
  g.end();
  g.battle.base = BigInt(4);
  g.cpu = 4;
  g.play("SWARM");
  g.play("BOOST*");
  g.reject(send("DIRECT", "A"), /8 more payload/);
  assert.deepEqual([g.battle.cpu, g.battle.pulses, g.battle.armed], [3, 0, false]);
  const events = g.end();
  assert.deepEqual(sources(events, "scale"), ["boost.tmp", "boost.sys", "mirror.sys"]);
  assert.equal(payload(g.battle), BigInt(112));
  assert.equal(g.state.report?.status, "HALTED");
});

check("twenty real HOT SWAP plays are legal, the twenty-first is atomic and refresh resets the limit", () => {
  const g = game(Array.from({ length: 26 }, () => ["CACHE", "HOT SWAP"]));
  g.cpu = 0;
  const rng = { ...g.state.rng };
  for (let i = 0; i < 20; i++) {
    assert.ok(hasPlay(g.state));
    g.step({ type: "PLAY", id: g.battle.hand[0]! });
  }
  assert.equal(g.battle.played.length, 20);
  assert.equal(g.battle.draw.length, 1);
  assert.deepEqual(g.state.rng, rng);
  assert.equal(hasPlay(g.state), false);
  g.reject({ type: "PLAY", id: g.battle.hand[0]! }, /play limit/i);
  g.end();
  assert.ok(hasPlay(g.state));
  g.play("CACHE");
  assert.equal(g.state.stats.cards, 21);
});

check("transaction accepts 128 queued effects in FIFO order and rejects the 129th enqueue or event", () => {
  const g = game([]);
  const tx = new Transaction(g.state, false);
  const emit = (i: number) => tx.emit("process", "queue", String(i), { count: i });
  for (let i = 0; i < 128; i++) tx.enqueue(() => emit(i));
  assert.throws(() => tx.enqueue(() => emit(128)), Rejection);
  assert.equal(tx.events.length, 0);
  tx.resolve();
  assert.deepEqual(tx.events.map(e => e.count), Array.from({ length: 128 }, (_, i) => i));
  assert.throws(() => emit(128), Rejection);
  tx.resolve();
  assert.equal(tx.events.length, 128);
});

check("an oversized circuit aborts the whole PLAY without leaking partial scores or history", () => {
  const g = game(["LOOP"], ["echo.sys"]);
  g.battle.order = Array(64).fill(0);
  g.reject({ type: "PLAY", id: g.card("LOOP").id }, /effect limit/i);
});

check("LOOP needs an online port, skips locked ports and runs only once per battle", () => {
  const g = game(["LOOP", "LOOP"], ["amp.sys", "prism.sys", "twin.sys"]);
  g.battle.locked = { [g.port(0)]: 1, [g.port(1)]: 1, [g.port(2)]: 1 };
  g.reject({ type: "PLAY", id: g.card("LOOP").id }, /active circuits/i);
  delete g.battle.locked[g.port(0)];
  delete g.battle.locked[g.port(1)];
  assert.deepEqual(sources(g.play("LOOP"), "process"), ["amp.sys", "prism.sys"]);
  assert.deepEqual([g.battle.passes, g.battle.base, g.battle.mult], [1, BigInt(6), BigInt(3)]);
  g.end();
  g.reject({ type: "PLAY", id: g.card("LOOP").id }, /already/i);
});

check("six resonant slots scale an odd unsafe integer exactly for six passes, losing one breaks resonance", () => {
  const ports: ProcessName[] = ["echo.sys", "prism.sys", "mirror.sys", "twin.sys", "square.sys", "clone.sys"];
  const g = game(["LOOP"], ports);
  g.battle.base = BigInt(3);
  g.battle.mult = BigInt("9007199254740993");
  const locked = new Game(structuredClone(g.state));
  locked.battle.locked[locked.port(5)] = 1;
  assert.deepEqual(sources(locked.play("LOOP"), "process"), ports.slice(0, 5));
  assert.equal(locked.battle.passes, 1);
  const events = g.play("LOOP");
  assert.deepEqual(sources(events, "process"), Array(6).fill(ports).flat());
  assert.deepEqual(sources(events, "overflow"), ["LOOP"]);
  assert.deepEqual([g.battle.passes, g.battle.activations, g.state.stats.activations], [6, 36, 36]);
  assert.equal(g.battle.mult, BigInt("5139781972014545716510627725312"));
  const peak = BigInt("15419345916043637149531883175936");
  assert.equal(payload(g.battle), peak);
  assert.equal(g.state.stats.peak, peak);
  assert.equal(g.battle.bestSource, "clone.sys");
  assert.equal(g.battle.bestGain, peak / BigInt(2));
});

check("DIVIDE rounds up odd MULT without floating point loss or rounding BASE", () => {
  const g = game(["DIVIDE"]);
  g.reject({ type: "PLAY", id: g.card("DIVIDE").id }, /2 MULT/);
  g.battle.mult = BigInt("9007199254740995");
  g.battle.base = BigInt(7);
  const events = g.play("DIVIDE");
  assert.deepEqual(kinds(events), ["play", "mult", "base"]);
  assert.equal(g.battle.mult, BigInt("4503599627370498"));
  assert.equal(g.battle.base, BigInt("108086391056891935"));
});

check("CHECKSUM doubles only on positive multiples of 24, including beyond safe integer range", () => {
  for (const [base, result, mult] of [
    ["0", "12", 1], ["23", "35", 1], ["24", "24", 2],
    ["216172782113783832", "216172782113783832", 2],
    ["216172782113783833", "216172782113783845", 1],
  ] as const) {
    const g = game(["CHECKSUM"]);
    g.battle.base = BigInt(base);
    g.play("CHECKSUM");
    assert.deepEqual([g.battle.base, g.battle.mult], [BigInt(result), BigInt(mult)]);
  }
});

check("OVERLOAD respects a one-point shortfall, grants the exact reward once and locks the report", () => {
  const g = game([], [], "FIREWALL");
  g.battle.threshold = BigInt("9007199254740993");
  g.battle.base = BigInt("9007199254740992");
  g.reject({ type: "OVERLOAD" }, /1 more payload/);
  g.battle.base++;
  assert.deepEqual(kinds(g.step({ type: "OVERLOAD" })), ["charge", "win", "reward"]);
  assert.deepEqual([g.state.credits, g.state.stats.wins, g.state.report?.status], [120, 1, "INFECTED"]);
  g.reject({ type: "OVERLOAD" });
  g.reject({ type: "END" });
  g.step({ type: "NEXT" });
  assert.equal(g.state.phase, "map");
  assert.equal(g.state.battle, null);
  g.reject({ type: "VISIT", node: "WATCHDOG" });
  g.reject({ type: "VISIT", node: "MARKET" });
  g.step({ type: "VISIT", node: "COMPILER" });
  assert.equal(g.state.patches, 2);
});

check("idle preview and replay agree on loss, preserve RNG streams and reject invalid history", () => {
  const seed = "a separate idle seed";
  const initial = newRun(seed, "deep");
  assert.deepEqual(initial, newRun("  " + seed + " ", "deep"));
  assert.equal(newRun(" ").state.seed, "NULL");
  const g = new Game(initial.state);
  const rng = { ...g.state.rng };
  const events = g.end();
  const hint = preview(g.state, { type: "END" });
  assert.ok(hint.ok);
  assert.equal(hint.outcome?.status, "HALTED");
  const closing = g.end();
  assert.deepEqual(kinds(closing), ["process", "scale", "lose"]);
  assert.deepEqual(sources(closing, "scale"), ["boost.sys"]);
  assert.deepEqual(g.state.report, hint.outcome);
  assert.deepEqual(g.state.rng, rng);
  const rerun = replay(seed, "deep", g.state.history);
  assert.deepEqual(rerun.state, g.state);
  assert.deepEqual(kinds(rerun.events), [...kinds(initial.events), ...kinds(events), ...kinds(closing)]);
  assert.throws(() => replay(seed, "deep", [{ type: "VISIT", node: "KERNEL" }]), Rejection);
});

check("replacement requires a full rack and current resident ID, and a PACK cannot inherit or accept patches", () => {
  const g = market("cell.sys", "clock.sys", "amp.sys");
  g.state.credits = 160;
  const old = addPort(g.state, "echo.sys", 0);
  old.patch = "DEEP";
  const replace: Command = { type: "BUY", item: "cell.sys", port: 0, replace: old.id };
  g.reject(replace, /free port/i);
  for (const port of [undefined, -1, 0.5, 6, NaN]) g.reject({ type: "BUY", item: "cell.sys", port }, /select a port/i);
  g.reject({ ...replace, port: 1 });
  (["amp.sys", "boost.sys", "cloak.sys", "relay.sys", "cache.sys"] as const)
    .forEach((kind, i) => addPort(g.state, kind, i + 1));
  g.reject({ ...replace, item: "amp.sys" }, /installed/i);
  g.reject({ ...replace, replace: undefined });
  g.reject({ ...replace, replace: g.port(1) });
  const events = g.step(replace);
  assert.deepEqual(kinds(events), ["pack", "install", "reward"]);
  assert.equal(events[0].id, old.id);
  assert.notEqual(g.port(0), old.id);
  assert.equal(g.state.slots[0]?.kind, "cell.sys");
  assert.equal(g.state.deck.length, 1);
  const [pack] = g.state.deck;
  assert.equal(pack.kind, "ECHO*");
  assert.equal(pack.patch, undefined);
  assert.notEqual(pack.id, old.id);
  g.reject({ ...replace, item: "clock.sys" }, /confirm/i);
  g.step({ type: "NEXT" });
  assert.deepEqual(g.state.stock, []);
  g.reject(replace);
  g.state.phase = "compiler";
  g.state.patches = 2;
  for (const id of [old.id, pack.id]) g.reject({ type: "COMPILE", id, branch: "WIDE" });
  g.step({ type: "COMPILE", id: g.port(0), branch: "TURBO" });
  addCard(g.state, "INJECT");
  openBattle(new Transaction(g.state), "ROOT", true);
  assert.equal(g.battle.cpu, 6);
  g.play("ECHO*");
  g.play("INJECT");
  assert.equal(g.battle.base, BigInt(24));
  g.end();
  assert.equal(g.battle.cpu, 3);
});

check("compiler validates branch ownership, item identity, budget and node lifetime", () => {
  const g = game(["INJECT", "INJECT", "BURST"], ["amp.sys"]);
  const [a, b, burst] = g.state.deck;
  const patch: Command = { type: "COMPILE", id: a.id, branch: "LIGHT" };
  g.reject(patch, /compiler/i);
  g.state.battle = null;
  g.state.phase = "compiler";
  g.state.patches = 2;
  g.reject({ ...patch, id: "missing" });
  g.reject({ ...patch, id: burst.id });
  g.reject({ ...patch, branch: "STEREO" });
  g.reject({ ...patch, id: g.port(0) });
  g.step(patch);
  assert.deepEqual(g.state.deck.map(c => c.patch), ["LIGHT", undefined, undefined]);
  g.reject({ ...patch, branch: "DENSE" });
  g.step({ type: "COMPILE", id: g.port(0), branch: "STEREO" });
  assert.deepEqual(g.state.compiled, [a.id, g.port(0)]);
  assert.equal(g.state.patches, 0);
  g.reject({ ...patch, id: b.id }, /patches/i);
  g.step({ type: "NEXT" });
  assert.deepEqual(g.state.compiled, []);
  assert.equal(g.state.slots[0]?.patch, "STEREO");
  g.reject(patch, /compiler/i);
});

check("market reroll spends exactly eight, advances only shop RNG and invalidates prior stock", () => {
  const g = market("INJECT", "amp.sys");
  const rng = { ...g.state.rng };
  g.state.credits = 7;
  g.reject({ type: "REROLL" });
  g.state.credits = 24;
  g.reject({ type: "BUY", item: "INJECT", port: 0 });
  g.step({ type: "BUY", item: "INJECT" });
  assert.deepEqual(g.state.rng, rng);
  g.step({ type: "REROLL" });
  assert.deepEqual([g.state.credits, g.state.stats.spent], [0, 24]);
  assert.notEqual(g.state.rng.shop, rng.shop);
  assert.deepEqual({ ...g.state.rng, shop: rng.shop }, rng);
  assert.equal(new Set(g.state.stock).size, 6);
  assert.ok(!g.state.stock.includes("INJECT") && !g.state.stock.includes("amp.sys"));
  g.reject({ type: "BUY", item: "amp.sys", port: 0 }, /unavailable/i);
  g.reject({ type: "REROLL" }, /already/i);
});

check("ZERO DAY cannot be repurchased even after it burns", () => {
  const g = market("ZERO DAY");
  addCard(g.state, "ZERO DAY");
  g.reject({ type: "BUY", item: "ZERO DAY" });
  openBattle(new Transaction(g.state), "ROOT", true);
  g.play("ZERO DAY");
  g.state.battle = null;
  g.state.phase = "market";
  g.reject({ type: "BUY", item: "ZERO DAY" });
});

check("CACHE offers a single free pick or skip, and stale selections cannot add another card", () => {
  const g = game([]);
  g.state.phase = "map";
  g.state.battle = null;
  g.step({ type: "VISIT", node: "CACHE" });
  assert.equal(g.state.stock.length, 3);
  const item = functionNames.find(kind => kind === g.state.stock[0]);
  assert.ok(item);
  g.reject({ type: "NEXT" });
  g.reject({ type: "TAKE", item: functionNames.find(kind => !g.state.stock.includes(kind))! });
  const skip = new Game(structuredClone(g.state));
  skip.step({ type: "TAKE" });
  assert.deepEqual([skip.state.phase, skip.state.deck.length], ["map", 0]);
  const take: Command = { type: "TAKE", item };
  g.step(take);
  assert.equal(g.state.deck[0]?.kind, item);
  assert.deepEqual([g.state.phase, g.state.credits, g.state.stats.spent], ["map", 64, 0]);
  assert.equal(g.state.stock.length, 0);
  g.reject(take);
  g.step({ type: "VISIT", node: "MARKET" });
  assert.ok(g.state.stock.includes("BRIDGE"));
  assert.ok(g.state.stock.includes("relay.sys"));
});

check("DEEP and WIDE distinguish copy count from number of triggers", () => {
  for (const [patch, totals] of [["DEEP", [54, 62, 74]], ["WIDE", [36, 52, 64]]] as const) {
    const g = game([["INJECT", "DENSE"], ["INJECT", "LIGHT"], "INJECT"], [["echo.sys", patch]]);
    for (const total of totals) {
      g.play("INJECT");
      assert.equal(g.battle.base, BigInt(total), patch);
    }
    assert.equal(g.battle.cpu, 1);
  }
});

check("STEREO and FEEDBACK distinguish one doubled bonus from recurring bonuses", () => {
  for (const [patch, totals] of [["STEREO", [5, 6, 7]], ["FEEDBACK", [4, 6, 8]]] as const) {
    const g = game([["AMPLIFY", "GAIN"], "AMPLIFY", "AMPLIFY"], [["amp.sys", patch]]);
    g.cpu = 6;
    for (const total of totals) {
      g.play("AMPLIFY");
      assert.equal(g.battle.mult, BigInt(total), patch);
    }
    assert.equal(g.battle.cpu, 0);
  }
});

check("FAST, standard and LATE clocks refund after the correct paid play", () => {
  for (const [patch, totals] of [["FAST", [3, 2, 1]], [null, [2, 2, 1]], ["LATE", [2, 1, 2]]] as const) {
    const g = game(["INJECT", "INJECT", "INJECT"], [patch ? ["clock.sys", patch] : "clock.sys"]);
    for (const total of totals) {
      g.play("INJECT");
      assert.equal(g.battle.cpu, total);
    }
  }
});

check("EARLY moves boost to the penultimate close and MIRROR only repeats an earlier final boost", () => {
  const early = game([], [["boost.sys", "EARLY"], "mirror.sys"], "CORRUPTOR");
  early.end();
  early.end();
  assert.equal(early.battle.mult, BigInt(1));
  assert.deepEqual(sources(early.end(), "scale"), ["boost.sys"]);
  early.end();
  assert.equal(early.battle.mult, BigInt(2));
  for (const first of [true, false]) {
    const g = game([], [["boost.sys", "TRIPLE"], "mirror.sys"], "SIEVE");
    g.end();
    if (!first) g.battle.order = [1, 0, 2, 3, 4, 5];
    const events = g.end();
    assert.deepEqual(sources(events, "scale"), first ? ["boost.sys", "mirror.sys"] : ["boost.sys"]);
    assert.equal(g.battle.mult, BigInt(first ? 9 : 3));
  }
});

check("stack rewards a first allocation per cycle, prism and square trigger once per battle", () => {
  const g = game(["BUFFER", "MIRROR", "FORK"], ["stack.sys", "prism.sys", "square.sys"]);
  g.play("BUFFER");
  g.play("MIRROR");
  assert.deepEqual(sources(g.play("FORK"), "scale"), ["prism.sys", "square.sys"]);
  assert.deepEqual([g.battle.base, g.battle.mult], [BigInt(8), BigInt(4)]);
  g.end();
  g.end();
  g.play("BUFFER");
  g.play("MIRROR");
  assert.deepEqual(sources(g.play("FORK"), "scale"), []);
  assert.deepEqual([g.battle.base, g.battle.mult], [BigInt(16), BigInt(4)]);
});

check("locked relay cannot power a link and ghost.sys rescues exactly one missed delivery", () => {
  const g = game(["BRIDGE"], ["relay.sys", "ghost.sys"], "QUARANTINE", "deep");
  g.battle.base = BigInt(96);
  g.cpu = 2;
  g.play("BRIDGE", "A");
  const offline = new Game(structuredClone(g.state));
  offline.battle.locked[offline.port(0)] = 1;
  offline.reject(send("LINK", "A"), /1 CPU/);
  assert.deepEqual(sources(g.step(send("LINK", "A")), "process"), ["relay.sys"]);
  assert.deepEqual(sources(g.end(), "block"), ["GHOST"]);
  assert.equal(g.battle.hosts[0].payload, BigInt(96));
  g.end();
  assert.equal(g.battle.hosts[0].payload, BigInt(0));
});

check("final mirrors can still catch BOOST* after CPU depletion exactly once", () => {
  for (const late of [false, true]) {
    const g = game(["AMPLIFY", "BOOST*"], ["mirror.sys"], "SIEVE");
    g.end();
    g.battle.base = BigInt(10);
    g.cpu = 2;
    const events = late ? [...g.play("AMPLIFY"), ...g.play("BOOST*")] : [...g.play("BOOST*"), ...g.play("AMPLIFY")];
    assert.deepEqual(sources(events, "scale"), ["boost.tmp", "mirror.sys"]);
    assert.equal(g.battle.mult, BigInt(8));
    assert.deepEqual(sources(g.end(), "scale"), []);
    assert.equal(g.state.report?.status, "INFECTED");
  }
  const both = game(["AMPLIFY", "BOOST*"], ["boost.sys", "mirror.sys"], "SIEVE");
  both.end();
  both.cpu = 2;
  assert.deepEqual(sources(both.play("AMPLIFY"), "scale"), ["boost.sys", "mirror.sys"]);
  assert.deepEqual(sources(both.play("BOOST*"), "scale"), ["boost.tmp"]);
  assert.deepEqual(sources(both.end(), "scale"), []);
  assert.equal(both.battle.mult, BigInt(16));
});

check("a late packed mirror can repeat the closing factor without rearming a resident", () => {
  const g = game(["AMPLIFY", "MIRROR*"], [["boost.sys", "TRIPLE"]], "SIEVE");
  g.end();
  g.cpu = 2;
  g.play("AMPLIFY");
  assert.equal(g.battle.closingBoost, 3);
  assert.deepEqual(sources(g.play("MIRROR*"), "scale"), ["mirror.tmp"]);
  assert.equal(g.battle.mult, BigInt(18));
  assert.deepEqual(sources(g.end(), "scale"), []);
});

check("LONG RANGE cannot renew a link more than once even after a broken quarantine transfer", () => {
  for (const persist of [false, true]) {
    const g = game([persist ? ["BRIDGE", "PERSIST"] : "BEACON"], [["relay.sys", "LONG RANGE"]], "QUARANTINE", "deep");
    g.battle.base = BigInt(100);
    g.play(persist ? "BRIDGE" : "BEACON", "A");
    g.step(send("RELAY", "B"));
    assert.deepEqual(g.battle.ram.map(t => [t.target, t.ttl]), [["A", 1]]);
    g.end();
    assert.equal(g.battle.hosts[1].payload, BigInt(0));
    const retry = routes(g.state).find(r => r.command.mode === "RELAY");
    assert.ok(retry);
    assert.match(retry.note, /expires/);
    g.cpu = 0;
    g.step(retry.command);
    assert.deepEqual(g.battle.ram, []);
    g.reject(send("LINK", "A"));
    g.step(send("DIRECT", "A"));
    assert.equal(g.state.report?.status, "MIGRATED");
  }
});

check("PERSIST keeps one route per host regardless of allocation order", () => {
  for (const first of ["A","B"] as const) {
    const g = game([["BRIDGE", "PERSIST"], ["BRIDGE", "PERSIST"]], ["relay.sys"], "WATCHDOG");
    g.battle.base = BigInt(120);
    g.cpu = 4;
    g.play("BRIDGE", first);
    g.play("BRIDGE", first === "A" ? "B" : "A");
    const events = g.step(send("LINK", "A"));
    assert.equal(sources(events, "expire").length, 1);
    assert.deepEqual(g.battle.ram.map(t => [t.target, t.ttl]), [["B", 1]]);
    g.step(send("LINK", "B"));
    assert.equal(g.state.report?.status, "MIGRATED");
  }
});

check("FEEDBACK has no per-cycle limit for REBOOT to reset", () => {
  const g = game(["AMPLIFY", "REBOOT", "AMPLIFY"], [["amp.sys", "FEEDBACK"]], "SCANNER");
  g.cpu = 5;
  g.play("AMPLIFY");
  const reboot = g.card("REBOOT");
  assert.deepEqual(legalTargets(g.state, reboot), []);
  g.reject({ type: "PLAY", id: reboot.id, targets: [g.port(0)] }, /No used port/);
  g.play("AMPLIFY");
  assert.equal(g.battle.mult, BigInt(5));
  assert.equal(g.battle.cpu, 1);
});

check("QUARANTINE resolves the final missed send before purge and credits both kinds of rescue", () => {
  for (const guard of ["absent", "resident", "packed"] as const) {
    const g = game(guard === "packed" ? ["GHOST*"] : [], guard === "resident" ? ["ghost.sys"] : [], "QUARANTINE", "deep");
    for (let i = 1; i < g.battle.limit - 1; i++) g.end();
    g.battle.base = BigInt(100);
    g.step(send("DIRECT", "B"));
    if (guard === "packed") g.play("GHOST*");
    const activations = g.state.stats.activations;
    const events = g.end();
    const saved = guard !== "absent";
    const contact = kinds(events).indexOf(saved ? "block" : "attack");
    assert.ok(contact >= 0 && contact < kinds(events).indexOf("erase"));
    assert.deepEqual(sources(events, "process"), saved ? [guard === "resident" ? "ghost.sys" : "ghost.tmp"] : []);
    assert.equal(g.battle.activations, activations + Number(saved));
    assert.equal(g.state.stats.activations, g.battle.activations);
    assert.equal(g.battle.hosts[1].online, saved);
    assert.equal(g.state.report?.status,"HALTED");
  }
});

console.log(`NULL_ engine edges: ${checks - failures}/${checks} passed`);
if (failures) process.exitCode = 1;
