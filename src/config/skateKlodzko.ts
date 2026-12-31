import { SKATE_BOWL } from "./skateBowl";
import { STREET_LEVELS } from "./skatePipe";
import { CONFIG } from "./constants";
import { SKATE_PARK } from "./skatePark";

const { desk } = SKATE_PARK;
const { CABINET_POSITION, CABINET_SIZE } = CONFIG.workstation;
const length = 35, depth = 14;
const concreteTone = "#bcbcbc";
const span = (desk.right - desk.sideBevel - (CABINET_POSITION.x - CABINET_SIZE.x / 2)) * SKATE_PARK.scale;
const unit = span / (length + 2.6);
const end = {
  toe: 31.8, corner: 3.6, skew: .79, radius: .38, run: 1.72, height: 1.5, width: 8.86,
  channel: { run: 2.08, height: 1.24, entry: .58, lip: .18 },
  bank: { run: 2.45, height: 1.05, entry: .25, lip: .1 },
  vert: [10.52, 12.22], vertRun: 1.86, vertHeight: 1.88, platform: .34,
  split: .5,
} as const;
const wall = end.toe - end.skew * end.corner;
const deckEnd = wall + (length - wall) * 1.5;
const recess = (deckEnd - wall) * unit;
const parkEnd = desk.right + (length - wall) * unit;
const westApron = SKATE_PARK.boardLength * 1.65;
const left = parkEnd + (SKATE_BOWL.left - length) * unit;
const seam = desk.front - desk.endBevel;
const back = seam + SKATE_PARK.boardLength * .62;
const megaFoot = -6.62;
const lanes = [
  { target: "sill", z: -8.91, rise: .47 },
  { target: "vinyl", z: -6.4, rise: .42 },
] as const;
const laneWidth = 2.42;
const gallery = { left: 13.5, front: lanes[1].z + laneWidth / 2, height: 13.25, thickness: .45, run: 3, rise: 2, web: .14 };
const { ARTWORK_PORTRAIT_POSITION, ARTWORK_PORTRAIT_SIZE, ARTWORK_RONALDO_POSITION, ARTWORK_RONALDO_SIZE } = CONFIG.workstation;

export const KLODZKO = {
  length, depth, unit, recess, seam,
  alcove: {
    wall, deckEnd, lead: .4, ceiling: 1.2, sill: -desk.thickness, overrun: 1.06, open: .31, rear: "#777c76",
    trim: { depth: .025, height: .038, color: "#b3b1a3" },
    back: CONFIG.workstation.WINDOW_POSITION.z - .07 + CONFIG.workstation.WALL_SIZE.z / 2,
  },
  lighting: {
    stations: [megaFoot + .72, -.3, 8.25], inset: .24, height: 4.65, reach: 1.65, radius: .134,
    color: "#eff4ff", housing: "#50575d", power: 23, range: 10.4, penumbra: .64, spread: 1.02,
    rise: .32, stagger: .058, warm: .21, day: .08,
  },
  mega: {
    left: wall, right: deckEnd, foot: megaFoot, rise: 7.35, segments: 72,
    nitro: { arrows: 3, gap: .26, length: 3.5, paint: "/textures/skate-arrow.webp" },
  },
  gallery,
  transfers: {
    lanes, run: 2.08, width: laneWidth, strip: 2.06, gap: .05, reveal: 2.4, resolution: 512,
    cone: 1.06, brakeTime: .15,
    sill: { x: -.075, z: .079 }, vinyl: { x: -.008, z: .088 },
  },
  hanging: {
    portrait: Math.min(ARTWORK_PORTRAIT_POSITION.y, (gallery.height - gallery.thickness) * unit - .04 - ARTWORK_PORTRAIT_SIZE.y / 2),
    mobilePortrait: (gallery.height + gallery.rise) * unit + ARTWORK_PORTRAIT_SIZE.y / 2 + .04,
    mobileBoard: CONFIG.workstation.SKATEBOARD_POSITION.y,
  },
  halfpipe: {
    left: 19.96, apron: .86, inset: .68, front: -9.38, floor: .028,
    trim: { depth: .4, top: ARTWORK_RONALDO_POSITION.y - ARTWORK_RONALDO_SIZE.y / 2 - .003 },
    radius: 2.52, height: 3.72, segments: 56, shoulder: 44,
  },
  origin: { x: parkEnd - length * unit, z: back },
  bounds: { left, right: desk.right + recess, back: desk.back + desk.endBevel, front: back + depth * unit },
  overview: { angle: .81, yaw: .28, center: .27, width: .92, height: .82, wallTop: 2.44, tiltLead: 2.4, end: .69 },
  follow: {
    height: .79, width: .68, widen: .16, angle: .66, yaw: .135, reveal: .93, intro: .28,
    lead: .27, reach: .15, tracking: 11, anticipation: 6, lift: 6.5, framing: 3.8,
    ground: .79, air: .31, rise: .47, biasX: .24, biasY: .31,
    safeX: .66, safeY: .55, screenX: .81, screenY: .9,
    portrait: .52, portraitYaw: .48,
    wallStart: .65, wallEnd: 1.4, wallYaw: .32, wallAngle: .56,
    deskStart: .43, deskEnd: -.66, deskDistance: 1.56, deskAngle: .54,
  },
  spawn: { x: 6.7, z: 6.65 },
  hip: {
    apron: westApron / unit,
    toe: 3.95, entry: .66, exit: .315, radius: 1.65, run: 2.36, height: STREET_LEVELS.hip, arc: 1.48,
    copingEnd: 5.95, mellowAt: 7.4,
    pocket: [8.25, 10.25], inset: .82, pad: [7.28, 11.28], padDepth: .9, padRise: .17,
  },
  end,
  dome: { x: 28.05, z: 6.5, radius: 1.55, height: .34 },
  roller: { left: 9.25, right: 12.65, z: 2.62, width: .82, height: .34 },
  pyramid: { left: 17.85, right: 22.9, z: 3.14, width: .82, height: .42, shoulder: .48 },
  plaza: {
    left: 9.15, start: 11.1, end: 23.3, right: 25.5, foot: 8.3, crest: 9.32, height: STREET_LEVELS.plaza,
    stairs: { back: 9.94, front: 11.78, tread: .53, count: 3 },
    hubba: { left: 8.8, right: 11.54, width: .25, height: .48 },
    quarter: { left: 19.2, right: 24.05, lip: 9.71, top: .94, width: .2, joinWidth: .8, rollIn: .18 },
    ledge: { left: 15.26, right: 17.32, z: 8.72, width: .5, height: .41 },
    block: { left: 20.76, right: 23.14, z: 13.15, height: 1.03 },
  },
  blendSegments: 16,
  cap: { thickness: .125, overhang: .044, rim: .049, bevel: .012 },
  coping: .031,
  joint: .018,
  shadow: { resolution: 1536, x: .44, z: .62 },
  concrete: {
    flat: concreteTone, bank: concreteTone, deck: concreteTone, wall: concreteTone,
    tread: concreteTone, joint: "#88888b", base: "#444445", lip: concreteTone,
    steel: "#25262b", edge: "#4b4d55",
  },
} as const;
