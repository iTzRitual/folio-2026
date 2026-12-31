import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import { RAIL, railModes } from "@/config/studyRail";
import { projectProjection } from "@/lib/projectGallery";
import { reel } from "./materials";
import { railOffset, type RailLayout, type Transport } from "./transport";

const C = RAIL.coast;
const { aspect, gap } = railModes.coast;
const { clamp, lerp, smoothstep } = MathUtils;
const density = (C.knots - 1) / C.span;
const halfPlate = .5 * aspect / (aspect + gap);
const last = reel.length - 1;

function shoulder(d: number) {
  const back = Math.max(0, d - C.shoulder);
  return d - back + back / (1 + C.compression * back);
}

function profile(length: number) {
  const back = Math.max(0, length - C.shoulder);
  const d = Math.max(0, length - C.flat);
  const recede = d - Math.max(0, d - C.turn) * .45;
  return {
    back,
    near: .91 * back * (1 - Math.exp(-5 * back)),
    far: C.scale * recede * (1 - Math.exp(-3.7 * d)),
  };
}

function smoothProfile(length: number) {
  const radius = Math.ceil(3 * C.smoothing * density);
  let back = 0, near = 0, far = 0, total = 0;
  for (let i = -radius; i <= radius; i++) {
    const offset = i / density;
    const weight = Math.exp(-.5 * (offset / C.smoothing) ** 2);
    const p = profile(Math.abs(length + offset));
    back += weight * p.back;
    near += weight * p.near;
    far += weight * p.far;
    total += weight;
  }
  return { back: back / total, near: near / total, far: far / total };
}

const center = smoothProfile(0);
const knots = Array.from({ length: C.knots }, (_, i) => {
  const t = C.start + i / density;
  const length = Math.abs(t);
  const d = Math.max(0, length - C.flat);
  const compressed = Math.min(length, C.flat) + Math.log1p(C.depth * Math.min(C.turn, d)) / C.depth +
    Math.max(0, d - C.turn) / (1 + C.depth * C.turn);
  const rounded = smoothProfile(length);
  const correction = 1 - smoothstep(length, 0, C.turn);
  rounded.back -= correction * center.back;
  rounded.near -= correction * center.near;
  rounded.far -= correction * center.far;
  return { t, length, wide: shoulder(length), compressed, original: profile(length), rounded };
});

export function coastOffset(i: number, position: number, count: number) {
  return railOffset(position, i + C.bias, count) + C.bias;
}

export function createSpine() {
  const values = new Float32Array(C.knots * 4);
  const areas = new Float32Array(reel.length);
  const mirror = { value: 0 };
  const level = { value: 0 };
  let finite = false;
  let focus: number = C.focus;
  const x = (t: number, row: number) => {
    const sample = clamp((t - C.start) * density, 0, C.knots - 1.001);
    const i = Math.floor(sample);
    const a = i * 4 + row;
    return lerp(values[a], values[a + 4], sample - i);
  };
  function refresh(grid: RailLayout, width: number, motion: Transport, enter: number, straighten = 0, round = true) {
    const full = width / (projectProjection * grid.height);
    const { focusX, focusY, bend, position } = motion;
    const power = Math.abs(bend);
    finite = grid.mode === "finite";
    level.value = straighten;
    mirror.value = finite ? smoothstep(position / Math.max(1, last), C.transferStart, C.transferEnd) : 0;
    const margin = (1 - grid.width * projectProjection / width) / 2;
    const slope = grid.compact ? clamp((aspect + gap) / full, CONFIG.mobile.STUDIO.RAIL.minSlope, CONFIG.mobile.STUDIO.RAIL.slope)
      : finite ? clamp((aspect + gap) * C.maxStretch / full, C.minSlope, C.slope) : C.slope;
    const shift = Math.min(0, margin + slope * shoulder(halfPlate) - C.focus);
    const start = grid.compact ? Math.min(.5, margin + slope * shoulder(halfPlate)) : C.focus;
    focus = lerp(start, 1 - start, mirror.value);
    if (grid.compact) {
      const room = .5 - start;
      const center = smoothstep(Math.min(position, last - position), 0, 1.5);
      focus = lerp(focus, .5, center * smoothstep(room, .05, .25));
    }
    if (finite && !grid.compact) focus += shift * (smoothstep(last - position, 0, 1) - smoothstep(position, 0, 1));
    const stride = (aspect + gap) * C.levelScale;
    const flatEdge = margin + halfPlate * stride / full;
    focus = lerp(focus, lerp(flatEdge, 1 - flatEdge, mirror.value), straighten);
    for (let i = 0; i < C.knots; i++) {
      const { t, length, wide, compressed, original, rounded } = knots[i];
      const compression = t < 0 ? mirror.value : 1 - mirror.value;
      const shape = finite && round ? rounded : original;
      const axis = Math.sign(t) * lerp(wide, compressed, compression);
      const side = smoothstep(length, .14, 1.52) * compression;
      const height = 1 / (1 + lerp(shape.near, shape.far, compression));
      const lens = Math.exp(-8 * (axis - focusX) ** 2) * (1 - height);
      const spring = Math.sin(axis * 4.3 - bend * .83) * bend;
      const fold = 1 - smoothstep(enter, .18 * side, .82 + .18 * side);
      const scale = height * (1 + .1 * spring - power * (.096 + .17 * side)
        + .09 * lens) * (1 - .63 * fold);
      const tx = focus + slope * axis + .013 * focusX * (1 - height)
        - .043 * power * Math.sign(t) * side * (1 - smoothstep(length, 1.12, 2.45));
      const far = C.tilt * (1 - height);
      const lift = far - .027 * shape.back * (1 - compression) + .046 * spring + .041 * focusY * lens;
      const angle = fold * (.52 + .2 * smoothstep(t, -.48, .82));
      const index = i * 4;
      values[index] = (focus - .5) * full + lerp((tx - focus + fold * .032 + .013 * spring) * full, t * stride, straighten);
      values[index + 1] = (lift - angle) * (1 - straighten);
      values[index + 2] = lerp(scale, C.levelScale, straighten);
      values[index + 3] = (-bend * C.bow + fold * .21) * height * (1 - straighten);
    }
    if (finite) {
      for (let i = 0; i < areas.length; i++) {
        const t = i - position;
        const left = x(t - halfPlate, 0) + Math.min(0, x(t - halfPlate, 3));
        const right = x(t + halfPlate, 0) + Math.max(0, x(t + halfPlate, 3));
        const overlap = Math.min(full * .5, right) - Math.max(-full * .5, left);
        areas[i] = Math.max(0, overlap) * x(t, 2);
      }
    }
  }

  function inView(index: number) {
    const area = areas[index];
    if (!area) return false;
    let larger = 0;
    for (let i = 0; i < areas.length; i++) {
      if (areas[i] > area || (areas[i] === area && i < index)) larger++;
    }
    return larger < C.maxLoops;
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
    const candidate = position + (finite ? t : -t);
    const index = Math.round(candidate);
    if (finite && (index < 0 || index > last)) return null;
    if (Math.abs(candidate - index) > halfPlate) return null;
    return index - Math.round(position);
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

  function caption(range: Float32Array, offset: number, width: number, em: number, half: number, touch = false, active = false) {
    let at = origin(offset);
    let originX = x(at, 0);
    const end = x(offset - origin(0), 0);
    let right = end;
    let span = Math.max(0, end - originX);
    if (!finite) {
      const inset = em * C.typeMargin;
      right = Math.min(half - inset, end);
      span = Math.max(0, right - Math.max(-half + inset, originX));
      const free = Math.max(0, end + half - width - 2 * inset);
      const partial = -half + inset + C.typeDrag * free;
      const smooth = em * C.typeEase;
      originX = Math.max(originX, partial) +
        Math.max(0, smooth - Math.abs(originX - partial)) ** 2 / (4 * smooth);
      at = parameter(originX);
    }
    const scale = lerp(C.typeFloor, 1, smoothstep(x(at, 2), .42, 1));
    const room = Math.max(0, right - originX);
    const length = Math.min(room, width * scale);
    range[0] = at;
    range[1] = (parameter(originX + length) - at) / width;
    range[2] = scale;
    range[3] = smoothstep(span / width, .48, .77);
    if (touch) {
      const arrow = x(at + width * range[1], 0) + em * scale;
      const margin = Math.min(half + originX, half - arrow);
      const clearance = active ? 1 : smoothstep(end - arrow, 0, em * .4);
      range[3] *= smoothstep(margin, 0, em * .6) * clearance;
    }
  }

  function subtitle(range: Float32Array, title: Float32Array, offset: number, width: number) {
    const start = x(title[0], 0);
    const end = Math.min(start + width * title[2], x(offset - origin(0), 0));
    range[0] = title[0];
    range[1] = Math.max(0, (parameter(end) - title[0]) / width);
    range[2] = title[2];
    range[3] = title[3];
  }

  function visible(offset: number) {
    return finite ? Math.abs(offset) < C.span / 2 : offset > C.near && offset < C.far;
  }

  return { values, refresh, x, pick, label, origin, caption, subtitle, visible, inView, mirror, level, get focus() { return focus; } };
}

export type Spine = ReturnType<typeof createSpine>;
