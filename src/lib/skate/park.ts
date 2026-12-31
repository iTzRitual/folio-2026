import { SKATE_COLLISION } from "@/config/skateCollision";
import { CONFIG } from "@/config/constants";
import { groundAt, terrainContacts } from "./terrain";
import { contains, rampHeight, type Course, type ParkBox, type Ramp, type Solid } from "./course";
import { createKlodzko } from "./klodzko";
import { createSolids } from "./solids";
import { SKATE_PARK } from "@/config/skatePark";

export const BOARD_LENGTH = SKATE_PARK.boardLength;
export const PARK_LANDINGS = SKATE_PARK.landings;
export { contains, profileSegment, rampHeight, rampSlope, type ParkBox, type Ramp } from "./course";

export type CourseContext = {
  portrait: boolean;
  keyX: number;
  cabinet: ParkBox;
  tunnel: ParkBox & { line: number };
  roofSurface(x: number, z: number): number;
};

function obstacles(portrait: boolean, monitorBack: number, vinylTop: number) {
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
      back: z + player.hinge, front: z + player.front, height: vinylTop },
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
  if (solid.surface === "vinyl") return dx * dx + dz * dz <= solid.halfX ** 2;
  return Math.abs(dx * solid.cos - dz * solid.sin) <= solid.halfX
    && Math.abs(dx * solid.sin + dz * solid.cos) <= solid.halfZ;
}

function createDesk(portrait: boolean, tablet: number, gallery: boolean) {
  const { desk, keyboard, roof } = SKATE_PARK;
  const w = CONFIG.workstation;
  const keyX = w.KEYBOARD_POSITION.x + (portrait ? CONFIG.mobile.DESK.KEYBOARD_OFFSET_X : 0);
  const yaw = w.KEYBOARD_ROTATION.y * Math.PI / 180;
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const monitorYaw = portrait ? 0 : w.MONITOR_YAW * Math.PI / 180;
  const c = Math.cos(monitorYaw), s = Math.sin(monitorYaw);
  const pad = portrait ? CONFIG.mobile.DESK.PAD_CENTER : w.MOUSE_PAD_CENTER;
  const back = desk.back + desk.endBevel;
  const { desktop, portrait: mobile, height, line } = SKATE_PARK.tunnel;
  const tunnel = { ...(portrait ? mobile : desktop), back, height, line };
  const solids = createSolids(portrait, tablet, gallery);
  const monitor = solids.find(s => s.surface === "roof")!;
  const sill = solids.find(s => s.surface === "sill")!;
  const vinyl = solids.find(s => s.surface === "vinyl")!;
  const { walls, cabinet } = obstacles(portrait, tunnel.front, vinyl.top);
  function setTablet(value: number) {
    if (!portrait || tablet === value) return;
    tablet = value;
    solids.splice(0, solids.length, ...createSolids(portrait, tablet, gallery));
  }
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
  function deskHeight(x: number, z: number, ceiling: number) {
    const keys = keyboardHeight(x, z);
    let y = keys && keys <= ceiling ? keys : padHeight(x, z);
    if (isRoof(x, z)) {
      const top = roofSurface(x, z);
      if (top <= ceiling) y = top;
    }
    for (const solid of solids) {
      if (ceiling === Infinity && solid.bottom > 0 && solid.surface !== "roof") continue;
      if (solid.surface === "keys" || solid.top <= y || solid.top > ceiling || !insideSolid(solid, x, z)) continue;
      if (solid.surface === "roof" && isRoof(x, z)) continue;
      y = solid.top;
    }
    return y;
  }
  return { portrait, keyX, walls, solids, monitor, sill, vinyl, setTablet, roof, tunnel, cabinet, isRoof,
    roofSurface, deskHeight, keyboardHeight };
}

export function createPark(portrait: boolean, tablet = 0, build: (context: CourseContext) => Course = createKlodzko) {
  const desk = createDesk(portrait, tablet, build === createKlodzko);
  const { onTerrain, ...course } = build(desk);
  const { ramps, gallery } = course;
  const roofs = ramps.filter(ramp => ramp.approach);
  const lower = gallery ? ramps.filter(ramp => !ramp.base[0]).map(ramp => ramp.approach ?? ramp) : ramps;
  const upper = gallery ? ramps.filter(ramp => ramp.base[0]) : [];
  function layer(x: number, z: number, ceiling: number) {
    if (gallery && ceiling >= gallery.top && contains(gallery, x, z)) return upper;
    if (roofs.length && Number.isFinite(ceiling)) {
      for (const roof of roofs) {
        if (contains(roof, x, z) && ceiling + SKATE_COLLISION.step >= rampHeight(roof, x, z)) return roofs;
      }
    }
    if (onTerrain?.(x, z)) return lower;
  }
  const terrain = onTerrain ? { layer, surfaces: [...terrainContacts(lower), ...terrainContacts(upper)] } : undefined;
  const park = { ...course, ...desk, terrain, setDesk, supported, groundHeight };

  function setDesk(vertical: boolean, factor: number) {
    if (vertical === park.portrait) park.setTablet(factor);
    else Object.assign(park, createDesk(vertical, factor, !!gallery));
  }
  function groundHeight(x: number, z: number, ceiling = Infinity, riding?: Ramp) {
    if (riding?.approach && contains(riding, x, z)) return rampHeight(riding, x, z);
    const level = terrain?.layer(x, z, ceiling);
    if (level) return groundAt(level, x, z, ceiling, riding);
    const y = park.deskHeight(x, z, ceiling);
    return terrain ? y : Math.max(y, groundAt(ramps, x, z, ceiling, riding));
  }
  function supported(x: number, z: number, y = 0) {
    return course.supported(x, z) || contains(park.cabinet, x, z) || (y >= park.sill.bottom && contains(park.sill, x, z));
  }
  return park;
}

export type Park = ReturnType<typeof createPark>;
