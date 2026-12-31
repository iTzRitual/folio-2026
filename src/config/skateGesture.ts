export const SKATE_GESTURE = {
  sampling: { intervalMs: 8, capacity: 64 },
  trace: { duration: 3.2, mouseSpan: 56, sample: .018 },
  trail: {
    resolution: 320, width: 5, padding: 32, fadeMs: 300,
    motion: { smoothMs: 23, mouse: [160, 1650], pad: [2.4, 19], levels: 12 },
    replay: { tile: 128, x: 862, y: 81, radius: 52, settle: .55, fade: .32 },
  },
  mouse: { pullBand: .63, sideGate: .62, center: .3, minLift: .22, scoopLift: .36 },
  pad: {
    intent: .44, manualEngage: .74, manualRelease: .35, manualSlope: 1.15,
    shoulder: .24, diagonalHold: 50, drift: .075, centerHold: 64, retreat: .15, lift: .5, reach: .73, rim: .84,
  },
} as const;
