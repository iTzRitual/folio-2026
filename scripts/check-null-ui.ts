import assert from "node:assert/strict";
import { test } from "node:test";
import { replayWithSnapshots, testResult } from "@/app/lab/null/labTools";
import { execute, laboratoryBattle, migrationStage, preset, setHand, type Preset } from "@/app/lab/null/presets";
import type { Cue, NullAudio } from "@/games/null/audio/index";
import { strainNames, strains } from "@/games/null/content/strains";
import { payload } from "@/games/null/engine/transaction";
import type { Command, EventKind, GameEvent, RunState } from "@/games/null/engine/types";
import { Controller } from "@/games/null/input/controller";
import { HandMotion } from "@/games/null/effects/handMotion";
import { firstDebit, protocolContact } from "@/games/null/effects/timeline";
import { Painter } from "@/games/null/renderer/painter";
import { selection, warning } from "@/games/null/renderer/readout";
import { encode, saveKeys, Saves } from "@/games/null/saves/storage";

const seed = "HALO-04";
const enter = "Enter", esc = "Escape", space = " ";

test("Tablet and ultrawide rendering keep hit targets on the displayed glyphs", () => {
  let matrix: number[] = [];
  const canvas = { width: 0, height: 0 };
  const p = new Painter({
    canvas,
    setTransform(...values: number[]) { matrix = values; },
    fillRect() {},
  } as unknown as CanvasRenderingContext2D);
  for (const [w, h] of [[390,844],[768,1024],[740,740],[950,900],[844,390],[1440,900],[1640,620],[3440,1440],[360,960]]) {
    p.resize(w, h, 2);
    p.begin(0, false, false, false);
    const [sx, , , sy, dx, dy] = matrix;
    assert.ok(sx / sy > .74 && sx / sy < 1.3);
    for (const [x, y] of [[30,48],[p.w - 24,p.h - 36],[p.w / 2,p.h / 2]]) {
      const id = "target-" + x;
      p.hit(id, id, x, y, 24, 24);
      assert.equal(p.find((dx + x * sx) / canvas.width, (dy + y * sy) / canvas.height)?.id, id);
    }
    p.hit("surface", "surface", p.w / 2, p.h / 2, p.w + 200, p.h + 200);
    if (dx) assert.equal(p.find(dx / 2 / canvas.width, .5), undefined);
    if (dy) assert.equal(p.find(.5, dy / 2 / canvas.height), undefined);
  }
});

function session(initial?: Preset | RunState, { lab = true, db = new Map<string, string>(), reduced = false, embedded = false } = {}) {
  const open = () => ({
    getItem: (key: string) => db.get(key) ?? null,
    setItem: (key: string, value: string) => db.set(key, value),
    removeItem: (key: string) => db.delete(key),
  });
  const reload = () => new Saves(lab, reduced, open);
  const saved = () => db.get(lab ? saveKeys.lab : saveKeys.run);
  const sounds: [Cue, number][] = [];
  const calls = { cancels: 0, exits: 0, volume: -1, muted: false };
  const audio = {
    setVolume(volume, muted) { Object.assign(calls, { volume, muted }); },
    play(id, options) { if (options?.sync && !calls.muted) sounds.push([id, options.delayMs!]); },
    cancel() { calls.cancels++; },
  } as NullAudio;
  const outcomes: (string | null)[] = [];
  const ui = new Controller(reload(), audio, {
    lab, embedded, onExit: () => calls.exits++, onOutcome: result => outcomes.push(result),
  }, (_, accept) => accept(seed));
  if (initial) ui.load(typeof initial === "string" ? preset(initial, seed).state : initial);
  return { ui, reload, saved, sounds, calls, outcomes };
}

function keys(ui: Controller, ...input: string[]) {
  for (const key of input) assert(ui.keydown(key, false), `${ui.screen} did not handle ${JSON.stringify(key)}`);
}

type Session = ReturnType<typeof session>;
type Pace = "full" | "2x" | "instant" | "muted" | "reduced" | "impact" | "store" | "boot" | number;
const impacts: Partial<Record<EventKind, number>> = {
  attack: .73, block: .73, pack: .5, burn: .5, charge: .99, overflow: .5, lose: .83,
};
const critical = ({ kind }: GameEvent) => kind in impacts || ["scale", "store", "expire", "erase", "boot", "win"].includes(kind);

function finish({ ui, calls }: Session, pace: Pace = "full") {
  const playback = ui.playback;
  if (!playback) return;
  const cancels = calls.cancels;
  if (typeof pace === "number") {
    ui.tick(playback.duration * pace);
    assert(ui.busy);
    keys(ui, enter);
    assert.equal(calls.cancels, cancels + 1);
  } else {
    for (const event of playback.queue()) {
      const frame = ui.frame!;
      assert.equal(frame.event, event);
      assert.equal(frame.u, 0);
      if (event.kind === "scale") assert.equal(payload(ui.display!.battle!), payload(event.after));
      if (pace === "reduced") assert(frame.length <= 104);
      const cut = pace === "impact" ? impacts[event.kind] :
        pace === "store" && event.kind === "store" ? .02 :
        pace === "boot" && event.kind === "boot" && event.source === "B" ? .01 : undefined;
      if (cut !== undefined) {
        ui.tick(frame.length * cut);
        assert.equal(ui.frame?.event, event);
        if (pace === "boot") assert.deepEqual(ui.display?.battle?.hosts.map(h => h.online), [true, false]);
        ui.action("skip");
        assert.equal(calls.cancels, cancels + 1);
        break;
      }
      ui.tick(frame.length);
    }
  }
  assert(!ui.playback && !ui.frame);
  assert.equal(ui.display, ui.state);
}

function controls(game: Session, pace: Pace = "full") {
  const { ui, saved, reload, outcomes } = game;
  const trace: string[] = [], durations: number[] = [];
  function step(command: Command, ...input: string[]) {
    const expected = execute(ui.state!, command);
    keys(ui, ...input);
    assert.equal(encode(ui.state?.history.at(-1)), encode(command));
    if (expected.events.length) assert.deepEqual(ui.events, expected.events);
    const committed = encode(expected.state);
    assert.equal(saved(), committed);
    assert.equal(ui.busy, !!expected.events.length && !!ui.settings.speed);
    if (ui.busy) assert.deepEqual(ui.playback!.queue().filter(critical), expected.events.filter(critical));
    durations.push(ui.playback?.duration ?? 0);
    if (ui.busy && pace === "full") assert.equal(encode(reload().current), committed);
    finish(game, pace);
    assert.equal(ui.screen, expected.state.phase);
    assert.equal(saved(), committed);
    assert.equal(encode(ui.state), committed);
    trace.push(saved()!);
  }
  function play(position: number, targets: string[] = [], ...aim: string[]) {
    const id = ui.state!.battle!.hand[position - 1]!;
    step({ type: "PLAY", id, targets }, String(position), enter, ...aim);
  }
  function cancel(...input: string[]) {
    const before = saved();
    keys(ui, ...input);
    assert.equal(saved(), before);
    assert.equal(encode(ui.state), before);
    assert(!ui.busy);
  }
  return { ui, trace, durations, outcomes, step, play, cancel, reload, battle: () => ui.state!.battle! };
}

function scenario(name: string, initial: Preset, run: (game: ReturnType<typeof controls>) => void) {
  test(name, () => {
    const baseline = controls(session(initial));
    run(baseline);
    const paces: Pace[] = ["2x", "muted", "reduced", "instant", 0, .5, .999, "impact"];
    if (initial === "MIGRATION") paces.push("store", "boot");
    for (const pace of paces) {
      const game = session(initial);
      const speed = pace === "2x" ? 2 : pace === "instant" ? 0 : 1;
      game.ui.configure({ muted: pace === "muted", reduced: pace === "reduced", speed });
      assert.equal(game.calls.muted, pace === "muted");
      const driver = controls(game, pace);
      run(driver);
      assert.deepEqual(driver.trace, baseline.trace, String(pace));
      assert.deepEqual(driver.outcomes, baseline.outcomes);
      if (pace === "2x" || pace === "muted") assert.deepEqual(driver.durations, baseline.durations.map(ms => ms / speed));
    }
  });
}

scenario("A · Scanner guard, fork, lock and overload", "SCANNER FIXED", ({ ui, battle, play, step, cancel }) => {
  const echo = ui.state!.slots[0]!.id, amp = ui.state!.slots[3]!.id;
  cancel("o");
  assert.match(ui.notice, /360/);
  play(3, [echo], "1", enter);
  for (const card of [1, 4]) play(card);
  assert.equal(payload(battle()), BigInt(36));
  step({ type: "END" }, space);
  assert(ui.events.some(e => e.kind === "block" && e.id === echo));
  play(1);
  assert.equal(battle().ram[0].kind, "fork");
  play(4);
  assert.deepEqual([payload(battle()), battle().ram.length], [BigInt(144), 0]);
  step({ type: "END" }, space);
  assert.equal(battle().locked[amp], 1);
  for (const card of [2, 3]) play(card);
  assert.deepEqual([battle().base, battle().mult, battle().cpu], [BigInt(60), BigInt(10), 0]);
  cancel("o", esc);
  step({ type: "OVERLOAD" }, "o", enter);
  assert.deepEqual([ui.state!.credits, ui.state!.report?.reward], [128, 32]);
});

scenario("A · Scanner defeat with one Inject per cycle", "SCANNER FIXED", ({ ui, battle, play, step, cancel }) => {
  for (const card of [1, 3, 2]) {
    play(card);
    cancel(space);
    assert.equal(ui.screen, "confirm");
    keys(ui, esc);
    step({ type: "END" }, space, battle().cycle === 3 ? enter : space);
  }
  assert.deepEqual([payload(battle()), ui.state!.report?.status, ui.state!.credits], [BigInt(120), "HALTED", 96]);
});

scenario("B · buy, cancel swap, PACK and compile both branches", "MARKET", ({ ui, step, cancel, reload }) => {
  step({ type: "BUY", item: "BRIDGE" }, "2", enter, enter);
  const bridge = ui.state!.deck.at(-1)!;
  assert.equal(ui.state!.credits, 104);
  step({ type: "BUY", item: "relay.sys", port: 1 }, "4", enter, "2", enter);
  const relay = ui.state!.slots[1]!, cell = ui.state!.slots[4]!;
  cancel("5", enter, "5");
  assert.deepEqual([ui.screen, ui.cursor, ui.state!.credits, ui.state!.deck.length], ["install", 4, 64, 16]);
  cancel(esc);
  assert.equal(ui.screen, "market");
  step({ type: "BUY", item: "amp.sys", port: 4, replace: cell.id }, "5", enter, "5", enter);
  assert.deepEqual([ui.state!.credits, ui.state!.deck.length, ui.state!.deck.at(-1)?.kind], [16, 17, "CELL*"]);
  cancel("5", enter);
  assert.match(ui.notice, /sold/i);
  cancel("6", enter);
  assert.match(ui.notice, /40 CR/);
  step({ type: "NEXT" }, "n");
  step({ type: "VISIT", node: "COMPILER" }, "1", enter);
  cancel("n", esc, "1", enter, "b", "s", enter, esc, esc);
  assert.equal(ui.state!.patches, 2);
  step({ type: "COMPILE", id: bridge.id, branch: "TWIN LINK" }, "1", enter, "b", enter);
  assert.equal(ui.state!.patches, 1);
  step({ type: "COMPILE", id: relay.id, branch: "BROADCAST" }, "c", "1", enter, "b", enter);
  assert.equal(ui.state!.patches, 0);
  step({ type: "NEXT" }, "n");
  assert.deepEqual(migrationStage(reload().current!).state, preset("MIGRATION", seed).state);
});

scenario("C · burn CELL*, link distinct hosts, reject full RAM, broadcast and boot", "MIGRATION", ({ ui, battle, play, step, cancel }) => {
  play(2);
  assert.deepEqual([battle().cpu, battle().ram.length, ui.state!.deck.length], [4, 1, 16]);
  play(3, ["A", "B"], "1", enter, "2", enter, enter);
  assert.deepEqual([battle().cpu, battle().ram.length], [2, 3]);
  cancel("5", enter);
  assert.match(ui.notice, /RAM FULL/);
  play(4);
  assert.deepEqual(ui.events.filter(e => e.kind === "mult").map(e => payload(e.after)), [BigInt(96), BigInt(144)]);
  cancel("o", "4", enter);
  assert.match(ui.notice, /CPU/);
  keys(ui, esc);
  step({ type: "SEND", mode: "LINK", hosts: ["A", "B"] }, "o", "1", enter);
  assert.deepEqual(battle().hosts.map(h => [h.payload, h.online]), Array(2).fill([BigInt(144), true]));
  assert.deepEqual([battle().source, battle().ram.length, ui.state!.report?.status], [false, 0, "MIGRATED"]);
});

scenario("D · 36-step overflow and root access", "EXTREME OVERFLOW", ({ ui, battle, play, step }) => {
  play(3);
  assert.equal(battle().activations, 36);
  assert.equal(payload(battle()), BigInt("37396835774521933824"));
  step({ type: "OVERLOAD" }, "o", enter);
  assert.equal(ui.state!.report?.status, "ROOT ACCESS");
});

for (const deep of [false, true]) {
  test(`Keyboard from boot through DIRECT to ${deep ? "inheritance" : "completion"}`, () => {
    const game = session(undefined, { lab: false });
    const { ui, play, step, cancel, reload } = controls(game);
    assert.equal(ui.screen, "boot");
    keys(ui, enter, "n");
    if (deep) keys(ui, "ArrowDown", "ArrowRight");
    keys(ui, "s", enter);
    assert.deepEqual([ui.state?.seed, ui.state?.mode, ui.settings.taught], [seed, deep ? "deep" : "signal", true]);
    finish(game);
    for (const card of [1, 2]) play(card);
    step({ type: "OVERLOAD" }, "o", enter);
    step({ type: "NEXT" }, enter);
    step({ type: "VISIT", node: "CACHE" }, "c", enter);
    step({ type: "TAKE" }, "n");
    step({ type: "VISIT", node: "MARKET" }, enter);
    cancel("w", "1", enter, "2", esc);
    step({ type: "REWIRE", id: ui.state!.slots[0]!.id, port: 1 }, "w", "1", enter, "2", enter);
    cancel("r", esc);
    step({ type: "REROLL" }, "r", enter);
    step({ type: "NEXT" }, "n");
    step({ type: "VISIT", node: deep ? "QUARANTINE" : "WATCHDOG" }, deep ? "2" : "1", enter);
    for (const pair of [[2, 1], [1, 4]]) {
      for (const card of pair) play(card);
      step({ type: "END" }, space);
    }
    step({ type: "SEND", mode: "DIRECT", hosts: ["B"] }, "o", "2", enter);
    step({ type: "SEND", mode: "DIRECT", hosts: ["A"] }, "o", enter);
    keys(ui, esc, "ArrowUp", enter, enter);
    assert.equal(ui.screen, "report");
    assert.deepEqual(game.outcomes, deep ? [] : ["victory"]);
    step({ type: "NEXT" }, enter);
    if (deep) step({ type: "INHERIT", host: "B" }, "b", enter);
    assert.equal(ui.screen, deep ? "compiler" : "complete");
    assert.equal(encode(reload().current), game.saved());
    const restored = reload();
    assert.deepEqual(encode(restored.recent), encode(ui.reactions));
    const lab = session();
    const steps = replayWithSnapshots(ui.state!);
    lab.ui.replay(steps);
    const expected = game.saved();
    assert.equal(lab.saved(), expected);
    const protocols = new Set<string>();
    let rerouted = false;
    while (lab.ui.frame) {
      const { event, length, state, from, to } = lab.ui.frame;
      if (event.snapshot) {
        protocols.add(state.battle!.protocol);
        assert.equal(state.battle!.protocol, event.snapshot.protocol);
        assert(state.battle!.hand.every(id => !id || state.deck.some(card => card.id === id)));
        assert.equal(state.slots[0]?.kind, event.snapshot.protocol === "SIEVE" ? "echo.sys" : undefined);
      }
      if (event.kind === "install") {
        assert.equal(from.slots[0]?.kind, "echo.sys");
        assert.equal(to.slots[1]?.kind, "echo.sys");
        rerouted = true;
      }
      lab.ui.tick(length);
    }
    assert(rerouted);
    assert.deepEqual([...protocols], ["SIEVE", deep ? "QUARANTINE" : "WATCHDOG"]);
    assert.equal(lab.saved(), expected);
    lab.ui.replay();
    lab.ui.skip();
    assert.equal(lab.saved(), expected);
    assert.equal(lab.ui.screen, ui.screen);
  });
}

test("Replay preserves a consumed CELL and resets the LOOP counter between commands", () => {
  for (const name of ["MIGRATION", "EXTREME OVERFLOW"] as const) {
    const run = testResult(seed, name);
    const game = session();
    game.ui.replay(run.steps);
    const seen: GameEvent[] = [];
    while (game.ui.frame) {
      const { event, state, circuit, length } = game.ui.frame;
      if (event.kind === "win") assert.equal(circuit, 0);
      if (event.kind === "burn") assert(state.deck.some(c => c.kind === "CELL*"));
      if (event.kind === "erase") assert(!state.deck.some(c => c.kind === "CELL*"));
      seen.push(event);
      game.ui.tick(length);
    }
    assert.deepEqual(seen, run.events);
    assert.equal(game.saved(), encode(run.state));
  }
});

test("Hover previews, repeated numbers select, Tab cycles eligible ports and a second tap confirms", () => {
  const { state } = preset("SCANNER FIXED", seed);
  state.battle!.locked[state.slots[3]!.id] = 1;
  const { ui, saved } = session(state);
  const before = saved();
  ui.hover("pick:2");
  assert.equal(ui.key, 2);
  keys(ui, "3", "3");
  ui.action("pick:2");
  assert.equal(ui.screen, "battle");
  ui.action("pick:2");
  assert.equal(ui.screen, "target");
  const ports = [state.slots[0]!.id, state.slots[5]!.id];
  assert.deepEqual(ui.targets, ports);
  assert(ui.keydown("Tab", true));
  assert.deepEqual(ui.destination, [ports.at(-1)]);
  keys(ui, "Tab");
  ui.action("pick:5");
  assert.deepEqual(ui.destination, [ports[0]]);
  ui.hover("pick:1");
  ui.action("pick:1");
  assert.equal(saved(), before);
  ui.action("pick:1");
  assert.deepEqual(ui.state!.battle!.shields, { [ports[1]]: "GUARD" });
  keys(ui, enter);
  assert.equal(ui.state!.history.length, 1);
  assert.equal(ui.keydown("Tab", false), false);
});

test("TWIN LINK cannot count a host twice or keep marks after cancel", () => {
  const { ui, saved } = session("MIGRATION");
  const before = saved();
  keys(ui, "3", enter, "a", "a");
  assert.deepEqual(ui.destination, []);
  ui.action("pick:0");
  keys(ui, "1", enter);
  assert.deepEqual(ui.destination, ["A"]);
  keys(ui, esc, enter);
  assert.deepEqual(ui.destination, []);
  for (const id of ["pick:0", "pick:1", "pick:1"]) ui.action(id);
  assert.deepEqual(ui.destination, ["A"]);
  assert.equal(saved(), before);
  ui.action("pick:1");
  ui.action("ok");
  assert.deepEqual(ui.state!.battle!.ram.map(t => t.target), ["A", "B"]);
});

for (const pause of [true, false]) {
  test(`${pause ? "Resume" : "Unmute"} mid-reaction restores only future cues`, () => {
    const { ui, calls, sounds, saved } = session("SCANNER FIXED", { embedded: true });
    keys(ui, "1", enter);
    const committed = saved(), scheduled = sounds.splice(0);
    if (!pause) keys(ui, "m");
    ui.tick(300);
    const frame = ui.frame, cancels = calls.cancels;
    const pending = scheduled.filter(([, t]) => t >= 300).map(([id, t]) => [id, t - 300]);
    assert(pending.length && pending.length < scheduled.length);
    if (pause) {
      for (const id of ["end", "release", "pick:2", "inspect", "log"]) ui.action(id);
      assert(!ui.keydown("o", false));
      keys(ui, esc, "i", "c", "i", "l", "l", "?", esc);
      assert.equal(calls.cancels, cancels + 1);
      ui.tick(60_000);
      assert(ui.paused && ui.frame === frame && ui.elapsed === 300);
    } else assert(calls.muted);
    assert.deepEqual(sounds, []);
    keys(ui, pause ? enter : "m");
    assert(ui.busy && !calls.muted);
    assert.deepEqual(sounds, pending);
    const beforeExit = calls.cancels;
    ui.action("exit");
    assert.deepEqual([ui.playback, calls.exits, calls.cancels, saved()], [undefined, 1, beforeExit + 1, committed]);
  });
}

test("Replacing, restarting and clearing a direct save require confirmation and leave lab data alone", () => {
  const db = new Map<string, string>();
  const original = preset("FULL RUN", "OLD").state;
  const game = session(original, { db, lab: false });
  const lab = session("MARKET", { db, reduced: true });
  keys(lab.ui, "m");
  const separate = lab.saved();
  assert.equal(game.saved(), encode(original));
  const { ui, cancel, reload } = controls(game);
  keys(ui, "1", enter, enter, esc);
  ui.action("restart");
  cancel(esc);
  ui.action("home");
  cancel("n", "ArrowDown", "ArrowRight", "s", enter);
  assert.equal(ui.screen, "confirm");
  cancel(esc);
  assert.equal(ui.screen, "setup");
  assert.equal(reload().current?.history.length, 1);
  keys(ui, enter, enter, enter);
  const fresh = encode(preset("FULL RUN", seed, "deep").state);
  assert.equal(game.saved(), fresh);
  keys(ui, "1", enter, enter, esc);
  ui.action("restart");
  keys(ui, enter, enter, esc);
  assert.equal(game.saved(), fresh);
  ui.action("settings");
  ui.action("clear");
  cancel(esc);
  ui.action("clear");
  keys(ui, enter);
  assert.deepEqual([ui.screen, reload().current, reload().settings.taught], ["menu", null, true]);
  assert.equal(lab.saved(), separate);
  assert(lab.reload().settings.muted && lab.reload().settings.reduced && !reload().settings.muted);
});

test("A change to reduced motion or instant speed settles boot without a tick or a key", () => {
  for (const system of [true, false]) {
    const { ui, reload } = session(undefined, { lab: false });
    ui.tick(50);
    assert.equal(ui.screen, "boot");
    if (system) ui.configure({ reduced: true }, true);
    else ui.configure({ speed: 0 });
    assert.equal(ui.screen, "menu");
    assert.equal(reload().settings.reduced, false);
    keys(ui, "n", "s", enter);
    assert.equal(ui.busy, system);
    if (system) {
      assert(ui.frame!.length <= 104);
      ui.configure({ muted: true });
      assert(ui.busy);
      keys(ui, enter);
    }
    assert.equal(ui.screen, "battle");
  }
});

test("An explicit motion choice overrides system changes during boot and playback", () => {
  const { ui, saved } = session();
  ui.configure({ reduced: false });
  ui.configure({ reduced: true }, true);
  assert.equal(ui.settings.reduced, false);
  assert.equal(ui.screen, "boot");
  ui.tick(1600);
  keys(ui, "n", "s", enter);
  const committed = saved();
  assert(ui.busy);
  ui.configure({ reduced: true }, true);
  assert(ui.busy);
  ui.configure({ reduced: true });
  assert(!ui.busy);
  assert.equal(saved(), committed);
});

test("A hidden run keeps the same playback position until the player resumes it", () => {
  const game = session("SCANNER FIXED");
  const { ui, saved } = game;
  keys(ui, "1", enter);
  ui.tick(49);
  const checkpoint = saved();
  const elapsed = ui.elapsed;
  ui.background();
  ui.tick(2000);
  ui.background();
  assert.equal(ui.screen, "pause");
  assert.equal(ui.busy, false);
  assert.equal(ui.elapsed, elapsed);
  keys(ui, enter);
  assert(ui.busy);
  assert.equal(ui.elapsed, elapsed);
  ui.tick(ui.playback!.duration - elapsed);
  assert(!ui.busy);
  assert.equal(saved(), checkpoint);
  ui.action("home");
  ui.background();
  assert.equal(ui.screen, "menu");
  keys(ui, "n");
  ui.background();
  assert.equal(ui.screen, "setup");
  const embedded = session("SCANNER FIXED", { embedded: true }).ui;
  embedded.background();
  assert.equal(embedded.screen, "battle");
});

test("Accepting a finished report returns to the host without losing the run", () => {
  for (const embedded of [false, true]) {
    const { ui, calls, saved, reload } = session(undefined, { lab: false, embedded });
    ui.configure({ speed: 0 });
    keys(ui, "n", "s", enter, space, enter, space, enter, enter);
    ui.background();
    assert.equal(ui.screen, "complete");
    const checkpoint = saved();
    keys(ui, enter);
    assert.equal(calls.exits, embedded ? 1 : 0);
    assert.equal(saved(), checkpoint);
    assert.equal(reload().current?.phase, "complete");
    if (!embedded) assert.equal(ui.screen, "menu");
  }
});

test("The desktop retains the final result only until a replacement run starts", () => {
  for (const next of ["exit", "retry", "new"]) {
    const { ui, calls, outcomes } = session(undefined, { lab: false, embedded: true });
    ui.configure({ speed: 0 });
    keys(ui, "n", "s", enter, space, enter, space, enter);
    assert.equal(ui.state?.report?.status, "HALTED");
    assert.deepEqual(outcomes, ["defeat"]);
    if (next === "retry") keys(ui, "r");
    if (next === "new") {
      ui.action("home");
      keys(ui, "n", esc, "n");
      assert.deepEqual(outcomes, ["defeat"]);
      keys(ui, enter);
    }
    if (next !== "exit") assert.equal(ui.screen, "battle");
    ui.action("exit");
    assert.equal(calls.exits, 1);
    assert.deepEqual(outcomes, next === "exit" ? ["defeat"] : ["defeat", null]);
  }
});

test("Settings persist with reduced boot, keyboard adjustments and pointer controls", () => {
  const { ui, reload, calls, outcomes } = session(undefined, { reduced: true });
  assert.equal(ui.screen, "menu");
  ui.action("settings");
  keys(ui, "m");
  assert(calls.muted);
  ui.hover("more:volume");
  keys(ui, "ArrowRight");
  assert.deepEqual([calls.volume, calls.muted], [.5, false]);
  for (const id of ["less:crt", "more:speed", "contrast", "echoes"]) ui.action(id);
  assert.deepEqual(reload().settings, { ...ui.settings, crt: .8, speed: 2, contrast: true, echoes: false, volume: .5 });
  assert.deepEqual(outcomes, [null]);
});

for (const [setting, label] of [["reduced", "Reduced Motion"], ["less:speed", "Instant animation"]]) {
  test(`${label} in Settings keeps the game paused until Resume`, () => {
    const { ui, saved } = session("SCANNER FIXED");
    keys(ui, "1", enter, esc);
    assert(ui.paused && ui.playback);
    const committed = saved();
    ui.action("settings");
    ui.action(setting);
    assert.deepEqual([ui.screen, ui.paused], ["settings", true]);
    keys(ui, esc);
    assert.equal(ui.screen, "pause");
    keys(ui, enter);
    assert.equal(ui.screen, "battle");
    assert.equal(encode(ui.state), committed);
  });
}

test("The full run and map shortcuts honor the chosen campaign and starting strain", () => {
  for (const strain of strainNames) for (const mode of ["signal", "deep"] as const) {
    const full = preset("FULL RUN", seed, mode, strain).state;
    const map = preset("MAP", seed, mode, strain).state;
    assert.deepEqual(full.deck.map(c => c.kind), strains[strain].deck);
    assert.deepEqual(full.slots.map(p => p?.kind ?? null), strains[strain].ports);
    assert.equal(map.phase, "map");
    assert.deepEqual(map.deck, full.deck);
    assert.deepEqual(map.network, full.network);
    const { ui } = session(full);
    assert.deepEqual([ui.mode, ui.strain, ui.seed], [mode, strain, seed]);
  }
});

test("Selecting a host retains its identity and never stacks route screens", () => {
  const { state } = preset("MIGRATION", seed);
  state.battle!.cycle = 2;
  state.battle!.base = BigInt(240);
  const { ui } = session(state);
  ui.action("host:B");
  assert.equal(ui.screen, "routes");
  ui.action("host:A");
  ui.action("host:B");
  keys(ui, esc);
  assert.equal(ui.screen, "battle");
  ui.action("host:B");
  const info = selection(ui, state);
  assert.deepEqual(info.route?.command.hosts, ["B"]);
  assert.equal(info.delivery, BigInt(240));
  assert.equal(info.projected, undefined);
  assert.equal(info.card, undefined);
  keys(ui, enter);
  assert.deepEqual(ui.state?.battle?.hosts.map(h => h.payload), [BigInt(0), BigInt(240)]);
});

test("An unavailable route explains its own cost instead of the selected card cost", () => {
  const { ui } = session("MIGRATION");
  ui.configure({ speed: 0 });
  keys(ui, "2", enter, "3", enter, "a", "b", enter, "4", enter, "o", "5", enter);
  const info = selection(ui, ui.state!);
  assert.equal(info.titleText, "DIRECT > B");
  assert.match(info.error!, /Need 3 CPU/);
  assert.equal(info.detail, ui.notice);
  assert.equal(info.projected, undefined);
  assert(!info.ready);
  keys(ui, "1");
  const both = selection(ui, ui.state!);
  assert.equal(both.delivery, BigInt(144));
  assert.equal(both.error, null);
  assert(both.ready);
});

test("A replay cannot restore unused compiler patches after leaving", () => {
  const { ui, saved } = session("COMPILER");
  keys(ui, "1", enter, "b", enter);
  ui.skip();
  const compiled = saved();
  const reactions = encode(ui.reactions);
  ui.replay();
  ui.skip();
  assert.equal(saved(), compiled);
  assert.equal(encode(ui.reactions), reactions);
  keys(ui, "n", enter);
  const map = saved();
  assert.equal(ui.state?.phase, "map");
  assert.equal(ui.events.length, 0);
  ui.replay();
  ui.skip();
  assert.equal(saved(), map);
  assert.equal(ui.state?.patches, 0);
  assert.equal(ui.screen, "map");
});

test("The opening hint abandons a discarded function", () => {
  const { ui } = session("FULL RUN");
  ui.configure({ speed: 0 });
  assert.match(selection(ui, ui.state!).detail, /Play INJECT/);
  keys(ui, "5", enter, "1", enter);
  assert.doesNotMatch(selection(ui, ui.state!).detail, /Play INJECT/);
});

test("The focused function, immediate bonus, recipient and Enter agree at every tutorial decision", () => {
  for (const value of ["BAL-0001", "QA-001", "QA-002", "QA-003", "436"]) {
    const { ui } = session(preset("FULL RUN", value).state);
    ui.configure({ speed: 0 });
    const describe = () => selection(ui, ui.state!);
    keys(ui, "2");
    assert.doesNotMatch(describe().detail, /Play INJECT/);
    keys(ui, "1");
    assert.match(describe().detail, /Play INJECT/);
    keys(ui, enter);
    assert.equal(describe().card?.kind, "AMPLIFY");
    assert.match(describe().receipt!.text, /echo.sys \+12 BASE FREE/);
    assert.match(describe().detail, /Play AMPLIFY/);
    keys(ui, enter);
    assert.equal(describe().primary, "release");
    assert.equal(describe().card, undefined);
    assert.match(describe().titleText, /OVERLOAD READY/);
    keys(ui, enter);
    assert.equal(ui.question?.title, "OVERLOAD");
    keys(ui, esc);
    keys(ui, String(ui.cursor + 1));
    assert.equal(describe().primary, "play");
    const free = ui.card?.kind === "FLUSH";
    keys(ui, enter);
    if (free) {
      assert.equal(ui.screen, "target");
      assert.equal(describe().titleText, "DISCARD");
    } else assert(ui.notice);
  }
});

test("Tutorial scores only include credited values and the new digit starts on the award beat", () => {
  const { ui } = session("FULL RUN");
  const totals = new Set<bigint>();
  for (let i = 0; i < 2; i++) {
    keys(ui, enter);
    while (ui.busy) {
      const f = ui.frame!;
      const value = payload(ui.display!.battle!);
      totals.add(value);
      if (f.event.kind === "mult" || f.event.kind === "base") assert.equal(value, payload(f.event.after));
      ui.tick(7);
    }
  }
  assert.deepEqual([...totals].map(Number), [0, 12, 24, 48, 72]);
  assert.equal(ui.primary, "release");
});

test("Scanner sweep, guard contact and credit receipt survive normal, muted, reduced and skipped playback", () => {
  for (const variant of ["normal", "reduced", "skip", "instant", "muted"]) {
    const { ui, sounds } = session("SCANNER FIXED");
    ui.configure({ speed: 0 });
    keys(ui, "3", enter, "1", enter, "1", enter, "4");
    assert.match(selection(ui, ui.state!).detail, /echo.sys spent/);
    keys(ui, enter);
    ui.configure({ speed: variant === "instant" ? 0 : 1, muted: variant === "muted", reduced: variant === "reduced" });
    keys(ui, space);
    if (variant !== "instant") {
      const first = ui.frame!;
      assert.equal(first.event.kind, "block");
      assert.match(selection(ui, ui.display!).detail, /Scanning echo.sys/);
      if (variant !== "muted") assert(sounds.some(([id, delay]) => id === "guard" && delay === first.length * protocolContact));
      if (variant !== "skip") {
        ui.tick(first.length * protocolContact + .01);
        assert(ui.frame!.arrived);
        assert.match(selection(ui, ui.display!).detail, /Blocked/);
        ui.tick(first.length * (1 - protocolContact));
        assert.match(selection(ui, ui.display!).receipt!.text, /GUARD saved echo.sys/);
        ui.tick(3333);
      } else keys(ui, enter);
    }
    const settled = selection(ui, ui.state!);
    assert.equal(settled.receipt?.text, "GUARD saved echo.sys");
    assert.match(warning(ui.state!)[1], /amp.sys/);
    keys(ui, "1");
    assert(!selection(ui, ui.state!).receipt);
  }
});

test("Offline, missing and patched sources have different forecasts", () => {
  const { state } = preset("SCANNER FIXED", seed);
  const echo = state.slots[0]!;
  state.battle!.locked[echo.id] = 1;
  const detail = () => {
    const { ui } = session(state);
    keys(ui, "1");
    return selection(ui, ui.state!).detail;
  };
  assert.match(detail(), /echo.sys OFFLINE 1/);
  delete state.battle!.locked[echo.id];
  echo.patch = "DEEP";
  assert.match(detail(), /echo.sys DEEP/);
  state.slots[0] = null;
  assert.match(detail(), /echo.sys absent/);
  const { ui } = session("SCANNER FIXED");
  ui.configure({ speed: 0 });
  keys(ui, "3", enter, "1", enter, "1", enter, "4", enter, space, "1", enter, "4", enter, space, "2", enter, "3");
  const info = selection(ui, ui.state!);
  assert.match(info.detail, /amp.sys OFFLINE 1/);
  assert.match(info.detail, /boost.sys x2/);
  assert.equal(info.projected, BigInt(600));
});

test("Leech debits zero, one or two packets without committing the presentation to storage", () => {
  for (const cpu of [0, 1, 3]) {
    const { state } = laboratoryBattle(seed, "LEECH");
    state.battle!.cpu = cpu;
    const { ui, saved, sounds } = session(state);
    keys(ui, space);
    if (ui.screen === "confirm") keys(ui, enter);
    const committed = saved();
    const beat = ui.frame!;
    const start = state.battle!.threshold;
    const count = Math.min(2, cpu);
    assert.equal(beat.event.kind, "attack");
    assert.equal(beat.event.count, count);
    assert.equal(sounds.filter(([cue]) => cue === "protocol-hit").length, count);
    ui.tick(firstDebit * beat.length + .01);
    assert.equal(ui.display!.battle!.cpu, cpu - Number(count === 2));
    assert.equal(ui.display!.battle!.threshold, start + BigInt(count === 2 ? 12 : 0));
    ui.tick((protocolContact - firstDebit) * beat.length);
    assert.equal(ui.display!.battle!.cpu, cpu - count);
    assert.equal(ui.display!.battle!.threshold, start + BigInt(count * 12));
    ui.skip();
    assert.equal(saved(), committed);
    assert.equal(selection(ui, ui.state!).receipt?.text, "LEECH / +" + count * 12 + " target");
  }
});

test("FORK uses the allocated slot and repeated selection keeps a continuous pose", () => {
  const { state } = preset("SCANNER FIXED", seed);
  setHand(state, ["FORK", "FORK", "INJECT"]);
  const { ui } = session(state);
  keys(ui, "1", enter);
  assert.equal(ui.frame?.allocation, 0);
  ui.skip();
  keys(ui, "2", enter);
  assert.equal(ui.frame?.allocation, 1);
  const hand = new HandMotion();
  assert.equal(hand.sample(0, "a", true, 0, false), 0);
  const first = hand.sample(0, "a", true, 50, false);
  assert(first > 0 && first < 1);
  assert.equal(hand.sample(0, "a", false, 50, false), first);
  const lower = hand.sample(0, "a", false, 70, false);
  assert(lower < first);
  assert.equal(hand.sample(0, "a", true, 70, false), lower);
  assert.equal(hand.sample(0, "a", true, 200, false), 1);
  assert.equal(hand.sample(0, "b", false, 201, false), 0);
  assert.equal(hand.sample(0, "b", true, 201, true), 1);
});

test("One firewall sweep preserves both port outcomes in either shield order", () => {
  for (const guard of [null, 3, 5]) {
    const { state } = laboratoryBattle(seed, "FIREWALL");
    if (guard !== null) state.battle!.shields[state.slots[guard]!.id] = "GUARD";
    const expected = [3, 5].map(i => state.slots[i]!.kind.split(".")[0].toUpperCase() + (i === guard ? " SAVED" : " OFFLINE")).join(" / ");
    for (const mode of ["normal", "2x", "reduced", "skip", "instant"]) {
      const { ui, sounds } = session(structuredClone(state));
      ui.configure({ speed: mode === "2x" ? 2 : mode === "instant" ? 0 : 1, reduced: mode === "reduced" });
      keys(ui, space);
      if (ui.screen === "confirm") keys(ui, enter);
      const committed = encode(ui.state);
      if (mode !== "instant") {
        assert.equal(sounds.filter(([cue]) => cue === "protocol-scan").length, 1);
        assert.equal(ui.frame!.followUp, false);
        assert.equal(ui.frame!.event.port, 3);
        ui.tick(ui.frame!.length + .05);
        assert.equal(ui.frame!.followUp, true);
        assert.equal(ui.frame!.event.port, 5);
        assert.equal(selection(ui, ui.display!).receipt?.text, expected.split(" / ")[0]);
        if (mode === "skip") ui.skip();
        else {
          ui.tick(ui.frame!.length * .85);
          assert.equal(selection(ui, ui.display!).receipt?.text, expected);
          ui.tick(3333);
        }
      }
      assert.equal(encode(ui.state), committed);
      const recap = selection(ui, ui.state!).receipt!;
      assert.equal(recap.text, expected);
      assert.deepEqual(recap.protectedPorts, guard === null ? [] : [guard]);
      for (const port of [3, 5]) {
        assert.equal(ui.state!.battle!.locked[state.slots[port]!.id], port === guard ? undefined : 2);
      }
    }
  }
});

test("Leaving hover restores the proposed release and never loses a deliberate selection", () => {
  const { ui } = session(preset("FULL RUN", "BAL-0001").state);
  ui.configure({ speed: 0 });
  keys(ui, enter, enter);
  assert.equal(ui.primary, "release");
  ui.hover("pick:3");
  assert.equal(ui.primary, "play");
  ui.hover("");
  assert.equal(ui.primary, "release");
  ui.hover("pick:3");
  keys(ui, "4");
  ui.hover("");
  assert.equal(ui.primary, "play");
  assert.equal(ui.cursor, 3);
  ui.hover("pick:4");
  ui.hover("");
  assert.equal(ui.cursor, 3);
  keys(ui, enter);
  assert.equal(ui.screen, "target");
});

test("The first migration pulse never claims a boot before its contact", () => {
  const { ui } = session("MIGRATION");
  ui.configure({ speed: 0 });
  keys(ui, "2", enter, "3", enter, "a", "b", enter, "4", enter);
  ui.configure({ speed: 1 });
  keys(ui, enter, "1", enter);
  let live = 0;
  while (ui.busy) {
    const f = ui.frame!;
    if (f.event.kind === "boot") {
      assert.match(selection(ui, ui.display!).detail, /Booting/);
      assert.equal(ui.display?.battle?.hosts.filter(h => h.online).length, live);
      ui.tick(f.length * f.contact + .01);
      assert.match(selection(ui, ui.display!).detail, /online/);
      assert.equal(ui.display?.battle?.hosts.filter(h => h.online).length, ++live);
    }
    ui.tick(f.start + f.length - ui.elapsed + .01);
  }
  assert.equal(live, 2);
});

test("A remaining bridge target keeps its host key after one delivery", () => {
  const { state } = laboratoryBattle(seed, "WATCHDOG");
  setHand(state, ["BRIDGE", "INJECT", "AMPLIFY"]);
  state.battle!.hosts[0].payload = state.battle!.threshold;
  const { ui } = session(state);
  ui.configure({ speed: 0 });
  keys(ui, "1", enter);
  assert.deepEqual(ui.targets, ["B"]);
  keys(ui, "a");
  assert.match(ui.notice, /Host A/);
  keys(ui, "b");
  assert.equal(ui.notice, "");
  keys(ui, enter);
  assert.equal(ui.state!.battle!.ram[0].target, "B");
});
