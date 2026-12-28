import { starterDeck, starterPorts, type FunctionName, type ProcessName } from "./catalog";

type Loadout = {
  deck: FunctionName[];
  ports: (ProcessName | null)[];
  summary: string;
};

export const legacyRelay = {
  deck: [
    "INJECT", "AMPLIFY", "GUARD", "INJECT", "FLUSH",
    "FORK", "BRIDGE", "INJECT", "AMPLIFY", "CACHE",
    "BEACON", "INJECT", "AMPLIFY", "FORK", "CLEAN",
  ],
  ports: ["echo.sys", "relay.sys", null, "amp.sys", null, null],
  summary: "BRIDGE and relay.sys send for free. Compile TWIN LINK and BROADCAST to reach both hosts at once.",
} satisfies Loadout;

export const strains = {
  CLASSIC: {
    deck: starterDeck, ports: starterPorts,
    summary: "Echo repeats INJECT. Amp raises MULT. Boost doubles MULT at the final close.",
  },
  RELAY: {
    deck: [
      "INJECT", "AMPLIFY", "GUARD", "INJECT", "FLUSH",
      "FORK", "BRIDGE", "INJECT", "AMPLIFY", "CACHE",
      "BEACON", "INJECT", "AMPLIFY", "FORK", "PARITY",
    ],
    ports: ["echo.sys", "relay.sys", null, "amp.sys", null, null],
    summary: "Copy PARITY with FORK. BRIDGE links a host for a free SEND via relay.sys. TWIN LINK + BROADCAST reach both.",
  },
  STACK: {
    deck: [
      "INJECT", "AMPLIFY", "GUARD", "STACK", "FLUSH",
      "FORK", "OVERCLOCK", "INJECT", "AMPLIFY", "CACHE",
      "SWARM", "INJECT", "AMPLIFY", "SPLICE", "OVERCLOCK",
    ],
    ports: ["echo.sys", "stack.sys", null, "amp.sys", null, null],
    summary: "Borrow CPU. Gain BASE by filling RAM. Use SPLICE to recycle a process or let SWARM feed on it.",
  },
  CIRCUIT: {
    deck: [
      "INJECT", "AMPLIFY", "GUARD", "INJECT", "FLUSH",
      "FORK", "CLEAN", "INJECT", "AMPLIFY", "CACHE",
      "FUSE", "INJECT", "AMPLIFY", "FORK", "FLUSH",
    ],
    ports: ["echo.sys", "clone.sys", "twin.sys", "amp.sys", null, "mirror.sys"],
    summary: "Start with four resonant processes. What can LOOP do with six in DEEP?",
  },
} satisfies Record<string, Loadout>;

export type Strain = keyof typeof strains;
export const strainNames = Object.keys(strains) as Strain[];
