import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, ShapeUtils, Vector2, Vector3 } from "three";
import { SKATE_BOWL } from "@/config/skateBowl";
import { KLODZKO as site } from "@/config/skateKlodzko";
import { SKATE_PARK } from "@/config/skatePark";
import { FRONT_BOWL } from "@/config/skatePipe";
import { apronHeight, deckHeight, outlines } from "@/lib/skate/alamosa";
import { rampHeight, type Course, type ParkBox, type PlanPoint, type Ramp } from "@/lib/skate/course";
import { boundary, bowlBase, frontPerimeter, H, perimeter, westRim, Z } from "@/lib/skate/klodzkoPlan";
import { bowlPoint } from "@/lib/skate/pipePlan";
import { groundAt, surfaceRows } from "@/lib/skate/terrain";
import { railSections } from "@/lib/skate/railSections";
import { buildSkylight } from "./PipeGeometry";

const { concrete: paint, cap } = site;
const { desk } = SKATE_PARK;
const up = new Vector3(0, 1, 0);
const vertex = ([x, z]: PlanPoint, y: number) => new Vector3(x, y, z);

class Model {
  private positions: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];
  private projection = new Map<number, Vector3>();
  private tint = new Color();

  add(v: Vector3, color: string, light = 1, project?: Vector3) {
    this.tint.set(color).multiplyScalar(light);
    this.colors.push(this.tint.r, this.tint.g, this.tint.b);
    const index = this.positions.push(v.x, v.y, v.z) / 3 - 1;
    if (project) this.projection.set(index, project);
    return index;
  }

  triangle(a: number, b: number, c: number, top = false) {
    const p = this.positions;
    if (top) {
      const ny = (p[3 * b + 2] - p[3 * a + 2]) * (p[3 * c] - p[3 * a]) -
        (p[3 * c + 2] - p[3 * a + 2]) * (p[3 * b] - p[3 * a]);
      if (Math.abs(ny) < 1e-14) return;
      if (ny < 0) return void this.indices.push(a, c, b);
    }
    this.indices.push(a, b, c);
  }

  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, paint: string, shade = 1, top = false) {
    const i = this.add(a, paint);
    this.add(b, paint);
    this.add(c, paint, shade);
    this.add(d, paint, shade);
    this.triangle(i, i + 1, i + 2, top);
    this.triangle(i, i + 2, i + 3, top);
  }

  walls(ring: Vector3[], base: Vector3[], color: string, joined?: (a: Vector3, b: Vector3, i: number) => boolean) {
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      if (joined?.(ring[i], ring[j], i)) continue;
      this.quad(ring[j], ring[i], base[i], base[j], color, .64);
    }
  }

  box(ring: Vector3[], height: number, top: string, side: string) {
    const bottom = ring.map(v => v.clone().addScaledVector(up, -height));
    this.quad(ring[0], ring[1], ring[2], ring[3], top, 1, true);
    this.walls(ring, bottom, side);
    this.quad(bottom[0], bottom[3], bottom[2], bottom[1], side);
  }

  pipe(rim: Vector3[], radius: number, color: string) {
    const count = 12;
    const axis = new Vector3(), across = new Vector3();
    const first = this.positions.length / 3;
    for (let i = 0; i < rim.length; i++) {
      axis.subVectors(rim[Math.min(i + 1, rim.length - 1)], rim[Math.max(0, i - 1)]).normalize();
      across.crossVectors(up, axis).normalize();
      for (let j = 0; j < count; j++) {
        const angle = j * Math.PI * 2 / count;
        const p = rim[i].clone().addScaledVector(across, radius * Math.cos(angle)).addScaledVector(up, radius * Math.sin(angle));
        const k = this.add(p, color);
        if (!i) continue;
        const next = j + 1 === count ? k - j : k + 1;
        this.triangle(k - count, next - count, next);
        this.triangle(k - count, next, k);
      }
    }
    const last = first + (rim.length - 1) * count;
    for (let j = 1; j < count - 1; j++) {
      this.triangle(first, first + j + 1, first + j);
      this.triangle(last, last + j, last + j + 1);
    }
  }

  geometry(area?: ParkBox) {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    const normals = geometry.getAttribute("normal"), colors = geometry.getAttribute("color");
    const uv = new Float32Array(normals.count * 2);
    const bounds = area ?? { ...site.bounds, front: Z(SKATE_BOWL.front) };
    const back = area?.back ?? site.alcove.back;
    for (let i = 0; i < normals.count; i++) {
      const projection = this.projection.get(i);
      if (projection || normals.getY(i) > 0) {
        uv[2 * i] = ((projection?.x ?? this.positions[3 * i]) - bounds.left) / (bounds.right - bounds.left);
        uv[2 * i + 1] = (bounds.front - (projection?.z ?? this.positions[3 * i + 2])) / (bounds.front - back);
      }
      const light = 1.06 + normals.getX(i) * -.4 - normals.getZ(i) * .28;
      colors.setXYZ(i, colors.getX(i) * light, colors.getY(i) * light, colors.getZ(i) * light);
    }
    geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

function slab(model: Model, separated: boolean) {
  const { origin } = site;
  const left = desk.left + desk.sideBevel;
  model.box([
    new Vector3(left, 0, site.seam), new Vector3(left, 0, origin.z),
    new Vector3(desk.right, 0, origin.z), new Vector3(desk.right, 0, site.seam),
  ], desk.thickness, paint.base, paint.base);
  const outline = separated ? [...westRim, ...boundary.slice(-2)] : boundary;
  const polygon = outline.map(([x, z]) => new Vector2(x, z));
  const top = outline.map(p => vertex(p, 0));
  const bottom = top.map(p => p.clone().setY(-desk.thickness));
  const indices = top.map(v => model.add(v, paint.flat));
  const under = bottom.map(v => model.add(v, paint.base));
  for (const [a, b, c] of ShapeUtils.triangulateShape(polygon, [])) {
    model.triangle(indices[a], indices[b], indices[c], true);
    model.triangle(under[a], under[b], under[c]);
  }
  const seam = top.map(p => p.clone().setY(-H(.093)));
  const join = top[0].x;
  const internal = (a: Vector3, b: Vector3, i: number) => !separated &&
    (FRONT_BOWL ? i < westRim.length : a.x === join && b.x === join);
  model.walls(top, seam, paint.wall, internal);
  model.walls(seam, bottom, paint.base, internal);
  if (separated) return;
  const height = H(SKATE_BOWL.deck - SKATE_BOWL.east - SKATE_BOWL.apron.footing);
  const skirt = bowlBase.map(p => vertex(p, 0));
  const base = bowlBase.map(p => vertex(p, height));
  model.walls(skirt, base, paint.base, FRONT_BOWL
    ? (_, __, i) => i >= frontPerimeter.length && i < skirt.length - 1 : internal);
  const joined = FRONT_BOWL ? westRim.length : 1;
  for (let i = 0; i < joined; i++) {
    const a = bottom[i], b = bottom[i + 1];
    model.quad(a, b, b.clone().setY(height), a.clone().setY(height), paint.base);
  }
  const floor = base.map(v => model.add(v, paint.base));
  for (const [a, b, c] of ShapeUtils.triangulateShape(base.map(p => new Vector2(p.x, p.z)), [])) {
    model.triangle(floor[a], floor[b], floor[c]);
  }
}

function trimmed(model: Model, ramp: Ramp, ring: Vector3[]) {
  const hub = ramp.rim === "hubba";
  function inset(distance: number, dy: number) {
    return ring.map((v, i) => {
      const a = ring[(i + 1) % 4].clone().sub(v), b = ring[(i + 3) % 4].clone().sub(v);
      return v.clone().addScaledVector(a, H(distance) / Math.hypot(a.x, a.z))
        .addScaledVector(b, H(distance) / Math.hypot(b.x, b.z)).addScaledVector(up, H(dy));
    });
  }
  const inside = inset(cap.rim, 0);
  model.quad(inside[0], inside[1], inside[2], inside[3], paint.lip, 1, true);
  model.walls(inside, ring, paint.steel);
  const bevel = inset(0, -cap.bevel);
  model.walls(ring, bevel, paint.edge);
  const seam = inset(0, -cap.thickness);
  model.walls(bevel, seam, paint.steel);
  const body = inset(hub ? .005 : cap.overhang, -cap.thickness);
  model.walls(seam, body, paint.steel);
  if (ramp.rim === "ledge") {
    model.quad(body[0], body[3], body[2], body[1], paint.wall);
    return;
  }
  const bottom = body.map(v => v.clone().setY(0));
  model.walls(body, bottom, paint.wall);
  if (hub) for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    if (ring[i].distanceTo(ring[j]) > H(.4)) continue;
    model.quad(seam[j], seam[i], bottom[i].clone().setX(seam[i].x), bottom[j].clone().setX(seam[j].x), paint.steel);
  }
}

function joinedSide(ramp: Ramp, a: Vector3, b: Vector3) {
  const { axis, left, right, back, front } = ramp;
  const alongX = axis === "x";
  const cross = alongX ? "z" : "x";
  if (a[cross] !== b[cross] || (a[cross] !== (alongX ? back : left) && a[cross] !== (alongX ? front : right))) return false;
  return Math.min(a[axis], b[axis]) >= (alongX ? left : back) && Math.max(a[axis], b[axis]) <= (alongX ? right : front) &&
    Math.abs(a.y - rampHeight(ramp, a.x, a.z)) < 1e-8 && Math.abs(b.y - rampHeight(ramp, b.x, b.z)) < 1e-8;
}

function surface(model: Model, ramp: Ramp, floor = 0, joins: Ramp[] = []) {
  const rows = surfaceRows(ramp).map(row => row.map(({ x, y, z }) => new Vector3(x, y, z)));
  const ring = perimeter(rows);
  if (ramp.rim && ramp.rim !== "step") return trimmed(model, ramp, ring);
  const color = paint[ramp.finish!];
  const { shade, falloff } = SKATE_BOWL.finish;
  if (ramp.field) {
    const { positions, triangles, pipeEdges } = ramp.field;
    const spring = new Set([...pipeEdges.near, ...pipeEdges.far]);
    const deck = H(SKATE_BOWL.deck);
    const ids = positions.map(({ x, y, z }, i) => {
      const joint = spring.has(i);
      const top = y >= deck && !joint;
      const ao = MathUtils.lerp(shade, 1, MathUtils.smoothstep(y, deck - H(SKATE_BOWL.east), deck));
      const point = new Vector3(x, y, z);
      return model.add(point, top ? paint.deck : paint.bank, ao, joint ? point : undefined);
    });
    for (let i = 0; i < triangles.length; i += 3) {
      model.triangle(ids[triangles[i]], ids[triangles[i + 1]], ids[triangles[i + 2]]);
    }
    buildSkylight(model, ids, pipeEdges);
    const edge = (FRONT_BOWL ? [westRim[0], ...frontPerimeter] : bowlBase).map(p => vertex(p, H(deckHeight(...p))));
    return model.walls(edge, edge.map(v => v.clone().setY(floor)), paint.wall,
      (a, b) => FRONT_BOWL ? b === edge[0]
        : (a.x === ramp.right && b.x === ramp.right) || (a.z === site.origin.z && b.z === site.origin.z));
  }
  const ids = rows.map(row => row.map(v => model.add(v, color,
    ramp.blendFloor ? MathUtils.lerp(shade, 1, MathUtils.smoothstep(v.y, 0, H(falloff))) : 1)));
  for (let j = 1; j < ids.length; j++) {
    for (let i = 1; i < ids[j].length; i++) {
      const a = ids[j - 1], b = ids[j];
      model.triangle(a[i - 1], b[i - 1], b[i], true);
      model.triangle(a[i - 1], b[i], a[i], true);
    }
  }
  if (FRONT_BOWL && ramp.bowl && ramp.transition) {
    return model.walls(ring, ring.map(v => v.clone().setY(floor)), paint.wall,
      (a, b) => !(a.z === site.bounds.front && b.z === site.bounds.front || a.x === site.bounds.right && b.x === site.bounds.right));
  }
  if (!floor || ring.some(v => v.y > floor))
    model.walls(ring, ring.map(v => v.clone().setY(floor)), ramp.rim === "step" ? paint.steel : paint.wall,
      (a, b) => joins.some(part => part !== ramp && joinedSide(part, a, b)));
}

function gallerySlab(model: Model, { left, right, back, front, top, bottom }: NonNullable<Course["gallery"]>) {
  const ring = (y: number) => [new Vector3(left, y, back), new Vector3(left, y, front),
    new Vector3(right, y, front), new Vector3(right, y, back)];
  const rim = ring(top - H(cap.rim));
  const bevel = ring(bottom + H(cap.thickness));
  const base = ring(bottom);
  model.walls(ring(top), rim, paint.lip);
  model.walls(rim, bevel, paint.wall);
  model.walls(bevel, base, paint.edge);
  model.quad(base[0], base[3], base[2], base[1], paint.base);
}

function hardware(model: Model, gallery: Model, course: Course, coping: Model) {
  const radius = H(site.coping);
  const offset = radius * .4;
  for (const path of outlines) {
    const rim = path.map(([u, w]) => vertex(bowlPoint(u, w), H(apronHeight(u, w)) - offset));
    coping.pipe(rim, radius, paint.pipe);
  }
  for (const edge of course.edges!) {
    if (edge.kind !== "coping" || edge.ramp.field) continue;
    const rim = edge.profile.map(([s, y], i) => {
      const cross = edge.trace?.[i][1] ?? edge.cross;
      return edge.axis === "x" ? new Vector3(s, y - offset, cross) : new Vector3(cross, y - offset, s);
    });
    const stage = edge.ramp.base[0] ? gallery : model;
    stage.pipe(rim, radius, edge.inside === 1 ? paint.pipe : paint.steel);
  }
  const ground = (x: number, z: number) => groundAt(course.ramps, x, z);
  for (const rail of course.rails) for (const tube of railSections(rail, ground)) {
    const { x1, x2, y1, y2, z, width, height } = tube;
    const a = z - width / 2, b = z + width / 2;
    const left = y1 + height / 2, right = y2 + height / 2;
    model.box([new Vector3(x1, left, a), new Vector3(x1, left, b),
      new Vector3(x2, right, b), new Vector3(x2, right, a)], height, paint.edge, paint.steel);
  }
}

export function klodzkoGeometry(course: Course, separateBowl = false) {
  const base = new Model();
  const gallery = new Model();
  const rooftop = new Model();
  const alamosa = separateBowl ? new Model() : null;
  slab(base, separateBowl);
  if (course.gallery) gallerySlab(gallery, course.gallery);
  const stages = SKATE_PARK.landings.map(() => new Model());
  const joins = course.ramps.filter(ramp => ramp.transition?.crossSlope);
  for (const ramp of course.ramps) {
    if (alamosa && ramp.bowl) {
      surface(alamosa, ramp);
      continue;
    }
    if (course.gallery && ramp.base[0] === course.gallery.top) surface(rooftop, ramp, course.gallery.top);
    else if (ramp.base[0] && course.gallery) surface(gallery, ramp, course.gallery.top);
    else surface(stages[ramp.drop], ramp.approach ?? ramp, 0, joins);
  }
  hardware(stages.at(-1)!, gallery, course, alamosa ?? stages.at(-1)!);
  return {
    alamosa: alamosa?.geometry(),
    base: base.geometry(), stages: stages.map(stage => stage.geometry()),
    gallery: gallery.geometry(course.gallery), rooftop: rooftop.geometry(course.gallery),
  };
}
