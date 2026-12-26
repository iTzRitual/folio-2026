export const SKATE_PARK = {
  boardLength: .061,
  landings: [.37, .465, .56, .655, .75, .845],
  drop: { height: .52, duration: .37, rebound: .105, bounce: .008, tilt: .13 },
  bounds: { left: -.575, right: .878, back: -.195, front: .105 },
  quarter: { run: .19, rise: .103, arc: 1.1, lip: .027, segments: 28 },
  keyboard: { width: .308, depth: .118, front: .0168, back: .0218 },
  colors: {
    lime: "#d7ff40",
    ink: "#1d212c",
    blue: "#315cec",
    chalk: "#f4f4eb",
    concrete: "#c5c6c1",
    steel: "#c7cddd",
  },
} as const;
