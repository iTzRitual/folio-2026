import assert from "node:assert/strict";
import { Group, Mesh, MeshStandardMaterial, Vector3 } from "three";
import { klodzkoGeometry } from "@/components/Skate/KlodzkoGeometry";
import { projectMarker, sprayPaint } from "@/components/Skate/markerDecal";
import { gallery, X, Z } from "@/lib/skate/klodzkoPlan";
import { createPark, rampHeight } from "@/lib/skate/park";

const paint = sprayPaint();
const { data, width } = paint.image;
assert(data instanceof Uint8Array);
const alpha = (x: number, y: number) => data[(y * width + x) * 4 + 3];
for (const x of [.25, .5, .75]) {
  const i = width * x;
  assert(alpha(i, i) > 160 && alpha(i, width - i) > 160);
  assert(alpha(i, 0) === 0 && alpha(0, i) === 0);
}
paint.dispose();

const park = createPark(false);
const model = klodzkoGeometry(park);
const room = new Group();
room.name = "WorkstationEnvironment";
room.position.set(.9, 2, -3);
room.rotation.y = .34;
room.scale.setScalar(.68);
const parkMesh = new Group();
parkMesh.name = "DeskSkatepark";
const material = new MeshStandardMaterial();
const brush = new Mesh(undefined, material);
const parts = [model.base, ...model.stages, model.gallery, model.rooftop];
const surfaces = parts.map(geometry => new Mesh(geometry, material));
parkMesh.add(...surfaces);
room.add(parkMesh, brush);
const point = new Vector3();

for (const [x, z] of [[X(7), Z(13.8)], [X(21), Z(-11.5)], [X(14.35), Z(-8.91)]]) {
  const y = park.groundHeight(x, z);
  const marker = { x, z, y, heading: -.7 };
  const { geometry, surface } = projectMarker(brush, park, marker);
  assert(surface);
  const ramp = park.ramps.find(r => r.left <= x && r.right >= x && r.back <= z && r.front >= z &&
    Math.abs(rampHeight(r, x, z) - y) < 1e-5);
  if (y > gallery.top) assert(ramp);
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  assert(position.count >= 3);
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(brush.matrix);
    assert(point.z < park.bounds.front + 1e-6);
    assert(uv.getX(i) >= -1e-6 && uv.getX(i) <= 1 + 1e-6);
    assert(uv.getY(i) >= -1e-6 && uv.getY(i) <= 1 + 1e-6);
    if (ramp) assert(Math.abs(point.y - rampHeight(ramp, point.x, point.z)) < .0005);
  }
  geometry.dispose();
}
for (const part of parts) part.dispose();
material.dispose();
brush.geometry.dispose();
console.log("PASS: marker paint follows the riding surface and stops at the park edge.");
