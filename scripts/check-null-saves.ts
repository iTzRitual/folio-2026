import assert from "node:assert/strict";
import { test } from "node:test";
import { execute, preset, presets } from "@/app/lab/null/presets";
import { newRun } from "@/games/null/engine/run";
import { payload } from "@/games/null/engine/transaction";
import type { RunState } from "@/games/null/engine/types";
import { decode, encode, saveKeys, Saves } from "@/games/null/saves/storage";

const seed = "HALO-04";
const play = (s: RunState, slot: number) => execute(s, { type: "PLAY", id: s.battle!.hand[slot]! }).state;

function memory() {
  const db = new Map<string, string>([["folio-theme", "Light"]]);
  const open = () => ({
    getItem: (key: string) => db.get(key) ?? null,
    setItem: (key: string, value: string) => db.set(key, value),
    removeItem: (key: string) => db.delete(key),
  });
  const load = (lab = false) => new Saves(lab, lab, open);
  return { db, open, load };
}

function conflict(store: Saves) {
  assert.match(store.issue, /memory only/i);
  assert.match(store.issue, /reload/i);
}

test("Public checkpoints, settings and all lab presets stay isolated", () => {
  const { db, load } = memory();
  const saves = load(), lab = load(true);
  const start = newRun(seed).state;
  saves.save(start);
  saves.configure({ muted: true, speed: 2 });
  assert(load().settings.muted);
  assert(!lab.settings.muted);
  assert(lab.settings.reduced);
  for (const name of presets) {
    const { state } = preset(name, seed);
    lab.save(state);
    assert.equal(lab.issue, "", name);
    assert.deepEqual(load(true).current, state, name);
  }
  const done = play(preset("EXTREME OVERFLOW", seed).state, 2);
  const text = encode(done);
  assert.match(text, /"mult":"[0-9]+"/);
  assert.equal(payload(decode(text, true).battle!), BigInt("37396835774521933824"));
  assert.throws(() => decode(text));
  lab.save(null);
  assert(!db.has(saveKeys.lab));
  assert.deepEqual(load().current, start);
  assert.equal(db.get("folio-theme"), "Light");
});

test("Progress in another tab survives a stale command, reset and replacement", () => {
  const { db, load } = memory();
  const a = load(), empty = load();
  const start = newRun(seed).state;
  a.save(start);
  const b = load(), resetting = load();
  empty.save(newRun("OTHER").state);
  conflict(empty);
  assert.equal(db.get(saveKeys.run), encode(start));
  a.save(play(a.current!, 0));
  a.save(play(a.current!, 1));
  a.save(execute(a.current!, { type: "OVERLOAD" }).state);
  assert.equal(load().current?.credits, 96);
  const map = execute(a.current!, { type: "NEXT" }).state;
  a.save(map);
  assert.equal(a.issue, "");
  const other = play(b.current!, 1);
  b.save(other);
  assert.equal(b.current, other);
  conflict(b);
  b.configure({ muted: true });
  b.save(null);
  b.save(newRun("OTHER").state);
  conflict(b);
  resetting.save(null);
  conflict(resetting);
  assert.equal(db.get(saveKeys.run), encode(map));
  const recovered = load();
  assert(recovered.settings.muted);
  assert.deepEqual(recovered.current, map);
  recovered.save(execute(map, { type: "VISIT", node: "CACHE" }).state);
  assert.equal(load().current?.phase, "cache");
});

test("A reset prevents stale writes in either slot until reload, even if the old text reappears", () => {
  for (const lab of [false, true]) {
    const { db, load } = memory();
    const key = lab ? saveKeys.lab : saveKeys.run;
    const a = load(lab);
    const start = newRun(seed).state;
    a.save(start);
    const b = load(lab);
    a.save(null);
    assert(!db.has(key));
    b.save(play(start, 0));
    conflict(b);
    assert(!db.has(key));
    a.save(start);
    b.save(null);
    conflict(b);
    assert.equal(db.get(key), encode(start));
    const fresh = load(lab);
    fresh.save(play(start, 1));
    assert.deepEqual(load(lab).current, fresh.current);
    const changed = encode(fresh.current, 2);
    db.set(key, changed);
    fresh.save(null);
    conflict(fresh);
    assert.equal(db.get(key), changed);
    load(lab).save(null);
    assert(!db.has(key));
  }
});

test("Invalid text stays intact for recovery and a stale recovery cannot undo a repair", () => {
  const { db, load } = memory();
  const s = newRun(seed).state;
  for (const bad of ["", "{", "null", encode({ ...s, version: 3 }), encode({ ...s, deck: [{ kind: "MISSING" }] }), encode({ ...s, credits: 9999 })]) {
    db.set(saveKeys.run, bad);
    const repair = load(), stale = load();
    assert(repair.issue && !repair.current);
    assert.equal(db.get(saveKeys.run), bad);
    repair.save(s);
    assert.equal(repair.issue, "");
    stale.save(null);
    conflict(stale);
    assert.deepEqual(load().current, s);
  }
  db.set(saveKeys.run, "{");
  const reset = load();
  reset.save(null);
  assert.equal(reset.issue, "");
  assert(!db.has(saveKeys.run));
});

test("Public replay checks the full checkpoint, including prior commands and legacy rules", () => {
  for (const rules of [1, 2, 3, 4] as const) {
    const { db, load } = memory();
    const start = newRun(seed, "deep", { rules, deepRules: rules === 1 ? 1 : 2 }).state;
    assert.equal(start.rules, rules === 1 ? undefined : rules);
    const first = play(start, 0);
    load().save(first);
    const store = load();
    assert.deepEqual(store.current, first);
    assert(store.recent.some(event => event.kind === "play"));
    store.current!.credits++;
    store.save(play(store.current!, 1));
    assert.match(store.issue, /memory only/i);
    assert.equal(db.get(saveKeys.run), encode(first));
    const second = play(first, 1);
    const forged = structuredClone(second);
    forged.history[0] = { type: "END" };
    store.save(forged);
    assert.match(store.issue, /memory only/i);
    assert.equal(db.get(saveKeys.run), encode(first));
    store.save(second);
    assert.equal(store.issue, "");
    assert.deepEqual(load().current, second);
    store.save({ ...second, credits: 9999 });
    assert.match(store.issue, /memory only/i);
    assert.deepEqual(load().current, second);
  }
  for (const rules of [1, 5, "2", null]) {
    const text = encode({ ...newRun(seed).state, rules });
    assert.throws(() => decode(text, true));
    assert.throws(() => decode(text));
  }
});

test("LOOP reloads a 271-digit peak and preserves large gains and host payloads", () => {
  const { load } = memory();
  const lab = load(true);
  const start = preset("EXTREME OVERFLOW", seed).state;
  start.battle!.base = start.battle!.mult = BigInt("9".repeat(128));
  lab.save(start);
  assert.deepEqual(load(true).current, start);
  const loop = play(start, 2);
  assert.equal(String(loop.stats.peak).length, 271);
  assert.equal(loop.stats.peak, payload(loop.battle!));
  assert(String(loop.battle!.bestGain).length > 256);
  lab.save(loop);
  assert.equal(lab.issue, "");
  assert.deepEqual(load(true).current, loop);
  const migration = preset("MIGRATION", seed).state;
  migration.battle!.hosts[0].payload = loop.stats.peak;
  lab.save(migration);
  assert.deepEqual(load(true).current, migration);
});

test("Decimal, deck and text limits preserve the last loadable lab save", () => {
  const { db, load } = memory();
  const lab = load(true);
  const s = newRun(seed).state;
  const b = s.battle!;
  b.base = b.mult = BigInt("9".repeat(256));
  s.stats.peak = payload(b);
  lab.save(s);
  assert.deepEqual(load(true).current, s);
  const oversized = structuredClone(s);
  oversized.battle!.bestSource += "x".repeat(512_001 - encode(oversized).length);
  assert.equal(encode(oversized).length, 512_001);
  const deck = Array.from({ length: 400 }, (_, i) => ({ ...s.deck[0], id: "c" + i }));
  for (const bad of [
    { ...s, battle: { ...b, base: b.base + BigInt(1) } },
    { ...s, battle: { ...b, mult: BigInt(-1) } },
    { ...s, stats: { ...s.stats, peak: BigInt("1" + "0".repeat(512)) } },
    { ...s, phase: "map" as const, battle: null, deck },
    oversized,
  ]) {
    assert.throws(() => decode(encode(bad), true));
    lab.save(bad);
    assert.equal(lab.current, bad);
    assert.match(lab.issue, /memory only/i);
    assert.equal(db.get(saveKeys.lab), encode(s));
  }
  lab.save(newRun("RECOVERED").state);
  assert.equal(lab.issue, "");
  assert.equal(load(true).current?.seed, "RECOVERED");
});

test("A legal 2,048th command cannot overwrite the last replayable market checkpoint", () => {
  const { db, load } = memory();
  let s = play(play(newRun(seed).state, 0), 1);
  s = execute(s, { type: "OVERLOAD" }).state;
  s = execute(s, { type: "NEXT" }).state;
  s = execute(s, { type: "VISIT", node: "CACHE" }).state;
  s = execute(s, { type: "TAKE" }).state;
  s = execute(s, { type: "VISIT", node: "MARKET" }).state;
  const id = s.slots[0]!.id;
  for (let i = s.history.length; i < 2047; i++) {
    s = execute(s, { type: "REWIRE", id, port: s.slots[0] ? 1 : 0 }).state;
  }
  const store = load();
  store.save(s);
  assert.equal(store.issue, "");
  const over = execute(s, { type: "REWIRE", id, port: 1 }).state;
  assert.equal(over.history.length, 2048);
  assert.throws(() => decode(encode(over)));
  store.save(over);
  assert.equal(store.current, over);
  assert.match(store.issue, /memory only/i);
  assert.equal(db.get(saveKeys.run), encode(s));
  assert.deepEqual(load().current, s);
});

test("Missing or malformed lab fields enter recovery before Continue and fail write validation", () => {
  const { db, load } = memory();
  const start = newRun(seed).state;
  const b = start.battle!;
  const full = preset("FULL TEMP RAM", seed).state;
  const ram = full.battle!.ram, hosts = full.battle!.hosts;
  const victory = preset("VICTORY", seed).state;
  const market = preset("MARKET", seed).state;
  const fields = ["hand", "marks", "played", "once", "draw", "discard", "spent", "exiled", "ram", "hosts", "order"];
  const battleCases = [
    ...fields.flatMap(key => [undefined, "", {}].map(value => ({ [key]: value }))),
    ...["used", "locked", "corrupt", "shields"].flatMap(key => [null, [], true, { p16: {} }].map(value => ({ [key]: value }))),
    { played: ["UNKNOWN"] }, { played: [null] }, { once: [false] }, { draw: [] }, { spent: [b.draw[0]] },
    { discard: [42] }, { exiled: ["missing"] }, { marks: b.hand }, { lastCopy: [] }, { order: [0, 0, 2, 3, 4, 5] },
    { intent: [] }, { intent: { ...b.intent, targets: [{}] } }, { intent: { ...b.intent, action: "UNKNOWN" } },
    { bestGain: undefined }, { cpu: [] }, { armed: 0 }, { limit: "3" },
  ];
  const bad: unknown[] = [
    { ...market, stock: [] },
    { ...market, phase: "cache", stock: [] },
    { ...market, phase: "cache", stock: ["echo.sys"] },
    { ...market, phase: "map", network: { ...market.network, nodes: [{ ...market.network.nodes[0], next: [] }] } },
    ...battleCases.map(change => ({ ...start, battle: { ...b, ...change } })),
    ...[null, { ...ram[0], kind: "unknown" }, { ...ram[0], packed: null }, { ...ram[0], ttl: "1" },
      { ...ram[0], unit: 1 }, { ...ram[1], target: [] }].map(temp => ({ ...full, battle: { ...full.battle, ram: [temp] } })),
    ...[[hosts[0]], [hosts[0], hosts[0]], [hosts[0], { ...hosts[1], online: 1 }]].map(hosts => ({ ...full, battle: { ...full.battle, hosts } })),
    ...[[], { ...victory.report, reason: null }, { ...victory.report, status: "UNKNOWN" }].map(report => ({ ...victory, report })),
    ...[null, {}, { type: "UNKNOWN" }, { type: "PLAY", id: "c1", targets: {} },
      { type: "SEND", mode: "DIRECT", hosts: [false] }].map(command => ({ ...start, history: [command] })),
    ...[...["deck", "slots", "compiled", "stock", "sold", "burned", "history"].map(key => ({ [key]: {} })),
      { stats: [] }, { rng: [] }, { compiled: [false] }, { slots: [false, ...start.slots.slice(1)] }, { burned: ["UNKNOWN"] },
      { network: { ...start.network, visited: "ORIGIN" } }, { network: { ...start.network, nodes: [start.network.nodes[0]] } },
    ].map(change => ({ ...start, ...change })),
  ];
  for (const [index, state] of bad.entries()) {
    const text = encode(state);
    db.set(saveKeys.lab, text);
    const store = load(true);
    assert.equal(store.current, null, "lab fixture " + index);
    assert.match(store.issue, /invalid save/i);
    assert.equal(db.get(saveKeys.lab), text);
    store.save(start);
    assert.equal(store.issue, "");
    store.save(state as RunState);
    assert.match(store.issue, /memory only/i);
    assert.equal(db.get(saveKeys.lab), encode(start));
  }
});

test("Blocked reads, quota errors and failed resets never advance the expected checkpoint", () => {
  const { db, open, load } = memory();
  const start = newRun(seed).state;
  const next = play(start, 0);
  load().save(start);
  const fail = (): never => { throw new Error("storage denied"); };
  for (const store of [new Saves(false, false, fail), new Saves(false, false, () => ({ ...open(), getItem: fail }))]) {
    store.save(next);
    assert.equal(store.current, next);
    assert.match(store.issue, /memory only/i);
    store.save(null);
    assert.equal(db.get(saveKeys.run), encode(start));
  }
  const disk = open();
  const store = new Saves(false, false, () => disk);
  disk.setItem = fail;
  store.save(next);
  assert.match(store.issue, /memory only/i);
  assert.equal(store.current, next);
  assert.deepEqual(load().current, start);
  disk.setItem = open().setItem;
  store.save(next);
  assert.equal(store.issue, "");
  assert.deepEqual(load().current, next);
  disk.removeItem = fail;
  store.save(null);
  assert.match(store.issue, /memory only/i);
  assert.deepEqual(load().current, next);
  disk.removeItem = open().removeItem;
  disk.getItem = fail;
  store.save(null);
  assert.match(store.issue, /memory only/i);
  assert.deepEqual(load().current, next);
  disk.getItem = open().getItem;
  store.save(null);
  assert.equal(store.issue, "");
  assert(!db.has(saveKeys.run));
});

test("Starting from a stale tab never resets unrelated preferences in newer settings", () => {
  const { load } = memory();
  const first = load();
  const stale = load();
  const start = newRun("FIRST").state;
  first.save(start);
  first.configure({ muted: true, volume: .18, reduced: true, contrast: true, echoes: false });
  stale.save(newRun("SECOND").state);
  stale.configure({ taught: true });
  conflict(stale);
  const reopened = load();
  assert.equal(reopened.current?.seed, "FIRST");
  assert.deepEqual(reopened.settings, { ...first.settings, taught: true });
  assert.deepEqual(stale.settings, reopened.settings);
});

test("System motion follows the device across visits until the player chooses a setting", () => {
  const { open, load, db } = memory();
  const first = load();
  first.configure({ taught: true });
  assert.equal(first.settings.reduced, false);
  const record = db.get(saveKeys.settings);
  first.configure({ reduced: true }, true);
  assert.equal(first.settings.reduced, true);
  assert.equal(db.get(saveKeys.settings), record);
  const next = new Saves(false, true, open);
  assert.equal(next.settings.reduced, true);
  next.configure({ reduced: false });
  const explicit = new Saves(false, true, open);
  assert.equal(explicit.settings.reduced, false);
  explicit.configure({ reduced: true }, true);
  assert.equal(explicit.settings.reduced, false);
  assert.equal(new Saves(true, true, open).settings.reduced, true);
});

test("A transient storage failure keeps the pending changes without erasing other preferences", () => {
  const { open, load } = memory();
  const writer = load();
  writer.configure({ volume: .7 });
  let blocked = true;
  const local = new Saves(false, false, () => ({
    ...open(),
    setItem(key, value) {
      if (blocked) throw Error("Full");
      open().setItem(key, value);
    },
  }));
  local.configure({ muted: true });
  writer.configure({ contrast: true });
  blocked = false;
  local.configure({ speed: 2 });
  assert.deepEqual(load().settings, { ...writer.settings, muted: true, speed: 2 });
});
