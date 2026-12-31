import { SKATE } from "@/config/skate";
import { SKATE_BOUNDARY } from "@/config/skateBoundary";
import { KLODZKO } from "@/config/skateKlodzko";
import { SKATE_PARK } from "@/config/skatePark";
import { FRONT_BOWL } from "@/config/skatePipe";
import type { Course, ParkBox, PlanPoint } from "./course";
import { boundary, bowlOuter, bowlSeam, frontPerimeter, H } from "./klodzkoPlan";
import { groundAt } from "./terrain";

export type BoundaryPoint = readonly [x: number, y: number, z: number];

const { layout } = SKATE_BOUNDARY;
const inset = H(layout.inset), pitch = H(layout.pitch), spacing = H(layout.spacing), tolerance = H(layout.tolerance);
const { desk, boardLength } = SKATE_PARK;
const rim: PlanPoint[] = [
  [desk.left + desk.sideBevel - inset, KLODZKO.origin.z],
  ...(FRONT_BOWL ? frontPerimeter : [
    ...bowlSeam.filter(([, z]) => z <= KLODZKO.origin.z).reverse(),
    ...bowlOuter, ...boundary.filter(([, z]) => z >= KLODZKO.bounds.front),
  ]),
];

function inward([x, z]: PlanPoint, [u, v]: PlanPoint): PlanPoint {
  const length = Math.hypot(u - x, v - z);
  return [(v - z) / length, (x - u) / length];
}

const path = rim.map(([x, z], i): PlanPoint => {
  const before = Math.max(0, i - 1), after = Math.min(rim.length - 1, i + 1);
  const [a, b] = inward(rim[before], rim[before + 1]);
  const [c, d] = inward(rim[after - 1], rim[after]);
  const scale = Math.min(inset / (1 + a * c + b * d), (inset + tolerance) / Math.hypot(a + c, b + d));
  return [x + scale * (a + c), z + scale * (b + d)];
});

function exclusions(course: Course): ParkBox[] {
  return [
    ...course.ramps.filter(ramp => ramp.rim || ramp.finish === "tread"),
    ...course.gaps, ...(course.fixtures ?? []),
    ...course.rails.map(({ x1, x2, z1, z2, width = 0 }) => ({
      left: Math.min(x1, x2), right: Math.max(x1, x2),
      back: Math.min(z1, z2) - width / 2, front: Math.max(z1, z2) + width / 2,
    })),
  ];
}

function posts(points: BoundaryPoint[]) {
  const distance = [0], cost = [0], previous = [-1];
  function follows(start: number, end: number) {
    const [x, y, z] = points[start], [u, v, w] = points[end];
    for (let k = start + 1; k < end; k++) {
      const t = (distance[k] - distance[start]) / (distance[end] - distance[start]);
      const [a, b, c] = points[k];
      const error = (a - x - t * (u - x)) ** 2 + (b - y - t * (v - y)) ** 2 + (c - z - t * (w - z)) ** 2;
      if (error > tolerance ** 2) return false;
    }
    return true;
  }
  let first = 0;
  for (let i = 1; i < points.length; i++) {
    const [x, y, z] = points[i - 1], [u, v, w] = points[i];
    distance[i] = distance[i - 1] + Math.hypot(u - x, v - y, w - z);
    cost[i] = Infinity;
    while (distance[i] - distance[first] > spacing) first++;
    for (let j = first; j < i; j++) {
      const length = distance[i] - distance[j];
      const next = cost[j] + 1 + (1 - length / spacing) ** 2;
      if (next < cost[i] && follows(j, i)) {
        cost[i] = next;
        previous[i] = j;
      }
    }
  }
  const line: BoundaryPoint[] = [];
  for (let i = points.length - 1; i >= 0; i = previous[i]) line.push(points[i]);
  return line.reverse();
}

export function parkBoundary(course: Course): BoundaryPoint[][] {
  const blocked = exclusions(course);
  const clearance = boardLength / 2;
  const lines: BoundaryPoint[][] = [];
  let run: BoundaryPoint[] = [];
  function finish() {
    if (run.length > 1) lines.push(posts(run));
    run = [];
  }
  for (let i = 1; i < path.length; i++) {
    const [a, b] = path[i - 1], [u, v] = path[i];
    const [ax, az] = rim[i - 1], [bx, bz] = rim[i];
    const count = Math.ceil(Math.hypot(u - a, v - b) / pitch);
    for (let k = i === 1 ? 0 : 1; k <= count; k++) {
      const t = k / count;
      const x = a + t * (u - a), z = b + t * (v - b);
      const edgeX = ax + t * (bx - ax), edgeZ = az + t * (bz - az);
      if (edgeX > course.bounds.right - SKATE.ride.wallClearance || !course.supported(x, z) ||
        course.supported(2 * edgeX - x, 2 * edgeZ - z) ||
        blocked.some(box => x >= box.left - clearance && x <= box.right + clearance &&
          z >= box.back - clearance && z <= box.front + clearance)) {
        finish();
        continue;
      }
      run.push([x, groundAt(course.ramps, x, z), z]);
    }
  }
  finish();
  return lines;
}
