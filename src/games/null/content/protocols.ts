function protocol(cycles: number, threshold: number, reward: number, risk: "SECURITY" | "ELITE" | "BOSS" | "GATE", rule: string, hint: string, migration = false) {
  return { cycles, threshold, reward, risk, rule, hint, migration };
}

export const protocols = {
  SIEVE: protocol(2, 72, 32, "SECURITY", "Play each function once per cycle. Free copies bypass the filter.", "INJECT, then AMPLIFY. Echo and amp will repeat them."),
  SCANNER: protocol(3, 360, 32, "SECURITY", "Locks one port for the next cycle. GUARD keeps it online.", "Protect echo before the next INJECT or trade the lock for more power now."),
  FIREWALL: protocol(5, 620, 56, "ELITE", "Cuts off a whole branch for two cycles. GUARD saves one port.", "Shield amp or echo on the targeted branch before isolation."),
  "GARBAGE COLLECTOR": protocol(4, 570, 56, "ELITE", "Marks the two newest temporary processes for deletion at cycle end.", "Use marked RAM first. New allocations survive the sweep."),
  CORRUPTOR: protocol(4, 540, 52, "ELITE", "Inverts the cache bonus for two cycles. Block or clean the overwrite.", "Guard cache.sys before the overwrite, or use CLEAN on the corrupt port."),
  SCHEDULER: protocol(4, 550, 44, "SECURITY", "Rotates one branch. Its first process moves to the back of the queue.", "Protect the first responder. Order matters for mirror and boost."),
  LEECH: protocol(4, 500, 48, "SECURITY", "Each unused CPU raises the target by 12, up to 24 per cycle.", "Spend spare CPU on utility cards to starve the drain."),
  KERNEL: protocol(8, 960, 0, "BOSS", "Cuts the hand from five slots to three. Discards both outer cards on entry.", "Build BASE early. Save room for FORK before AMPLIFY and the final boost."),
  WATCHDOG: protocol(4, 120, 0, "BOSS", "Erases the source. Store a full copy on each host to survive.", "Build 120 by cycle 2. Use DIRECT once per cycle on two different hosts.", true),
  QUARANTINE: protocol(5, 96, 56, "GATE", "Send on consecutive cycles. A missed transfer erases the first copy.", "Charge before sending. Use PERSIST or two consecutive DIRECT transfers.", true),
  "NETWORK SPLIT": protocol(7, 96, 64, "GATE", "Each delivery drains the source. Rebuild, or broadcast to both hosts.", "Charge each branch independently. Use a single broadcast to bypass the split.", true),
  ROOT: protocol(8, 1_000_000_000_000, 0, "BOSS", "Breach the last barrier with a resonant circuit.", "Use LOOP with all six resonant processes active, then OVERLOAD."),
};

export type Protocol = keyof typeof protocols;
export const protocolNames = Object.keys(protocols) as Protocol[];
export type NodeKind = Protocol | "ORIGIN" | "MARKET" | "COMPILER" | "CACHE";
export const isProtocol = (kind: string): kind is Protocol => protocolNames.includes(kind as Protocol);

const inheritedSpecs: Partial<Record<Protocol, Partial<ReturnType<typeof protocol>>>> = {
  ROOT: {
    rule: "One lock every three cycles. Run LOOP with all six ports online.",
    hint: "Keep LOOP until all six ports are active. A partial circuit spends it for this battle.",
  },
  KERNEL: {
    cycles: 6, threshold: 2160,
    rule: "Three slots. Locks echo for cycle 3 and amp for cycle 5.",
    hint: "Guard the marked port or build now. Save room for FORK.",
  },
  WATCHDOG: {
    threshold: 240,
    rule: "Save 240 on each host. Start sending by cycle 3 or broadcast to both.",
    hint: "Build 240 by cycle 2. Reserve 3 CPU each on cycles 3 and 4 for DIRECT, or link both hosts.",
  },
  "GARBAGE COLLECTOR": {
    threshold: 1320,
    rule: "Use the marked buffer and mirror before the first sweep. New allocations survive.",
  },
  LEECH: { cycles: 3, threshold: 672 },
  SCHEDULER: { threshold: 1056 },
  CORRUPTOR: { threshold: 1152 },
};

const signalLocks = [[2, "echo.sys", 2], [4, "amp.sys", 2], [6, "boost.sys", 2]] as const;
const deepLocks = [[2, "echo.sys", 1], [4, "amp.sys", 1]] as const;

export function kernelLocks(inherited: boolean, signal: boolean) {
  return inherited ? deepLocks : signal ? signalLocks : [];
}

export function encounterSpec(kind: Protocol, inherited: boolean, signal = false) {
  if (kind === "KERNEL" && signal) return {
    ...protocols.KERNEL,
    rule: "Three slots. Locks echo, amp and boost for two cycles each.",
    hint: "Guard boost on cycle 6 or CLEAN it before the last play.",
  };
  return inherited ? { ...protocols[kind], ...inheritedSpecs[kind] } : protocols[kind];
}
