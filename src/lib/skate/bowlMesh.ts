import { ShapeUtils, Vector2, Vector3 } from "three";
import { SKATE_BOWL as bowl } from "@/config/skateBowl";
import { apronHeight, bedHeight, outlines, sweep } from "./alamosa";
import { bowlSeam, H, X, Z } from "./klodzkoPlan";
import { bowlPoint, pipeFrame, skylight } from "./pipePlan";
import type { PlanPoint } from "./course";

const { sections, extension, grid } = bowl;
const corner: PlanPoint[] = [
  [X(bowl.left), Z(0)], [X(bowl.left), Z(bowl.front)], ...bowlSeam.slice().reverse(),
].map(([x, z]) => [(pipeFrame.x(x, z) - skylight.x) / H(1), (pipeFrame.z(x, z) - skylight.z) / H(1)]);

export function bowlMesh() {
  const local: Vector3[] = [];
  const triangles: number[] = [];
  const keys = new Map<string, number>();
  function vertex(u: number, y: number, w: number, top = false) {
    const key = [Math.round(u * 1e7), Math.round(y * 1e7), Math.round(w * 1e7), top].join("/");
    const id = keys.get(key);
    if (id !== undefined) return id;
    const k = local.push(new Vector3(u, y, w)) - 1;
    keys.set(key, k);
    return k;
  }
  function triangle(a: number, b: number, c: number) {
    if (a === b || b === c || a === c) return;
    const p = local[a], q = local[b], r = local[c];
    const area = (q.z - p.z) * (r.x - p.x) - (q.x - p.x) * (r.z - p.z);
    if (Math.abs(area) < 1e-10) return;
    if (area > 0) triangles.push(a, b, c);
    else triangles.push(a, c, b);
  }
  function strip(a: number[], b: number[]) {
    for (let j = 1; j < a.length; j++) {
      triangle(a[j - 1], b[j - 1], b[j]);
      triangle(a[j - 1], b[j], a[j]);
    }
  }
  function fill(loop: number[], hole: number[], top: boolean) {
    const point = (k: number) => new Vector2(local[k].x, local[k].z);
    const pieces = ShapeUtils.triangulateShape(loop.map(point), hole.length ? [hole.map(point)] : []);
    const ids = loop.concat(hole);
    const height = top ? apronHeight : bedHeight;
    function length(a: number, b: number) {
      const p = local[a], q = local[b];
      if (top && (Math.min(p.x, q.x) > extension.x + extension.width || Math.max(p.x, q.x) < extension.x - extension.width ||
        Math.min(p.z, q.z) > extension.w + extension.run || Math.max(p.z, q.z) < extension.w - extension.run)) return 0;
      return (p.x - q.x) ** 2 + (p.z - q.z) ** 2;
    }
    function split(a: number, b: number, c: number) {
      const ab = length(a, b), bc = length(b, c), ca = length(c, a);
      if (Math.max(ab, bc, ca) <= grid * grid) return triangle(a, b, c);
      if (bc > ab && bc >= ca) return split(b, c, a);
      if (ca > ab && ca > bc) return split(c, a, b);
      const u = (local[a].x + local[b].x) / 2, w = (local[a].z + local[b].z) / 2;
      const k = vertex(u, height(u, w), w, top);
      split(a, k, c);
      split(k, b, c);
    }
    for (const [a, b, c] of pieces) split(ids[a], ids[b], ids[c]);
  }
  const hole: number[] = [];
  const mouths = outlines.map(path => {
    const runs = path.map(section => {
      const profile = sweep(section);
      const row = Array.from({ length: sections + 2 }, (_, i) => {
        const t = i / sections;
        return vertex(...profile(t < 1 ? 1 - (1 - t) ** 1.25 : t));
      });
      const [u, w] = section;
      hole.push(vertex(u, apronHeight(u, w), w, true));
      return row;
    });
    for (let i = 1; i < runs.length; i++) strip(runs[i - 1], runs[i]);
    const toes = runs.map(r => r[0]);
    while (toes[0] === toes.at(-1)) {
      toes.pop();
      if (toes[1] !== toes.at(-1)) break;
      toes.shift();
    }
    fill(toes, [], false);
    return [runs[0], runs.at(-1)!];
  });
  strip(mouths[0][1], mouths[1][0]);
  strip(mouths[1][1], mouths[0][0]);
  fill(corner.map(([u, w]) => vertex(u, apronHeight(u, w), w, true)), hole, true);

  const positions = local.map(v => {
    const [x, z] = bowlPoint(v.x, v.z);
    return v.set(x, H(v.y), z);
  });
  const pipeEdges = {
    near: [mouths[0][0].at(-1)!, mouths[1][1].at(-1)!],
    far: [mouths[0][1].at(-1)!, mouths[1][0].at(-1)!],
  } as const;
  return { positions, triangles, pipeEdges };
}
