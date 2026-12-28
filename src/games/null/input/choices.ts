import { branches, cardSpec, isProcess, processSpec, title, type Card, type Instance, type Resident } from "../content/catalog";
import { handOf, tempName } from "../engine/battle";
import type { Strain } from "../content/strains";
import { legalTargets, routes } from "../engine/legality";
import type { Phase, RunState, Temporary } from "../engine/types";
import { currentNode } from "../network/graph";
import type { Settings } from "../saves/storage";

export type Screen = Phase | "boot" | "menu" | "setup" | "help" | "settings" | "pause" | "inspect" | "log"
  | "confirm" | "rewire" | "target" | "routes" | "install" | "patch" | "simulation";

type Focus = { cursor: number; armed: number; manual?: boolean };
export type View = Focus & { screen: Screen; page: number; selected: string[]; beforeHover?: Focus };
export const view = (screen: Screen, cursor = 0, page = 0): View => ({ screen, cursor, page, selected: [], armed: -1 });
export type Option = [id: string, label: string, value?: string];

export function menuOptions(screen: Screen, s: RunState | null, settings: Settings, embedded: boolean, seed: string, deep: boolean, strain: Strain) {
  const toggle = (value: boolean) => value ? "ON" : "OFF";
  const percent = (value: number) => Math.round(value * 100) + "%";
  const items: Option[] = [];
  if (screen === "menu") {
    if (s) items.push(["continue", s.phase === "complete" ? "Run report" : "Continue"]);
    items.push(["new", "New run"], ["help", "How to play"], ["settings", "Settings"]);
    if (embedded) items.push(["exit", "Return to desktop"]);
  } else if (screen === "setup") {
    items.push(["start", "Start run"], ["mode", "Route", deep ? "DEEP" : "SIGNAL"], ["strain", "Strain", strain], ["seed", "Seed", seed],
      ["random", "Generate seed"], ["back", "Back"]);
  } else if (screen === "pause") {
    items.push(["back", "Resume"], ["inspect", "Inspect build"], ["log", "Reaction log"], ["help", "How to play"],
      ["settings", "Settings"], ["restart", "Restart run"], ["home", "Save & quit to menu"]);
    if (embedded) items.push(["exit", "Return to desktop"]);
  } else if (screen === "settings") {
    items.push(["mute", "Mute", toggle(settings.muted)], ["volume", "Volume", percent(settings.volume)],
      ["crt", "CRT", percent(settings.crt)], ["speed", "Animation", settings.speed ? settings.speed + "x" : "INSTANT"],
      ["reduced", "Reduced motion", toggle(settings.reduced)], ["contrast", "High contrast", toggle(settings.contrast)],
      ["echoes", "Desktop signal", toggle(settings.echoes)], ["clear", "Reset save"], ["back", "Back"]);
  }
  return items;
}

export const inDeck = (s: RunState, ports: boolean): Instance[] => {
  const items: Instance[] = ports ? s.slots.filter((p): p is Resident => !!p) : [...s.deck];
  const rank = (v: Instance) => !branches[v.kind] ? 3 : v.patch ? 2 : ["BRIDGE", "relay.sys"].includes(v.kind) ? 0 : 1;
  return items.sort((a, b) => rank(a) - rank(b));
};

export function describe(item: Instance, s?: RunState) {
  if (item.patch === "LONG RANGE" && (s?.rules ?? 1) >= 3) {
    return "Hop through one host to reach the other. Keep the first link for a free second send.";
  }
  return isProcess(item.kind) ? processSpec(item as Resident).detail : cardSpec(item as Card).detail;
}

export function targetIdName(s: RunState, id: string) {
  if (id === "A" || id === "B") return "HOST " + id;
  const temp = s.battle?.ram.find(t => t.id === id);
  if (temp) return tempName(temp);
  const item = s.slots.find(p => p?.id === id) || s.deck.find(c => c.id === id);
  return item ? title(item) : "Unknown";
}

export function tempDetail(t: Temporary) {
  if (t.packed) return processSpec({ id: "", kind: t.packed }).recover;
  const details = {
    fork: "Copies the next compatible function " + (t.power === 2 ? "twice." : "once."),
    buffer: "First INJECT this cycle gains 6 BASE.",
    mirror: "Next AMPLIFY gets 1 extra MULT.",
    bridge: "Linked to host " + t.target + ". SEND spends one pulse.",
    beacon: "Free transfer to host " + t.target + ".",
    heat: "Borrowed CPU. Next refresh still costs one.",
    stack: "Each later play gives 4 BASE.",
    capacitor: "Banks up to 2 unused CPU at refresh.",
    prism: "Splits INJECT or BURST. Pair with RAM for 1 MULT.",
    swarm: "Gains 5 BASE per occupied slot at cycle close.",
    latch: "Shield armed. A successful block adds 1 MULT.",
    pack: "Single-use resident.",
  };
  return details[t.kind];
}

export const freePorts = (s: RunState) => {
  const full = s.slots.every(Boolean);
  return s.slots.flatMap((p, i) => !p || full ? [i] : []);
};

export const targetsFor = (s: RunState, key: number) => {
  const card = handOf(s)[key];
  return card ? legalTargets(s, card).flat() : [];
};

export const helpPages = [
  ["01", "BUILD A PAYLOAD", "Play INJECT to add BASE. Then play AMPLIFY for MULT. Resident processes can repeat both. Watch the numbers on the left.", "Reach the target, then choose OVERLOAD. Extra power is yours to keep until the battle ends."],
  ["02", "SPEND YOUR CPU", "Cards cost CPU. End a cycle to discard the hand, refresh CPU and draw again. BASE and MULT carry over. An empty draw pile shuffles the discard pile.", "Read the attack before ending. GUARD stops one hit. Install boost.sys to double MULT at the final close."],
  ["03", "CHAIN PROCESSES", "Six resident ports stay with you. Temporary processes share three RAM slots. Their clocks run on cycles or sends.", "Try FORK before AMPLIFY. The oldest fork copies first, then RAM, then resident ports in queue order. Copies cost no CPU."],
  ["04", "REWIRE THE RUN", "Choose a network route. Buy a function or install a chip in Market. When ports fill, a swap packs the old chip into a single-use card.", "Each Compiler patch upgrades one copy. Inspect the two branches before accepting. A star means the card burns for good."],
  ["05", "SURVIVE ERASURE", "On migration nodes each host needs its own full copy. Build power, then SEND. DIRECT costs 3 CPU per host. A link cuts the cost.", "Every send closes a cycle. The source is erased after both deliveries or at the deadline. Only a pair of bootable copies survives."],
  ["06", "RESONANCE", "LOOP visits each active port in order. Inspect the ports. A resonant process has a LOOP multiplier. Six together give six passes.", "Try CIRCUIT on DEEP. Look for LOOP and tune all six ports. A hidden node listens at the end of network 05."],
  ["07", "INPUT GUIDE", "Use numbers or arrows to select a card or target. Enter takes the highlighted action. Space ends the cycle. O sends. Tab moves through controls.", "I inspects the build. L opens the log. M mutes. V opens the action list. Esc goes back or pauses. Enter skips a reaction."],
] as const;

export function helpPage(index: number, touch: boolean) {
  return touch && index === helpPages.length - 1
    ? ["07", "TOUCH GUIDE", "Tap a card to preview it. Tap it again or use Execute. If it needs a target, tap the port, card or host, then confirm.", "Build shows your deck. Log traces reactions. Skip ends the animation. For large text, tap Menu, then Actions."]
    : helpPages[index];
}

export function selectable(s: RunState, page: View, key: number) {
  switch (page.screen) {
    case "battle": return s.battle!.hand.flatMap((id, i) => id ? [i] : []);
    case "install": return freePorts(s);
    case "rewire": return s.slots.flatMap((p, i) => page.selected.length ? p?.id !== page.selected[0] ? [i] : [] : p ? [i] : []);
    case "target": return targetsFor(s, key).map((_, i) => i);
    case "routes": return routes(s).map((_, i) => i);
    case "map": return currentNode(s).next.map((_, i) => i);
    case "market":
    case "cache": return s.stock.map((_, i) => i);
    case "compiler": return inDeck(s, !!page.page).map((_, i) => i);
    case "patch":
    case "inherit": return [0, 1];
    case "inspect": return Array.from({ length: page.page ? s.deck.length : 9 }, (_, i) => i);
    default: return [];
  }
}
