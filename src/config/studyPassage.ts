const edits = {
  tear: 1.53,
  eject: 1.61,
  recoil: 1.56,
} as const;

export type Edit = keyof typeof edits;

export const PASSAGE = {
  reveal: {
    hold: .62,
    automatic: { hold: .245, readyFrames: 1, dissolve: .12 },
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
    ...edits,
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
  rasterStrips: { count: 16, segments: 8, launch: .591, end: .941, pullback: .074 },
  labels: {
    studio: { action: "Enter studio", cue: "Hold to enter" },
    ride: { action: "Ride fingerboard", cue: "Hold to ride" },
  },
} as const;
