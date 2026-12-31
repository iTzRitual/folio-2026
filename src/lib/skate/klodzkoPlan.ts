import { KLODZKO as site } from "@/config/skateKlodzko";
import { SKATE_BOWL as bowl } from "@/config/skateBowl";
import { FRONT_BOWL } from "@/config/skatePipe";
import { SKATE } from "@/config/skate";
import { SKATE_PARK } from "@/config/skatePark";
import type { Bend, Frame, PlanPoint, Profile, Ramp } from "./course";

const { unit, origin, depth, hip, end, alcove } = site;
export const X = (x: number) => origin.x + x * unit;
export const Z = (z: number) => origin.z + z * unit;
export const H = (y: number) => y * unit;
export const point = (x: number, z: number): PlanPoint => [X(x), Z(z)];
const epsilon = 1e-9;

const { mega } = site;
export const megaLip = site.bounds.back + SKATE.ride.wallClearance;
const mezzanine = site.gallery;
const left = X(mezzanine.left), right = X(mega.left), back = alcove.back, front = Z(mezzanine.front);
export const gallery = {
  name: "Gallery", left, right, back, front, top: H(mezzanine.height), bottom: H(mezzanine.height - mezzanine.thickness),
  x: (left + right) / 2, z: (back + front) / 2, cos: 1, sin: 0, halfX: (right - left) / 2, halfZ: (front - back) / 2,
};
export const nitroStrip = {
  left: X(mega.left), right: X(mega.right),
  back: Z(mega.foot + mega.nitro.gap), front: Z(mega.foot + mega.nitro.gap + mega.nitro.length),
  vx: 0, vz: -1, nitroHeight: H(end.height),
};
const { lanes, width, run, gap, strip } = site.transfers;
export const galleryStrips = lanes.map(({ z, target }) => ({
  left: left + H(run + gap), right: left + H(run + gap + strip),
  back: Z(z - width / 2), front: Z(z + width / 2),
  vx: -1, vz: 0, nitroHeight: gallery.top, target,
}));

export const streetlights = site.lighting.stations.map(z => {
  const x = X(alcove.deckEnd - site.lighting.inset), y = H(end.height);
  const half = H(site.lighting.radius);
  return {
    name: "Streetlight", x, z: Z(z), bottom: y, top: y + H(site.lighting.height),
    cos: 1, sin: 0, halfX: half, halfZ: half,
    left: x - half, right: x + half, back: Z(z) - half, front: Z(z) + half,
  };
});

function corner(side: number, x: number, z: number, m1: number, m2: number, radius: number) {
  const scale1 = Math.hypot(1, m1), scale2 = Math.hypot(1, m2);
  const a = -Math.atan(m1), b = -Math.atan(m2);
  const stations = Array.from({ length: 45 }, (_, i) => i / 44);
  if (a * b < 0) {
    const extreme = a / (a - b);
    if (!stations.some(t => Math.abs(t - extreme) < epsilon)) stations.splice(Math.ceil(extreme * 44), 0, extreme);
  }
  const cz = z + side * radius * (scale1 - scale2) / (m1 - m2);
  const cx = x + m1 * (cz - z) - side * radius * scale1;
  const az = -side * m1 / scale1, bz = -side * m2 / scale2;
  const ax = side / scale1, bx = side / scale2;
  function radial(u: number, t: number): PlanPoint {
    const angle = a + t * (b - a);
    return point(cx + side * (radius + u) * Math.cos(angle), cz + side * (radius + u) * Math.sin(angle));
  }
  function at(u: number, v: number) {
    const r = radius + u;
    if (v <= cz + r * az) return cx + m1 * (v - cz) + side * r * scale1;
    if (v >= cz + r * bz) return cx + m2 * (v - cz) + side * r * scale2;
    return cx + side * Math.sqrt(Math.max(0, r * r - (v - cz) ** 2));
  }
  function frame(x: number, z: number): Frame {
    const u = x - X(cx), v = z - Z(cz);
    if (v + u * m1 < 0) return { u: u * ax + v * az - H(radius), dx: ax, dz: az };
    if (v + u * m2 > 0) return { u: u * bx + v * bz - H(radius), dx: bx, dz: bz };
    const r = Math.hypot(u, v);
    return { u: r - H(radius), dx: r ? u / r : side, dz: r ? v / r : 0 };
  }
  function last(u: number, v: number): PlanPoint {
    const h = cx * bx + cz * bz + radius + u;
    return point(h * bx + v * bz, h * bz - v * bx);
  }
  function sweep(start: number, stop: number, from: number | null, to: number | null, limit: number, divisions = 1): Bend {
    return {
      frame,
      includes(x, z) {
        const d = frame(x, z).u;
        const v = (x - origin.x) * bz - (z - origin.z) * bx;
        return d >= H(start) - epsilon && d <= H(stop) + epsilon &&
          (from === null || v >= H(from) - epsilon) && (to === null || v <= H(to) + epsilon);
      },
      rows(distance) {
        const d = distance / unit;
        const rows: PlanPoint[] = [];
        if (from === null) {
          const end = cz + (radius + d) * az;
          for (let i = 0; i < divisions; i++) {
            const z = end * i / divisions;
            rows.push(point(at(d, z), z));
          }
          for (const t of stations) rows.push(radial(d, t));
        } else rows.push(last(d, from));
        const [x, z] = rows.at(-1)!;
        const [ex, ez] = to === null ? point(at(d, limit), limit) : last(d, to);
        for (let i = 1; i < divisions; i++) rows.push([x + (ex - x) * i / divisions, z + (ez - z) * i / divisions]);
        rows.push([ex, ez]);
        return rows;
      },
    };
  }
  return { radial, at, sweep, last, az, bz, cz, frame };
}

const intersection = hip.exit * depth / (hip.entry + hip.exit);
export const west = corner(-1, hip.toe - hip.entry * intersection, intersection, -hip.entry, hip.exit, hip.radius);
export const east = corner(1, end.toe, end.corner, end.skew, 0, end.radius);
export const join = east.cz;

function alcoveTurn() {
  const { wall, lead } = site.alcove;
  const angle = Math.atan(end.skew);
  const cz = -lead - (end.run - lead * end.skew) / Math.tan(angle / 2);
  const radius = (end.run + site.halfpipe.inset + cz * end.skew) / (1 - 1 / Math.cos(angle));
  const toe = wall - site.halfpipe.inset - end.run;
  const cx = toe + radius;
  const turn: Bend = {
    frame(x, z) {
      const dx = X(cx) - x, dz = z - Z(cz);
      if (dz <= 0) return { u: x - X(toe), dx: 1, dz: 0 };
      if (dz >= end.skew * dx) return east.frame(x, z);
      const distance = Math.hypot(dx, dz);
      return { u: H(radius) - distance, dx: dx / distance, dz: -dz / distance };
    },
    includes(x, z) {
      return x >= atDepth(start, z) - epsilon && x <= atDepth(lip, z) + epsilon;
    },
    rows(u) {
      const r = radius - u / unit;
      const path = Array.from({ length: 65 }, (_, i) => {
        const a = angle * i / 64;
        return point(cx - r * Math.cos(a), cz + r * Math.sin(a));
      });
      path.push(point(east.at(u / unit, 0), 0));
      return path;
    },
  };
  const start = turn.rows(0), lip = turn.rows(H(end.run));
  return { toe, cz, turn };
}

export const mini = alcoveTurn();
const { halfpipe } = site;
const rear = (alcove.back - origin.z) / unit;
export const pipe = {
  west: halfpipe.left - halfpipe.apron,
  east: alcove.wall - halfpipe.inset,
  leftToe: halfpipe.left + halfpipe.radius,
  rightToe: alcove.wall - halfpipe.inset - halfpipe.radius,
  rear: rear + halfpipe.trim.depth,
  wall: rear,
};
export const pipeTrim = {
  left: X(pipe.west), right: X(mega.left - mezzanine.web),
  back: alcove.back, front: Z(pipe.rear), height: halfpipe.trim.top,
};
const near = hip.toe / Math.hypot(1, hip.entry);
const far = hip.toe / Math.hypot(1, hip.exit);
const perimeterA = west.cz + (hip.radius + near) * west.az;
const perimeterB = west.cz + (hip.radius + far) * west.bz;

function westBoundary(z: number) {
  if (z <= perimeterA) return west.at(near, z);
  if (z >= perimeterB) return west.at(far, z);
  const t = (z - perimeterA) / (perimeterB - perimeterA);
  return west.at(near + (far - near) * t * t * (3 - 2 * t), z);
}

const offset = (z: number) => bowl.apron.inset * z / depth - hip.apron;
export const westRim: PlanPoint[] = [point(offset(0), 0)];
for (let i = 0; i <= 48; i++) {
  const z = perimeterA + (perimeterB - perimeterA) * i / 48;
  westRim.push(point(westBoundary(z) + offset(z), z));
}
westRim.push(point(offset(depth), depth));

export function atDepth(path: readonly PlanPoint[], z: number) {
  let a = 0, b = path.length - 1;
  while (b > a + 1) {
    const mid = (a + b) >> 1;
    if (path[mid][1] > z) b = mid;
    else a = mid;
  }
  const [left, start] = path[a], [right, end] = path[b];
  return left + (right - left) * ((z - start) / (end - start));
}

export const returnWall: Profile = Array.from({ length: 41 }, (_, i) => {
  const t = i / 40;
  return [hip.run * t, hip.height * t * t * (2 - t)];
});

const landing = X(bowl.join), lip = X(bowl.join + bowl.apron.straight), endX = X(site.plaza.left);
export const apronEnd = X(FRONT_BOWL ? alcove.deckEnd : bowl.apron.side);
const { rear: recess, apron, forecourt } = bowl;
const apronCut: PlanPoint[] = [
  [Z(depth), landing + H(apron.inset)], [Z(apron.knee[1]), X(FRONT_BOWL ? west.at(hip.run, depth) : apron.knee[0])],
  [Z(FRONT_BOWL ? forecourt.crest : bowl.front), apronEnd],
];
const bowlRear: PlanPoint[] = Array.from({ length: apron.steps + 1 }, (_, i) => {
  const t = i / apron.steps;
  return point(recess.from + (recess.to - recess.from) * t, bowl.back + (recess.shelf - bowl.back) * t * t * (3 - 2 * t));
});
bowlRear.push(point(bowl.join, recess.end));
const flank: PlanPoint[] = FRONT_BOWL ? Array.from({ length: apron.steps + 1 }, (_, i) => {
  const t = i / apron.steps;
  return point(forecourt.backLeft + (bowl.left - forecourt.backLeft) * t * t * (3 - 2 * t), forecourt.flank * t);
}) : [point(bowl.left, bowl.back)];
export const bowlOuter: PlanPoint[] = [
  ...flank,
  ...Array.from({ length: apron.steps + 1 }, (_, i) => {
    const t = i / apron.steps;
    return point(bowl.left + (apron.sweepEnd - bowl.left) * t * t * (2 - t), apron.sweepStart + (bowl.front - apron.sweepStart) * t);
  }),
];
export const bowlEdge = (z: number) => atDepth(bowlOuter, z);
const frontArc: PlanPoint[] = FRONT_BOWL ? Array.from({ length: apron.steps * 2 + 1 }, (_, i) => {
  if (i < apron.steps) {
    const t = i / apron.steps;
    return point(alcove.deckEnd + (apron.side - alcove.deckEnd) * t * t * (3 - 2 * t),
      forecourt.turn + (forecourt.shoulder - forecourt.turn) * t);
  }
  const t = (i - apron.steps) / apron.steps;
  return point(apron.side + (forecourt.tip - apron.side) * t * t, forecourt.shoulder + (bowl.front - forecourt.shoulder) * t);
}) : [];
const shoulder: PlanPoint[] = FRONT_BOWL ? frontArc.map(([x, z]): PlanPoint => [z, x]).reverse()
  : Array.from({ length: apron.steps + 1 }, (_, i) => {
    const t = i / apron.steps;
    return [Z(depth + (bowl.front - depth) * (1 - t) ** 2), lip + (endX - lip) * t * t];
  });

export function deckFront(x: number) {
  if (x <= shoulder[0][1]) return Z(bowl.front);
  if (x > shoulder.at(-1)![1]) return site.bounds.front;
  return atDepth(shoulder, x);
}

const turn: PlanPoint[] = returnWall.map(([u, h]): PlanPoint => [H(h), X(west.at(u, depth))]).reverse();
export function apronFront(x: number) {
  return FRONT_BOWL || x < apronEnd ? atDepth(apronCut, x) : deckFront(x);
}

const stations = Array.from(new Set([...apronCut, ...turn, ...shoulder].map(([, x]) => x))).sort((a, b) => a - b);
export const cornerProfile: Profile = stations.filter(x => x <= turn.at(-1)![1])
  .map(x => [x, x <= turn[0][1] ? H(hip.height) : atDepth(turn, x)]);
const { plaza } = site;
export const apronProfile: Profile = FRONT_BOWL ? [
  ...cornerProfile,
  ...Array.from({ length: forecourt.divisions - 1 }, (_, i): PlanPoint => [
    X(hip.toe + (bowl.shoulder.low - hip.toe) * (i + 1) / forecourt.divisions), 0,
  ]),
  [X(bowl.shoulder.low), 0], [X(plaza.left), 0], [X(plaza.start), H(plaza.height)], [apronEnd, H(plaza.height)],
] : cornerProfile;

const joinLine: PlanPoint[] = FRONT_BOWL
  ? apronProfile.slice(1).map(([x]) => [x, apronFront(x)])
  : apronCut.slice(1).map(([z, x]) => [x, z]);
export const bowlSeam: PlanPoint[] = [
  ...(FRONT_BOWL ? [] : bowlRear),
  ...westRim.map(([x, z]): PlanPoint => [landing + (x - westRim[0][0]), z]),
  ...joinLine, ...frontArc,
];

export function outline(x: number, z: number) {
  const { desk } = SKATE_PARK;
  if (z < origin.z) return onBowlReturn(x, z) ||
    (z >= site.bounds.back && x >= desk.left + desk.sideBevel && x <= site.bounds.right);
  if (z > deckFront(x) || x > site.bounds.right) return false;
  return x >= bowlEdge(z) - epsilon;
}

export function onBowlReturn(x: number, z: number) {
  return x <= landing && x >= site.bounds.left - epsilon && z >= Z(bowl.back) && z < origin.z &&
    x <= atDepth(bowlSeam, z) + epsilon;
}

export function clip(start: (u: number) => number, stop: (u: number) => number, axis: Ramp["axis"]): Bend {
  const along = axis === "x";
  return {
    frame: (x, z) => along ? { u: x, dx: 1, dz: 0 } : { u: z, dx: 0, dz: 1 },
    includes(x, z) {
      const u = along ? x : z, v = along ? z : x;
      return v >= start(u) - epsilon && v <= stop(u) + epsilon;
    },
    rows: u => along ? [[u, start(u)], [u, stop(u)]] : [[start(u), u], [stop(u), u]],
  };
}

export function radialBump(): Bend {
  const { x, z, radius } = site.dome;
  return {
    frame(px, pz) {
      const h = px - X(x), v = pz - Z(z);
      const r = Math.hypot(h, v);
      return { u: H(radius) - r, dx: r ? -h / r : 1, dz: r ? -v / r : 0 };
    },
    includes: (px, pz) => (px - X(x)) ** 2 + (pz - Z(z)) ** 2 <= H(radius) ** 2 + epsilon,
    rows: d => Array.from({ length: 65 }, (_, i) => {
      const theta = 2 * Math.PI * i / 64;
      const r = radius - d / unit;
      return point(x + r * Math.cos(theta), z + r * Math.sin(theta));
    }),
  };
}

export function rampRows(ramp: Ramp, u: number): readonly PlanPoint[] {
  return ramp.bend ? ramp.bend.rows(u) : ramp.axis === "x"
    ? [[u, ramp.back], [u, ramp.front]] : [[ramp.left, u], [ramp.right, u]];
}

export function stripBox(profile: Profile, bend: Bend) {
  const rows = profile.flatMap(([u]) => bend.rows(u));
  const xs = rows.map(([x]) => x), zs = rows.map(([, z]) => z);
  return { left: Math.min(...xs) - epsilon, right: Math.max(...xs) + epsilon,
    back: Math.min(...zs) - epsilon, front: Math.max(...zs) + epsilon };
}

export const frontPerimeter: PlanPoint[] = [
  ...bowlOuter, ...frontArc.slice().reverse(), [apronEnd, Z(forecourt.crest)],
];
export const bowlBase: PlanPoint[] = FRONT_BOWL ? [
  ...frontPerimeter, [apronEnd, Z(depth)], ...westRim.slice().reverse(),
] : [
  ...bowlOuter, [apronEnd, Z(bowl.front)], [apronEnd, origin.z], [landing, origin.z], ...bowlRear.slice().reverse(),
];

const streetEdge: PlanPoint[] = FRONT_BOWL ? westRim : [
  [apronEnd, origin.z], ...stations.filter(x => x >= apronEnd).map((x): PlanPoint => [x, deckFront(x)]),
];
export const boundary: PlanPoint[] = [
  ...streetEdge,
  point(alcove.deckEnd, depth), point(alcove.deckEnd, 0),
];

export function perimeter<T extends { x: number; z: number }>(rows: T[][]) {
  const first = rows[0], last = rows.at(-1)!;
  const ring = [...first, ...rows.slice(1, -1).map(row => row.at(-1)!), ...last.slice().reverse(),
    ...rows.slice(1, -1).reverse().map(row => row[0])];
  const area = ring.reduce((s, v, i) => {
    const n = ring[(i + 1) % ring.length];
    return s + v.x * n.z - n.x * v.z;
  }, 0);
  return area > 0 ? ring.reverse() : ring;
}
