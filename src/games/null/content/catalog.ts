export const limits = { hand: 5, resident: 6, ram: 3, cpu: 3, plays: 20, effects: 128 } as const;

export type Target = "none" | "resident" | "other" | "clean" | "temp" | "host" | "redirect" | "spent";

type FunctionSpec = {
  cpu: number;
  ram: number;
  cr: number;
  label: string;
  detail: string;
  target: Target;
  forkable: boolean;
  burn: boolean;
};

function fn(cpu: number, ram: number, cr: number, label: string, detail: string, target: Target = "none", forkable = false, burn = false): FunctionSpec {
  return { cpu, ram, cr, label, detail, target, forkable, burn };
}

export const functions = {
  INJECT: fn(1, 0, 16, "+12 BASE", "Add 12 BASE. Echo repeats the first INJECT each cycle.", "none", true),
  AMPLIFY: fn(2, 0, 28, "+1 MULT", "Add 1 MULT. Amp adds another on the first AMPLIFY each cycle.", "none", true),
  GUARD: fn(1, 0, 18, "Protect 1", "Shield one active port from the next attack this cycle.", "resident"),
  FORK: fn(1, 1, 24, "Copy next", "Repeat the next forkable function for free this cycle. Oldest fork fires first."),
  CACHE: fn(1, 0, 20, "Draw 2", "Draw up to two functions into empty slots, starting here.", "none", true),
  FLUSH: fn(0, 0, 12, "Swap 1", "Discard another function and draw one in its place.", "other"),
  BUFFER: fn(1, 1, 20, "INJECT +6", "First INJECT adds 6 more BASE this cycle and next."),
  MIRROR: fn(1, 1, 26, "Next AMP +1", "Next AMPLIFY gains 1 extra MULT. Expires after two cycles."),
  CLEAN: fn(1, 0, 18, "Clear 1", "Restore an offline or corrupt port, or free one RAM slot.", "clean"),
  BURST: fn(2, 0, 24, "+30 BASE", "Add 30 BASE. Bypasses echo.", "none", true),
  BRIDGE: fn(2, 1, 24, "Link 1 host", "Open one route for one pulse. SEND costs 1 CPU or is free with relay.", "host"),
  "ZERO DAY": fn(0, 0, 36, "x2 MULT / 1x", "Double MULT. Burns forever. Only one per run.", "none", false, true),
  LOOP: fn(3, 0, 52, "Scan ports", "Run every active circuit once per battle. Six resonant ports unlock six passes."),
  OVERCLOCK: fn(0, 1, 26, "Borrow 2 CPU", "Gain 2 CPU now. Lose 1 at the next refresh, even if you free RAM."),
  SPLICE: fn(1, 0, 22, "Consume RAM", "Consume one temporary process. Gain 12 BASE per remaining tick and 1 MULT.", "temp"),
  RECURSE: fn(2, 0, 32, "Replay last", "Repeat your last forkable function twice. Copies never make copies."),
  PARITY: fn(1, 0, 23, "Odd / even", "Odd MULT adds 2 MULT. Even MULT adds 18 BASE.", "none", true),
  STACK: fn(1, 1, 26, "Stack +4", "Add 4 BASE after each later play this cycle and next."),
  CAPACITOR: fn(0, 1, 21, "Bank CPU", "Carry up to 2 unused CPU into the next cycle. Each point can only be banked once."),
  PRISM: fn(2, 1, 33, "Split BASE", "Next INJECT or BURST gets one extra copy. Gain 1 MULT with another process in RAM. Lasts two cycles."),
  REDIRECT: fn(0, 0, 19, "Divert hit", "Redirect a single lock or queue move to a different active port.", "redirect"),
  REBOOT: fn(1, 0, 22, "Rearm port", "Refresh one used per-cycle process. Does not remove a lock.", "spent"),
  EJECT: fn(0, 0, 19, "Exile +1 CPU", "Exile another function for this battle. Gain 1 CPU.", "other"),
  SWARM: fn(1, 1, 30, "Feed on RAM", "At cycle close, gain 5 BASE for each occupied RAM slot. Lasts two cycles."),
  RELOAD: fn(1, 0, 23, "Redraw 3", "Discard the rest of the hand. Draw up to three new functions."),
  BEACON: fn(1, 1, 32, "Relay 1 host", "Link a host and send there for free. Lasts one pulse. Burns after use.", "host", false, true),
  CHECKSUM: fn(1, 0, 32, "Check 24", "Double MULT if BASE is a positive multiple of 24. Otherwise add 12 BASE."),
  FUSE: fn(0, 0, 25, "Burn for CPU", "Gain 1 CPU plus 1 for each other card burned this battle, up to 3. Burns forever.", "none", false, true),
  DIVIDE: fn(2, 0, 25, "Trade MULT", "Halve MULT, rounding up. Gain 24 BASE for every point given up."),
  LATCH: fn(0, 1, 24, "Seal port", "Shield one port this cycle and next. Gain 1 MULT if a shield holds.", "resident"),
} as const;

export type FunctionName = keyof typeof functions;
export const functionNames = Object.keys(functions) as FunctionName[];

function chip(cr: number, label: string, detail: string, recover: string, loop = 1) {
  return { cr, label, detail, recover, loop };
}

export const processes = {
  "echo.sys": chip(40, "1st INJECT x2", "Repeat the first INJECT each cycle.", "Repeat the next INJECT.", 2),
  "amp.sys": chip(48, "First AMP +1", "The first AMPLIFY each cycle adds 1 extra MULT.", "Next AMPLIFY adds 1 extra MULT."),
  "boost.sys": chip(56, "Final x2", "Double MULT once at the final cycle close.", "Double MULT when this cycle closes."),
  "cell.sys": chip(52, "+1 CPU", "Add 1 CPU at every refresh.", "Gain 1 CPU. Occupies RAM until cycle end."),
  "cache.sys": chip(32, "CACHE +1", "First CACHE each cycle draws one extra card.", "Next CACHE draws one extra card."),
  "relay.sys": chip(40, "Send 1 copy", "Send one copy through a linked route for free.", "Power one linked transfer for free."),
  "buffer.sys": chip(32, "Store BASE", "Keep unused CPU at close to gain 6 BASE next cycle.", "Store 6 BASE for the next cycle."),
  "cloak.sys": chip(44, "Hide once", "Dodge the first single-port attack each battle.", "Dodge one single-port attack."),
  "ghost.sys": chip(56, "Save 1 copy", "Rescue one stored copy from erasure each battle.", "Block one attempt to erase a stored copy."),
  "clock.sys": chip(46, "2nd play +1", "Refund 1 CPU after the second play each cycle.", "Refund 1 CPU on your next play."),
  "stack.sys": chip(38, "RAM +8 BASE", "The first RAM allocation each cycle adds 8 BASE.", "Add 8 BASE when another process enters RAM."),
  "prism.sys": chip(54, "Full RAM x2", "Double MULT the first time you fill RAM in battle.", "Double MULT if RAM fills this cycle.", 3),
  "mirror.sys": chip(58, "Copy boost", "At the final close, repeat an earlier boost in the queue.", "Repeat a boost at this cycle close.", 3),
  "twin.sys": chip(44, "Fork +1 MULT", "The first FORK copy each cycle adds 1 MULT.", "Add 1 MULT to the next FORK copy.", 2),
  "square.sys": chip(62, "3rd play x2", "Double MULT after the third play, once per battle.", "Double MULT after two more plays.", 4),
  "clone.sys": chip(49, "Burn +1 MULT", "Gain 1 MULT for every burned function.", "Gain 1 MULT on your next burn.", 2),
} as const;

export type ProcessName = keyof typeof processes;
export const processNames = Object.keys(processes) as ProcessName[];
export type PackName = `${Uppercase<ProcessName extends `${infer S}.sys` ? S : never>}*`;
export type CardName = FunctionName | PackName;
export type ComponentName = CardName | ProcessName;
export type Instance<T extends ComponentName = ComponentName> = { id: string; kind: T; patch?: string };
export type Card = Instance<CardName>;
export type Resident = Instance<ProcessName>;
export type Offer = FunctionName | ProcessName;

export function packName(kind: ProcessName) {
  return (kind.slice(0, -4).toUpperCase() + "*") as PackName;
}

export function unpack(kind: CardName) {
  return kind.endsWith("*") ? (kind.slice(0, -1).toLowerCase() + ".sys") as ProcessName : undefined;
}

export function isProcess(kind: string): kind is ProcessName {
  return processNames.includes(kind as ProcessName);
}

export const cardNames: CardName[] = [...functionNames, ...processNames.map(packName)];

export function title(item: Instance) {
  return item.patch ? item.kind.replace(".sys", "+.sys") + (isProcess(item.kind) ? "" : "+") : item.kind;
}

export const starterDeck: FunctionName[] = [
  "INJECT", "AMPLIFY", "GUARD", "INJECT", "FLUSH",
  "FORK", "GUARD", "INJECT", "AMPLIFY", "CACHE",
  "CACHE", "INJECT", "AMPLIFY", "FORK", "FLUSH",
];

export const starterPorts: (ProcessName | null)[] = ["echo.sys", null, null, "amp.sys", null, "boost.sys"];

export type Branch = {
  name: string;
  label: string;
  detail: string;
  cpu?: number;
  ram?: number;
};

export const branches: Partial<Record<ComponentName, readonly [Branch, Branch]>> = {
  BRIDGE: [
    { name: "PERSIST", label: "2 pulses", detail: "One link lasts two pulses. Retarget it after the first delivery." },
    { name: "TWIN LINK", label: "Link 2 hosts", ram: 2, detail: "Open two links for one pulse. Broadcast sends to both." },
  ],
  "relay.sys": [
    { name: "LONG RANGE", label: "2 hops", detail: "Relay through one host to reach the other, even without a direct link." },
    { name: "BROADCAST", label: "Send 2 copies", detail: "Send a full copy to each of two linked hosts in the same pulse." },
  ],
  INJECT: [
    { name: "DENSE", label: "+18 BASE", detail: "Add 18 BASE. Copies inherit the stronger charge." },
    { name: "LIGHT", label: "+8 BASE", cpu: 0, detail: "Add 8 BASE without spending CPU." },
  ],
  "echo.sys": [
    { name: "DEEP", label: "First x3", detail: "Repeat the first INJECT twice per cycle." },
    { name: "WIDE", label: "First 2 x2", detail: "Repeat each of the first two INJECT plays per cycle." },
  ],
  AMPLIFY: [
    { name: "GAIN", label: "+2 MULT", detail: "Add 2 MULT. Copies inherit the stronger charge." },
    { name: "PULSE", label: "+1 / cycle", cpu: 1, detail: "Add 1 MULT at half cost. This copy is exiled for the battle." },
  ],
  FORK: [
    { name: "DAEMON", label: "Hold copy", detail: "Wait up to three cycles for the next forkable function." },
    { name: "FAN OUT", label: "Copy twice", cpu: 2, detail: "Give the next forkable function two free copies this cycle." },
  ],
  GUARD: [
    { name: "COUNTER", label: "Block +18", detail: "Protect a port. Gain 18 BASE when it stops an attack." },
    { name: "PASSIVE", label: "Light guard", cpu: 0, detail: "Protect a port for free. Exile this copy for the battle." },
  ],
  CACHE: [
    { name: "PREFETCH", label: "Draw 3", detail: "Draw up to three cards into available slots." },
    { name: "HOT SWAP", label: "Draw 1", cpu: 0, detail: "Draw a replacement for free." },
  ],
  "amp.sys": [
    { name: "STEREO", label: "First AMP +2", detail: "First AMPLIFY each cycle gains 2 extra MULT." },
    { name: "FEEDBACK", label: "Every AMP +1", detail: "Every AMPLIFY gains 1 extra MULT." },
  ],
  "boost.sys": [
    { name: "TRIPLE", label: "Final x3", detail: "Triple MULT at the final cycle close." },
    { name: "EARLY", label: "Early x2", detail: "Double MULT on closing the penultimate cycle instead of the final one." },
  ],
  "cell.sys": [
    { name: "TURBO", label: "First +3 CPU", detail: "Gain 3 extra CPU on the first refresh of each battle only." },
    { name: "STEADY", label: "CPU + SAVE", detail: "Gain 1 CPU per refresh. Carry one unused CPU to the next cycle." },
  ],
  "clock.sys": [
    { name: "FAST", label: "1st play +1", detail: "Refund 1 CPU after the first play each cycle." },
    { name: "LATE", label: "3rd play +2", detail: "Refund 2 CPU after the third play each cycle." },
  ],
};

export function branch(item: Instance) {
  return branches[item.kind]?.find(option => option.name === item.patch);
}

export function cardSpec(card: Card) {
  const packed = unpack(card.kind);
  if (packed) return fn(0, 1, 0, "Unpack / 1x", processes[packed].recover + " Burns after use.", "none", false, true);
  const base = functions[card.kind as FunctionName];
  const upgrade = branch(card);
  return upgrade ? { ...base, ...upgrade } : base;
}

export function processSpec(item: Resident) {
  const upgrade = branch(item);
  return upgrade ? { ...processes[item.kind], ...upgrade } : processes[item.kind];
}
