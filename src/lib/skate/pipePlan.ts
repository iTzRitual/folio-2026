import { MathUtils } from "three";
import { ALAMOSA_DECK, SKATE_PIPE as pipe } from "@/config/skatePipe";
import { H, X, Z } from "./klodzkoPlan";

const { x, z, radius, length, floor, shell } = pipe;
const { rim, windows } = shell;
const pitch = (length - rim) / windows;

export const skylight = {
  x: X(x), z: Z(z), radius: H(radius), floor: H(floor), centerY: H(floor + radius),
  left: X(x - length / 2), right: X(x + length / 2),
};

export const shellSide = Math.acos((H(ALAMOSA_DECK) - skylight.centerY) / skylight.radius);

export function shellSegments(a: number, b: number) {
  return Math.round(shell.segments * (b - a) / shellSide);
}

function frame(yaw: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const dx = (u: number, w: number) => c * u + s * w;
  const dz = (u: number, w: number) => c * w - s * u;
  return {
    yaw, dx, dz,
    x: (u: number, w: number) => skylight.x + dx(u - skylight.x, w - skylight.z),
    z: (u: number, w: number) => skylight.z + dz(u - skylight.x, w - skylight.z),
  };
}

export const pipeFrame = frame(pipe.clockwise);
export const parkFrame = frame(-pipe.clockwise);

export function bowlPoint(u: number, w: number): [number, number] {
  return [skylight.x + H(parkFrame.dx(u, w)), skylight.z + H(parkFrame.dz(u, w))];
}

export function orientBowl(pen: CanvasRenderingContext2D) {
  pen.translate(skylight.x, skylight.z);
  pen.rotate(pipe.clockwise);
  pen.translate(-skylight.x, -skylight.z);
}

export function shellThickness(angle: number) {
  const foot = MathUtils.smoothstep(Math.abs(angle), Math.PI / 2 - shell.flareAngle, Math.PI / 2);
  return H(shell.thickness + foot * shell.flare);
}

export function shellSection(angle: number, depth: number) {
  const r = skylight.radius + depth * shellThickness(angle);
  const height = Math.max(H(ALAMOSA_DECK), skylight.centerY + r * Math.cos(angle));
  return { height, across: r * Math.sin(angle) };
}

export const ribs = Array.from({ length: windows + 1 }, (_, i) => {
  const center = X(x - length / 2 + rim / 2 + pitch * i);
  const half = H(i === 0 || i === windows ? rim : shell.rib) / 2;
  return { start: center - half, end: center + half, center };
});
