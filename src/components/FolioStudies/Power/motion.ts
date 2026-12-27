import { OFFSET } from "@/config/studyOffset";
import { POWER } from "@/config/studyPower";
import { SIGNATURE } from "@/config/studySignature";
import { heroContent } from "@/data/content";
import { mix, smooth, typeset, type SignatureLayout } from "../Entrance/signature";

export const [first, last] = heroContent.title.split(" ");
const { artboard, axis, fieldHeight, span, travel } = POWER;
const [width, height] = artboard;
const advance = OFFSET.karlaFirstAdvance + OFFSET.karlaSpace + (first.length + 1) * OFFSET.tracking;
const inkWidth = advance + POWER.surnameRight - OFFSET.karlaBearing;
const face = span / inkWidth;
const band = width * face * fieldHeight;

export const field = {
  width: `min(100vw, ${100 * width / height}vh)`,
  aspectRatio: width / band,
  view: `0 ${(height - band) / 2} ${width} ${band}`,
  pitch: SIGNATURE.em * POWER.pitch,
};

export function scanPosition(loading: number) {
  const edge = mix(POWER.scan[0], POWER.scan[1], loading);
  return 100 * (.5 + (axis + edge) / fieldHeight);
}

type Word = SignatureLayout["first"];

export function powerPose(layout: SignatureLayout, reveal: number) {
  const { cx, cy } = layout;
  const size = Math.min(cx * 2, layout.height * width / height) * face;
  const x = cx - size * (inkWidth / 2 + OFFSET.karlaBearing);

  function place(target: Word, left: number, t: number, vertical: number, direction: number): Word {
    if (t === 1) return target;
    const spread = t * t;
    const scale = mix(size, target.size, spread);
    const center = mix(cy, target.y - target.size * axis, 1 - (1 - t) ** vertical);
    const arc = direction * size * travel.clearance * 4 * t * (1 - t);
    return { x: mix(left, target.x, spread), y: center + scale * axis + arc, size: scale };
  }

  return {
    first: place(layout.first, x, smooth(reveal, ...SIGNATURE.travel.first), travel.lift, -1),
    last: place(layout.last, x + advance * size, smooth(reveal, ...SIGNATURE.travel.last), travel.drop, 1),
  };
}

export function printWord({ x, y, size }: Word) {
  return `translate(${x} ${y}) scale(${size / SIGNATURE.em})`;
}

export const opening = powerPose(typeset(...artboard), 0);
