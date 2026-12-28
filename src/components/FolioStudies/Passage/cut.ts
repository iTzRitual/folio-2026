import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";

interface Corner {
  point: Vector3;
  normal: Vector3;
  distance: number;
  cell: number;
  wall: number;
  offset: number;
}

type Site = {
  index: number;
  point: Vector3;
  seed: number;
  faces: Corner[][];
};

function distribute(vertices: Corner[], count: number, seed: number) {
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const cells: Site[] = [];
  let index = Math.floor(random() * vertices.length);
  for (let i = 0; i < count; i++) {
    const point = vertices[index].point;
    cells.push({ index: i, point, seed: random(), faces: [] });
    let farthest = 0;
    for (let j = 0; j < vertices.length; j++) {
      const current = vertices[j];
      const distance = current.point.distanceToSquared(point);
      if (distance < current.distance) {
        current.distance = distance;
        current.cell = i;
      }
    }
    const candidates = 3 + Math.floor(random() * 8);
    for (let j = 0; j < candidates; j++) {
      const pick = Math.floor(random() * vertices.length);
      const distance = vertices[pick].distance;
      if (distance > farthest) {
        farthest = distance;
        index = pick;
      }
    }
  }
  for (const v of vertices) {
    const home = cells[v.cell];
    let edge = Infinity;
    for (const site of cells) {
      if (site === home) continue;
      const gap = v.point.distanceToSquared(site.point) - v.distance;
      const span = home.point.distanceTo(site.point);
      if (span > 0) edge = Math.min(edge, gap / (2 * span));
    }
    v.distance = edge;
  }
  return cells;
}

function clip(polygon: Corner[], site: Site, other: Site) {
  const { point: a } = site;
  const { point: b } = other;
  const result: Corner[] = [];
  let from = polygon[polygon.length - 1];
  let d = from.point.distanceToSquared(a) - from.point.distanceToSquared(b);
  for (const to of polygon) {
    const next = to.point.distanceToSquared(a) - to.point.distanceToSquared(b);
    if ((next <= 0) !== (d <= 0)) {
      const w = d / (d - next);
      result.push({
        point: from.point.clone().lerp(to.point, w),
        normal: from.normal.clone().lerp(to.normal, w),
        distance: 0,
        cell: site.index,
        wall: next <= 0 ? other.index : to.wall,
        offset: -1,
      });
    }
    if (next <= 0) result.push(to);
    from = to;
    d = next;
  }
  return result;
}

function partition(shape: BufferGeometry, count: number, seed: number) {
  const { position, normal } = shape.attributes;
  const vertices = Array.from({ length: position.count }, (_, i) => ({
    point: new Vector3().fromBufferAttribute(position, i),
    normal: new Vector3().fromBufferAttribute(normal, i),
    cell: 0, distance: Infinity, wall: -1, offset: -1,
  }));
  const cells = distribute(vertices, count, seed);
  const indices = shape.index!.array;
  const center = new Vector3();
  for (let i = 0; i < indices.length; i += 3) {
    const a = vertices[indices[i]];
    const b = vertices[indices[i + 1]];
    const c = vertices[indices[i + 2]];
    if (a.cell === b.cell && a.cell === c.cell) {
      cells[a.cell].faces.push([a, b, c]);
      continue;
    }
    center.copy(a.point).add(b.point).add(c.point).multiplyScalar(1 / 3);
    const radius = Math.max(center.distanceTo(a.point), center.distanceTo(b.point), center.distanceTo(c.point));
    const limit = center.distanceTo(cells[a.cell].point) + radius * 2;
    const nearby = cells.filter(s => s.point.distanceToSquared(center) <= limit * limit);
    for (const site of nearby) {
      let polygon: Corner[] = [a, b, c];
      for (const other of nearby) {
        if (site === other) continue;
        polygon = clip(polygon, site, other);
        if (polygon.length < 3) break;
      }
      if (polygon.length >= 3) site.faces.push(polygon);
    }
  }
  return cells;
}

export function cutGlass(shape: BufferGeometry, height: number, options: { count: number; seed: number; thickness: number }) {
  const cells = partition(shape, options.count, options.seed);
  const positions: number[] = [];
  const normals: number[] = [];
  const centers: number[] = [];
  const facets: number[] = [];
  const indices: number[] = [];
  const center = new Vector3();
  const edge = new Vector3();
  const side = new Vector3();
  const inner = new Vector3();
  const cut = new Vector3();
  const thickness = options.thickness * height;

  for (const cell of cells) {
    center.setScalar(0);
    let area = 0;
    for (const face of cell.faces) {
      const a = face[0].point;
      for (let i = 2; i < face.length; i++) {
        const b = face[i - 1].point;
        const c = face[i].point;
        const mass = edge.subVectors(b, a).cross(side.subVectors(c, a)).length();
        center.addScaledVector(a, mass).addScaledVector(b, mass).addScaledVector(c, mass);
        area += mass;
      }
    }
    if (area === 0) continue;
    center.multiplyScalar(1 / (area * 3));
    const depth = thickness * (.7 + cell.seed * .49);
    const size = Math.sqrt(area * .5) / height;
    const inside = (v: Corner) => inner.copy(v.point).multiplyScalar(1 - depth / height).addScaledVector(v.normal, -depth * .46);
    const put = (p: Vector3, n: Vector3, kind: number, distance: number) => {
      positions.push(p.x, p.y, p.z);
      normals.push(n.x, n.y, n.z);
      centers.push(center.x, center.y, center.z, size);
      facets.push(kind, distance, cell.seed);
    };
    for (const face of cell.faces) {
      let prev = face[face.length - 1];
      for (const corner of face) {
        if (corner.offset < 0) {
          corner.offset = positions.length / 3;
          put(corner.point, corner.normal, 0, corner.distance / height);
          put(inside(corner), side.copy(corner.normal).negate(), 2, corner.distance / height);
        }
        if (corner.wall !== -1) {
          const index = positions.length / 3;
          cut.subVectors(cells[corner.wall].point, cell.point).normalize();
          put(prev.point, side.copy(cut).addScaledVector(prev.normal,.23).normalize(), 1, 0);
          put(inside(prev), side.copy(cut).addScaledVector(prev.normal,-.23).normalize(), 1, depth / height);
          put(corner.point, side.copy(cut).addScaledVector(corner.normal,.23).normalize(), 1, 0);
          put(inside(corner), side.copy(cut).addScaledVector(corner.normal,-.23).normalize(), 1, depth / height);
          indices.push(index, index + 1, index + 2, index + 2, index + 1, index + 3);
        }
        prev = corner;
      }
      const a = face[0].offset;
      for (let i = 2; i < face.length; i++) {
        const b = face[i - 1].offset;
        const c = face[i].offset;
        indices.push(a, b, c, c + 1, b + 1, a + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("pivot", new Float32BufferAttribute(centers, 4));
  geometry.setAttribute("facet", new Float32BufferAttribute(facets, 3));
  return geometry;
}
