import { SKATE_BOWL as bowl } from "./skateBowl";
import { KLODZKO } from "./skateKlodzko";
import { FRONT_BOWL } from "./skatePipe";

const { left, front, join, rear } = bowl;
const offset = .32;
const post = join - 1.9;
const ledge = rear.end + (rear.shelf - rear.end) * (post - join) / (rear.to - join);

export const BOWL_LIGHTING = {
  color: KLODZKO.lighting.color, height: 6.45, reach: 2.05, offset, tilt: .24,
  halo: 3.1, glow: .44, spill: .13, softness: 18,
  stations: FRONT_BOWL ? [
    {
      x: left - offset, z: 18.5, mount: 0,
      target: [-4.6, -bowl.east, 20], power: 92, range: 25, spread: 1.39,
    },
    {
      x: 2, z: front + offset, mount: Math.PI / 2,
      target: [3.4, -bowl.north, 26.7], power: 74, range: 24, spread: 1.85,
    },
    {
      x: bowl.apron.side + offset, z: bowl.forecourt.shoulder, mount: Math.PI,
      target: [21.4, -bowl.west, 23.2], power: 76, range: 23, spread: 1.36,
    },
  ] : [
    {
      x: left - offset, z: -1.85, mount: 0,
      target: [-30.4, -bowl.west, -.2], power: 76, range: 23, spread: 1.36,
    },
    {
      x: -8.2, z: front + offset, mount: Math.PI / 2,
      target: [-7.5, -bowl.east, 11.6], power: 92, range: 25, spread: 1.39,
    },
    {
      x: post, z: ledge - offset, mount: -Math.PI / 2,
      target: [post - 2, -bowl.north, KLODZKO.depth * .52], power: 74, range: 24, spread: 1.85,
    },
  ],
} as const;
