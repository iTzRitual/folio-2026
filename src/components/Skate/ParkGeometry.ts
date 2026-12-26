import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SKATE_PARK } from "@/config/skatePark";
import type { Park, Ramp } from "@/lib/skate/park";

const colors = SKATE_PARK.colors;
type Rail = Park["rails"][number];

export function rampSurface({ profile, front, back, kind }: Ramp) {
  const first = profile[0], last = profile[profile.length - 1];
  const width = last[0] - first[0];
  const depth = front - back;
  const height = Math.max(...profile.map(point => point[1]));
  const run = [0];
  for (let i = 1; i < profile.length; i++) {
    const [x0, y0] = profile[i - 1], [x, y] = profile[i];
    run.push(run[i - 1] + Math.hypot(x - x0, y - y0));
  }
  const length = run[run.length - 1];
  const gutter = .004;
  const strip = depth + gutter;
  const atlasHeight = strip + height + gutter;
  const positions: number[] = [], indices: number[] = [], uvs: number[] = [];
  function vertex(x: number, y: number, z: number, u: number, v: number) {
    positions.push(x, y, z);
    uvs.push(u / length, 1 - v / atlasHeight);
    return positions.length / 3 - 1;
  }
  function quad(a: number, b: number, c: number, d: number) {
    indices.push(a, b, c, a, c, d);
  }

  for (let i = 1; i < profile.length; i++) {
    const [x0, y0] = profile[i - 1], [x, y] = profile[i];
    const smooth = kind === "quarter" && i > 1 && y0 < height;
    const start = smooth ? positions.length / 3 - 2 : vertex(x0, y0, front, run[i - 1], depth);
    if (!smooth) vertex(x0, y0, back, run[i - 1], 0);
    const end = vertex(x, y, front, run[i], depth);
    vertex(x, y, back, run[i], 0);
    quad(start, end, end + 1, start + 1);
  }

  for (const z of [front, back]) {
    const face = (x: number, y: number) => vertex(x, y, z, (x - first[0]) / width * length, strip + height - y);
    for (let i = 1; i < profile.length; i++) {
      const [x0, y0] = profile[i - 1], [x, y] = profile[i];
      if (x === x0) continue;
      const a = face(x0, 0), b = face(x, 0), c = face(x, y), d = face(x0, y0);
      if (z === front) quad(a, b, c, d);
      else quad(b, a, d, c);
    }
  }
  const cap = (x: number, y: number, z: number) => vertex(x, y, z, length / 2, atlasHeight - gutter / 2);
  for (const [x, y] of [first, last]) {
    if (!y) continue;
    const near = x === first[0] ? front : back;
    const far = near === front ? back : front;
    quad(cap(x, 0, far), cap(x, 0, near), cap(x, y, near), cap(x, y, far));
  }
  quad(cap(first[0], 0, back), cap(last[0], 0, back), cap(last[0], 0, front), cap(first[0], 0, front));
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, length, depth, width, height, strip, run, atlasHeight };
}

function hardware() {
  const parts: BufferGeometry[] = [];
  function add(geometry: BufferGeometry, paint: string, x: number, y: number, z: number) {
    const tint = new Color(paint);
    const colors = new Float32Array(geometry.getAttribute("position").count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    parts.push(geometry.translate(x, y, z));
  }
  return {
    box(x: number, y: number, z: number, w: number, h: number, d: number, paint: string) {
      add(new BoxGeometry(w, h, d), paint, x, y, z);
    },
    rod(x: number, y: number, z: number, radius: number, length: number, axis: "x" | "y" | "z", paint: string) {
      const part = new CylinderGeometry(radius, radius, length, 16);
      if (axis === "x") part.rotateZ(Math.PI / 2);
      if (axis === "z") part.rotateX(Math.PI / 2);
      add(part, paint, x, y, z);
    },
    assemble() {
      const geometry = mergeGeometries(parts);
      for (const part of parts) part.dispose();
      return geometry;
    },
  };
}

export function coping(ramp: Ramp) {
  const { bounds, quarter } = SKATE_PARK;
  const x = ramp.profile[0][0] < 0 ? bounds.left : bounds.right;
  const z = (ramp.front + ramp.back) / 2;
  const part = hardware();
  part.rod(x, quarter.rise - .001, z, .0036, ramp.front - ramp.back + .001, "z", colors.steel);
  for (const end of [ramp.front, ramp.back]) {
    part.rod(x, quarter.rise - .001, end, .0038, .002, "z", colors.ink);
  }
  return part.assemble();
}

export function railHardware({ x1, x2, y, z1: z }: Rail, base: number) {
  const part = hardware();
  const length = x2 - x1;
  const mid = (x1 + x2) / 2;
  const radius = .0042;
  const barHeight = y - radius;
  const footHeight = barHeight - base;
  part.rod(mid, barHeight, z, radius, length, "x", colors.lime);
  for (const side of [-1, 1]) {
    const footX = mid + side * (length / 2 - .034);
    const tip = mid + side * (length / 2 - .006);
    part.rod(tip, barHeight, z, radius + .0002, .012, "x", colors.steel);
    part.rod(tip - side * .009, barHeight, z, radius + .0002, .003, "x", colors.ink);
    part.rod(footX, base + footHeight / 2, z, .0037, footHeight, "y", colors.steel);
    part.rod(footX, base + .004, z, .0052, .006, "y", colors.blue);
    part.box(footX, base + .0013, z, .016, .0026, .042, colors.ink);
    for (const offset of [-.015, .015]) {
      part.rod(footX, base + .0027, z + offset, .0017, .0012, "y", colors.steel);
    }
  }
  return part.assemble();
}
