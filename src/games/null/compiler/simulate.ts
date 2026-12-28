import { branches, cardSpec, limits, title, type Card, type Instance } from "../content/catalog";
import { allocate, openBattle, update } from "../engine/battle";
import { legalTargets, routes } from "../engine/legality";
import { endCycle } from "../engine/resolve";
import { dispatch } from "../engine/run";
import { payload, Transaction } from "../engine/transaction";
import type { Battle, Command, GameEvent, RunState } from "../engine/types";

export type Sample = { source: string; detail: string; result: string; events: GameEvent[] };
export type Demo = { topic: string; steps: Sample[]; paired: boolean; routed: boolean; target: Instance };

function sampleCards(s: RunState, target: Instance) {
  const card = s.deck.find(c => c.id === target.id);
  const inject = s.deck.filter(c => c.kind === "INJECT");
  const amplify = s.deck.filter(c => c.kind === "AMPLIFY");
  switch (target.kind) {
    case "AMPLIFY": return [inject[0], card];
    case "FORK":
    case "GUARD": return [card, inject[0]];
    case "echo.sys": return [inject[0], inject[1]];
    case "amp.sys": return [inject[0], amplify[0], amplify[1]];
    case "clock.sys": return [inject[0], inject[1], inject[2]];
    case "boost.sys":
    case "cell.sys": return [];
    case "relay.sys": {
      const bridge = s.deck.find(c => c.kind === "BRIDGE" && (c.patch === "TWIN LINK") === (target.patch === "BROADCAST"));
      return bridge ? [bridge] : [];
    }
    default: return [card];
  }
}

function describe(events: GameEvent[], target: Instance, after: Battle) {
  const store = events.find(e => e.kind === "store");
  const via = events.find(e => e.kind === "charge")?.via;
  if (store && via && after.ram.some(t => t.target === via)) return "Stored on " + store.targets![0] + ". Link to " + via + " still open.";
  if (store) return "Stored on host " + store.targets?.join(" and ") + ".";
  const links = events.filter(e => e.kind === "temp" && e.temp?.target);
  if (links.length) {
    const ttl = links[0].temp!.ttl;
    return links.length + " RAM / " + ttl + (ttl === 1 ? " pulse" : " pulses");
  }
  const fork = after.ram.find(t => t.kind === "fork");
  if (fork) return "Copy waiting / " + fork.ttl + (fork.ttl === 1 ? " cycle" : " cycles");
  const draws = events.filter(e => e.kind === "draw").reduce((n, e) => n + (e.count ?? 0), 0);
  if (draws) return draws + (draws === 1 ? " card drawn" : " cards drawn");
  const block = events.find(e => e.kind === "block");
  if (block) return events.find(e => e.source === "COUNTER")?.message || block.message;
  if (after.exiled.includes(target.id) && events.some(e => e.kind === "play" && e.id === target.id)) return "Exiled for this battle.";
  const refresh = events.find(e => e.kind === "cycle");
  if (target.patch === "STEADY" && refresh && refresh.after.cpu > limits.cpu) return "Carried " + (refresh.after.cpu - limits.cpu) + " CPU into the refresh.";
  const bonus = events.find(e => e.source === target.kind && ["cpu", "mult", "scale"].includes(e.kind));
  if (bonus) return target.kind + " " + bonus.message;
  const copies = events.filter(e => e.kind === "copy");
  if (copies.length) return copies.map(e => e.source).join(" > ");
  return events.find(e => e.kind === "process")?.source || events[0]?.message || "Cycle closed.";
}

export function simulate(s: RunState, item: Instance, patch?: string): Demo {
  const routed = item.kind === "BRIDGE" || item.kind === "relay.sys";
  const steps: Sample[] = [];
  const demo: Demo = { target: { ...item }, topic: patch ?? item.patch ?? item.kind, steps, paired: false, routed };
  const blocked = (source: string, detail: string) => {
    steps.push({ source, detail, result: "BLOCKED", events: [] });
    return demo;
  };
  const compiled = patch === undefined ? undefined : dispatch(s, { type: "COMPILE", id: item.id, branch: patch }, false);
  if (compiled && !compiled.ok) return blocked("COMPILE", compiled.error);
  let state = compiled?.state ?? structuredClone(s);
  const target = [...state.deck, ...state.slots].find(i => i?.id === item.id);
  if (!target || target.kind !== item.kind) return blocked("TEST", "Component missing.");
  if (!branches[target.kind]) return blocked("TEST", "No compiler branch.");
  demo.target = target;
  demo.topic = target.patch ?? target.kind;
  const hand = sampleCards(state, target);
  if (!hand.every((c): c is Card => !!c)) return blocked("TEST HAND", "Missing cards for this test.");
  const tx = new Transaction(state, false);
  const close = target.kind === "boost.sys" || target.kind === "cell.sys";
  openBattle(tx, routed ? "WATCHDOG" : close ? "SIEVE" : "SCANNER", true);
  if (target.kind === "boost.sys" && target.patch !== "EARLY") endCycle(tx, false);
  const b = tx.battle;
  const opening = target.patch === "DAEMON" ? hand.slice(0, 1) : hand;
  b.hand = [...opening.map(c => c.id), ...Array(limits.hand - opening.length).fill(null)];
  b.draw = [...hand.slice(opening.length), ...state.deck.filter(c => !hand.includes(c))].map(c => c.id);
  b.discard = [];
  let detail = "Isolated draw with your current ports.";
  if (target.kind === "cell.sys") detail = "First refresh with " + target.kind + ".";
  if (routed || target.kind === "boost.sys") {
    update(tx, "base", b.threshold - b.base, "TEST");
    detail = routed ? "Start at delivery threshold." : (b.cycle === b.limit ? "Final" : "Penultimate") + " cycle at threshold.";
  }
  if (routed && !hand.length) {
    allocate(tx, "bridge", 1, { target: "A" });
    if (target.patch === "BROADCAST") allocate(tx, "bridge", 1, { target: "B" });
    detail = "At threshold with " + b.ram.length + (b.ram.length === 1 ? " test link." : " test links.");
  }
  const extra = hand.reduce((sum, c) => sum + cardSpec(c).cpu, 0) - b.cpu;
  if (extra > 0) {
    update(tx, "cpu", extra, "TEST");
    detail = "Added " + extra + " test CPU for this hand.";
  }
  steps.push({ source: routed ? "LINK TEST" : "TEST CYCLE", detail, result: b.cpu + " CPU", events: tx.events });

  const action = (command: Command, source: string) => {
    const result = dispatch(state, command, false);
    if (!result.ok) {
      blocked(source, result.error);
      return false;
    }
    state = result.state;
    const after = state.battle!;
    const events = result.events;
    const value = after.hosts.length ? after.hosts.filter(h => !!h.payload).length + " / 2 stored" :
      payload(after) + " / " + after.cpu + " CPU";
    steps.push({ source, detail: describe(events, target, after), result: value, events });
    return true;
  };
  for (const card of hand) {
    if (!opening.includes(card) && !action({ type: "END" }, "CLOSE")) return demo;
    const targets = legalTargets(state, card)[0];
    if (!action({ type: "PLAY", id: card.id, targets }, title(card))) return demo;
  }
  if (routed) {
    const pulses = target.patch === "PERSIST" || target.patch === "LONG RANGE" && (s.rules ?? 1) >= 3 ? 2 : 1;
    for (let i = 0; i < pulses; i++) {
      const route = routes(state).find(r => target.patch === "LONG RANGE" && i === 0 ? r.command.mode === "RELAY" :
        target.patch === "BROADCAST" ? r.command.hosts.length === 2 : r.command.mode === "LINK");
      if (!route) return blocked("SEND", "No compatible link.");
      if (!action(route.command, route.label)) return demo;
      demo.paired = route.command.hosts.length === 2 && state.battle!.hosts.every(h => h.online);
    }
  } else if (target.kind === "GUARD" || close) action({ type: "END" }, "CLOSE");
  return demo;
}
