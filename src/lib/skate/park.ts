import { CONFIG } from "@/config/constants";
import { SKATE_PARK } from "@/config/skatePark";

export const BOARD_LENGTH = SKATE_PARK.boardLength;
export const PARK_LANDINGS = SKATE_PARK.landings;

type Point = readonly [x: number, height: number];
export type Ramp = {
  kind: "quarter" | "stairs" | "bank";
  back: number;
  front: number;
  profile: readonly Point[];
};

function quarterPipe(side: -1 | 1): Ramp {
  const { bounds, quarter: { run, rise, arc, lip, segments } } = SKATE_PARK;
  const edge = side === -1 ? bounds.left : bounds.right;
  const profile: Point[] = [];
  for (let i = 0; i <= segments; i++) {
    const theta = arc * i / segments;
    const x = edge + side * run * (Math.sin(theta) / Math.sin(arc) - 1);
    profile.push([x, rise * (1 - Math.cos(theta)) / (1 - Math.cos(arc))]);
  }
  profile.push([edge + side * lip, rise]);
  if (side === -1) profile.reverse();
  return { kind: "quarter", profile, back: bounds.back, front: bounds.front };
}

function rampHeight({ profile }: Ramp, x: number) {
  if (x < profile[0][0] || x > profile[profile.length - 1][0]) return 0;
  for (let i = 1; i < profile.length; i++) {
    const [x0, y0] = profile[i - 1], [x1, y1] = profile[i];
    if (x <= x1 && x1 > x0) return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return 0;
}

export function createPark(portrait: boolean) {
  const { bounds, keyboard } = SKATE_PARK;
  const { KEYBOARD_POSITION, KEYBOARD_ROTATION, MONITOR_POSITION } = CONFIG.workstation;
  const keyX = KEYBOARD_POSITION.x + (portrait ? CONFIG.mobile.DESK.KEYBOARD_OFFSET_X : 0);
  const yaw = KEYBOARD_ROTATION.y * Math.PI / 180;
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const left = keyX - keyboard.width / 2 - .003;
  const right = keyX + keyboard.width / 2 + .003;
  const lane = { back: -.028, front: .089 };
  const stairTop = left - .075;
  const gaps = [
    { name: "Keyboard Gap", left, right, ...lane, points: 320 },
    { name: "Stair Set", left: stairTop, right: left, ...lane, points: 180 },
  ];
  const spawn: { x: number; z: number } = { x: MONITOR_POSITION.x, z: -.086 };
  const walls = [{
    left: MONITOR_POSITION.x - .239, right: MONITOR_POSITION.x + .239,
    back: bounds.back, front: MONITOR_POSITION.z + (portrait ? .068 : .088),
  }];
  const ramps: Ramp[] = [
    quarterPipe(-1), quarterPipe(1),
    {
      kind: "stairs", ...lane,
      profile: [
        [-.37, 0], [-.275, .046], [stairTop, .046], [stairTop, .037],
        [left - .05, .037], [left - .05, .028], [left - .025, .028], [left - .025, .019], [left, .019],
      ],
    },
    {
      kind: "bank", ...lane,
      profile: [[right, .019], [right + .047, 0], [.37, .044], [.52, .044], [.65, 0]],
    },
  ];
  const flatRails = [
    { name: "Flat Bar", x1: .257, x2: .524, z1: spawn.z, z2: spawn.z, y: .038 },
    { name: "Low Rail", x1: -.352, x2: -.118, z1: spawn.z, z2: spawn.z, y: .032 },
  ];
  const hubba = { name: "Hubba", x1: .364, x2: .526, z1: .061, z2: .061, y: .064 };
  const rails = [...flatRails, hubba];

  function groundHeight(x: number, z: number) {
    const dx = x - keyX, dz = z - KEYBOARD_POSITION.z;
    const localZ = dx * sin + dz * cos;
    if (x >= left && x <= right && Math.abs(localZ) <= keyboard.depth / 2) {
      return keyboard.front + (keyboard.back - keyboard.front) * (.5 - localZ / keyboard.depth);
    }
    for (const ramp of ramps) {
      if (z < ramp.back || z > ramp.front) continue;
      const height = rampHeight(ramp, x);
      if (height > 0) return height;
    }
    return 0;
  }

  return { portrait, keyX, bounds, spawn, walls, rails, flatRails, hubba, ramps, gaps, groundHeight };
}

export type Park = ReturnType<typeof createPark>;
