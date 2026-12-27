import { OFFSET } from "@/config/studyOffset";
import { SIGNATURE } from "@/config/studySignature";
import { mix, smooth, type SignatureLayout } from "./signature";

const { wheel: spec, cap, em, travel } = SIGNATURE;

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
  return {
    height: dial,
    spread,
    view: `0 0 ${cx * 2} ${height}`,
    first: `translate(${a} ${ay}) scale(${mix(size, first.size, ar) / em})`,
    last: `translate(${b} ${by}) scale(${mix(size, last.size, br) / em})`,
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
