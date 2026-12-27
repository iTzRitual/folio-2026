const desk = { left: -.65, right: 1.25, back: -.6995, front: .1195, thickness: .0448, endBevel: .00364, sideBevel: .008 };

const boardLength = .062;

export const SKATE_PARK = {
  boardLength, scale: boardLength / .072,
  landings: [.37, .465, .56, .655, .75, .845],
  drop: { height: .58, duration: .37, rebound: .105, bounce: .008, tilt: .06 },
  desk,
  tunnel: {
    height: .0178662, line: -.678,
    desktop: { left: -.128, right: .326, front: -.628 },
    portrait: { left: -.175, right: .285, front: -.609 },
  },
  roof: {
    left: -.121, right: .245, back: -.634, front: -.201, height: .4848662,
    halfWidth: .212, rear: -.4458, nose: .031, seam: -.14475, seamFront: -.14205, fall: .001,
  },
  bridge: { back: -.484, westFront: -.218, front: -.192, thickness: .009, landing: .4864, lip: .001 },
  foot: .0012,
  copingRadius: .0035,
  turntable: { left: -.189, right: .189, back: -.23, front: .196, hinge: -.025, height: .077, cover: .382 },
  keyboard: { width: .308, depth: .118, front: .0154, back: .0218 },
  pad: { width: .32, depth: .27, corner: .026, bevel: .00029, bevelHeight: .00023 },
} as const;
