import { SKATE_BOWL as bowl } from "./skateBowl";
import { KLODZKO } from "./skateKlodzko";

const { pipe, left, front, join, extension, drainage } = bowl;
const [west, westZ] = drainage.west, [east, eastZ] = drainage.east;
const offset = .32;

export const BOWL_LIGHTING = {
  color: "#ffcc90", height: 6.45, reach: 2.05, offset, tilt: .24,
  halo: 3.1, glow: .44, spill: .13, softness: 18,
  stations: [
    {
      x: left - offset, z: pipe.z + westZ - 2.5, mount: 0,
      target: [pipe.x + west + 1.5, -bowl.west, pipe.z + westZ + 2], power: 76, range: 23, spread: 1.36,
    },
    {
      x: pipe.x + extension.x - extension.width, z: front + offset, mount: Math.PI / 2,
      target: [pipe.x + east - 1, -bowl.east, pipe.z + eastZ - 1.6], power: 92, range: 25, spread: 1.39,
    },
    {
      x: join - 7.15, z: -offset, mount: -Math.PI / 2,
      target: [join + KLODZKO.hip.apron * .35, 0, KLODZKO.depth * .68], power: 74, range: 24, spread: 1.85,
    },
  ],
} as const;
