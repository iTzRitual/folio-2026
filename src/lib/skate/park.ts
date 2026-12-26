import { CONFIG } from "@/config/constants";
import { SKATE_COLLISION as collision } from "@/config/skateCollision";
import { createSolids, type Solid } from "./solids";
import { SKATE_PARK } from "@/config/skatePark";

export const BOARD_LENGTH = SKATE_PARK.boardLength;
export const PARK_LANDINGS = SKATE_PARK.landings;
type Point = readonly [distance: number, height: number];
export type ParkBox = { left: number; right: number; back: number; front: number };
export type Ramp = ParkBox & {
  kind: "quarter" | "wall" | "bridge" | "bank" | "kicker";
  axis: "x" | "z";
  profile: readonly Point[];
  base: readonly number[];
  drop: number;
};

export function contains(box: ParkBox, x: number, z: number) {
  return x >= box.left && x <= box.right && z >= box.back && z <= box.front;
}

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

export function profileSegment(profile: Ramp["profile"], distance: number) {
  let low = 0, high = profile.length - 1;
  while (low + 1 < high) {
    const mid = (low + high) >> 1;
    if (profile[mid][0] < distance) low = mid;
    else high = mid;
  }
  return low;
}

export function rampSlope({ axis, profile }: Ramp, x: number, z: number) {
  const i = profileSegment(profile, axis === "x" ? x : z);
  const [a, h] = profile[i], [b, k] = profile[i + 1];
  return (k - h) / (b - a);
}

export function rampHeight({ axis, profile }: Ramp, x: number, z: number) {
  const distance = axis === "x" ? x : z;
  const i = profileSegment(profile, distance);
  const [a, h] = profile[i], [b, k] = profile[i + 1];
  return h + (k - h) * (distance - a) / (b - a);
}

function obstacles(portrait: boolean, monitorBack: number) {
  const w = CONFIG.workstation;
  const { MOUSE_OFFSET, SPEAKERS } = CONFIG.mobile.DESK;
  const mouse = w.MOUSE_POSITION;
  const mx = mouse.x + (portrait ? MOUSE_OFFSET.x : 0);
  const mz = mouse.z + (portrait ? MOUSE_OFFSET.z : 0);
  const c = w.CABINET_POSITION, size = w.CABINET_SIZE;
  const cabinet = {
    name: "MusicCabinet", left: c.x - size.x / 2, right: c.x + size.x / 2,
    back: c.z - size.z / 2, front: c.z + size.z / 2, height: c.y,
  };
  const player = SKATE_PARK.turntable;
  const x = c.x + w.TURNTABLE_POSITION.x, z = c.z + w.TURNTABLE_POSITION.z;
  const walls = [
    { name: "CRTMonitor", left: -.181, right: .338, back: monitorBack,
      front: portrait ? -.135 : -.112, height: SKATE_PARK.roof.height },
    { name: "Mouse", left: mx - .036, right: mx + .036, back: mz - .065, front: mz + .065, height: .043 },
    { name: "FeaturedRecord", left: -.65, right: -.622, back: -.416, front: -.094, height: .315 },
    cabinet,
    { name: "Turntable", left: x + player.left, right: x + player.right,
      back: z + player.hinge, front: z + player.front, height: c.y + player.height },
    { name: "DustCover", left: x + player.left, right: x + player.right,
      back: z + player.back, front: z + player.hinge, height: c.y + player.cover },
  ];
  if (!portrait) walls.push(
    { name: "Controller", left: -.396, right: -.2338, back: -.1064, front: .0318, height: .0595011 },
    { name: "StudioHeadphones", left: .636, right: .865, back: -.427, front: -.2579, height: .2488 },
  );
  for (const sign of [-1, 1]) {
    const source = sign === -1 ? w.LEFT_SPEAKER_POSITION : w.RIGHT_SPEAKER_POSITION;
    const z = portrait ? SPEAKERS.z : source.z;
    const x = portrait ? w.MONITOR_POSITION.x + SPEAKERS.offset * sign : source.x;
    const extra = portrait ? SPEAKERS.tabletOffset - SPEAKERS.offset : 0;
    walls.push({
      name: sign === -1 ? "LeftSpeaker" : "RightSpeaker",
      left: x - .09 - (sign === -1 ? extra : 0), right: x + .09 + (sign === 1 ? extra : 0),
      back: z - .099, front: z + .099, height: w.SPEAKER_SIZE.y,
    });
  }
  return { walls, cabinet };
}

export function insideSolid(solid: Solid, x: number, z: number) {
  if (!contains(solid, x, z)) return false;
  const dx = x - solid.x, dz = z - solid.z;
  return Math.abs(dx * solid.cos - dz * solid.sin) <= solid.halfX
    && Math.abs(dx * solid.sin + dz * solid.cos) <= solid.halfZ;
}

export function createPark(portrait: boolean, tablet = 0) {
  const { bounds, keyboard, roof, bridge, wallLeft, wallStart, wallRise, lipAngles } = SKATE_PARK;
  const w = CONFIG.workstation;
  const keyX = w.KEYBOARD_POSITION.x + (portrait ? CONFIG.mobile.DESK.KEYBOARD_OFFSET_X : 0);
  const yaw = w.KEYBOARD_ROTATION.y * Math.PI / 180;
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const monitorYaw = portrait ? 0 : w.MONITOR_YAW * Math.PI / 180;
  const c = Math.cos(monitorYaw), s = Math.sin(monitorYaw);
  const pad = portrait ? CONFIG.mobile.DESK.PAD_CENTER : w.MOUSE_PAD_CENTER;
  const spawn: { x: number; z: number; yaw: number } = { x: w.MONITOR_POSITION.x + (portrait ? 0 : SKATE_PARK.spawnOffset), z: portrait ? -.098 : -.083, yaw: 0 };
  const railLine = spawn.z - .015;
  const { left, right, back, front } = bounds;
  const { desktop, portrait: mobile, height, line } = SKATE_PARK.tunnel;
  const tunnel = { ...(portrait ? mobile : desktop), back, height, line };
  const { walls, cabinet } = obstacles(portrait, tunnel.front);
  const solids = createSolids(portrait, tablet);
  const monitor = solids.find(s => s.surface === "roof")!;
  function setTablet(value: number) {
    if (!portrait || tablet === value) return;
    tablet = value;
    solids.splice(0, solids.length, ...createSolids(portrait, tablet));
  }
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
  function isRoof(x: number, z: number) {
    const dx = x - w.MONITOR_POSITION.x, dz = z - w.MONITOR_POSITION.z;
    const depth = dx * s + dz * c;
    return Math.abs(dx * c - dz * s) <= roof.halfWidth && depth >= roof.rear && depth <= roof.nose;
  }
  function roofSurface(x: number, z: number) {
    const depth = (x - w.MONITOR_POSITION.x) * s + (z - w.MONITOR_POSITION.z) * c;
    if (depth >= roof.seam && depth <= roof.seamFront) return roof.height + .00015;
    return roof.height - roof.fall * Math.max(0, roof.seam - depth) / (roof.seam - roof.rear);
  }
  function keyboardHeight(x: number, z: number) {
    const dx = x - keyX, dz = z - w.KEYBOARD_POSITION.z;
    const localZ = dx * sin + dz * cos;
    if (Math.abs(dx * cos - dz * sin) <= keyboard.width / 2 && Math.abs(localZ) <= keyboard.depth / 2) {
      return keyboard.front + (keyboard.back - keyboard.front) * (.5 - localZ / keyboard.depth);
    }
    return 0;
  }
  function padHeight(x: number, z: number) {
    const { width, depth, corner, bevel, bevelHeight } = SKATE_PARK.pad;
    const dx = Math.max(0, Math.abs(x - pad.x) - width / 2 + corner);
    const dz = Math.max(0, Math.abs(z - pad.z) - depth / 2 + corner);
    const squared = dx * dx + dz * dz;
    if (squared > corner * corner) return 0;
    if (squared <= (corner - bevel) ** 2) return w.MOUSE_PAD_THICKNESS;
    return w.MOUSE_PAD_THICKNESS - bevelHeight * (1 - (corner - Math.sqrt(squared)) / bevel);
  }
  function groundHeight(x: number, z: number, ceiling = Infinity, riding?: Ramp) {
    const keys = keyboardHeight(x, z);
    let y = keys && keys <= ceiling ? keys : padHeight(x, z);
    if (isRoof(x, z)) {
      const top = roofSurface(x, z);
      if (top <= ceiling) y = top;
    }
    for (const solid of solids) {
      if (ceiling === Infinity && solid.bottom > 0 && !solid.surface) continue;
      if (solid.surface === "keys" || solid.top <= y || solid.top > ceiling || !insideSolid(solid, x, z)) continue;
      if (solid.surface === "roof" && isRoof(x, z)) continue;
      y = solid.top;
    }
    for (const part of ramps) {
      if (!contains(part, x, z)) continue;
      const h = rampHeight(part, x, z);
      if (h > y && (part === riding || h <= ceiling)) y = h;
    }
    return y;
  }
  function wallRide(x: number, z: number) {
    return x >= wallLeft && x <= right && z <= (wallStart + back) / 2 && z >= back;
  }
  function supported(x: number, z: number) {
    return contains(bounds, x, z) || contains(cabinet, x, z);
  }
  return { portrait, keyX, bounds, spawn, walls, solids, monitor, setTablet, rails, ramps, gaps, boosts, roof, tunnel, cabinet, isRoof, roofSurface, supported, groundHeight, keyboardHeight, wallRide };
}

export type Park = ReturnType<typeof createPark>;
