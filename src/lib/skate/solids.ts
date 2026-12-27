import { CONFIG } from "@/config/constants";
import { KLODZKO } from "@/config/skateKlodzko";
import { SKATE_PARK } from "@/config/skatePark";
import { SKATE_SOLIDS as shapes } from "@/config/skateSolids";
import { grooveYaw } from "@/lib/recordPlayer";
import { mobileSpeakers } from "@/lib/workstationFrame";
import { pipeTrim } from "./klodzkoPlan";

export type Solid = {
  name: string;
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
  cos: number;
  sin: number;
  bottom: number;
  top: number;
  left: number;
  right: number;
  back: number;
  front: number;
  surface?: "roof" | "keys" | "sill" | "vinyl";
};

type Position = { x: number; y: number; z: number };
type Box = readonly [left: number, right: number, back: number, front: number, bottom: number, top: number];

export function createSolids(portrait: boolean, tablet = 0, gallery = false): Solid[] {
  const w = CONFIG.workstation, mobile = CONFIG.mobile.DESK;
  const solids: Solid[] = [];
  const radians = Math.PI / 180;

  function group(name: string, origin: Position, yaw = 0, scale = 1) {
    const cos = Math.cos(yaw * radians), sin = Math.sin(yaw * radians);
    return ([x0, x1, z0, z1, y0, y1]: Box, surface?: Solid["surface"]) => {
      const localX = (x1 + x0) * scale / 2, localZ = (z1 + z0) * scale / 2;
      const x = origin.x + localX * cos + localZ * sin, z = origin.z - localX * sin + localZ * cos;
      const halfX = (x1 - x0) * scale / 2, halfZ = (z1 - z0) * scale / 2;
      const extentX = halfX * Math.abs(cos) + halfZ * Math.abs(sin);
      const extentZ = halfZ * Math.abs(cos) + halfX * Math.abs(sin);
      solids.push({
        name, x, z, halfX, halfZ, cos, sin, bottom: origin.y + y0 * scale, top: origin.y + y1 * scale,
        left: x - extentX, right: x + extentX, back: z - extentZ, front: z + extentZ, surface,
      });
    };
  }

  const crt = group("CRTMonitor", w.MONITOR_POSITION, portrait ? 0 : w.MONITOR_YAW);
  crt(shapes.crt.body, "roof");
  for (const part of shapes.crt.parts) crt(part);

  const key = w.KEYBOARD_POSITION, { width, depth, back } = SKATE_PARK.keyboard;
  const keyboard = group("Keyboard", {
    ...key, x: key.x + (portrait ? mobile.KEYBOARD_OFFSET_X : 0),
  }, w.KEYBOARD_ROTATION.y, w.KEYBOARD_SCALE);
  keyboard([-width / 2, width / 2, -depth / 2, depth / 2, 0, back], "keys");

  const pointer = w.MOUSE_POSITION;
  const mouse = group("Mouse", {
    x: pointer.x + (portrait ? mobile.MOUSE_OFFSET.x : 0),
    y: pointer.y + w.MOUSE_PAD_THICKNESS,
    z: pointer.z + (portrait ? mobile.MOUSE_OFFSET.z : 0),
  }, w.PROXY_YAW.mouse);
  for (const part of shapes.mouse) mouse(part);

  const [left, right] = portrait
    ? mobileSpeakers(w.MONITOR_POSITION.x, tablet)
    : [w.LEFT_SPEAKER_POSITION, w.RIGHT_SPEAKER_POSITION];
  const s = w.SPEAKER_SIZE;
  const speaker: Box = [-s.x / 2, s.x / 2, -s.z / 2, s.z / 2, 0, s.y];
  group("LeftSpeaker", left, w.SPEAKER_YAW)(speaker);
  group("RightSpeaker", right, -w.SPEAKER_YAW)(speaker);

  if (!portrait) {
    const pad = group("Controller", w.CONTROLLER_POSITION, w.CONTROLLER_YAW, w.CONTROLLER_WIDTH / shapes.controllerWidth);
    for (const part of shapes.controller) pad(part);
    const headphones = group("StudioHeadphones", w.HEADPHONES_POSITION, w.HEADPHONES_YAW);
    for (const part of shapes.headphones) headphones(part);
    group("SillBooks", w.SILL_BOOKS_POSITION)(shapes.books);
  }

  const record = group("FeaturedRecord", w.FEATURED_RECORD_POSITION, w.FEATURED_RECORD_YAW);
  const lean = w.FEATURED_RECORD_LEAN * radians;
  const half = w.RECORD_SIZE / 2, padding = w.RECORD_THICKNESS * Math.cos(lean) / 2;
  const retreat = w.RECORD_SIZE * Math.sin(lean) / shapes.sleeveSlices;
  const rise = w.RECORD_SIZE * Math.cos(lean) / shapes.sleeveSlices;
  for (let i = 0; i < shapes.sleeveSlices; i++) {
    record([-half, half, -retreat * (i + 1) - padding, -retreat * i + padding,
      rise * i, rise * (i + 1) + w.RECORD_THICKNESS * Math.sin(lean)]);
  }

  const cabinet = w.CABINET_POSITION, size = w.CABINET_SIZE;
  group("MusicCabinet", cabinet)([-size.x / 2, size.x / 2, -size.z / 2, size.z / 2, -size.y, 0]);
  const t = w.TURNTABLE_POSITION;
  const player = { x: cabinet.x + t.x, y: cabinet.y + t.y, z: cabinet.z + t.z };
  const table = group("Turntable", player, w.TURNTABLE_ROTATION.y, w.TURNTABLE_SCALE);
  for (const part of shapes.turntable) table(part);
  const { CENTER: center, RADIUS: radius, PIVOT: pivot } = w.VINYL;
  table([center.x - radius, center.x + radius, center.z - radius, center.z + radius,
    shapes.turntable[0][5], center.y], "vinyl");
  const yaw = w.TURNTABLE_ROTATION.y * radians;
  const arm = group("Tonearm", {
    x: player.x + (pivot.x * Math.cos(yaw) + pivot.z * Math.sin(yaw)) * w.TURNTABLE_SCALE,
    y: player.y + pivot.y * w.TURNTABLE_SCALE,
    z: player.z + (pivot.z * Math.cos(yaw) - pivot.x * Math.sin(yaw)) * w.TURNTABLE_SCALE,
  }, (yaw + grooveYaw) / radians, w.TURNTABLE_SCALE);
  for (const part of shapes.tonearm) arm(part);
  const cover = group("DustCover", player, w.TURNTABLE_ROTATION.y, w.TURNTABLE_SCALE);
  const lid = shapes.cover;
  const step = (lid.top - lid.bottom) / lid.slices;
  for (let i = 0; i < lid.slices; i++) {
    const rear = Math.max(lid.back, lid.front - lid.depth - (lid.slices - i) * step * lid.slope);
    const nose = Math.min(lid.front, lid.back + lid.depth + (i + 1) * step * lid.slope);
    cover([-lid.halfWidth, lid.halfWidth, rear, nose, lid.bottom + step * i, lid.bottom + step * (i + 1)]);
  }

  group("Window", w.WINDOW_POSITION)(shapes.sill, "sill");
  group("SillPlant", w.PLANT_POSITION)(shapes.pot);
  const { hanging } = KLODZKO;
  if (gallery) {
    const frame = (name: string, point: Position, size: { x: number; y: number }) => {
      group(name, point)([-size.x / 2, size.x / 2, -.007, .012, -size.y / 2, size.y / 2]);
    };
    const shift = tablet * mobile.FRAME_OFFSET_TABLET;
    frame("RonaldoArtwork", portrait ? { ...mobile.RONALDO_FRAME, x: mobile.RONALDO_FRAME.x + shift }
      : w.ARTWORK_RONALDO_POSITION, w.ARTWORK_RONALDO_SIZE);
    frame("PortraitArtwork", portrait ? { ...mobile.PORTRAIT_FRAME, x: mobile.PORTRAIT_FRAME.x + shift, y: hanging.mobilePortrait }
      : { ...w.ARTWORK_PORTRAIT_POSITION, y: hanging.portrait }, w.ARTWORK_PORTRAIT_SIZE);
    group("HalfpipeTrim", { x: 0, y: 0, z: 0 })([pipeTrim.left, pipeTrim.right, pipeTrim.back, pipeTrim.front, 0, pipeTrim.height]);
  }
  const deck = group("WallSkateboard", portrait
    ? { ...mobile.BOARD, y: gallery ? hanging.mobileBoard : mobile.BOARD.y } : w.SKATEBOARD_POSITION);
  for (const part of shapes.wallSkateboard) deck(part);
  return solids;
}
