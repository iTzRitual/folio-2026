import { BufferGeometry, Float32BufferAttribute, MathUtils, Vector3 } from "three";
import { KLODZKO } from "@/config/skateKlodzko";
import { ALAMOSA_DECK, SKATE_PIPE } from "@/config/skatePipe";
import type { TerrainField } from "@/lib/skate/course";
import { H } from "@/lib/skate/klodzkoPlan";
import { orientBowl, parkFrame, pipeFrame, ribs, shellThickness, skylight } from "@/lib/skate/pipePlan";

type Model = {
  add(point: Vector3, color: string, light?: number, project?: Vector3): number;
  triangle(a: number, b: number, c: number): void;
  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, color: string, shade?: number): void;
};

const { concrete: paint, shadow } = KLODZKO;
const { z: axis, radius, centerY, left: startX, right: endX } = skylight;
const { opening, segments, thickness, bevel, shade } = SKATE_PIPE.shell;
const side = Math.acos((H(ALAMOSA_DECK) - centerY) / radius);

function point(angle: number, axial: number, depth = 0) {
  const r = radius + depth * shellThickness(angle);
  const y = Math.max(H(ALAMOSA_DECK), centerY + r * Math.cos(angle));
  const z = axis - r * Math.sin(angle);
  return new Vector3(parkFrame.x(axial, z), y, parkFrame.z(axial, z));
}

export function buildSkylight(model: Model, ids: number[], edges: TerrainField["pipeEdges"]) {
  function face(a: number, b: number, axial: number, end: number, inner: boolean) {
    const count = Math.round(segments * (b - a) / side);
    const depth = inner ? 0 : 1;
    const color = inner ? paint.bank : paint.deck;
    const near = inner && a === -side;
    const far = inner && b === side;
    const startProjection = near || far ? point(near ? a : b, axial) : undefined;
    const endProjection = near || far ? point(near ? a : b, end) : undefined;
    let left = 0, right = 0;
    for (let i = 0; i <= count; i++) {
      const angle = MathUtils.lerp(a, b, i / count);
      const joint = near && !i ? edges.near : far && i === count ? edges.far : null;
      const u = joint ? ids[joint[0]] : model.add(point(angle, inner ? axial : end, depth), color, 1, startProjection);
      const v = joint ? ids[joint[1]] : model.add(point(angle, inner ? end : axial, depth), color, 1, endProjection);
      if (i) {
        model.triangle(left, u, v);
        model.triangle(left, v, right);
      }
      left = u;
      right = v;
    }
  }

  function edge(a: number, b: number, axial: number, near: boolean) {
    const count = Math.round(segments * (b - a) / side);
    const lip = bevel / thickness;
    const trim = axial === startX || axial === endX;
    for (let i = 0; i < count; i++) {
      const u = MathUtils.lerp(a, b, (near ? i : i + 1) / count);
      const v = MathUtils.lerp(a, b, (near ? i + 1 : i) / count);
      function strip(start: number, end: number, color: string) {
        model.quad(point(u, axial, start), point(v, axial, start), point(v, axial, end), point(u, axial, end), color);
      }
      if (trim) {
        strip(0, lip, paint.lip);
        strip(lip, 1 - lip, paint.tread);
        strip(1 - lip, 1, paint.lip);
      } else strip(0, 1, paint.wall);
    }
  }

  function cap(angle: number, axial: number, end: number) {
    model.quad(point(angle, axial), point(angle, axial, 1), point(angle, end, 1), point(angle, end), paint.wall);
  }

  for (const [a, b] of [[-side, -opening], [opening, side]]) {
    face(a, b, startX, endX, true);
    face(a, b, startX, endX, false);
    edge(a, b, startX, false);
    edge(a, b, endX, true);
  }
  for (const [i, { start, end }] of ribs.entries()) {
    face(-opening, opening, start, end, true);
    face(-opening, opening, start, end, false);
    edge(-opening, opening, start, false);
    edge(-opening, opening, end, true);
    if (!i) continue;
    const last = ribs[i - 1].end;
    cap(-opening, last, start);
    cap(opening, start, last);
  }
}

export function skylightPanes() {
  const vertices: number[] = [], normals: number[] = [], uv: number[] = [], faces: number[] = [];
  const count = Math.round(segments * opening * 2 / side);
  for (let i = 1; i < ribs.length; i++) {
    const a = ribs[i - 1].end, b = ribs[i].start;
    for (const outer of [0, 1]) {
      const sign = outer ? 1 : -1;
      for (let j = 0; j <= count; j++) {
        const angle = MathUtils.lerp(-opening, opening, j / count);
        const k = vertices.length / 3;
        for (const x of outer ? [b, a] : [a, b]) {
          point(angle, x, outer).toArray(vertices, vertices.length);
          const across = -sign * Math.sin(angle);
          normals.push(parkFrame.dx(0, across), sign * Math.cos(angle), parkFrame.dz(0, across));
          uv.push(x === a ? 0 : 1, j / count);
        }
        if (j) faces.push(k - 2, k, k + 1, k - 2, k + 1, k - 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(faces);
  return geometry;
}

export function paintSkylight(pen: CanvasRenderingContext2D) {
  const casts = H(SKATE_PIPE.shell.thickness);
  const reach = pipeFrame.dz(shadow.x, shadow.z) * .37;
  const drift = pipeFrame.dx(shadow.x, shadow.z);
  const diagonal = 1 + reach * reach;
  const light = (z: number) => {
    const y = -Math.sqrt(Math.max(0, radius * radius - z * z));
    const a = z * reach - y;
    const h = (a + Math.sqrt(a * a + diagonal * ((radius + casts) ** 2 - radius * radius))) / diagonal;
    return { dx: drift * h, solid: Math.abs(z - h * reach) >= (radius + casts) * Math.sin(opening) };
  };
  pen.save();
  orientBowl(pen);
  const falloff = pen.createLinearGradient(0, axis - radius, 0, axis + radius);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const strength = MathUtils.smoothstep(1 - Math.abs(2 * t - 1), .04, .54);
    falloff.addColorStop(t, `rgba(15,20,39,${shade * strength})`);
  }
  pen.fillStyle = falloff;
  pen.beginPath();
  const steps = segments * 4;
  for (let i = 0; i < steps; i++) {
    const a = -radius * Math.cos(Math.PI * i / steps);
    const b = -radius * Math.cos(Math.PI * (i + 1) / steps);
    const p = light(a), q = light(b);
    const intervals = p.solid ? [{ start: startX, end: endX }] : ribs;
    for (const { start, end } of intervals) {
      pen.moveTo(start + p.dx, axis + a);
      pen.lineTo(end + p.dx, axis + a);
      pen.lineTo(end + q.dx, axis + b);
      pen.lineTo(start + q.dx, axis + b);
      pen.closePath();
    }
  }
  pen.fill();
  const step = H(SKATE_PIPE.shell.flare);
  for (const sign of [-1, 1]) {
    const w = axis + sign * (radius + step);
    const to = w + sign * step;
    const grad = pen.createLinearGradient(0, w, 0, to);
    grad.addColorStop(0, "rgba(10,18,36,.21)");
    grad.addColorStop(.65, "rgba(10,18,36,.05)");
    grad.addColorStop(1, "transparent");
    pen.fillStyle = grad;
    pen.fillRect(startX, w, endX - startX, to - w);
  }
  pen.restore();
}
