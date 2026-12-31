import { MathUtils } from "three";
import { SKATE_PIPE as pipe } from "@/config/skatePipe";
import { H, X, Z } from "./klodzkoPlan";

const { x, z, radius, length, floor, shell } = pipe;
const { rim, windows } = shell;
const pitch = (length - rim) / windows;

export const skylight = {
  x: X(x), z: Z(z), radius: H(radius), floor: H(floor), centerY: H(floor + radius),
  left: X(x - length / 2), right: X(x + length / 2),
};

export function shellThickness(angle: number) {
  const foot = MathUtils.smoothstep(Math.abs(angle), Math.PI / 2 - shell.flareAngle, Math.PI / 2);
  return H(shell.thickness + foot * shell.flare);
}

export const ribs = Array.from({ length: windows + 1 }, (_, i) => {
  const center = X(x - length / 2 + rim / 2 + pitch * i);
  const half = H(i === 0 || i === windows ? rim : shell.rib) / 2;
  return { start: center - half, end: center + half, center };
});
