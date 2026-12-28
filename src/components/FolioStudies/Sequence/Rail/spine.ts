import { MathUtils } from "three";
import { RAIL, railModes } from "@/config/studyRail";
import { projectProjection } from "@/lib/projectGallery";
import { railOffset, type RailLayout, type Transport } from "./transport";

const C = RAIL.coast;
const { aspect, gap } = railModes.coast;
const { clamp, lerp, smoothstep } = MathUtils;
const density = (C.knots - 1) / C.span;

export function coastOffset(i: number, position: number, count: number) {
  return railOffset(position, i + C.bias, count) + C.bias;
}

export function createSpine() {
  const values = new Float32Array(C.knots * 4);
  const x = (t: number, row: number) => {
    const sample = clamp((t - C.start) * density, 0, C.knots - 1.001);
    const i = Math.floor(sample);
    const a = i * 4 + row;
    return lerp(values[a], values[a + 4], sample - i);
  };
  function refresh(grid: RailLayout, width: number, motion: Transport, enter: number) {
    const full = width / (projectProjection * grid.height);
    const { focusX, focusY, bend } = motion;
    const power = Math.abs(bend);
    for (let i = 0; i < C.knots; i++) {
      const t = C.start + i / density;
      const back = Math.max(0, -t - .31);
      const d = Math.max(0, t - C.flat);
      const axis = (t < 0 ? t + back - back / (1 + .68 * back) :
        Math.min(t, C.flat) + Math.log1p(C.depth * Math.min(C.turn, d)) / C.depth +
        Math.max(0, d - C.turn) / (1 + C.depth * C.turn));
      const right = smoothstep(t, .14, 1.52);
      const edge = 1 - Math.exp(-3.7 * d);
      const recede = d - Math.max(0, d - C.turn) * .45;
      const height = 1 / (1 + C.scale * recede * edge + .91 * back * (1 - Math.exp(-5 * back)));
      const lens = Math.exp(-8 * (axis - focusX) ** 2) * (1 - height);
      const spring = Math.sin(axis * 4.3 - bend * .83) * bend;
      const fold = 1 - smoothstep(enter, .18 * right, .82 + .18 * right);
      const scale = height * (1 + .1 * spring - power * (.096 + .17 * right)
        + .09 * lens) * (1 - .63 * fold);
      const tx = C.focus + C.slope * axis + .013 * focusX * (1 - height)
        - .043 * power * right * (1 - smoothstep(t, 1.12, 2.45));
      const far = C.tilt * (1 - height);
      const lift = far - .027 * back + .046 * spring + .041 * focusY * lens;
      const angle = fold * (.52 + .2 * smoothstep(t, -.48, .82));
      const index = i * 4;
      values[index] = (tx - .5 + fold * .032 + .013 * spring) * full;
      values[index + 1] = lift - angle;
      values[index + 2] = scale;
      values[index + 3] = (-bend * C.bow + fold * .21) * height;
    }
  }

  function pick(localX: number, y: number, position: number) {
    let a: number = C.start;
    let b = C.start + C.span;
    for (let n = 0; n < 14; n++) {
      const t = (a + b) * .5;
      const v = clamp((y - x(t, 1)) / x(t, 2), -.5, .5);
      if (x(t, 0) + x(t, 3) * Math.cos(Math.PI * v) < localX) a = t;
      else b = t;
    }
    const t = (a + b) * .5;
    if (Math.abs(y - x(t, 1)) > x(t, 2) * .5) return null;
    if (Math.abs(position - t - Math.round(position - t)) > .5 * aspect / (aspect + gap)) return null;
    return Math.round(position - t) - Math.round(position);
  }

  function label(t: number, em: number, scale = 1) {
    return x(t, 1) - x(t, 2) * .5 - scale * em * C.label;
  }

  function origin(offset: number) {
    return offset + (C.indent - .5 * aspect) / (aspect + gap);
  }

  function parameter(target: number) {
    let a = 0;
    let b: number = C.knots - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (target > values[m * 4]) a = m;
      else b = m;
    }
    const ratio = clamp((target - values[a * 4]) / Math.max(1e-6, values[b * 4] - values[a * 4]), 0, 1);
    return C.start + (a + ratio) / density;
  }

  function caption(range: Float32Array, offset: number, width: number, em: number, half: number) {
    const natural = x(origin(offset), 0);
    const end = x(offset - origin(0), 0);
    const inset = em * C.typeMargin;
    const span = Math.max(0, Math.min(half - inset, end) - Math.max(-half + inset, natural));
    const free = Math.max(0, end + half - width - 2 * inset);
    const partial = -half + inset + C.typeDrag * free;
    const smooth = em * C.typeEase;
    const originX = Math.max(natural, partial) +
      Math.max(0, smooth - Math.abs(natural - partial)) ** 2 / (4 * smooth);
    const at = parameter(originX);
    const scale = lerp(C.typeFloor, 1, smoothstep(x(at, 2), .42, 1));
    const room = Math.max(0, Math.min(half - inset, end) - originX);
    const length = Math.min(room, width * scale);
    range[0] = at;
    range[1] = (parameter(originX + length) - at) / width;
    range[2] = scale;
    range[3] = smoothstep(span / width, .48, .77);
  }

  return { values, refresh, x, pick, label, origin, caption };
}

export type Spine = ReturnType<typeof createSpine>;
