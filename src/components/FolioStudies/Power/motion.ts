import { OFFSET } from "@/config/studyOffset";
import { POWER } from "@/config/studyPower";
import { SIGNATURE } from "@/config/studySignature";
import { SPACE } from "@/config/studySpace";
import { heroContent } from "@/data/content";
import { mix, smooth, typeset, type SignatureLayout } from "../Entrance/signature";
import type { StudioDevice } from "@/lib/mobileComposition";
import { hasStudioTitle, spaceTitle, studioTitle } from "../Space/layout";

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
  pitchRatio: face * POWER.pitch,
};

export function scanPosition(loading: number, reveal = 0) {
  const [start, hold, end] = POWER.scan;
  const edge = mix(mix(start, hold, loading), end, smooth(reveal, 0, POWER.sweep[1]));
  return 100 * (.5 + (axis + edge) / fieldHeight);
}

export function plateTransform({ cx, cy }: SignatureLayout) {
  const scale = Math.max(width / (cx * 2), height / (cy * 2));
  return `translate(${width / 2} ${height / 2}) scale(${scale}) translate(${-cx} ${-cy})`;
}

type Word = SignatureLayout["first"];

export function counterPose(layout: SignatureLayout, loading: number, reveal: number) {
  const { counter } = POWER;
  return {
    anchor: layout.cx + (loading - .5) * layout.width,
    size: Math.min(counter.maxSize, Math.max(counter.minSize, layout.width * counter.size)),
    sweep: smooth(reveal, ...counter.sweep),
    exit: smooth(reveal, ...counter.exit),
  };
}

export function meterPose(layout: SignatureLayout, reveal: number) {
  const { meter } = POWER;
  const size = layout.width * OFFSET.hintSize;
  const spread = smooth(reveal, ...meter.spread);
  return {
    size,
    right: layout.cx - layout.width / 2,
    scale: mix(Math.max(meter.scale, meter.minSize / size), 1, spread),
    roll: smooth(reveal, ...meter.roll),
    spread,
    opacity: 1 - smooth(reveal, meter.handoff, meter.fade),
  };
}

export function advanceSplit(split: number, loading: number, ms: number) {
  const target = smooth(loading, ...travel.lead);
  const step = Math.min(travel.maxStep, Math.max(0, ms) / travel.leadMs);
  return Math.max(split, Math.min(target, split + step));
}

function signature(layout: SignatureLayout) {
  const { cx, cy } = layout;
  const size = Math.min(cx * 2, layout.height * width / height) * face;
  const x = cx - size * (inkWidth / 2 + OFFSET.karlaBearing);
  return { x, surname: x + advance * size, size, y: cy + size * axis };
}

export function spacePose(layout: SignatureLayout, reveal: number, split: number, device?: StudioDevice) {
  const { signal, center, karla } = SPACE;
  const start = signature(layout);
  const target = spaceTitle(layout.cx - layout.width / 2, layout.cx + layout.width / 2);
  const open = smooth(reveal, ...signal.open);
  const t = 1 - (1 - signal.lead * split) * (1 - open) ** signal.ease;
  if (device && hasStudioTitle(layout.cx * 2, layout.height, device)) {
    const title = studioTitle(layout.cx * 2, layout.height, device);
    const inline = title.page.horizontal && !title.stacked;
    const vertical = inline ? t : 1 - (1 - open) ** signal.ease;
    const spread = inline ? t : smooth(vertical, .32, 1);
    const size = mix(start.size, title.size, spread);
    return {
      first: { x: mix(start.x, title.x, spread), y: mix(start.y, title.y, vertical), size },
      last: { x: mix(start.surname, title.surnameX, spread), y: mix(start.y, title.surnameY, vertical), size },
    };
  }
  const size = mix(start.size, target.em, t);
  const y = mix(start.y, layout.height * center + target.em * karla.cap / 2, t);
  return {
    first: { x: mix(start.x, target.x, t), y, size },
    last: { x: mix(start.surname, target.surname, t), y, size },
  };
}

export function powerPose(layout: SignatureLayout, reveal: number, split = 1) {
  const { x, surname, size } = signature(layout);
  const lead = travel.overlap * split;

  function phase([start, end]: readonly [number, number]) {
    return mix(smooth(lead, start, end), 1, smooth(reveal, start, end));
  }

  function place(target: Word, left: number, t: number, vertical: number, direction: number): Word {
    if (t === 1) return target;
    const spread = t * t;
    const scale = mix(size, target.size, spread);
    const center = mix(layout.cy, target.y - target.size * axis, 1 - (1 - t) ** vertical);
    const arc = direction * size * travel.clearance * 4 * t * (1 - t);
    return { x: mix(left, target.x, spread), y: center + scale * axis + arc, size: scale };
  }

  return {
    first: place(layout.first, x, phase(SIGNATURE.travel.first), travel.lift, -1),
    last: place(layout.last, surname, phase(SIGNATURE.travel.last), travel.drop, 1),
  };
}

export function settledName() {
  const first = document.querySelector<HTMLElement>('[data-hero-word="first"]')?.getBoundingClientRect();
  const last = document.querySelector<HTMLElement>('[data-hero-word="last"]')?.getBoundingClientRect();
  if (!first?.height || !last?.height) return;
  const word = ({ x, y, height }: DOMRect): Word => ({ x, y: y + height * SPACE.karla.baseline, size: height });
  return { first: word(first), last: word(last) };
}

export function approachName(start: { first: Word; last: Word }, target: ReturnType<typeof settledName>, reveal: number) {
  if (!target) return start;
  const t = 1 - (1 - Math.min(1, reveal / POWER.destination.settle)) ** 3;
  const word = (a: Word, b: Word) => ({
    x: mix(a.x, b.x, t),
    y: mix(a.y, b.y, t),
    size: mix(a.size, b.size, t),
  });
  return { first: word(start.first, target.first), last: word(start.last, target.last) };
}

export function printWord({ x, y, size }: Word) {
  return `translate(${x} ${y}) scale(${size / SIGNATURE.em})`;
}

export const opening = powerPose(typeset(...artboard), 0, 0);
