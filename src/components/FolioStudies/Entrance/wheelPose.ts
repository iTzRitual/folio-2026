import { OFFSET } from "@/config/studyOffset";
import { SIGNATURE } from "@/config/studySignature";
import { mix, smooth, type SignatureLayout } from "./signature";

const { wheel: spec, cap, em, travel } = SIGNATURE;

function turnZero(center: number, dial: number, left: number, baseline: number, size: number, t: number) {
  const arc = spec.exchange;
  const fall = smooth(t, ...arc.drop);
  const slide = smooth(t, ...arc.drift);
  const rise = smooth(t, ...arc.enter);
  const leave = smooth(t, ...arc.out);
  const fill = smooth(t, ...arc.ink);
  const x = mix(center + dial * spec.columnWidth, left + size * (arc.letterX / em + arc.center[0]), slide);
  const a = mix(dial, size * 2 * arc.radius / arc.counter[0], rise);
  const b = mix(dial, size * arc.thickness / arc.counter[1], rise);
  const y = baseline + size * mix(arc.swing, -arc.center[1], rise);
  const top = -em * arc.center[1];
  return {
    x, y, a, b, fall, fill,
    outgoing: `translate(${arc.letterX} ${top * (1 + leave)}) scale(1 ${1 - .8 * leave}) translate(0 ${-top})`,
    out: 1 - leave,
  };
}

export function wheelPose(layout: SignatureLayout, loading: number, reveal: number) {
  const { cx, cy, height, first, last } = layout;
  const [width, frameHeight] = spec.artboard;
  const plate = Math.min(cx * 2, height * width / frameHeight);
  const spread = 1 - smooth(reveal, ...spec.collapse);
  const size = spec.face * plate * (1 - spec.inflate * (1 - smooth(loading)));
  const dial = spec.counter * plate;
  const center = cx - spec.balance * size;
  const gap = dial * spec.halfSpace;
  const baseline = cy + cap * size * .5;
  const ar = smooth(reveal, ...travel.first);
  const br = smooth(reveal, ...travel.last);
  const turn = 4 * spread * (1 - spread);
  const zoom = 1 + .11 * turn;
  const a = mix(center - gap - size * spec.firstSpan, first.x, ar);
  const b = mix(center + gap - size * OFFSET.karlaBearing, last.x, br);
  const ay = mix(baseline, first.y, 1 - (1 - ar) ** 1.65) - turn * size * .15;
  const by = mix(baseline, last.y, 1 - (1 - br) ** 1.6) + turn * size * .13;
  const font = mix(size, last.size, br);
  const zero = turnZero(center, dial, b, by, font, reveal);
  const y = mix(cy, zero.y, zero.fall);
  return {
    height: dial,
    spread,
    view: `0 0 ${cx * 2} ${height}`,
    first: `translate(${a} ${ay}) scale(${mix(size, first.size, ar) / em})`,
    last: `translate(${b} ${by}) scale(${font / em})`,
    zero: {
      transform: `translate(${zero.x} ${y}) scale(${zero.a / em} ${zero.b / em})`,
      opacity: reveal > 0 ? 1 - zero.fill : 0,
      transformO: zero.outgoing,
      opacityO: zero.out,
      ink: zero.fill,
    },
    dial: `translate(${center} ${cy}) scale(${zoom * spread} ${zoom * spread ** 1.75})`,
  };
}

export function numeral(value: number, height: number, column: number, row: number) {
  const floor = Math.floor(value);
  const current = floor + row;
  const phase = value - floor;
  const shift = phase + (column - 1) * spec.ripple * Math.sin(Math.PI * phase);
  const angle = (row - shift) * spec.pitch;
  const front = Math.max(0, Math.cos(angle));
  if (!front || current < 0 || current > 100) return null;
  const z = 1 - (1 - front) * spec.depth;
  const k = height * z / em;
  const x = (column - 1) * height * spec.columnWidth * z;
  const y = Math.sin(angle) * height * spec.roll * z / spec.pitch;
  const focus = Math.exp(-spec.accent * (row - shift) ** 2);
  return {
    char: String(current).padStart(3, "0")[column],
    opacity: front * smooth(front, 0, .39) * (.05 + front * .2 + .75 * focus),
    transform: `translate(${x} ${y}) scale(${k} ${k * front})`,
  };
}
