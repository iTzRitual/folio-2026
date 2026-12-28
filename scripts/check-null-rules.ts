import assert from "node:assert/strict";
import { laboratoryBattle, preset } from "@/app/lab/null/presets";
import { simulate, type Demo } from "@/games/null/compiler/simulate";
import { branches, functionNames, isProcess, processNames, type Offer } from "@/games/null/content/catalog";
import type { Protocol } from "@/games/null/content/protocols";
import { intentFor } from "@/games/null/engine/battle";
import { dispatch, newRun, replay, runOptions } from "@/games/null/engine/run";
import { addPort, payload } from "@/games/null/engine/transaction";
import type { Command, HostId, RunState } from "@/games/null/engine/types";
import { populate } from "@/games/null/market/exchange";
import { currentNode, graph } from "@/games/null/network/graph";
import { decode, encode } from "@/games/null/saves/storage";

const seed = "HALO-04";
const play = (id: string): Command => ({ type: "PLAY", id });
const end = { type: "END" } as const;
const next = { type: "NEXT" } as const;
const overload = { type: "OVERLOAD" } as const;
const reroll = { type: "REROLL" } as const;
const direct = (host: HostId): Command => ({ type: "SEND", mode: "DIRECT", hosts: [host] });

function execute(s: RunState, command: Command) {
  const result = dispatch(s, command, false);
  if (!result.ok) assert.fail(JSON.stringify(command) + " / " + result.error);
  return result;
}

function run(s: RunState, ...commands: Command[]) {
  return commands.reduce((state, command) => execute(state, command).state, s);
}

function checkReplay(s: RunState) {
  const saved = encode(s);
  assert.equal(encode(replay(s.seed, s.mode, s.history, runOptions(s)).state), saved);
  assert.deepEqual(decode(saved), s);
}

function cache(s: RunState) {
  const [a, b] = s.battle!.hand;
  return run(s, play(a!), play(b!), overload, next, { type: "VISIT", node: "CACHE" });
}

function market(s: RunState) {
  return run(cache(s), { type: "TAKE" }, { type: "VISIT", node: "MARKET" });
}

function circuit(rules: 1 | 2 = 2) {
  return market(newRun(seed, "deep", { strain: "CIRCUIT", rules }).state);
}

function inherit(s: RunState, chip: "cache.sys" | "clock.sys", host: HostId) {
  return run(s, { type: "BUY", item: chip, port: 4 }, next, { type: "VISIT", node: "QUARANTINE" },
    play("c1"), play("c2"), end, play("c8"), play("c13"), end,
    direct("A"), direct("B"), next, { type: "INHERIT", host });
}

function rootRun(rules: 1 | 2 | 3 | 4) {
  const start = cache(newRun("436", "deep", { strain: "CIRCUIT", rules }).state);
  const s = run(start, { type: "TAKE", item: "LOOP" }, { type: "VISIT", node: "MARKET" },
    { type: "BUY", item: "square.sys", port: 4 }, next, { type: "VISIT", node: "QUARANTINE" },
    play("c1"), play("c9"), end, play("c8"), end, direct("A"), direct("B"), next, { type: "INHERIT", host: "A" },
    { type: "BUY", item: "prism.sys", port: 3, replace: "p19" }, next, { type: "VISIT", node: "LEECH" },
    end, play("c21"), end, play("c12"), overload, next, { type: "VISIT", node: "COMPILER" }, next,
    { type: "VISIT", node: "ROOT" }, play("c21"), end, play("c12"), overload, next);
  assert.equal(s.phase, "complete");
  assert.equal(s.report?.status, "ROOT ACCESS");
  assert.equal(s.battle?.activations, 36);
  assert.equal(s.stats.peak, BigInt("13695130288521216"));
  assert.equal(s.rng.shop, 1548113856);
  checkReplay(s);
  return s;
}

const legacyRoot = rootRun(1);
assert(!("rules" in legacyRoot));
assert.deepEqual(rootRun(2), { ...legacyRoot, rules: 2 });
assert.deepEqual(rootRun(3), { ...legacyRoot, rules: 3 });
assert.deepEqual(rootRun(4), { ...legacyRoot, rules: 4 });
console.log("PASS · 436 DEEP CIRCUIT, six passes, ROOT ACCESS and legacy replay");

function balanceRun(rules: 1 | 2 | 3 | 4) {
  const start = cache(newRun("BAL-0001", "signal", { rules }).state);
  return run(start, { type: "TAKE", item: "CHECKSUM" }, { type: "VISIT", node: "MARKET" }, reroll,
    { type: "BUY", item: "cell.sys", port: 1 }, { type: "BUY", item: "AMPLIFY" }, next);
}

const balance = balanceRun(2);
assert.deepEqual(balance, { ...balanceRun(1), rules: 2 });
let kernel = run(balance, { type: "VISIT", node: "KERNEL" });
for (const ids of [["c2", "c21"], ["c12", "c19"], ["c6", "c9"], ["c14", "c4", "c10", "c11"], ["c6", "c2"]]) {
  kernel = run(kernel, ...ids.map(play), end);
}
assert.equal(run(kernel, play("c12"), overload).report?.status, "INFECTED");
const watchdog = run(balance, { type: "VISIT", node: "WATCHDOG" },
  { type: "PLAY", id: "c5", targets: ["c3"] }, play("c8"), play("c19"), play("c2"), end,
  { type: "PLAY", id: "c15", targets: ["c7"] }, play("c6"), play("c12"), play("c9"), end, direct("A"), direct("B"));
assert.equal(watchdog.report?.status, "MIGRATED");
checkReplay(watchdog);
console.log("PASS · BAL-0001 CHECKSUM, reroll, cell.sys and AMPLIFY, KERNEL and WATCHDOG");

assert.deepEqual(balanceRun(4), { ...balanceRun(3), rules: 4 });
let guarded = run(balanceRun(4), { type: "VISIT", node: "KERNEL" });
assert.deepEqual([guarded.battle!.threshold, guarded.battle!.limit], [BigInt(960), 8]);
for (const ids of [["c2","c21"], ["c12","c19"], ["c6","c9"], ["c14","c4","c10","c11"], ["c6","c2"]]) {
  guarded = run(guarded, ...ids.map(play), end);
  const { cycle, intent } = guarded.battle!;
  if (cycle % 2 === 0) {
    const id = guarded.slots[[0, 3, 5][cycle / 2 - 1]]!.id;
    assert.deepEqual(intent, { action: "LOCK", targets: [id], duration: 2 });
  }
  checkReplay(guarded);
}
assert.equal(payload(run(guarded, play("c12")).battle!), BigInt(936));
const boost = guarded.slots[5]!.id;
const shield: Command = { type: "PLAY", id: "c3", targets: [boost] };
const missed = run(guarded, play("c12"), end, end, end);
const held = run(guarded, play("c12"), shield, end, end, end);
assert.deepEqual([missed.report?.status, payload(missed.battle!)], ["HALTED", BigInt(936)]);
assert.deepEqual([held.report?.status, payload(held.battle!)], ["INFECTED", BigInt(1872)]);
for (const state of [missed, held]) checkReplay(state);
console.log("PASS · KERNEL keeps eight cycles, a shield on boost changes 936 into 1872");

for (const key of ["Q1", "Q21"]) {
  const open = key === "Q1" ? market : cache;
  const old = open(newRun(key, "signal", { rules: 1 }).state);
  const s = open(newRun(key, "signal", { rules: 2 }).state);
  assert.equal(s.rules, 2);
  assert.deepEqual(old.stock, key === "Q1" ? ["BRIDGE", "BURST", "REDIRECT", "relay.sys", "cache.sys", "twin.sys"] : ["REDIRECT", "STACK", "SPLICE"]);
  assert.deepEqual(s.rng, old.rng);
  for (const [i, item] of old.stock.entries()) if (item !== "REDIRECT") assert.equal(s.stock[i], item);
  assert(!s.stock.includes("REDIRECT"));
  const command: Command = key === "Q1" ? { type: "BUY", item: "REDIRECT" } : { type: "TAKE", item: "REDIRECT" };
  assert(!dispatch(s, command).ok);
  const defended = open(newRun(key).state);
  assert.equal(defended.rules, 4);
  assert(defended.stock.includes("REDIRECT"));
  checkReplay(run(defended, command));
  checkReplay(run(old, command));
  checkReplay(s);
}

function offers(target: Protocol, inherited: boolean, ...pool: Offer[]) {
  const { state: s } = newRun(seed, inherited ? "deep" : "signal");
  s.credits = 160;
  if (inherited) s.stats.inherited = "B";
  s.network = graph(inherited ? 5 : 4, [
    [["MARKET", ["COMPILER"]]], [["COMPILER", [target]]], [[target, []]],
  ]);
  for (const kind of ["SCANNER", "QUARANTINE"] as const) {
    if (kind !== target && !(inherited && kind === "SCANNER")) s.network.nodes.push({ kind, row: 1, column: 1, next: [] });
  }
  s.battle = null;
  s.phase = "market";
  s.sold = [...functionNames, ...processNames].filter(k => !pool.includes(k));
  populate(s);
  return s.stock.sort();
}

const defense: Offer[] = ["GUARD", "REDIRECT", "LATCH", "cloak.sys"];
const migration: Offer[] = ["BRIDGE", "BEACON", "relay.sys", "ghost.sys"];
for (const kind of ["KERNEL", "ROOT"] as const) {
  assert.deepEqual(offers(kind, false, ...defense), kind === "KERNEL" ? [...defense].sort() : []);
  assert.deepEqual(offers(kind, true, ...defense), [...defense].sort());
}
for (const kind of ["SCANNER", "SCHEDULER"] as const) assert.deepEqual(offers(kind, false, ...defense), [...defense].sort());
assert.deepEqual(offers("FIREWALL", false, ...defense), ["GUARD", "LATCH"]);
assert.deepEqual(offers("LEECH", true, ...migration), []);
assert.deepEqual(offers("WATCHDOG", false, ...migration), ["BEACON", "BRIDGE", "relay.sys"]);
assert.deepEqual(offers("WATCHDOG", false, "relay.sys"), []);
assert.deepEqual(offers("QUARANTINE", false, ...migration), [...migration].sort());
assert.deepEqual(offers("KERNEL", false, "prism.sys", "clone.sys"), []);
assert.deepEqual(offers("GARBAGE COLLECTOR", true, "prism.sys", "clone.sys"), ["prism.sys"]);
assert.deepEqual(offers("KERNEL", true, "LOOP", "prism.sys", "clone.sys"), ["LOOP", "clone.sys", "prism.sys"]);

const finalShop = circuit();
finalShop.network = graph(5, [[["MARKET", ["KERNEL", "WATCHDOG"]]], [["KERNEL", []], ["WATCHDOG", []]]]);
finalShop.stats.inherited = "B";
finalShop.stock = [...defense, "cell.sys", "clock.sys"];
addPort(finalShop, "square.sys", 4);
addPort(finalShop, "prism.sys", 3);
const replaceEcho = { type: "BUY", port: 0, replace: finalShop.slots[0]!.id } as const;
assert(dispatch(finalShop, { type: "BUY", item: "REDIRECT" }).ok);
assert(!dispatch(finalShop, { ...replaceEcho, item: "cloak.sys" }).ok);
const noLocks = run(finalShop, { ...replaceEcho, item: "cell.sys" });
for (const item of defense) {
  const command: Command = isProcess(item) ? { type: "BUY", item, port: 1, replace: noLocks.slots[1]!.id } : { type: "BUY", item };
  const rejected = dispatch(noLocks, command);
  assert(!rejected.ok);
  assert.match(rejected.error, /target/);
}
console.log("PASS · Q1 paid and Q21 free stock, reachable attacks, migration and host threats");

const shop = circuit();
const refreshed = run(shop, reroll);
assert.deepEqual(shop.stock, ["BRIDGE", "LOOP", "AMPLIFY", "relay.sys", "prism.sys", "cache.sys"]);
assert.deepEqual(run(circuit(1), reroll).stock, ["LOOP", "STACK", "SPLICE", "square.sys", "clock.sys", "ghost.sys"]);
assert.deepEqual(run(shop, reroll), refreshed);
assert.equal(shop.credits - refreshed.credits, 8);
assert.equal(refreshed.stats.spent, 8);
assert.deepEqual({ ...refreshed.rng, shop: shop.rng.shop }, shop.rng);
assert.notEqual(refreshed.rng.shop, shop.rng.shop);
assert(!dispatch(refreshed, reroll).ok);
checkReplay(refreshed);
const bothResonant = circuit();
bothResonant.stock[5] = "square.sys";
for (const s of [shop, run(shop, { type: "BUY", item: "cache.sys", port: 4 }), bothResonant]) {
  const stock = run(s, reroll).stock;
  assert.equal(new Set(stock).size, 6);
  assert.equal(stock.filter(isProcess).length, 3);
  assert(stock.every(k => !s.stock.includes(k)));
}
console.log("PASS · HALO-04 deterministic refresh, purchased offers, LOOP and resonant guarantees");

for (const rules of [1, 2] as const) {
  const buffer = preset("EMPTY SLOTS", seed).state;
  if (rules === 1) delete buffer.rules;
  const p = addPort(buffer, "buffer.sys", 0);
  buffer.battle!.intent = intentFor(buffer);
  const first = execute(buffer, end);
  const second = execute(first.state, end);
  assert.equal(first.state.battle!.locked[p.id], 1);
  assert.equal(second.state.battle!.locked[p.id], undefined);
  assert.deepEqual([first, second].map(r => Number(r.state.battle!.base)), rules === 2 ? [6, 6] : [0, 6]);
  assert.deepEqual([first, second].map(r => r.events.some(e => e.id === p.id && e.kind === "process")), [rules === 2, rules === 1]);
  const cell = laboratoryBattle(seed, "SCANNER", true, ["cell.sys"]).state;
  if (rules === 1) delete cell.rules;
  cell.slots[0]!.patch = "STEADY";
  assert.deepEqual([run(cell, end).battle!.cpu, run(cell, end, end).battle!.cpu], rules === 2 ? [4, 4] : [3, 5]);
}
for (const cpu of [0, 1, 2, 3]) {
  const s = laboratoryBattle(seed, "LEECH", true, ["buffer.sys", "cell.sys"]).state;
  s.slots[1]!.patch = "STEADY";
  s.battle!.cpu = cpu;
  const b = run(s, end).battle!;
  assert.equal(b.base, BigInt(cpu > 2 ? 6 : 0));
  assert.equal(b.cpu, cpu > 2 ? 5 : 4);
}
console.log("PASS · EMPTY SLOTS, STEADY, lock expiry and post-DRAIN banking");

const replace: Command = { type: "BUY", item: "relay.sys", port: 4, replace: "p21" };
const inherited = inherit(shop, "cache.sys", "A");
const control = run(inherited, next, { type: "VISIT", node: "CORRUPTOR" });
assert.deepEqual(control.battle!.intent, { action: "CORRUPT", duration: 2, targets: ["p21"] });
const legacy = run(inherit(circuit(1), "cache.sys", "A"), replace, { type: "BUY", item: "LOOP" }, next,
  { type: "VISIT", node: "CORRUPTOR" }, play("c8"), end, play("c12"), play("c9"), end, play("c24"), overload);
assert.equal(legacy.report!.reward, 52);
assert.equal(payload(legacy.battle!), BigInt(4320));
checkReplay(legacy);
const swapped = run(inherited, replace, { type: "BUY", item: "LOOP" });
const route = run(swapped, next);
const position = swapped.network.nodes.find(n => n.kind === "CORRUPTOR")!;
assert.deepEqual(currentNode(route).next, currentNode(swapped).next.map(k => k === "CORRUPTOR" ? "LEECH" : k));
assert.deepEqual(route.network.nodes.find(n => n.kind === "LEECH"), { ...position, kind: "LEECH" });
assert.deepEqual(route.rng, swapped.rng);
assert(!dispatch(route, { type: "VISIT", node: "CORRUPTOR" }).ok);
const leech = run(route, { type: "VISIT", node: "LEECH" });
assert.equal(leech.battle!.intent.action, "DRAIN");
checkReplay(leech);
console.log("PASS · HALO-04 CORRUPTOR replacement, preserved position, edge and legacy 52 CR victory");

function verifyDemo(demo: Demo) {
  const { topic, steps, target } = demo;
  assert.equal(target.patch, topic);
  assert(steps.every(step => step.result !== "BLOCKED"), topic);
  const events = steps.flatMap(step => step.events);
  const plays = events.filter(e => e.kind === "play");
  if (topic === "PULSE" || topic === "PASSIVE") assert(steps.some(step => step.detail.includes("Exiled")));
  const stores = events.filter(e => e.kind === "store").map(e => e.targets);
  const cost = plays.find(e => e.id === target.id);
  const bonus = events.filter(e => e.kind === "mult" && e.source === target.kind).map(e => Number(e.after.mult - e.before.mult));
  switch (topic) {
    case "LATE":
    case "FAST": {
      const refunds = events.filter(e => e.source === "clock.sys" && e.kind === "cpu");
      assert.equal(plays.length, 3);
      assert.equal(refunds.length, 1);
      assert.equal(refunds[0].action, plays[topic === "LATE" ? 2 : 0].action);
      assert.equal(refunds[0].after.cpu - refunds[0].before.cpu, topic === "LATE" ? 2 : 1);
      break;
    }
    case "STEREO":
    case "FEEDBACK":
      assert.equal(plays.filter(e => e.card?.kind === "AMPLIFY").length, 2);
      assert.deepEqual(bonus, topic === "FEEDBACK" ? [1, 1] : [2]);
      assert.match(steps[0].detail, /2 test CPU/);
      break;
    case "TURBO":
    case "STEADY":
      assert.deepEqual([steps[0].result, events.at(-1)!.after.cpu], topic === "STEADY" ? ["4 CPU", 5] : ["6 CPU", 3]);
      break;
    case "TRIPLE":
    case "EARLY":
      assert.equal(events.find(e => e.kind === "scale" && e.source === target.kind)?.factor, topic === "TRIPLE" ? 3 : 2);
      assert.equal(steps[0].events.filter(e => e.kind === "cycle").length, topic === "TRIPLE" ? 2 : 1);
      break;
    case "DEEP":
    case "WIDE":
      assert.deepEqual(steps.slice(1).map(step => step.events.filter(e => e.kind === "copy").length), topic === "DEEP" ? [2, 0] : [1, 1]);
      break;
    case "DENSE":
    case "LIGHT":
      assert.equal(events.find(e => e.kind === "base")!.after.base, BigInt(topic === "DENSE" ? 18 : 8));
      assert.equal(cost!.before.cpu - cost!.after.cpu, topic === "DENSE" ? 1 : 0);
      break;
    case "GAIN":
    case "PULSE":
      assert.deepEqual(bonus, [topic === "GAIN" ? 2 : 1]);
      assert.equal(cost!.before.cpu - cost!.after.cpu, topic === "GAIN" ? 2 : 1);
      break;
    case "COUNTER":
    case "PASSIVE":
      assert(events.some(e => e.kind === "block"));
      assert.equal(events.some(e => e.source === "COUNTER" && e.kind === "base"), topic === "COUNTER");
      assert.equal(cost!.before.cpu - cost!.after.cpu, topic === "COUNTER" ? 1 : 0);
      break;
    case "PREFETCH":
    case "HOT SWAP":
      assert.equal(events.find(e => e.kind === "draw" && e.source === "CACHE")!.count, topic === "PREFETCH" ? 3 : 1);
      break;
    case "DAEMON":
    case "FAN OUT":
      assert.equal(events.filter(e => e.source === "fork.tmp" && e.kind === "copy").length, topic === "DAEMON" ? 1 : 2);
      assert.equal(plays[1].action - plays[0].action, topic === "DAEMON" ? 2 : 1);
      break;
    case "PERSIST": assert.deepEqual(stores, [["A"], ["B"]]); break;
    case "TWIN LINK": assert.deepEqual(events.filter(e => e.kind === "temp").map(e => e.temp!.target), ["A", "B"]); break;
    case "LONG RANGE":
      assert.deepEqual(stores, [["B"], ["A"]]);
      assert.equal(events.find(e => e.kind === "charge")?.via, "A");
      assert(!demo.paired);
      break;
    case "BROADCAST":
      assert.deepEqual(stores, [["A", "B"]]);
      assert(demo.paired);
      break;
    default: assert.fail("Unverified branch " + topic);
  }
}

const compiler = inherit(refreshed, "clock.sys", "B");
checkReplay(compiler);
const original = structuredClone(compiler);
verifyDemo(simulate(compiler, compiler.slots[4]!, "LATE"));
assert.deepEqual(compiler, original);
const lab = preset("COMPILER", seed).state;
const amp = lab.slots.find(p => p?.kind === "amp.sys")!;
const rows = (demo: Demo) => demo.steps.map(({ source, detail, result }) => [source, detail, result]);
assert.notDeepEqual(rows(simulate(lab, amp)), rows(simulate(lab, amp, "FEEDBACK")));
let checked = 0;
for (const [kind, options] of Object.entries(branches)) {
  const s = structuredClone(lab);
  if (isProcess(kind) && !s.slots.some(p => p?.kind === kind)) addPort(s, kind, 2);
  const target = [...s.deck, ...s.slots].find(item => item?.kind === kind)!;
  const before = structuredClone(s);
  for (const { name } of options) {
    const demo = simulate(s, target, name);
    verifyDemo(demo);
    assert.deepEqual(simulate(s, target, name), demo);
    const patched = run(s, { type: "COMPILE", id: target.id, branch: name });
    assert.deepEqual(simulate(patched, demo.target), demo);
    assert.deepEqual(s, before);
    checked++;
  }
}
const bridge = lab.deck.find(c => c.kind === "BRIDGE")!;
const relay = lab.slots.find(p => p?.kind === "relay.sys")!;
const twin = run(lab, { type: "COMPILE", id: bridge.id, branch: "TWIN LINK" });
const pair = simulate(twin, relay, "BROADCAST");
verifyDemo(pair);
assert(pair.steps.some(step => step.events.some(e => e.kind === "play" && e.id === bridge.id)));
verifyDemo(simulate(twin, relay, "LONG RANGE"));
const guard = lab.deck.find(c => c.kind === "GUARD")!;
for (const demo of [
  simulate(lab, amp, "INVALID"),
  simulate({ ...lab, patches: 0 }, amp, "STEREO"),
  simulate(lab, { ...amp, id: "missing" }),
  simulate({ ...lab, deck: [] }, amp, "FEEDBACK"),
  simulate({ ...lab, slots: Array(6).fill(null) }, guard, "COUNTER"),
]) {
  assert.equal(demo.steps.at(-1)?.result, "BLOCKED");
  assert(demo.steps.at(-1)?.detail);
  assert(!demo.paired);
  assert(!demo.steps.some(step => step.events.some(e => e.kind === "play")));
}
console.log("PASS · HALO-04 LATE, lab FEEDBACK, " + checked + " compiler branches, committed builds and blocked tests");
