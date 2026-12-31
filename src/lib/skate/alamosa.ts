import { MathUtils } from "three";
import { eastSections, westSections, type Section } from "@/config/alamosaSurvey";
import { SKATE_BOWL as bowl } from "@/config/skateBowl";
import { KLODZKO as site } from "@/config/skateKlodzko";
import { FRONT_BOWL } from "@/config/skatePipe";
import { west, X, Z } from "./klodzkoPlan";
import { bowlPoint } from "./pipePlan";

const { pipe, wall, side, drainage, trough, deck, extension } = bowl;
const { lerp, smoothstep, clamp } = MathUtils;
const end = pipe.length / 2;

function stations(points: readonly Section[]) {
  const rows: Section[] = [];
  const length = (a: Section, b: Section, j: 0 | 2) => Math.hypot(a[j] - b[j], a[j + 1] - b[j + 1]);
  function velocity(i: number, j: number) {
    const p = points[i];
    if (i === 0 || i === points.length - 1) return j % 2 ? 0 : points[i ? i - 1 : 1][j] - p[j];
    const a = points[i - 1], b = points[i + 1];
    const k = j < 2 ? 0 : 2;
    const left = length(a, p, k), right = length(p, b, k);
    if (!left || !right || (j === 3 && !p[j])) return 0;
    return (b[j] - a[j]) * Math.min(.5, 1.4 * Math.min(left, right) / (left + right));
  }
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1];
    const count = Math.ceil(Math.max(length(a, b, 0), length(a, b, 2)) / bowl.step);
    for (let k = 0; k < count; k++) {
      const t = k / count;
      function at(j: number) {
        const h = velocity(i, j);
        const g = velocity(i + 1, j) * (i + 2 === points.length ? -1 : 1);
        return lerp(a[j], b[j], t * t * (3 - 2 * t)) + t * (1 - t) * (h * (1 - t) - g * t);
      }
      rows.push([at(0), at(1), at(2), at(3)]);
    }
  }
  rows.push(points[points.length - 1]);
  return rows;
}

export const outlines = [stations(westSections), stations(eastSections)];

const { shoulder } = bowl;
export const shoulderCrest = west.at(site.hip.run, site.depth);

export function deckHeight(x: number, z: number, base: number = deck) {
  if (!FRONT_BOWL) return base;
  const rise = smoothstep(x, X(shoulder.from), X(shoulder.high));
  const across = 1 - smoothstep(x, X(shoulderCrest), X(shoulder.low));
  const along = 1 - smoothstep(z, Z(shoulder.back), Z(shoulder.front));
  return lerp(base, site.hip.height, rise * across * along);
}

export function apronHeight(u: number, w: number) {
  const r = Math.hypot((u - extension.x) / extension.width, (w - extension.w) / extension.run);
  const base = deck + extension.rise * (1 - smoothstep(r, .12, 1));
  return FRONT_BOWL ? deckHeight(...bowlPoint(u, w), base) : base;
}

function fall(u: number, w: number, [x, z, depth]: readonly number[]) {
  return clamp(depth - Math.hypot(u - x, w - z) * drainage.grade, -.05, depth);
}

function northBlend(u: number, w: number) {
  return u < 0 ? 0 : 1 - smoothstep(w, side.high, side.low);
}

export function bedHeight(u: number, w: number) {
  if (Math.abs(u) <= end) return pipe.floor;
  if (u < 0) return lerp(pipe.floor, deck - bowl.west - fall(u, w, drainage.west), smoothstep(-u, end, -trough.west));
  const approach = lerp(pipe.floor, deck - bowl.west, smoothstep(u, end, trough.east));
  const ramp = u + side.lead * smoothstep(-w, 0, side.run);
  const depth = lerp(approach, deck - bowl.east - fall(u, w, drainage.east), smoothstep(ramp, trough.high, trough.low));
  return lerp(depth, deck - bowl.north - side.depth, northBlend(u, w));
}

export function sweep([u, w, x, z]: Section) {
  const bottom = bedHeight(x, z), lip = apronHeight(u, w);
  const local = lerp(pipe.radius, x < 0 ? wall.west : wall.east, smoothstep(Math.abs(x), end, trough.high));
  const radius = lerp(local, wall.north, northBlend(x, z));
  const arc = Math.acos(Math.max(0, 1 - (lip - bottom) / radius));
  const height = bottom + radius * (1 - Math.cos(arc));
  const reach = 1 - Math.min(wall.plumb * (lip - height), wall.plumb);
  const slope = reach / Math.sin(arc);
  return (t: number): [number, number, number] => {
    if (t >= 1 && (t > 1 || lip - height < 1e-8)) return [u, lip, w];
    const angle = arc * t;
    const distance = slope * Math.sin(angle);
    return [lerp(x, u, distance), bottom + radius * (1 - Math.cos(angle)), lerp(z, w, distance)];
  };
}
