import { APERTURE } from "@/config/studyAperture";
import { OFFSET } from "@/config/studyOffset";
import { mix, smooth, type SignatureLayout } from "../Entrance/signature";

const firstInk = 2.778;
const lastInk = 4.714;

export const timing = { followMs: 125, end: .57 };

export function destination(layout: SignatureLayout) {
  const unit = Math.min(layout.cx / 5, layout.height * .16);
  const width = layout.width / unit;
  const height = layout.height / unit;
  const glass = Math.min(width * OFFSET.skull.widthLimit, height * OFFSET.skull.height);
  return {
    left: -width / 2,
    inset: width * OFFSET.inset,
    first: layout.first.size / unit,
    last: layout.last.size / unit,
    baseline: (layout.first.y - layout.cy) / unit,
    second: (layout.last.y - layout.cy) / unit,
    x: width * (OFFSET.skull.center - .5),
    y: height * (OFFSET.skull.top - .5) + glass * .433,
    glass,
  };
}

function word(left: number, baseline: number, size: number) {
  const x = left - size * OFFSET.karlaBearing;
  const y = baseline - size * OFFSET.karlaBaseline;
  return `translate3d(${x / 2}em,${y / 2}em,0) scale(${size / 2})`;
}

function exposure(x: number, y: number, width: number, sx: number, sy: number) {
  return `translate3d(${x / sx}em,${y / sy}em,0) scale(${width / (4 * sx)},${width / (4 * sy)})`;
}

function lift(t: number, delay: number) {
  const offset = Math.max(0, 1 - (t - delay) / OFFSET.intro.reveal);
  return offset ** 4 * smooth(t, .291, .45);
}

export function compose(progress: number, t: number, hero: ReturnType<typeof destination>) {
  const p = mix(progress, 1, smooth(t, 0, .3));
  const lead = .16 * (1 - progress);
  const open = smooth(p, -.08, .53);
  const split = smooth(p, .26, .53);
  const unfold = smooth(p, .51, 1.04);
  const first = smooth(t, lead, APERTURE.settle[0]);
  const last = smooth(t, lead + .032, APERTURE.settle[1]);
  const pan = smooth(t, lead, .39);
  const close = smooth(t, ...APERTURE.shutter);

  const type = .74 + .1 * open;
  const gutter = .18 * type;
  const span = .84 + 1.41 * open;
  const edge = (firstInk + lastInk) * type / 2 + span / 2 + gutter;
  const upper = type + .39 * unfold;
  const lower = type + .34 * unfold;
  const left = -edge;
  const right = edge - lastInk * lower;
  const topBase = .335 * type - .247 * split - .078 * unfold;
  const bottomBase = type * .335 + .707 * split + .31 * unfold;

  const w = mix(span + 1.28 * unfold, hero.glass * .81, pan);
  const h = mix(.54 + .47 * open + .91 * unfold, hero.glass * .872, pan);
  const x = mix(left + upper * firstInk + gutter + w / 2, hero.x - .042 * hero.glass, pan);
  const y = mix(-.445 * split - .22 * unfold, hero.y, pan);
  const sx = w / 4;
  const sy = h / 2;
  const moonX = -.405 * open;
  const moonY = -.52 * (1 - smooth(p, -.07, .285)) - .126;
  const lake = Math.max(2.49 + .43 * open + 1.36 * unfold, h * 2);
  const coast = mix(4.46 + .74 * unfold, hero.glass * APERTURE.zoom, pan);
  const focus = smooth(p, .48, 1);
  const eyeX = mix((moonX + .13 * coast) * (1 - focus), APERTURE.eyeOffset[0] * hero.glass, pan);
  const eyeY = mix(moonY + .025 * coast, APERTURE.eyeOffset[1] * hero.glass, pan);
  const upperY = hero.baseline + hero.first * lift(t, OFFSET.intro.first);
  const lowerY = hero.second + hero.last * lift(t, OFFSET.intro.last);

  return {
    first: word(mix(left, hero.left, first), mix(topBase, upperY, first), mix(upper, hero.first, first)),
    last: word(mix(right, hero.left + hero.inset, last), mix(bottomBase, lowerY, last), mix(lower, hero.last, last)),
    lens: `translate3d(${x}em,${y}em,0) scale(${sx},${sy})`,
    lake: exposure(moonX * (1 - focus) + .081 * lake, moonY + .16 * lake, lake, sx, sy),
    coast: exposure(eyeX, eyeY, coast, sx, sy),
    cut: p >= .398 ? 1 : 0,
    shutter: `inset(${close * 50}% ${close ** 3 * 12}% round .16em)`,
    glint: smooth(t, .333, .48) * APERTURE.flare,
    density: 1 - smooth(t, ...APERTURE.photo),
    fade: 1 - smooth(t, ...APERTURE.page),
  };
}
