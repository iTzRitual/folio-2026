import {
  Box3, BufferGeometry, DataTexture, Float32BufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter,
  Matrix4, Mesh, MeshStandardMaterial, SRGBColorSpace, Triangle, Vector3, type Object3D,
} from "three";
import { DecalGeometry } from "three/addons/geometries/DecalGeometry.js";
import type { SkateGame } from "@/lib/skate/game";
import { BOARD_LENGTH, insideSolid, rampHeight, type Park } from "@/lib/skate/park";
import { surfacePose } from "@/lib/skate/support";
import { contact } from "@/lib/skate/surface";

type Marker = NonNullable<SkateGame["checkpoint"]>;

export function sprayPaint() {
  const size = 256;
  const opacity = new Float32Array(size * size);
  const rgba = new Uint8Array(size * size * 4);
  let seed = 1135;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function dab(x: number, y: number, radius: number, density: number) {
    const left = Math.max(0, Math.ceil(x - radius)), right = Math.min(size - 1, x + radius);
    const bottom = Math.min(size - 1, y + radius), strength = density / (radius * radius);
    for (let j = Math.max(0, Math.ceil(y - radius)); j <= bottom; j++) {
      const span = radius * radius - (j - y) ** 2;
      for (let i = left; i <= right; i++) {
        const weight = span - (i - x) ** 2;
        if (weight <= 0) continue;
        const a = j * size + i;
        opacity[a] += (1 - opacity[a]) * weight * strength;
      }
    }
  }
  for (const down of [true, false]) {
    for (let i = 0; i <= 146; i++) {
      const t = i / 146;
      const x = (down ? 41 + 169 * t : 31 + 185 * t) + 3 * Math.sin(t * 7) + random() * 2;
      const y = (down ? 220 - 180 * t - 8 * Math.sin(t * 3) : 33 + 182 * t + 5 * Math.sin(t * 4)) + random() * 2;
      const radius = (10 + 7 * Math.sin(Math.PI * t) + 2 * random()) * (1 - .66 * t ** 5);
      if (i % 3 === 0) dab(x, y, radius * 1.8, .05);
      dab(x, y, radius, .29);
      for (let j = 0; j < 19; j++) {
        const angle = random() * Math.PI * 2;
        const distance = radius * (.63 + 1.65 * random() ** 2);
        dab(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, .55 + 1.7 * random() ** 6, random());
      }
    }
  }
  for (let i = 0; i < rgba.length; i += 4) {
    const grain = random();
    rgba[i] = 229 + grain * 26;
    rgba[i + 1] = 11 + grain * 24;
    rgba[i + 2] = 17 + grain * 15;
    rgba[i + 3] = opacity[i / 4] * (224 + 31 * grain);
  }
  const map = new DataTexture(rgba, size, size);
  map.colorSpace = SRGBColorSpace;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

type Decal = { geometry: BufferGeometry; surface?: Mesh<BufferGeometry, MeshStandardMaterial> };

export function projectMarker(mesh: Mesh, park: Park, marker: Marker): Decal {
  let room: Object3D | null = mesh.parent;
  while (room?.parent && room.name !== "WorkstationEnvironment") room = room.parent;
  const spot = { ...marker, ground: marker.y };
  const ramp = contact(park, spot);
  const solid = !ramp && park.solids.find(s => !s.surface && s.top === marker.y && insideSolid(s, marker.x, marker.z));
  const prop = solid && room?.getObjectByName(solid.name);
  const pose = surfacePose(park, spot, marker.heading);
  mesh.position.copy(marker);
  mesh.rotation.set(pose.roll - Math.PI / 2, pose.yaw, pose.pitch, "YZX");
  mesh.updateWorldMatrix(true, false);
  const inverse = mesh.matrixWorld.clone().invert();
  const span = BOARD_LENGTH * 2.08;
  const curved = ramp ? ramp.profile.length > 2 : prop && prop.name !== "MusicCabinet";
  const depth = curved ? .019 : .0014;
  const size = new Vector3(span, span, 2 * depth);
  const stamp = new Box3().setFromCenterAndSize(new Vector3(), size);
  const transform = new Matrix4(), instance = new Matrix4(), bounds = new Box3();
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), normal = new Vector3(), point = new Vector3();
  const vertices: number[] = [];
  let surface: Decal["surface"];

  function onRamp(v: Vector3) {
    point.copy(v).applyMatrix4(mesh.matrix);
    return Math.abs(point.y - rampHeight(ramp!, point.x, point.z)) < .0004;
  }

  function collect(geometry: BufferGeometry) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (!bounds.copy(geometry.boundingBox!).applyMatrix4(transform).intersectsBox(stamp)) return;
    const index = geometry.index;
    const points = geometry.getAttribute("position");
    const count = index ? index.count : points.count;
    for (let i = 0; i < count; i += 3) {
      a.fromBufferAttribute(points, index ? index.getX(i) : i).applyMatrix4(transform);
      b.fromBufferAttribute(points, index ? index.getX(i + 1) : i + 1).applyMatrix4(transform);
      c.fromBufferAttribute(points, index ? index.getX(i + 2) : i + 2).applyMatrix4(transform);
      if (!bounds.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c).intersectsBox(stamp)) continue;
      if (Triangle.getNormal(a, b, c, normal).z < .45) continue;
      if (ramp && !(onRamp(a) && onRamp(b) && onRamp(c))) continue;
      vertices.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
  }

  function receive(object: Object3D) {
    if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial) || !object.material.depthWrite) return;
    const before = vertices.length;
    transform.multiplyMatrices(inverse, object.matrixWorld);
    if (object instanceof InstancedMesh) {
      for (let i = 0; i < object.count; i++) {
        object.getMatrixAt(i, instance);
        transform.multiplyMatrices(inverse, object.matrixWorld).multiply(instance);
        collect(object.geometry);
      }
    } else collect(object.geometry);
    if (vertices.length > before) surface ??= object;
  }

  const sources = ramp ? ["DeskSkatepark"] : marker.y === 0 ? ["DeskSkatepark", "MainDesk"]
    : prop ? [prop.name] : ["MainDesk", "MusicCabinet", "RoomBlockout", "CRTMonitor"];
  for (const name of sources) {
    const root = (name === "CRTMonitor" ? room?.parent : room)?.getObjectByName(name);
    root?.updateWorldMatrix(true, true);
    root?.traverseVisible(receive);
  }
  const faces = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(vertices, 3));
  const decal = new DecalGeometry(new Mesh(faces, mesh.material), undefined, undefined, size);
  faces.dispose();
  return { geometry: decal, surface };
}
