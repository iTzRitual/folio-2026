import { SKATE_COLLISION } from "@/config/skateCollision";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { rampHeight, type Edge, type PlanPoint, type Point, type Profile, type Ramp } from "./course";
import { rampRows } from "./klodzkoPlan";

type Side = Edge["inside"];
type Vertex = { x: number; y: number; z: number };

export const edgeClearance = BOARD_SHAPE.halfLength + SKATE_COLLISION.skin;

function cut(low: Vertex, high: Vertex, y: number): Vertex {
  const t = (y - low.y) / (high.y - low.y);
  return { x: low.x + t * (high.x - low.x), y, z: low.z + t * (high.z - low.z) };
}

export function klodzkoEdges() {
  const edges: Edge[] = [];

  function add(name: string, ramp: Ramp, inside: Side, points: readonly PlanPoint[], base = 0) {
    const floor = base + SKATE_COLLISION.step;
    const row = points.map(([x, z]) => ({ x, z, y: rampHeight(ramp, x, z) }));
    const first = row.findIndex(p => p.y >= floor);
    if (first < 0) return;
    let last = row.length - 1;
    while (row[last].y < floor) last--;
    const run = row.slice(first, last + 1);
    if (first) run.unshift(cut(row[first - 1], row[first], floor));
    if (last < row.length - 1) run.push(cut(row[last + 1], row[last], floor));
    const a = run[0], b = run.at(-1)!;
    if (Math.hypot(b.x - a.x, b.z - a.z) < BOARD_SHAPE.front - BOARD_SHAPE.rear) return;
    const axis = Math.abs(b.x - a.x) > Math.abs(b.z - a.z) ? "x" : "z";
    const side = axis === "x" ? "z" : "x";
    if (a[axis] > b[axis]) run.reverse();
    const cross = run[0][side];
    const profile = run.map((p): Point => [p[axis], p.y]);
    const trace = run.some(p => p[side] !== cross) ? run.map((p): Point => [p[axis], p[side]]) : undefined;
    edges.push({ name, kind: "edge", airOnly: true, ramp, axis, inside, cross, profile, trace });
  }

  function side(name: string, ramp: Ramp, inside: Side, profile = ramp.profile, base = 0) {
    add(name, ramp, inside, profile.map(([u]) => rampRows(ramp, u).at(inside === 1 ? 0 : -1)!), base);
  }

  function end(name: string, ramp: Ramp, inside: Side, start?: number, stop?: number) {
    const [u] = inside === 1 ? ramp.profile[0] : ramp.profile.at(-1)!;
    const row = rampRows(ramp, u);
    const a = row[0], b = row.at(-1)!;
    add(name, ramp, inside, ramp.axis === "x"
      ? [[a[0], start ?? a[1]], [b[0], stop ?? b[1]]]
      : [[start ?? a[0], a[1]], [stop ?? b[0], b[1]]]);
  }

  function tunnel(roof: Ramp, deck: number) {
    const approach = roof.approach!;
    function rim(name: string, ramp: Ramp, profile: Profile) {
      const center = rampRows(ramp, profile[Math.floor(profile.length / 2)][0]);
      const cx = (center[0][0] + center[1][0]) / 2, cz = (center[0][1] + center[1][1]) / 2;
      for (const inside of [1, -1] as const) {
        const points = profile.map(([u]): PlanPoint => {
          const [x, z] = rampRows(ramp, u)[inside === 1 ? 0 : 1];
          return [x + (cx - x) * 1e-9, z + (cz - z) * 1e-9];
        });
        add(name, ramp, inside, points, deck);
      }
    }
    rim("Tunnel Bank", approach, approach.profile);
    rim("Tunnel Rim", roof, roof.profile.slice(approach.profile.length - 1));
  }

  return { edges, add, side, end, tunnel };
}
