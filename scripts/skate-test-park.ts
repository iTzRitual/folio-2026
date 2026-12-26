import { CONFIG } from "@/config/constants";
import { SKATE_COLLISION as collision } from "@/config/skateCollision";
import { SKATE_PARK as shared } from "@/config/skatePark";
import { contains, type Course, type Point, type Ramp } from "@/lib/skate/course";
import { createPark, type CourseContext } from "@/lib/skate/park";

const { desk } = shared;
export const SKATE_PARK = {
  ...shared,
  spawnOffset: .04,
  bounds: { left: desk.left + desk.sideBevel, right: desk.right - desk.sideBevel, back: desk.back + desk.endBevel, front: .35 },
  wallLeft: .949,
  wallStart: -.535,
  wallRise: .17,
  cabinetQuarter: { foot: -.582, front: -.425, height: .061 },
  lipAngles: { quarter: 89.5, kicker: 47, bowl: 55, hubba: 42 },
  colors: {
    boost: "#dbff4e",
    trim: "#e5e9e9",
    deck: "#898f97",
    bank: "#a7a69f",
    base: "#34383f",
    steel: "#d8dfe6",
  },
} as const;

function ramp(kind: Ramp["kind"], drop: number, low: number, high: number, profile: Point[], axis: "x" | "z" = "x"): Ramp {
  const start = profile[0][0], end = profile[profile.length - 1][0];
  const box = axis === "x" ? { left: start, right: end, back: low, front: high }
    : { left: low, right: high, back: start, front: end };
  const { bridge } = SKATE_PARK;
  const last = profile.length - 1;
  const west = profile[last][1] === bridge.landing;
  const east = profile[0][1] === bridge.landing;
  const base = profile.map(([u, y]) => {
    if (kind !== "bridge") return 0;
    const setback = west ? profile[last - 1][0] - u : east ? u - profile[1][0] : Infinity;
    const blend = Math.min(1, Math.max(0, setback / collision.roofRun));
    const thickness = bridge.lip + (bridge.thickness - bridge.lip) * blend;
    return y - thickness < collision.bridgeFloor ? 0 : y - thickness;
  });
  return { kind, drop, axis, profile, base, ...box };
}

function curve(start: number, end: number, bottom: number, top: number, ease: (t: number) => number, handle = 1 / 3) {
  const steps = 64;
  const from = bottom || SKATE_PARK.foot, to = top || SKATE_PARK.foot;
  return Array.from({ length: steps + 1 }, (_, i): Point => {
    const t = (1 - Math.cos(Math.PI * i / steps)) / 2;
    const distance = t + (3 * handle - 1) * t * (1 - t) * (1 - 2 * t);
    return [start + (end - start) * distance, from + (to - from) * ease(t)];
  });
}

function transition(start: number, lip: number, rise: number, degrees: number) {
  const angle = degrees * Math.PI / 180;
  const height = rise - SKATE_PARK.foot;
  const handle = lip - Math.sign(lip - start) * height / Math.tan(angle);
  const weight = Math.cos(angle / 2);
  const vertical = degrees > 75;
  const steps = vertical ? 96 : 32;
  const points = Array.from({ length: steps + 1 }, (_, i): Point => {
    const phase = i / steps;
    const t = vertical ? phase + .85 * phase * phase * (1 - phase) : phase;
    const u = 1 - t;
    const middle = 2 * weight * u * t;
    const total = u * u + middle + t * t;
    return [(u * u * start + middle * handle + t * t * lip) / total, SKATE_PARK.foot + t * t * height / total];
  });
  return start < lip ? points : points.reverse();
}

function smooth(t: number) {
  return t * t * (3 - 2 * t);
}

function obstacleCourse({ portrait, keyX, cabinet, tunnel, roofSurface }: CourseContext): Course {
  const { bounds, keyboard, roof, bridge, wallLeft, wallStart, wallRise, lipAngles } = SKATE_PARK;
  const w = CONFIG.workstation;
  const spawn: { x: number; z: number; yaw: number } = { x: w.MONITOR_POSITION.x + (portrait ? 0 : SKATE_PARK.spawnOffset), z: portrait ? -.098 : -.083, yaw: 0 };
  const railLine = spawn.z - .015;
  const { left, right, back, front } = bounds;
  const mini = SKATE_PARK.cabinetQuarter;
  const ramps = [
    ramp("wall", 0, wallLeft, right, transition(wallStart, back, wallRise, lipAngles.quarter), "z"),
    ramp("quarter", 1, .049, front, transition(-.419, left, .126, lipAngles.quarter)),
    ramp("quarter", 1, .101, front, transition(.968, right, .159, lipAngles.quarter)),
    ramp("quarter", 1, railLine - .011, .014, transition(1.121, right, .107, lipAngles.quarter)),
    ramp("quarter", 1, cabinet.back, mini.front, transition(mini.foot, left, mini.height, lipAngles.quarter)),
    ramp("bridge", 2, portrait ? -.393 : bridge.back, bridge.westFront, [
      ...curve(-.578, -.181, 0, bridge.landing, smooth), [roof.left, bridge.landing],
    ]),
    ramp("bridge", 2, bridge.back, bridge.front, [
      [roof.right, bridge.landing],
      ...curve(.338, 1.155, bridge.landing, 0, t => t ** 4 * (2 + 2 * t - 3 * t * t)),
    ]),
    ramp("bridge", 3, -.114, -.049, [
      ...curve(-.552, -.422, 0, .075, smooth, .5), ...curve(-.218, -.096, .075, 0, smooth, .5),
    ]),
    ramp("bank", 4, .165, .252, [
      ...transition(-.331, -.211, .054, lipAngles.hubba), ...transition(.18, .079, .054, lipAngles.hubba),
    ]),
    ramp("kicker", 4, .136, front, transition(.26, .433, .079, lipAngles.kicker)),
    ramp("bank", 4, .136, front, [
      ...transition(.5445, .433, .079, lipAngles.bowl), ...transition(.5445, .656, .079, lipAngles.bowl).slice(1),
    ]),
    ramp("kicker", 4, .136, front, transition(.833, .656, .079, lipAngles.kicker)),
  ];
  const rails = [
    { name: "Low Rail", x1: .592, x2: .86, z1: railLine, z2: railLine, y: .036, base: 0 },
    { name: "Roof Rail", x1: -.084, x2: .212, z1: -.543, z2: -.543, y: roof.height + .038, base: roofSurface(.064, -.543) },
    { name: "Back Rail", x1: .626, x2: 1.055, z1: -.509, z2: -.509, y: .046, base: 0 },
    { name: "Hubba", x1: -.208, x2: .076, z1: .204, z2: .204, y: .083, base: .054 },
  ];
  const gaps = [
    { name: "Keyboard Gap", left: keyX - keyboard.width / 2, right: keyX + keyboard.width / 2, back: -.038, front: .081, points: 320 },
    { name: "Kicker Transfer", left: .433, right: .656, back: .136, front, points: 280 },
    { name: "Vinyl Gap", left: cabinet.right, leftMargin: 0, right: roof.left, back: cabinet.back, front: bridge.back, points: 700 },
    { name: portrait ? "West Bridge Gap" : "Controller Gap", left: -.413, right: -.227, back: -.116, front: .036, points: 240 },
  ];
  const boosts = [
    { left: .99, right: 1.142, back: bridge.back, front: bridge.front, vx: -1, vz: 0 },
    { left: .614, right: .749, back: tunnel.line - .016, front: tunnel.line + .016, vx: -1, vz: 0 },
    { left: .092, right: .233, back: .256, front: .34, vx: 1, vz: 0 },
  ];
  function wallRide(x: number, z: number) {
    return x >= wallLeft && x <= right && z <= (wallStart + back) / 2 && z >= back;
  }
  return { bounds, spawn, ramps, rails, gaps, boosts, wallRide, supported: (x, z) => contains(bounds, x, z) };
}

export function testPark(portrait: boolean, tablet = 0) {
  return createPark(portrait, tablet, obstacleCourse);
}
