import assert from "node:assert/strict";
import { execute, laboratoryBattle, migrationStage, preset } from "@/app/lab/null/presets";
import { dispatch, newRun, preview, replay, runOptions } from "@/games/null/engine/run";
import { addCard, addPort, payload, Transaction } from "@/games/null/engine/transaction";
import { handOf, openBattle } from "@/games/null/engine/battle";
import { decode, encode } from "@/games/null/saves/storage";
import { currentNode, inheritedNetwork } from "@/games/null/network/graph";
import { strainNames } from "@/games/null/content/strains";
import type { Command, RunState } from "@/games/null/engine/types";
import { cardNames, functionNames, processNames } from "@/games/null/content/catalog";
import { cardArt, chipArt, nodeArt } from "@/games/null/content/glyphs";
import { protocolNames } from "@/games/null/content/protocols";

const seed = "HALO-04";
const play = (s: RunState, position: number, targets: string[] = []) =>
  execute(s, { type: "PLAY", id: s.battle!.hand[position - 1]!, targets });
const end = (s: RunState) => execute(s, { type: "END" }).state;
const next = (s: RunState) => execute(s, { type: "NEXT" }).state;
const check = (s: RunState, base: number, mult: number, cpu: number) => {
  const b = s.battle!;
  assert.deepEqual([b.base, b.mult, b.cpu, payload(b)], [BigInt(base), BigInt(mult), cpu, BigInt(base * mult)]);
};
const reject = (s: RunState, command: Command, error?: RegExp) => {
  const before = structuredClone(s);
  const result = dispatch(s, command);
  assert(!result.ok);
  if (error) assert.match(result.error, error);
  assert.deepEqual(s, before);
};

function scanner() {
  let { state: s } = preset("SCANNER FIXED", seed);
  const start = structuredClone(s);
  reject(s, { type: "PLAY", id: s.battle!.hand[2]! }, /target/);
  reject(s, { type: "OVERLOAD" }, /360/);
  const shield = s.slots[0]!.id;
  s = play(s, 3, [shield]).state;
  s = play(s, 1).state;
  s = play(s, 4).state;
  check(s, 36, 1, 0);
  const blocked = execute(s, { type: "END" });
  assert(blocked.events.some(e => e.kind === "block" && e.id === shield));
  s = play(blocked.state, 1).state;
  assert.equal(s.battle!.ram[0].kind, "fork");
  const fork = play(s, 4);
  s = fork.state;
  assert.deepEqual(fork.events.filter(e => e.kind === "mult").map(e => e.source), ["AMPLIFY", "fork.tmp", "amp.sys"]);
  check(s, 36, 4, 0);
  assert.equal(s.battle!.ram.length, 0);
  s = end(s);
  assert.equal(s.battle!.locked[s.slots[3]!.id], 1);
  s = play(s, 2).state;
  s = play(s, 3).state;
  check(s, 60, 10, 0);
  s = execute(s, { type: "OVERLOAD" }).state;
  assert.equal(s.credits, 128);
  assert.equal(s.report?.reward, 32);
  reject(s, { type: "OVERLOAD" });
  assert.deepEqual(start, preset("SCANNER FIXED", seed).state);

  s = start;
  for (const pos of [1, 3, 2]) s = end(play(s, pos).state);
  check(s, 60, 2, 2);
  assert.equal(s.credits, 96);
  assert.equal(s.report?.status, "HALTED");
  console.log("PASS A · 600/360 +32 CR, 120/360 halted");
}

function trade() {
  let { state: s } = preset("MARKET", seed);
  s = execute(s, { type: "BUY", item: "BRIDGE" }).state;
  const bridge = s.deck.at(-1)!;
  assert.equal(s.credits, 104);
  reject(s, { type: "BUY", item: "BRIDGE" });
  reject(s, { type: "BUY", item: "relay.sys", port: 4, replace: s.slots[4]!.id });
  s = execute(s, { type: "BUY", item: "relay.sys", port: 1 }).state;
  const relay = s.slots[1]!;
  assert.equal(s.credits, 64);
  const swap = { type: "BUY", item: "amp.sys", port: 4, replace: s.slots[4]!.id } as const;
  const before = structuredClone(s);
  assert(preview(s, swap).ok);
  assert.deepEqual(s, before);
  reject(s, { ...swap, replace: undefined });
  reject(s, { ...swap, replace: relay.id });
  s = execute(s, swap).state;
  assert.deepEqual([s.credits, s.deck.length, s.deck.at(-1)?.kind, s.slots[4]!.kind], [16, 17, "CELL*", "amp.sys"]);
  reject(s, { type: "BUY", item: "ghost.sys", port: 1, replace: relay.id }, /Short/);
  s = execute(next(s), { type: "VISIT", node: "COMPILER" }).state;
  const first = { type: "COMPILE", id: bridge.id, branch: "TWIN LINK" } as const;
  s = execute(s, first).state;
  assert.equal(s.patches, 1);
  reject(s, first);
  reject(s, { ...first, id: s.deck.at(-1)!.id });
  s = execute(s, { type: "COMPILE", id: relay.id, branch: "BROADCAST" }).state;
  assert.deepEqual([s.credits, s.deck.length, s.patches, s.slots[1]?.id], [16, 17, 0, relay.id]);
  console.log("PASS B · 16 CR, 17 cards, CELL*, relay + bridge patched");
  return migrationStage(next(s)).state;
}

function migrate(initial: RunState) {
  let s = play(initial, 2).state;
  check(s, 48, 1, 4);
  assert.equal(s.deck.length, 16);
  assert(!s.deck.some(c => c.kind === "CELL*"));
  reject(s, { type: "PLAY", id: s.battle!.hand[2]!, targets: ["A", "A"] });
  s = play(s, 3, ["A", "B"]).state;
  check(s, 48, 1, 2);
  assert.equal(s.battle!.ram.length, 3);
  reject(s, { type: "PLAY", id: s.battle!.hand[4]! }, /RAM FULL/);
  const amp = play(s, 4);
  assert.deepEqual(amp.events.filter(e => e.kind === "mult").map(e => Number(payload(e.after))), [96, 144]);
  check(amp.state, 48, 3, 0);
  const sent = execute(amp.state, { type: "SEND", mode: "LINK", hosts: ["A", "B"] });
  const sequence = sent.events.filter(e => ["store", "expire", "erase", "boot", "win"].includes(e.kind));
  assert.deepEqual(sequence.map(e => e.kind), ["store", "expire", "expire", "erase", "boot", "boot", "win"]);
  assert.deepEqual(sequence.slice(0, 4).map(e => e.snapshot?.ram.length), [3, 2, 1, 0]);
  assert(sequence[0].snapshot?.hosts.every(h => h.payload === BigInt(144) && !h.online));
  assert.equal(sequence[3].snapshot?.source, false);
  assert.equal(sequence[4].snapshot?.hosts.filter(h => h.online).length, 1);
  assert.equal(sent.state.report?.status, "MIGRATED");
  for (const [a, b, win] of [[10000, 0, false], [119, 120, false], [120, 120, true]] as const) {
    const test = structuredClone(initial);
    test.battle!.hosts[0].payload = BigInt(a);
    test.battle!.hosts[1].payload = BigInt(b);
    const final = end(test);
    assert.equal(final.report?.status, win ? "MIGRATED" : "HALTED");
  }
  s = laboratoryBattle(seed, "WATCHDOG", true).state;
  s = end(play(play(s, 1).state, 2).state);
  s = end(play(play(s, 3).state, 4).state);
  for (const host of ["A", "B"] as const) s = execute(s, { type: "SEND", mode: "DIRECT", hosts: [host] }).state;
  assert.equal(s.report?.status, "MIGRATED");
  console.log("PASS C · 144 + 144 online, 10000 + 0 halted, direct migration");
}

function overflow() {
  const { state } = preset("EXTREME OVERFLOW", seed);
  const { state: s, events } = play(state, 3);
  const steps = events.filter(e => e.kind === "scale");
  assert.equal(steps.length, 36);
  let value = BigInt(65536);
  steps.forEach((step, index) => {
    value *= BigInt([2, 2, 3, 3, 2, 4][index % 6]);
    assert.equal(payload(step.after), value);
  });
  assert.equal(s.battle?.activations, 36);
  assert.equal(String(payload(s.battle!)), "37396835774521933824");
  assert.equal(execute(s, { type: "OVERLOAD" }).state.report?.status, "ROOT ACCESS");
  let cascade = preset("OVERLOAD", seed).state;
  for (const key of [1, 2, 3]) cascade = play(cascade, key).state;
  assert.equal(payload(cascade.battle!), BigInt(1728));
  assert.match(preset("DEFEAT", seed).state.report!.reason, /144/);
  console.log("PASS D · 36 activations, " + value);
}

function determinism() {
  assert.equal(functionNames.length, 30);
  for (const id of cardNames) assert.equal(cardArt[id]?.length, 8, id);
  for (const id of processNames) assert.equal(chipArt[id]?.length, 5, id);
  for (const id of protocolNames) assert(nodeArt[id]?.length, id);
  for (const mode of ["signal", "deep"] as const) {
    let { state: s } = newRun(seed, mode);
    const copy = structuredClone(s);
    const cmd = { type: "PLAY", id: s.battle!.hand[0]! } as const;
    assert.deepEqual(preview(s, cmd), preview(s, cmd));
    assert.deepEqual(s, copy);
    assert.deepEqual(dispatch(s, cmd), dispatch(copy, cmd));
    s = play(play(s, 1).state, 2).state;
    s = next(execute(s, { type: "OVERLOAD" }).state);
    s = execute(s, { type: "VISIT", node: "CACHE" }).state;
    s = execute(s, { type: "TAKE" }).state;
    s = execute(s, { type: "VISIT", node: "MARKET" }).state;
    s = execute(s, { type: "REROLL" }).state;
    assert.deepEqual(replay(seed, mode, s.history).state, s);
    reject(s, { type: "REROLL" });
  }
  console.log("PASS · catalogue, glyphs, seed, preview, replay, market reroll");
}

function strains() {
  for (const mode of ["signal", "deep"] as const) {
    for (const strain of strainNames) {
      for (let i = 0; i < 16; i++) {
        let { state: s } = newRun(seed + i, mode, { strain });
        assert.deepEqual(handOf(s).slice(0, 2).map(c => c!.kind), ["INJECT", "AMPLIFY"]);
        s = play(play(s, 1).state, 2).state;
        check(s, 24, 3, 0);
        s = next(execute(s, { type: "OVERLOAD" }).state);
        s = execute(s, { type: "VISIT", node: "CACHE" }).state;
        s = execute(s, { type: "TAKE" }).state;
        s = execute(s, { type: "VISIT", node: "MARKET" }).state;
        if (strain === "CIRCUIT") {
          assert(s.stock.includes("LOOP"));
          assert(s.stock.includes("prism.sys") || s.stock.includes("square.sys"));
        }
        assert.deepEqual(replay(s.seed, mode, s.history, runOptions(s)).state, s);
        assert.deepEqual(decode(encode(s)), s);
      }
    }
  }
  for (const deepRules of [1, 2] as const) {
    const { state: s } = newRun(seed, "deep", { strain: "CIRCUIT", deepRules });
    assert.deepEqual(decode(encode(s)), s);
    s.stats.inherited = "A";
    s.network = inheritedNetwork(s, "A");
    s.network.current = "COMPILER";
    s.battle = null;
    s.phase = "compiler";
    addPort(s, "square.sys", 3);
    addPort(s, "prism.sys", 4);
    assert(!currentNode(next(s)).next.includes("ROOT"));
    addCard(s, "LOOP");
    const complete = next(s);
    assert.equal(currentNode(complete).next.includes("ROOT"), deepRules === 2);
    if (deepRules === 2) {
      const root = execute(complete, { type: "VISIT", node: "ROOT" }).state;
      assert.equal(root.battle?.intent.action, "LOCK");
      assert.equal(root.battle?.intent.targets.length, 1);
    }
    const kernel = execute(complete, { type: "VISIT", node: "KERNEL" }).state;
    assert.equal(kernel.battle?.limit, deepRules === 2 ? 6 : 8);
    assert.equal(kernel.battle?.threshold, BigInt(deepRules === 2 ? 2160 : 960));
    assert.equal(end(kernel).battle?.intent.action, deepRules === 2 ? "LOCK" : "LIMIT");
    const watchdog = execute(complete, { type: "VISIT", node: "WATCHDOG" }).state;
    assert.equal(watchdog.battle?.threshold, BigInt(deepRules === 2 ? 240 : 120));
    openBattle(new Transaction(s), "GARBAGE COLLECTOR");
    assert.equal(s.battle!.intent.targets.length, deepRules === 2 ? 2 : 0);
  }
  console.log("PASS · four strains, 128 legal openings, old saves, inherited attacks and ROOT discovery");
}

function relayScanner() {
  const pair = (s: RunState, a: number, b: number) => play(play(s, a).state, b).state;
  for (const rules of [1, 2] as const) {
    let { state: s } = newRun("S8-063", "signal", { rules, strain: "RELAY" });
    s = next(execute(pair(s, 1, 2), { type: "OVERLOAD" }).state);
    s = execute(s, { type: "VISIT", node: "SCANNER" }).state;
    s = end(pair(s, 1, 3));
    assert.equal(handOf(s)[1]?.kind, rules === 1 ? "CLEAN" : "PARITY");
    assert.deepEqual(decode(encode(s)), s);
    if (rules === 1) continue;
    const correct = pair(end(pair(s, 3, 2)), 2, 4);
    const reversed = pair(end(pair(s, 2, 3)), 2, 4);
    assert.equal(payload(correct.battle!), BigInt(384));
    assert.equal(payload(reversed.battle!), BigInt(288));
    assert.equal(execute(correct, { type: "OVERLOAD" }).state.report?.status, "INFECTED");
    assert.equal(end(reversed).report?.status, "HALTED");
  }
  console.log("PASS · S8-063 RELAY compatibility, FORK then PARITY wins 384, reversed loses 288");
}

scanner();
migrate(trade());
overflow();
determinism();
strains();
relayScanner();
