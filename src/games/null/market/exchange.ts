import { cardSpec, functionNames, functions, isProcess, limits, packName, processes, processNames, type FunctionName, type Offer, type ProcessName } from "../content/catalog";
import { kernelLocks, type Protocol } from "../content/protocols";
import { shuffle } from "../engine/random";
import { addCard, addPort, requireRule, Transaction } from "../engine/transaction";
import type { Command, RunState } from "../engine/types";
import { currentNode, encountersAhead, isInheritedNetwork, migrationAhead } from "../network/graph";

export const rerollCost = 8;
export const price = (item: Offer) => isProcess(item) ? processes[item].cr : functions[item].cr;

function rackConflicts(s: RunState, ahead: Protocol[], purchase?: Extract<Command, { type: "BUY" }>) {
  const blocked = new Set<Offer>();
  const slots = s.slots.map((p, i) => purchase?.port === i && isProcess(purchase.item) ? purchase.item : p?.kind);
  const count = slots.filter(Boolean).length;
  const inherited = isInheritedNetwork(s);
  const kernel = ahead.includes("KERNEL") && kernelLocks(inherited, s.mode === "signal" && (s.rules ?? 1) >= 3)
    .some(([, kind]) => slots.includes(kind));
  const lock = ahead.includes("SCANNER") || inherited && ahead.includes("ROOT") || kernel;
  const rotate = ahead.includes("SCHEDULER") && [0, 3].some(start => slots.slice(start, start + 3).filter(Boolean).length > 1);
  const corrupt = ahead.includes("CORRUPTOR") && slots.includes("cache.sys");
  const single = lock || rotate || corrupt;
  if (count < 2 || !(lock || rotate)) blocked.add("REDIRECT");
  if (!single) blocked.add("cloak.sys");
  if (!count || !(single || ahead.includes("FIREWALL"))) blocked.add("GUARD").add("LATCH");
  if (!slots.some(kind => kind && ["echo.sys", "amp.sys", "cache.sys", "stack.sys", "twin.sys"].includes(kind))) blocked.add("REBOOT");
  return blocked;
}

function restrictLegacyProcesses(s: RunState, ahead: Protocol[], cards: FunctionName[], blocked: Set<Offer>) {
  const available = (kind: FunctionName) => cards.includes(kind) || s.deck.some(c => c.kind === kind);
  if (!available("BRIDGE")) blocked.add("relay.sys");
  if (!ahead.includes("QUARANTINE")) blocked.add("ghost.sys");
  if (available("LOOP")) return;
  const packed = s.slots.every(Boolean);
  const specs = [...s.deck.map(cardSpec), ...cards.map(k => functions[k])];
  const seeded = isInheritedNetwork(s) && ahead.includes("GARBAGE COLLECTOR") ? 2 : 0;
  const ram = specs.reduce((sum, spec) => sum + spec.ram, seeded + Number(packed));
  if (!available("INJECT")) blocked.add("echo.sys");
  if (!available("AMPLIFY")) blocked.add("amp.sys");
  if (!available("CACHE")) blocked.add("cache.sys");
  if (!available("FORK")) blocked.add("twin.sys");
  if (!ram) blocked.add("stack.sys");
  if (ram < limits.ram) blocked.add("prism.sys");
  if (!packed && !specs.some(spec => spec.burn)) blocked.add("clone.sys");
  if (!s.deck.some(c => c.kind === "BOOST*") && !s.slots.some(p => p?.kind === "boost.sys" && p.patch !== "EARLY")) blocked.add("mirror.sys");
}

function cheapest(items: Offer[], count: number) {
  if (count <= 0) return 0;
  if (count > items.length) return Infinity;
  return items.map(price).sort((a, b) => a - b).slice(0, count).reduce((a, b) => a + b, 0);
}

function finalMarketSupport(s: RunState, ahead: Protocol[]) {
  if (s.mode === "deep" && s.network.number === 4 && migrationAhead(s)) return;
  const reachable = new Set(currentNode(s).next.filter(kind => !s.network.visited.includes(kind)));
  for (const kind of reachable) {
    if (kind === "MARKET" || kind === "CACHE") return;
    const node = s.network.nodes.find(n => n.kind === kind);
    for (const next of node?.next ?? []) if (!s.network.visited.includes(next)) reachable.add(next);
  }
  const compiler = reachable.has("COMPILER");
  const seeded = isInheritedNetwork(s) && ahead.includes("GARBAGE COLLECTOR") ? 2 : 0;
  const free = s.slots.filter(p => !p).length;
  const specs = s.deck.map(cardSpec);
  const twinLink = compiler && s.deck.some(c => c.kind === "BRIDGE" && !c.patch);
  const ram = specs.reduce((sum, spec) => sum + spec.ram, Number(twinLink));
  const boost = s.slots.findIndex(p => p?.kind === "boost.sys");
  const owned = new Set(s.deck.map(c => c.kind));

  return (item: ProcessName, stock: Offer[], port?: number) => {
    const budget = Math.max(0, s.credits - price(item));
    const extras = stock.filter(k => k !== item && !s.sold.includes(k) && price(k) <= budget);
    const available = (kind: FunctionName) => owned.has(kind) || extras.includes(kind);
    if (available("LOOP")) return true;
    const chips = extras.filter(isProcess);
    const packCost = (count: number) => count ? cheapest(chips, free + count - 1) : 0;
    switch (item) {
      case "echo.sys": return available("INJECT");
      case "amp.sys": return available("AMPLIFY");
      case "cache.sys": return available("CACHE");
      case "twin.sys": return available("FORK");
      case "relay.sys": return available("BRIDGE") || compiler && available("BEACON");
      case "mirror.sys": {
        if (owned.has("BOOST*") || extras.includes("boost.sys")) return true;
        if (boost < 0) return false;
        if (s.slots[boost]?.patch !== "EARLY") return true;
        if (!free && port !== undefined && port !== boost) return chips.length > 0;
        return packCost(1) <= budget;
      }
      case "clone.sys":
        return specs.some(c => c.burn) || extras.some(k => !isProcess(k) && functions[k].burn) || packCost(1) <= budget;
      case "stack.sys":
      case "prism.sys": {
        const need = (item === "stack.sys" ? 1 : limits.ram - seeded) - ram;
        if (need <= 0) return true;
        const cards = extras.filter(k => !isProcess(k) && functions[k].ram);
        for (let packs = 0; packs <= need; packs++) {
          const left = budget - packCost(packs);
          if (cheapest(cards, need - packs) <= left) return true;
          if (compiler && cards.includes("BRIDGE") &&
            price("BRIDGE") + cheapest(cards.filter(k => k !== "BRIDGE"), need - packs - 2) <= left) return true;
        }
        return false;
      }
      default: return true;
    }
  };
}

function candidates(s: RunState, blocked: Set<Offer>) {
  const migration = migrationAhead(s);
  const guards = s.network.nodes.some(n => n.kind === "QUARANTINE");
  const legacyRedirect = s.network.nodes.some(n => (n.kind === "SCANNER" || n.kind === "SCHEDULER") && !s.network.visited.includes(n.kind));
  const redirect = legacyRedirect || (s.rules && !blocked.has("REDIRECT"));
  const cards = functionNames.filter(kind => {
    if (s.sold.includes(kind)) return false;
    if ((kind === "BRIDGE" || kind === "BEACON") && !migration) return false;
    if (kind === "ZERO DAY" && (s.burned.includes(kind) || s.deck.some(c => c.kind === kind))) return false;
    if (kind === "REDIRECT" && !redirect) return false;
    return true;
  });
  const chips = processNames.filter(kind => !s.sold.includes(kind) && !s.slots.some(p => p?.kind === kind) &&
    (kind !== "ghost.sys" || guards) && (kind !== "relay.sys" || migration));
  return { cards, chips, migration };
}

function shelf<T extends Offer>(items: T[], blocked: Set<Offer>) {
  let replacement = 3;
  const offers: T[] = [];
  for (const kind of items.slice(0, 3)) {
    if (!blocked.has(kind)) offers.push(kind);
    else {
      while (replacement < items.length && blocked.has(items[replacement])) replacement++;
      if (replacement < items.length) offers.push(items[replacement++]);
    }
  }
  return offers;
}

export function populate(s: RunState, cache = false) {
  const ahead = s.rules ? encountersAhead(s) : undefined;
  const blocked = ahead ? rackConflicts(s, ahead) : new Set<Offer>();
  const pool = candidates(s, blocked);
  const previous = s.stock;
  const fresh = <T extends Offer>(values: T[]) => shuffle(values, s.rng, "shop").sort((a, b) => Number(previous.includes(a)) - Number(previous.includes(b)));
  const promote = (item: Offer) => !s.rules || !previous.includes(item);
  const cards = fresh(pool.cards);
  const chips = fresh(pool.chips);
  if (s.strain === "CIRCUIT" && !cache) {
    const resonant = chips.findIndex(kind => processes[kind].loop > 1 && promote(kind));
    if (resonant >= 0) chips.unshift(...chips.splice(resonant, 1));
    if (!s.deck.some(c => c.kind === "LOOP") && cards.includes("LOOP") && promote("LOOP")) cards.unshift(...cards.splice(cards.indexOf("LOOP"), 1));
  }
  const routed = pool.migration && !cache && !s.rerolled && !s.deck.some(c => c.kind === "BRIDGE");
  if (routed && cards.includes("BRIDGE")) cards.unshift(...cards.splice(cards.indexOf("BRIDGE"), 1));
  if (routed && chips.includes("relay.sys")) chips.unshift(...chips.splice(chips.indexOf("relay.sys"), 1));
  const offers = shelf(cards, blocked);
  if (cache) {
    s.stock = offers;
    return;
  }
  const supported = s.rules === 4 && ahead ? finalMarketSupport(s, ahead) : undefined;
  if (ahead && !supported) restrictLegacyProcesses(s, ahead, offers, blocked);
  if (supported && !ahead?.includes("QUARANTINE")) blocked.add("ghost.sys");
  let items = shelf(chips, blocked);
  while (supported) {
    const stock = [...offers, ...items];
    const rejected = items.filter(item => !supported(item, stock));
    if (!rejected.length) break;
    for (const item of rejected) blocked.add(item);
    items = shelf(chips, blocked);
  }
  s.stock = [...offers, ...items];
}

export function openMarket(tx: Transaction, cache: boolean) {
  const s = tx.state;
  s.phase = cache ? "cache" : "market";
  s.stock = [];
  s.sold = [];
  s.rerolled = false;
  populate(s, cache);
}

export function reroll(tx: Transaction) {
  const s = tx.state;
  requireRule(!s.rerolled, "Stock already refreshed.");
  requireRule(s.credits >= rerollCost, "Refresh costs " + rerollCost + " CR.");
  s.credits -= rerollCost;
  s.stats.spent += rerollCost;
  s.rerolled = true;
  populate(s);
  tx.emit("reroll", "MARKET", "New stock received.");
}

export function buy(tx: Transaction, command: Extract<Command, { type: "BUY" }>) {
  const s = tx.state;
  const { item, port, replace } = command;
  requireRule(s.stock.includes(item) && !s.sold.includes(item), "Offer unavailable.");
  const cost = price(item);
  requireRule(s.credits >= cost, "Short by " + (cost - s.credits) + " CR.");
  if (s.rules && (replace || s.sold.some(isProcess))) {
    requireRule(!rackConflicts(s, encountersAhead(s), command).has(item), "No matching target with these ports.");
  }
  if (isProcess(item)) {
    requireRule(!s.slots.some(p => p?.kind === item), "Process already installed.");
    requireRule(port !== undefined && Number.isInteger(port) && port >= 0 && port < s.slots.length, "Select a port.");
    const old = s.slots[port];
    requireRule((old && old.id === replace) || (!old && !replace), "Confirm the current port before replacing.");
    requireRule(!old || s.slots.every(Boolean), "Choose a free port.");
    if (s.rules === 4) {
      const supported = finalMarketSupport(s, encountersAhead(s));
      requireRule(!supported || supported(item, s.stock, port), "No affordable combo for this process.");
    }
    if (old) {
      const card = addCard(s, packName(old.kind));
      tx.emit("pack", old.kind, card.kind + " recovered as a single-use function.", { port, id: old.id, card });
    }
    const p = addPort(s, item, port);
    tx.emit("install", item, "Installed in port " + (port + 1) + ".", { id: p.id, port });
  } else {
    requireRule(port === undefined && replace === undefined, "Functions go into the deck.");
    requireRule(item !== "ZERO DAY" || (!s.burned.includes(item) && !s.deck.some(c => c.kind === item)), "Only one ZERO DAY per run.");
    const card = addCard(s, item);
    tx.emit("purchase", item, "Added to deck.", { card, id: card.id });
  }
  s.sold.push(item);
  s.credits -= cost;
  s.stats.spent += cost;
  tx.emit("reward", item, "Paid " + cost + " CR.", { count: -cost });
}

export function take(tx: Transaction, item?: FunctionName) {
  const s = tx.state;
  if (item !== undefined) {
    requireRule(s.stock.includes(item) && !isProcess(item), "Choose one available function.");
    const card = addCard(s, item);
    tx.emit("purchase", item, "Recovered for free.", { card, id: card.id });
  }
  s.stock = [];
  s.phase = "map";
}

export function rewire(tx: Transaction, id: string, port: number) {
  const { slots } = tx.state;
  const from = slots.findIndex(p => p?.id === id);
  requireRule(from >= 0 && Number.isInteger(port) && port >= 0 && port < slots.length && port !== from, "Choose another port.");
  [slots[from], slots[port]] = [slots[port], slots[from]];
  tx.emit("install", slots[port]!.kind, "Moved from port " + (from + 1) + " to " + (port + 1) + ".", { id, port, key: from });
}
