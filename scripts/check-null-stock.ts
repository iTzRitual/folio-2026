import assert from "node:assert/strict";
import { test } from "node:test";
import { functionNames, isProcess, processNames, type Offer, type ProcessName } from "@/games/null/content/catalog";
import type { Strain } from "@/games/null/content/strains";
import { dispatch, newRun, preview, replay, runOptions } from "@/games/null/engine/run";
import { addCard, addPort } from "@/games/null/engine/transaction";
import type { Command, Mode, RunState } from "@/games/null/engine/types";
import { populate, price } from "@/games/null/market/exchange";
import { graph } from "@/games/null/network/graph";
import { decode, encode } from "@/games/null/saves/storage";

const next = { type: "NEXT" } as const;
const end = { type: "END" } as const;
const reroll = { type: "REROLL" } as const;
const play = (id: string): Command => ({ type: "PLAY", id });
const buy = (item: Offer): Command => ({ type: "BUY", item });
const install = (item: ProcessName, port = 2): Command => ({ type: "BUY", item, port });

function run(s: RunState, ...commands: Command[]) {
  for (const command of commands) {
    const result = dispatch(s, command, false);
    if (!result.ok) assert.fail(JSON.stringify(command) + " / " + result.error);
    s = result.state;
  }
  return s;
}

function reject(s: RunState, command: Command) {
  const before = structuredClone(s);
  const result = dispatch(s, command);
  assert(!result.ok);
  assert.match(result.error, /support|trigger|combo|compatible/i);
  assert.deepEqual(preview(s, command), result);
  assert.deepEqual(s, before);
}

function market(seed: string, strain: Strain, mode: Mode = "signal", rules: 1 | 2 | 3 | 4 = 4) {
  const { state: s } = newRun(seed, mode, { strain, rules });
  const [a, b] = s.battle!.hand;
  return run(s, play(a!), play(b!), { type: "OVERLOAD" }, next, { type: "VISIT", node: "CACHE" },
    { type: "TAKE" }, { type: "VISIT", node: "MARKET" });
}

function checked(s: RunState) {
  assert.deepEqual(replay(s.seed, s.mode, s.history, runOptions(s)).state, s);
  assert.deepEqual(decode(encode(s)), s);
}

function fullStock(s: RunState) {
  assert.equal(new Set(s.stock).size, 6);
  assert.deepEqual(s.stock.map(isProcess), [false, false, false, true, true, true]);
}

test("A17 STACK replaces both impossible purchases on the final refresh without extra RNG draws", () => {
  const old = run(market("A17", "STACK", "signal", 3), reroll);
  assert.deepEqual(old.stock, ["OVERCLOCK", "SPLICE", "LOOP", "mirror.sys", "boost.sys", "clone.sys"]);
  const first = market("A17", "STACK");
  const s = run(first, reroll);
  assert.equal(s.credits, 88);
  assert.deepEqual(s.rng, old.rng);
  assert.deepEqual(s.stock.slice(0, 3), old.stock.slice(0, 3));
  assert(s.stock.includes("boost.sys"));
  fullStock(s);
  assert(s.stock.every(k => !first.stock.includes(k)));
  for (const chip of ["mirror.sys", "clone.sys"] as const) {
    assert(!s.stock.includes(chip));
    checked(run(old, install(chip)));
  }
  checked(s);
});

test("The opening budget covers the whole combo, and refresh charges before choosing stock", () => {
  const first = market("A17", "STACK");
  for (const [funds, clone, mirror] of [[100, false, false], [101, true, false], [109, true, false], [110, true, true]] as const) {
    const s = run({ ...first, credits: funds + 8 }, reroll);
    fullStock(s);
    assert.equal(s.stock.includes("clone.sys"), clone);
    assert.equal(s.stock.includes("mirror.sys"), mirror);
    if (mirror) assert.deepEqual(s.stock, run(market("A17", "STACK", "signal", 3), reroll).stock);
  }
  const s = market("CAMP", "CLASSIC");
  s.network = graph(5, [[["MARKET", ["COMPILER"]]], [["COMPILER", ["KERNEL"]]], [["KERNEL", []]]]);
  s.sold = [...functionNames, ...processNames].filter(k => !["LOOP", "prism.sys", "clone.sys"].includes(k));
  for (const [credits, expected] of [[64, ["LOOP"]], [101, ["LOOP", "clone.sys"]], [106, ["LOOP", "clone.sys", "prism.sys"]]] as const) {
    const offer = { ...s, stock: [], credits, rng: { ...s.rng } };
    populate(offer);
    assert.deepEqual(offer.stock.sort(), expected);
  }
});

test("An affordable partner can be bought in either order and is rechecked after spending", () => {
  for (const [chip, partner] of [
    ["mirror.sys", "LOOP"], ["mirror.sys", "boost.sys"], ["clone.sys", "FUSE"],
    ["clone.sys", "LOOP"], ["prism.sys", "BRIDGE"], ["relay.sys", "BRIDGE"],
  ] as const) {
    const s = market("A17", chip === "mirror.sys" ? "STACK" : "CLASSIC");
    s.stock = [chip, partner, "FLUSH"];
    s.credits = price(chip) + price(partner);
    const enable = isProcess(partner) ? install(partner, 4) : buy(partner);
    const purchase = install(chip);
    for (const commands of [[purchase, enable], [enable, purchase]]) {
      const end = run(s, ...commands);
      assert.equal(end.credits, 0);
      assert.equal(end.slots[2]?.kind, chip);
    }
    reject(run(s, buy("FLUSH")), purchase);
    reject({ ...s, credits: s.credits - 1 }, purchase);
  }
});

test("Owned LOOP, burn cards, BOOST packs and a final boost supply the trigger at exact price", () => {
  for (const [chip, card] of [
    ["mirror.sys", "LOOP"], ["mirror.sys", "BOOST*"], ["clone.sys", "FUSE"],
    ["clone.sys", "CELL*"], ["prism.sys", "CAPACITOR"], ["relay.sys", "BRIDGE"],
  ] as const) {
    const s = market("A17", chip === "mirror.sys" ? "STACK" : "CLASSIC");
    s.credits = price(chip);
    s.stock = [chip];
    addCard(s, card);
    assert.equal(run(s, install(chip)).credits, 0);
  }
  const s = market("A17", "CLASSIC");
  s.credits = price("mirror.sys");
  s.stock = ["mirror.sys"];
  assert.equal(run(s, install("mirror.sys")).credits, 0);
});

test("Full racks supply a burn, RAM or a recovered BOOST even when the old patch was EARLY", () => {
  const s = market("CAMP", "CLASSIC");
  addPort(s, "buffer.sys", 1);
  addPort(s, "cell.sys", 2);
  s.slots[5]!.patch = "EARLY";
  s.stock = ["clone.sys", "mirror.sys", "prism.sys"];
  for (const item of ["clone.sys", "mirror.sys", "prism.sys"] as const) {
    s.credits = price(item);
    reject(s, install(item, 4));
  }
  addPort(s, "clock.sys", 4);
  for (const item of ["clone.sys", "mirror.sys", "prism.sys"] as const) {
    s.credits = price(item);
    const swap: Command = { type: "BUY", item, port: 5, replace: s.slots[5]!.id };
    const result = run(s, swap);
    assert.equal(result.credits, 0);
    assert.equal(result.deck.at(-1)?.kind, "BOOST*");
    if (item === "mirror.sys") reject(s, { ...swap, port: 2, replace: s.slots[2]!.id });
  }
});

test("A second purchase can create the first PACK, but the pair must fit the remaining budget", () => {
  const s = market("CAMP", "CLASSIC");
  addPort(s, "buffer.sys", 1);
  addPort(s, "cell.sys", 2);
  s.stock = ["clone.sys", "clock.sys"];
  s.credits = price("clone.sys") + price("clock.sys");
  reject({ ...s, credits: s.credits - 1 }, install("clone.sys", 4));
  for (const [first, second] of [["clone.sys", "clock.sys"], ["clock.sys", "clone.sys"]] as const) {
    const result = run(s, install(first, 4), { type: "BUY", item: second, port: 1, replace: s.slots[1]!.id });
    assert.equal(result.credits, 0);
    assert.equal(result.deck.at(-1)?.kind, "BUFFER*");
  }
});

test("Prism accounts for combined RAM costs and a reachable TWIN LINK upgrade", () => {
  const s = market("CAMP", "CLASSIC");
  s.deck = s.deck.filter(c => c.kind !== "FORK" || c.id === "c6");
  s.stock = ["BRIDGE", "BUFFER", "prism.sys"];
  s.credits = price("prism.sys") + price("BRIDGE") + price("BUFFER");
  const prism = install("prism.sys");
  assert.equal(run(s, prism, buy("BRIDGE"), buy("BUFFER")).credits, 0);
  reject({ ...s, credits: s.credits - 1 }, prism);
  s.credits -= price("BUFFER");
  s.network = graph(5, [[["MARKET", ["COMPILER"]]], [["COMPILER", ["WATCHDOG"]]], [["WATCHDOG", []]]]);
  for (const order of [[prism, buy("BRIDGE")], [buy("BRIDGE"), prism]]) {
    const compiler = run(s, ...order, next, { type: "VISIT", node: "COMPILER" });
    const id = compiler.deck.at(-1)!.id;
    const patched = run(compiler, { type: "COMPILE", id, branch: "TWIN LINK" });
    assert.equal(patched.deck.at(-1)?.patch, "TWIN LINK");
  }
});

test("G2 keeps both DEEP shelves and the recovered GHOST swap from rules 3", () => {
  const first = market("G2", "CIRCUIT", "deep");
  const prior = market("G2", "CIRCUIT", "deep", 3);
  assert.deepEqual(first, { ...prior, rules: 4 });
  const s = run(first, reroll);
  assert.deepEqual(s, { ...run(prior, reroll), rules: 4 });
  assert.deepEqual(s.stock, ["ZERO DAY", "DIVIDE", "RELOAD", "cache.sys", "ghost.sys", "boost.sys"]);
  const swap = run(s, install("ghost.sys", 4), { type: "BUY", item: "cache.sys", port: 4, replace: "p21" });
  assert.equal(swap.deck.at(-1)?.kind, "GHOST*");
  assert.equal(swap.credits, 0);
  checked(swap);
});

test("CAMP can power a first-market relay after either DEEP inheritance", () => {
  const first = market("CAMP", "CLASSIC", "deep");
  const prior = market("CAMP", "CLASSIC", "deep", 3);
  assert.deepEqual(first, { ...prior, rules: 4 });
  assert.deepEqual(run(first, reroll), { ...run(prior, reroll), rules: 4 });
  const spent = run(first, buy("BUFFER"), buy("STACK"));
  assert(spent.credits < price("relay.sys") + price("BRIDGE"));
  checked(run(spent, install("relay.sys", 1)));
  const gate = run(first, install("relay.sys", 1), next, { type: "VISIT", node: "QUARANTINE" },
    play("c8"), play("c13"), end, play("c1"), play("c9"), end,
    { type: "SEND", mode: "DIRECT", hosts: ["A"] }, { type: "SEND", mode: "DIRECT", hosts: ["B"] }, next);
  const a = run(gate, { type: "INHERIT", host: "A" });
  const b = run(gate, { type: "INHERIT", host: "B" },
    { type: "COMPILE", id: "p16", branch: "DEEP" }, { type: "COMPILE", id: "p17", branch: "STEREO" },
    { type: "COMPILE", id: "p18", branch: "TRIPLE" }, next, { type: "VISIT", node: "LEECH" },
    play("c1"), play("c2"), end, play("c8"), play("c9"), end, end, next, { type: "VISIT", node: "MARKET" });
  for (const shop of [a, b]) {
    fullStock(shop);
    fullStock(run(shop, reroll));
    const linked = run(shop, buy("BRIDGE"));
    assert.equal(linked.slots[1]?.kind, "relay.sys");
    assert.equal(linked.deck.at(-1)?.kind, "BRIDGE");
    checked(linked);
  }
});

test("CAMP SIGNAL cannot rely on another market after spending its BRIDGE budget", () => {
  const s = market("CAMP", "STACK");
  const spent = run(s, buy("MIRROR"), buy("EJECT"));
  assert.equal(spent.credits, 51);
  reject(spent, install("relay.sys"));
  for (const order of [[install("relay.sys"), buy("BRIDGE")], [buy("BRIDGE"), install("relay.sys")]]) {
    checked(run(s, ...order));
  }
});

test("A later reachable CACHE counts, an abandoned CACHE and a compiler alone do not supply LOOP", () => {
  const s = market("CAMP", "STACK");
  s.stock = ["mirror.sys"];
  s.credits = price("mirror.sys");
  reject(s, install("mirror.sys"));
  s.network = graph(5, [
    [["MARKET", ["COMPILER"]]], [["COMPILER", ["CACHE"]]], [["CACHE", ["KERNEL"]]], [["KERNEL", []]],
  ]);
  assert.equal(run(s, install("mirror.sys")).credits, 0);
  s.network.nodes[1].next = ["KERNEL"];
  reject(s, install("mirror.sys"));
});
