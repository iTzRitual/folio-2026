import { BufferGeometry, Float32BufferAttribute } from "three";
import { contains, type Park, type Ramp } from "@/lib/skate/park";

export function turnMarks(park: Park) {
  const vertices: number[] = [];
  function point(x: number, z: number) {
    vertices.push(x, park.groundHeight(x, z, .01) + .0012, z);
  }
  function arrow(x: number, z: number, angle: number, width = .019) {
    const dx = Math.cos(angle), dz = -Math.sin(angle);
    for (const sign of [-1, 1]) {
      point(x + dx * .012, z + dz * .012);
      point(x - dx * .012 - sign * dz * width, z - dz * .012 + sign * dx * width);
      point(x, z);
    }
  }
  const radius = .152;
  const centre = park.spawn.z - radius;
  for (let i = 0; i < 10; i++) {
    const dash = (t: number, width: number) => {
      const angle = (i + t) * .19;
      point(1.032 + (radius + width) * Math.sin(angle), centre + (radius + width) * Math.cos(angle));
    };
    dash(0, -.002); dash(0, .002); dash(.57, .002);
    dash(0, -.002); dash(.57, .002); dash(.57, -.002);
  }
  arrow(1.032 + radius * Math.sin(2), centre + radius * Math.cos(2), 2);
  arrow(.978, park.spawn.z, 0);
  arrow(.915, park.spawn.z - .028, .72);
  arrow(.864, park.spawn.z + .049, -.84);
  arrow(.917, -.396, Math.PI / 2);
  arrow(.826, -.616, Math.PI * .74);
  const passage = park.portrait ? -.493 : -.29;
  arrow(passage, -.159, Math.PI / 2);
  arrow(-.564, -.517, Math.PI / 2);
  arrow(passage, -.593, -Math.PI / 2);
  for (const x of [.538, .301, .055, -.15]) arrow(x, park.tunnel.line, Math.PI, .009);
  for (const x of [1.021, 1.171]) {
    for (const offset of [.014, .039]) {
      const z = park.bounds.back + offset;
      for (const sign of [-1, 1]) {
        const wing = (t: number, inset: number) => point(x + sign * .034 * t, z + .014 * t + inset);
        for (let i = 0; i < 4; i++) {
          const a = i / 4, b = (i + 1) / 4;
          wing(a, 0); wing(b, 0); wing(a, .007);
          wing(a, .007); wing(b, 0); wing(b, .007);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function boostMarks(park: Park, support?: Ramp) {
  const vertices: number[] = [];
  for (const boost of park.boosts) {
    const { left, right, back, front, vx } = boost;
    const run = (right - left) / 3;
    const z = (front + back) / 2;
    const surface = park.ramps.find(part => part.kind === "bridge" && contains(part, (left + right) / 2, z));
    if (surface !== support) continue;
    const half = Math.min((front - back) * .4, .041);
    for (let i = 0; i < 3; i++) {
      const centre = left + (i + .5) * run;
      for (const side of [-1, 1]) {
        const point = (t: number, offset: number) => {
          const x = centre + vx * (offset + .3 - t * .6) * run;
          const depth = z + half * t * side;
          vertices.push(x, park.groundHeight(x, depth) + .0013, depth);
        };
        const segments = support ? 6 : 1, slices = support ? 2 : 1;
        for (let j = 0; j < segments; j++) {
          const a = j / segments, b = (j + 1) / segments;
          for (let k = 0; k < slices; k++) {
            const from = k * .34 / slices - .17, to = from + .34 / slices;
            point(a, from); point(a, to); point(b, from);
            point(b, from); point(a, to); point(b, to);
          }
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}
