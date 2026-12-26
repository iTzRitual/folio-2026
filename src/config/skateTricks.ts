import { SKATE } from "./skate";

const { flipTime, shoveTime } = SKATE.ride;

export const SKATE_TRICKS = {
  linkWindow: .183,
  chainWindow: .245,
  lateAfter: .105,
  lateFlip: .17,
  lateShove: .158,
  lateComplex: .275,
  lateBonus: 160,
  noseBonus: 70,
  catchFraction: .84,
  minCommit: .105,
  minRollTime: .15,
  minSpinTime: .145,
  tilt: .33,
  snap: .7,
  maxCatchTurns: .12,
  tuck: .64,
} as const;

export const FLIPS = {
  kickflip: { name: "Kickflip", points: 180, roll: -1, spin: 0, duration: flipTime },
  heelflip: { name: "Heelflip", points: 200, roll: 1, spin: 0, duration: flipTime },
  shove: { name: "Pop Shove-it", points: 140, roll: 0, spin: 1, duration: shoveTime },
  frontShove: { name: "FS Pop Shove-it", points: 170, roll: 0, spin: -1, duration: shoveTime },
  "360": { name: "360 Shove-it", points: 320, roll: 0, spin: 2, duration: .294 },
  front360: { name: "FS 360 Shove-it", points: 350, roll: 0, spin: -2, duration: .294 },
  varial: { name: "Varial Kickflip", points: 380, roll: -1, spin: 1, duration: .314 },
  varialHeel: { name: "Varial Heelflip", points: 410, roll: 1, spin: -1, duration: .314 },
  hard: { name: "Hardflip", points: 450, roll: -1, spin: -1, duration: .32 },
  inward: { name: "Inward Heelflip", points: 470, roll: 1, spin: 1, duration: .32 },
  tre: { name: "Tre Flip", points: 560, roll: -1, spin: 2, duration: .365 },
  laser: { name: "Laser Flip", points: 620, roll: 1, spin: -2, duration: .365 },
  hard360: { name: "360 Hardflip", points: 690, roll: -1, spin: -2, duration: .38 },
  inward360: { name: "360 Inward Heel", points: 720, roll: 1, spin: 2, duration: .38 },
  doubleKick: { name: "Double Kickflip", points: 440, roll: -2, spin: 0, duration: .37 },
  doubleHeel: { name: "Double Heelflip", points: 480, roll: 2, spin: 0, duration: .37 },
  nightmare: { name: "Nightmare Flip", points: 730, roll: -2, spin: 1, duration: .41 },
  daydream: { name: "Daydream Flip", points: 790, roll: 2, spin: -1, duration: .41 },
  tripleKick: { name: "Triple Kickflip", points: 860, roll: -3, spin: 0, duration: .51 },
  tripleHeel: { name: "Triple Heelflip", points: 900, roll: 3, spin: 0, duration: .51 },
} as const;
