export const PASSAGE = {
  reveal: {
    hold: .62,
    retreat: .29,
    open: .58,
    dissolve: .34,
    readyFrames: 3,
    timeout: 1.65,
    step: .075,
    unlock: .997,
    threshold: .006,
    opaque: .68,
  },
  aim: {
    response: 8.5,
    width: .82,
    floor: 48,
    enter: .975,
    rim: 1.165,
  },
  screen: {
    width: 1680,
    height: 1100,
  },
  openingSeconds: {
    prism: .84,
    sync: .88,
    fracture: 1.15,
    burst: .96,
    phosphor: 1.46,
    impulse: 1.46,
  },
  raster: {
    fold: [.124, .39],
    contract: [.31, .495],
    screen: [.49, .64],
    room: [.65, 1],
  },
  pieces: {
    fracture: { count: 18, seed: 173, thickness: .072 },
    burst: { count: 81, seed: 831, thickness: .038 },
  },
  labels: {
    studio: { action: "Enter studio", cue: "Hold for studio" },
    ride: { action: "Ride fingerboard", cue: "Hold to ride" },
  },
} as const;
