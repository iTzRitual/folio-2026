import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SKATE_PARK } from "@/config/skatePark";
import { copingLine, rampEdges, trimWidth } from "@/lib/skate/edges";
import type { Park, Ramp } from "@/lib/skate/park";

const colors = SKATE_PARK.colors;
type Rail = Park["rails"][number];

export function extensionGeometry() {
  const { desk, bounds } = SKATE_PARK;
  const length = bounds.front - (desk.front - desk.endBevel);
  const join = desk.endBevel + .00025;
  const trim = .003;
  const panel = new Shape();
  panel.moveTo(0, 0);
  panel.lineTo(trim, 0);
  panel.lineTo(length - trim, 0);
  panel.lineTo(length, 0);
  panel.lineTo(length, -trim);
  panel.lineTo(length, -desk.thickness);
  panel.lineTo(join, -desk.thickness);
  panel.lineTo(join, -.0064);
  panel.lineTo(.0034, -.0032);
  panel.lineTo(.0021, -.00085);
  panel.closePath();
  const geometry = new ExtrudeGeometry(panel, { depth: bounds.right - bounds.left, bevelEnabled: false })
    .rotateY(-Math.PI / 2).translate(bounds.right, 0, 0);
  const points = geometry.getAttribute("position");
  const tint = new Float32Array(points.count * 3);
  const edge = new Color(colors.steel), base = new Color(colors.base);
  for (let i = 0; i < points.count; i += 3) {
    const face = [i, i + 1, i + 2];
    const seam = face.every(j => points.getY(j) === 0 && points.getZ(j) <= trim + 1e-6);
    const lip = face.every(j => points.getZ(j) >= length - trim - 1e-6 && points.getY(j) >= -trim - 1e-6);
    const paint = seam || lip ? edge : base;
    for (const j of face) paint.toArray(tint, j * 3);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(tint, 3));
  return geometry;
}

export function rampSurface(ramp: Ramp, park: Park) {
  const { axis, kind, profile } = ramp;
  const near = axis === "x" ? ramp.front : -ramp.left;
  const far = axis === "x" ? ramp.back : -ramp.right;
  const edge = trimWidth(ramp);
  const lines = rampEdges(park, ramp);
  const deck = kind === "bridge" || kind === "wall" ? colors.deck : colors.bank;
  const trim = new Color(colors.trim), edgeBase = new Color(deck);
  const positions: number[] = [], indices: number[] = [], tints: number[] = [];
  const surface: number[] = [];
  const color = new Color();
  const { bridge, foot } = SKATE_PARK;
  const last = profile.length - 1;
  const west = profile[last][1] === bridge.landing;
  const east = profile[0][1] === bridge.landing;
  function underside(u: number, y: number) {
    if (kind !== "bridge") return 0;
    const setback = west ? profile[last - 1][0] - u : east ? u - profile[1][0] : Infinity;
    const blend = Math.min(1, Math.max(0, setback / .026));
    const thickness = bridge.lip + (bridge.thickness - bridge.lip) * blend;
    return y - thickness < .0005 ? 0 : y - thickness;
  }
  function vertex(u: number, y: number, v: number) {
    if (axis === "x") positions.push(u, y, v);
    else positions.push(-v, y, u);
    tints.push(color.r, color.g, color.b);
  }
  function strip(from: number, to: number, top: boolean, bottom: boolean, paint: string, inside?: 1 | -1) {
    color.set(paint);
    const start = positions.length / 3;
    if (top && !bottom) surface.push(start);
    for (const [u, y] of profile) {
      if (inside) color.copy(lines.some(line => line.inside === inside && u >= line.start && u <= line.end) ? trim : edgeBase);
      const under = underside(u, y);
      const i = positions.length / 3;
      vertex(u, top ? y : under, from);
      vertex(u, bottom ? under : y, to);
      if (i === start || (!top && bottom && !under && !positions[(i - 2) * 3 + 1])) continue;
      indices.push(i - 2, i, i + 1, i - 2, i + 1, i - 1);
    }
  }
  strip(near, near - edge, true, false, deck, axis === "x" ? -1 : 1);
  strip(near - edge, far + edge, true, false, deck);
  strip(far + edge, far, true, false, deck, axis === "x" ? 1 : -1);
  strip(near, near, false, false, colors.base);
  strip(far, far, true, true, colors.base);
  if (kind === "bridge") strip(far, near, false, true, colors.base);
  for (const end of [0, profile.length - 1]) {
    const [u, y] = profile[end];
    if ((kind === "kicker" || kind === "bank") && y > foot + 1e-8) continue;
    const under = underside(u, y);
    const start = positions.length / 3;
    const side = end === 0 ? far : near;
    const other = side === near ? far : near;
    vertex(u, under, side);
    vertex(u, under, other);
    vertex(u, y, other);
    vertex(u, y, side);
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(tints, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute("normal");
  for (let i = 0; i < profile.length; i++) {
    const [a, h] = profile[Math.max(i - 1, 0)];
    const [b, k] = profile[Math.min(i + 1, profile.length - 1)];
    const plateau = i > 0 && i < profile.length - 1 && (h === profile[i][1] || k === profile[i][1]);
    const dy = plateau || profile[i][1] <= foot + 1e-8 ? 0 : k - h;
    const length = Math.hypot(b - a, dy);
    for (const start of surface) {
      for (let j = 0; j < 2; j++) {
        normals.setXYZ(start + i * 2 + j, axis === "x" ? -dy / length : 0, (b - a) / length, axis === "z" ? -dy / length : 0);
      }
    }
  }
  return geometry;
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
    foot(x: number, y: number, z: number, w: number, h: number, d: number, paint: string, ground?: Park["groundHeight"]) {
      const plate = new BoxGeometry(w, h, d);
      const normals = plate.getAttribute("normal");
      plate.setIndex(Array.from(plate.index!.array).filter(i => normals.getY(i) >= 0));
      const points = plate.getAttribute("position");
      if (ground) for (let i = 0; i < points.count; i++) {
        if (points.getY(i) < 0) points.setY(i, ground(x + points.getX(i), z + points.getZ(i)) - y);
      }
      add(plate, paint, x, y, z);
    },
    rod(x: number, y: number, z: number, radius: number, length: number, axis: "x" | "y" | "z", paint: string, open = false) {
      const part = new CylinderGeometry(radius, radius, length, 16, 1, open);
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
  const part = hardware();
  const { axis, start, end, cross, length, heightAt } = copingLine(ramp);
  const mid = (start + end) / 2;
  const radius = .0035, overhang = .0008;
  part.rod(axis === "x" ? mid : cross, heightAt(mid) - radius, axis === "z" ? mid : cross,
    radius, length + 2 * overhang, axis, colors.steel);
  return part.assemble();
}

export function railHardware({ name, x1, x2, y, z1: z }: Rail, base: number, ground?: Park["groundHeight"]) {
  const part = hardware();
  const length = x2 - x1;
  const mid = (x1 + x2) / 2;
  const radius = .0042;
  const barHeight = y - radius;
  const narrow = name === "Low Rail";
  const inset = name === "Back Rail" ? .016 : .034;
  part.rod(mid, barHeight, z, radius, length - .03, "x", colors.trim, true);
  for (const side of [-1, 1]) {
    const footX = mid + side * (length / 2 - inset);
    const floor = ground?.(footX, z) ?? base;
    const footHeight = barHeight - floor - .0026;
    const tip = mid + side * (length / 2 - .006);
    part.rod(tip, barHeight, z, radius, .012, "x", colors.steel);
    part.rod(tip - side * .0075, barHeight, z, radius, .003, "x", colors.base, true);
    part.rod(footX, barHeight - footHeight / 2, z, .0037, footHeight, "y", colors.steel, true);
    part.rod(footX, floor + .004, z, narrow ? .0045 : .0052, .006, "y", colors.deck);
    part.foot(footX, floor + .0013, z, narrow ? .042 : .016, .0026, narrow ? .009 : .042, colors.base, ground);
    for (const offset of [-.015, .015]) {
      part.rod(footX + (narrow ? offset : 0), floor + .0027, z + (narrow ? 0 : offset), .0017, .0012, "y", colors.steel);
    }
  }
  return part.assemble();
}
