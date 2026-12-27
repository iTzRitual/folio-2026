export const ENTRANCE = {
  weights: { assets: .46, scene: .12, workstation: .42 },
  followMs: 180,
  frameLimitMs: 64,
  completionMs: 280,
  completeAt: .9995,
  print: {
    height: .444,
    handoff: .85,
    travel: [.008, .323],
    overlay: [.34, .51],
    background: [.216, .38],
    label: [.025, .168],
    scan: [.019, .932],
    end: .53,
    maxWaitMs: 2900,
  },
} as const;
