import { CanvasTexture, SRGBColorSpace } from "three";
import { CONFIG } from "@/config/constants";
import { SKATE_PARK } from "@/config/skatePark";
import { headerContent } from "@/data/content";
import type { Park, Ramp } from "@/lib/skate/park";
import type { rampSurface } from "./ParkGeometry";

const { chalk, lime, ink, blue, concrete } = SKATE_PARK.colors;
type Surface = ReturnType<typeof rampSurface>;

function print(width: number, height: number, density: number) {
  const sheet = document.createElement("canvas");
  sheet.width = Math.ceil(width * density);
  sheet.height = Math.ceil(height * density);
  const ctx = sheet.getContext("2d")!;
  ctx.scale(sheet.width / width, sheet.height / height);
  const texture = new CanvasTexture(sheet);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return { ctx, texture };
}

function wear(ctx: CanvasRenderingContext2D, width: number, depth: number) {
  let seed = 9246;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = i % 2 ? "#11131c18" : "#fcfaff28";
    ctx.fillRect(random() * width, random() * depth, random() + .2, random() + .2);
  }
  for (let i = 0; i < 48; i++) {
    const x = random() * width;
    const y = 8 + random() * (depth - 16);
    ctx.strokeStyle = i % 3 ? "#27262912" : "#ffffff30";
    ctx.lineWidth = random() * .8 + .3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 22, y - 2, x + random() * 45, y + random() * 10 - 5);
    ctx.stroke();
  }
}

function chevrons(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  for (const offset of [-.6, 0, .6]) {
    ctx.beginPath();
    ctx.moveTo(offset, -1);
    ctx.lineTo(offset + .48, 0);
    ctx.lineTo(offset, 1);
    ctx.lineTo(offset - .35, 1);
    ctx.lineTo(offset + .13, 0);
    ctx.lineTo(offset - .35, -1);
    ctx.fill();
  }
  ctx.restore();
}

function quarterPrint(ctx: CanvasRenderingContext2D, length: number, depth: number, left: boolean) {
  ctx.save();
  if (left) {
    ctx.translate(length, 0);
    ctx.scale(-1, 1);
  }
  ctx.fillStyle = blue;
  ctx.fillRect(length - 85, 0, 85, depth);
  ctx.fillStyle = ink;
  ctx.fillRect(length - 49, 0, 49, depth);
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = (i + row) % 2 ? chalk : ink;
      ctx.fillRect(length - 49 + row * 10, i * depth / 30, 10.1, depth / 30 + .1);
    }
  }
  ctx.fillStyle = lime;
  ctx.fillRect(length - 4, 0, 4, depth);
  ctx.fillStyle = ink;
  chevrons(ctx, length * .35, depth / 2, 32);
  ctx.fillStyle = lime;
  for (const y of [15, depth - 15]) chevrons(ctx, length - 67, y, 7);
  ctx.restore();
  ctx.fillStyle = chalk;
  ctx.font = "italic 900 24px Helvetica Neue, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(left ? "01" : "02", left ? 67 : length - 67, depth / 2 + 9);
}

export function rampPrint(ramp: Ramp, surface: Surface) {
  const length = surface.length * 1000, depth = surface.depth * 1000;
  const height = surface.height * 1000, strip = surface.strip * 1000;
  const atlas = surface.atlasHeight * 1000;
  const { ctx, texture } = print(length, atlas, 2.4);
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, length, atlas);
  ctx.fillStyle = concrete;
  ctx.fillRect(0, 0, length, depth + 1);
  const offsets = surface.run.map(s => s * 1000);
  if (ramp.kind === "quarter") {
    quarterPrint(ctx, length, depth, ramp.profile[0][0] < 0);
  } else if (ramp.kind === "stairs") {
    for (let i = 1; i < ramp.profile.length; i++) {
      if (ramp.profile[i][0] !== ramp.profile[i - 1][0]) continue;
      ctx.fillStyle = blue;
      ctx.fillRect(offsets[i - 1], 0, offsets[i] - offsets[i - 1], depth);
      ctx.fillStyle = lime;
      ctx.fillRect(offsets[i - 1] - 3, 0, 3, depth);
    }
    ctx.fillStyle = ink;
    chevrons(ctx, offsets[1] / 2, depth / 2, 14);
  } else {
    ctx.fillStyle = blue;
    ctx.fillRect(offsets[2], 0, offsets[3] - offsets[2], depth);
    ctx.fillStyle = chalk;
    ctx.font = "italic 900 31px Helvetica Neue, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("N/M", (offsets[2] + offsets[3]) / 2, 46);
    ctx.fillStyle = ink;
    ctx.fillRect(offsets[2] - 3, 0, 3, depth);
    ctx.fillRect(offsets[3], 0, 3, depth);
  }
  for (const y of [2, depth - 5]) {
    ctx.fillStyle = ink;
    ctx.fillRect(0, y, length, 3);
    ctx.fillStyle = chalk;
    ctx.fillRect(0, y + 1.5, length, .7);
    ctx.fillStyle = "#1a1f2de0";
    for (let x = 6; x < length - 4; x += 24) {
      ctx.beginPath();
      ctx.arc(x, y < 5 ? 8 : depth - 8, .9, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  ctx.fillStyle = blue;
  ctx.fillRect(0, strip - 1, length, height - 2);
  ctx.fillStyle = ink;
  ctx.fillRect(0, strip + height - 13, length, 10);
  ctx.fillStyle = lime;
  for (let x = 4; x < length; x += 11) ctx.fillRect(x, strip + height - 10, 6, 3);
  wear(ctx, length, atlas);
  return texture;
}

export function contactPrint(width: number, depth: number, rail: boolean) {
  const { ctx, texture } = print(width, depth, 1050);
  ctx.fillStyle = "#0008";
  ctx.shadowColor = "#000c";
  ctx.shadowBlur = 6;
  if (rail) {
    ctx.fillRect(.014, depth / 2 + .002, width - .024, .006);
    for (const x of [.046, width - .046]) ctx.fillRect(x - .009, depth / 2 - .022, .018, .044);
  } else {
    ctx.fillRect(.011, .011, width - .022, depth - .022);
  }
  return texture;
}

function layer(left: number, back: number, right: number, front: number, density: number) {
  const width = right - left, depth = front - back;
  const { ctx, texture } = print(width * 1000, depth * 1000, density);
  ctx.translate(-left * 1000, -back * 1000);
  return { ctx, texture, width, depth, x: (left + right) / 2, z: (back + front) / 2 };
}

export function deskShadows({ keyX, portrait }: Park) {
  const w = CONFIG.workstation;
  const sheet = layer(-.647, -.695, .94, .118, .75);
  const { ctx } = sheet;
  function cast(x: number, z: number, angle: number, width: number, depth: number, radius: number) {
    ctx.save();
    ctx.translate(x * 1000, z * 1000);
    ctx.rotate(-angle * Math.PI / 180);
    ctx.beginPath();
    ctx.roundRect(-width / 2, -depth / 2, width, depth, radius);
    ctx.shadowColor = "#010414c0";
    ctx.fillStyle = "#04061d50";
    ctx.shadowBlur = 20;
    ctx.fill();
    ctx.shadowBlur = 4;
    ctx.fill();
    ctx.restore();
  }
  const { keyboard } = SKATE_PARK;
  cast(keyX, w.KEYBOARD_POSITION.z, w.KEYBOARD_ROTATION.y, keyboard.width * 1000, keyboard.depth * 1000, 4);
  const yaw = portrait ? 0 : w.MONITOR_YAW;
  cast(w.MONITOR_POSITION.x - Math.sin(yaw * Math.PI / 180) * .2, w.MONITOR_POSITION.z - .2, yaw, 456, 474, 10);
  if (!portrait) cast(w.HEADPHONES_POSITION.x, w.HEADPHONES_POSITION.z, w.HEADPHONES_YAW, 91, 77, 12);
  cast(w.FEATURED_RECORD_POSITION.x, w.FEATURED_RECORD_POSITION.z, w.FEATURED_RECORD_YAW, 315, 7, 3);
  return sheet;
}

export function deskMarks({ flatRails, spawn, gaps }: Park) {
  const sheet = layer(-.386, -.11, .562, .114, 2.4);
  const { ctx } = sheet;
  ctx.fillStyle = chalk;
  ctx.globalAlpha = .6;
  for (const rail of flatRails) {
    const z = rail.z1 * 1000 + 29;
    for (let x = rail.x1 * 1000; x < rail.x2 * 1000; x += 16) ctx.fillRect(x, z, 7, 1.15);
  }
  ctx.save();
  ctx.translate(spawn.x * 1000, spawn.z * 1000);
  for (const side of [-1, 1]) {
    ctx.fillStyle = chalk;
    for (const edge of [-1, 1]) {
      ctx.fillRect(side * 40, edge * 17, -side * 9, -edge * 1.4);
      ctx.fillRect(side * 40, edge * 17, -side * 1.4, -edge * 7);
    }
    ctx.save();
    ctx.scale(side, 1);
    ctx.fillStyle = lime;
    chevrons(ctx, 63, 0, 7);
    ctx.restore();
  }
  ctx.restore();
  const keys = gaps[0];
  const x = (keys.left + keys.right) * 500;
  const y = keys.front * 1000 + 10;
  ctx.fillStyle = chalk;
  ctx.font = "700 9px ui-monospace, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.fillText(headerContent.coordinates, x, y + 3.5);
  for (const edge of [keys.left, keys.right]) {
    const sign = edge === keys.left ? -1 : 1;
    ctx.fillRect(x + 49 * sign, y, (edge * 1000 - x) - 49 * sign, 1);
    ctx.fillStyle = lime;
    ctx.fillRect(edge * 1000, y - 5, 2, 11);
    ctx.fillStyle = chalk;
  }
  return sheet;
}
