export const SKATE_GESTURE = {
  trace: { duration: 3.2, mouseSpan: 56, sample: .018 },
  mouse: { pullBand: .63, sideGate: .62, center: .3, minLift: .22, scoopLift: .36, manual: 22, manualSlope: .7 },
  pad: { rest: .24, shoulder: .24, diagonalHold: 50, drift: .075, centerHold: 64, retreat: .15, lift: .5, reach: .73, rim: .84 },
} as const;
