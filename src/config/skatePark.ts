const desk = { left: -.65, right: 1.25, back: -.6995, front: .1195, thickness: .0448, endBevel: .00364, sideBevel: .008 };

export const SKATE_PARK = {
  boardLength: .072,
  spawnOffset: .04,
  landings: [.37, .465, .56, .655, .75, .845],
  drop: { height: .58, duration: .37, rebound: .105, bounce: .008, tilt: .06 },
  bounds: { left: desk.left + desk.sideBevel, right: desk.right - desk.sideBevel, back: desk.back + desk.endBevel, front: .35 },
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
  wallLeft: .949,
  wallStart: -.535,
  wallRise: .17,
  cabinetQuarter: { foot: -.582, front: -.425, height: .061 },
  turntable: { left: -.189, right: .189, back: -.23, front: .196, hinge: -.025, height: .077, cover: .382 },
  lipAngles: { quarter: 89.5, kicker: 47, bowl: 55, hubba: 42 },
  keyboard: { width: .308, depth: .118, front: .0154, back: .0218 },
  pad: { width: .32, depth: .27, corner: .026, bevel: .00029, bevelHeight: .00023 },
  colors: {
    boost: "#dbff4e",
    trim: "#e5e9e9",
    deck: "#898f97",
    bank: "#a7a69f",
    base: "#34383f",
    steel: "#d8dfe6",
  },
} as const;
