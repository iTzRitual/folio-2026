import { MathUtils } from "three";
import { cratePose } from "./crate";
import { catalogue, geometry, type Edition } from "./catalogue";

const { abs, sin, min, max, exp, sign, tan } = Math;
const { lerp, smoothstep } = MathUtils;
export type Pose = ReturnType<typeof cratePose>;
export type Origin = { x: number; y: number; width: number; height: number; portrait: boolean; cabinet?: boolean };
const span = 2 * tan(geometry.field * Math.PI / 360);

function shelf(i: number, position: number, aspect: number) {
  const wide = smoothstep(aspect, .55, 1.57);
  const d = i - position;
  const near = abs(d);
  const reach = 1 - exp(-1.85 * near);
  const bend = Math.tanh(1.48 * d);
  const slip = .23 * wide;
  const bias = Math.tanh((position - (catalogue.length - 1) / 2) * 1.1) * slip;
  const s = min(1.21, 1.42 * aspect);
  const depth = .34 - reach * .68 - near * .185;
  const x = bend * (.4 + wide * .39) + d * (.22 + .105 * wide) + bias;
  const offset = -s * (.18 - .09 * wide);
  const xEnd = (x + offset) * (1 - depth / geometry.camera);
  const float = .012 * sin(i * 5.61);
  return {
    x: xEnd, y: .028 + (.066 + float) * reach - .019 * near, z: depth,
    rx: -.04 - .09 * reach, ry: -.14 - bend * .97, rz: -.032 - .08 * bend + float,
    scale: s, record: (1 - smoothstep(near, .03, .85)) * (.35 + .05 * wide),
  };
}

function table(i: number, aspect: number, focus: number) {
  const wide = aspect > 1.07;
  const cols = wide ? 4 : 2;
  const rows = catalogue.length / cols;
  const col = i % cols;
  const row = Math.floor(i / cols);
  const width = geometry.camera * span;
  const pitch = min(width * (wide ? .85 : .815) * aspect / cols, width * (wide ? .69 : .676) / rows);
  const jitter = sin(i * 85.67);
  const y = pitch * ((rows - 1) * .5 - row + .06 * jitter);
  const x = pitch * (col - (cols - 1) * .5 + sin(i * 2.98) * .046);
  const edge = col === cols - 1 ? -1 : 1;
  return {
    x: x * (1 - focus * .095) - pitch * .065 * edge * focus, y: y * (1 - focus * .075) + pitch * .043 * focus,
    z: -.12 + .48 * focus + .055 * jitter, scale: pitch * (.845 + .086 * focus),
    rx: -.29 + focus * .27, ry: -.064 * edge - .09 * jitter + focus * .05,
    rz: -.035 + jitter * .082 * (1 - focus), record: 0,
  };
}

export function positionOf(i: number, target: Edition, position: number, aspect: number, focus: number) {
  if (target === "b") return cratePose(i, position, aspect, catalogue.length);
  if (target === "c") return table(i, aspect, focus);
  return shelf(i, position, aspect);
}

export function inspect(pose: Pose, i: number, position: number, aspect: number, progress: number) {
  const away = i - position;
  const wide = smoothstep(aspect, .72, 1.65);
  const fit = min(1.47, 1.84 * aspect);
  const wax = .074 + .355 * wide;
  const pitch = fit * (1.055 + wax);
  const offset = wax * fit * .454;
  const edge = (geometry.camera - .18) * span * aspect * .5 + fit * (.605 + wax) + .22;
  const departure = MathUtils.smootherstep(abs(away), .5, 1);
  const x = away * pitch + sign(away) * departure * max(0, edge - pitch) - offset;
  pose.x = lerp(pose.x, x, progress);
  pose.y = lerp(pose.y, .04, progress);
  pose.z = lerp(pose.z, .18, progress);
  pose.scale = lerp(pose.scale, fit, progress);
  pose.rx *= 1 - progress;
  pose.ry = lerp(pose.ry, -.04 - Math.tanh(away) * .095, progress);
  pose.rz *= 1 - progress;
  pose.record = lerp(pose.record, wax, progress);
}

export function reveal(pose: Pose, from: Origin, i: number, progress: number, aspect: number) {
  const opening = MathUtils.clamp((progress - .034 * i) / (1 - .034 * i), 0, 1);
  const t = 1 - (1 - opening) ** 4;
  const arc = sin(t * Math.PI);
  const size = span * geometry.camera;
  const sourceX = (from.x - .5) * size * aspect;
  const sourceY = (.5 - from.y) * size;
  const end = smoothstep(opening, 0, .90);
  pose.x = lerp(sourceX, pose.x, t);
  pose.y = lerp(sourceY, pose.y, t) + arc * (.2 + .019 * i);
  pose.z = lerp(-.035 * i, pose.z, t) + arc * (.22 - .055 * i);
  pose.rx = lerp(-.15, pose.rx, t);
  pose.ry = lerp(.35 + .06 * i, pose.ry, t);
  pose.rz = lerp(.29, pose.rz, t) + arc * .064;
  pose.scale = lerp(from.height * size * (from.portrait ? .54 : .89), pose.scale, t);
  pose.record *= end;
  return opening;
}
