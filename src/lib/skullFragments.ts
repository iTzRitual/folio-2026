import * as THREE from "three";
import { CONFIG } from "@/config/constants";
import { skullParticleLayout, type SkullSimulationUniforms } from "@/lib/skullParticles";

function cellSeed(x: number, y: number, z: number, channel: number) {
  let seed = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ channel;
  seed = Math.imul(seed ^ (seed >>> 16), 2246822507);
  return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296;
}

type Fragment = {
  triangles: number[];
  edges: Map<number, number>;
  center: THREE.Vector3;
  area: number;
};

const nextVertex = (index: number) => index % 3 === 2 ? index - 2 : index + 1;

export function createSkullFragments(source: THREE.BufferGeometry, cells: number, geometry = new THREE.BufferGeometry()) {
  const expanded = source.index ? source.toNonIndexed() : source.clone();
  expanded.center();
  if (!expanded.attributes.normal) expanded.computeVertexNormals();
  const size = expanded.boundingBox!.getSize(new THREE.Vector3());
  const pitch = Math.max(size.x, size.y, size.z) / cells;
  const positions = expanded.attributes.position;
  const normals = expanded.attributes.normal;
  const groups = new Map<number, Fragment>();
  const grid = Math.ceil(cells) + 6;
  const weldPrecision = 1e-4;
  const weldTolerance = pitch * weldPrecision;
  const span = Math.ceil(cells / weldPrecision) + 2;
  const welded = new Map<number | string, number>();
  const ids = new Uint32Array(3);
  let faces = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const corners = [a, b, c];
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const centroid = new THREE.Vector3();
  for (let index = 0; index < positions.count; index += 3) {
    a.fromBufferAttribute(positions, index);
    b.fromBufferAttribute(positions, index + 1);
    c.fromBufferAttribute(positions, index + 2);
    const area = ab.subVectors(b, a).cross(ac.subVectors(c, a)).length();
    if (area < 1e-12) continue;
    centroid.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    const gx = Math.floor(centroid.x / pitch);
    const gy = Math.floor(centroid.y / pitch);
    const gz = Math.floor(centroid.z / pitch);
    let distance = Infinity;
    let key = 0;
    for (let x = gx - 1; x <= gx + 1; x++) {
      for (let y = gy - 1; y <= gy + 1; y++) {
        for (let z = gz - 1; z <= gz + 1; z++) {
          const dx = centroid.x - (x + 0.2 + cellSeed(x, y, z, 1) * 0.6) * pitch;
          const dy = centroid.y - (y + 0.2 + cellSeed(x, y, z, 2) * 0.6) * pitch;
          const dz = centroid.z - (z + 0.2 + cellSeed(x, y, z, 3) * 0.6) * pitch;
          const candidate = dx * dx + dy * dy + dz * dz;
          if (candidate < distance) {
            distance = candidate;
            key = (x * grid + y) * grid + z;
          }
        }
      }
    }
    let group = groups.get(key);
    if (!group) {
      group = { triangles: [], edges: new Map(), center: new THREE.Vector3(), area: 0 };
      groups.set(key, group);
    }
    group.triangles.push(index);
    group.center.addScaledVector(centroid, area);
    group.area += area;
    faces += 2;
    for (let corner = 0; corner < 3; corner++) {
      const p = corners[corner];
      const x = Math.round(p.x / weldTolerance);
      const y = Math.round(p.y / weldTolerance);
      const z = Math.round(p.z / weldTolerance);
      const hash = (x * span + y) * span + z;
      const point = Number.isSafeInteger(hash) ? hash : `${x},${y},${z}`;
      let id = welded.get(point);
      if (id === undefined) {
        id = welded.size;
        welded.set(point, id);
      }
      ids[corner] = id;
    }
    for (let corner = 0; corner < 3; corner++) {
      const from = ids[corner], to = ids[nextVertex(corner)];
      const edge = Math.min(from, to) * positions.count + Math.max(from, to);
      const previous = group.edges.get(edge);
      if (previous === undefined) {
        group.edges.set(edge, index + corner);
        faces += 2;
      } else if (previous >= 0) {
        group.edges.set(edge, -1);
        faces -= 2;
      }
    }
  }

  const count = groups.size;
  const { textureSize } = skullParticleLayout(count);
  const samples = {
    positions: new Float32Array(textureSize ** 2 * 4),
    normals: new Float32Array(textureSize ** 2 * 3),
    uvs: new Float32Array(textureSize ** 2 * 2),
  };
  const vertexCount = faces * 3;
  const vertices = new Float32Array(vertexCount * 3);
  const restVertices = new Float32Array(vertexCount * 3);
  const interiors = new Uint8Array(vertexCount);
  const shading = new Float32Array(vertexCount * 3);
  const particleUvs = new Float32Array(vertexCount * 2);
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const depth = pitch * CONFIG.model.FRAGMENTS.DEPTH_RATIO;
  let vertex = 0;
  let fragment = 0;
  for (const group of groups.values()) {
    group.center.divideScalar(group.area);
    group.center.toArray(samples.positions, fragment * 4);
    samples.normals[fragment * 3 + 2] = 1;
    const u = ((fragment % textureSize) + 0.5) / textureSize;
    const v = (Math.floor(fragment / textureSize) + 0.5) / textureSize;
    samples.uvs.set([u, v], fragment * 2);
    let radiusSquared = 0;
    const getPoint = (index: number, inside: boolean, target: THREE.Vector3) => {
      target.fromBufferAttribute(positions, index).sub(group.center)
        .multiplyScalar(1 - CONFIG.model.FRAGMENTS.GAP).add(group.center);
      if (inside) target.addScaledVector(normal.fromBufferAttribute(normals, index), -depth);
      return target;
    };
    const append = (index: number, inside: boolean, sideNormal?: THREE.Vector3) => {
      getPoint(index, inside, point);
      radiusSquared = Math.max(radiusSquared, point.distanceToSquared(group.center));
      point.toArray(vertices, vertex * 3);
      point.fromBufferAttribute(positions, index).toArray(restVertices, vertex * 3);
      interiors[vertex] = inside || sideNormal ? 1 : 0;
      radiusSquared = Math.max(radiusSquared, point.distanceToSquared(group.center));
      if (sideNormal) normal.copy(sideNormal);
      else normal.fromBufferAttribute(normals, index).multiplyScalar(inside ? -1 : 1);
      normal.toArray(shading, vertex * 3);
      particleUvs[vertex * 2] = u;
      particleUvs[vertex * 2 + 1] = v;
      vertex++;
    };
    for (const triangle of group.triangles) {
      for (let i = 0; i < 3; i++) append(triangle + i, false);
      for (let i = 2; i >= 0; i--) append(triangle + i, true);
    }
    for (const from of group.edges.values()) {
      if (from < 0) continue;
      const to = nextVertex(from);
      getPoint(from, false, a);
      getPoint(to, false, b);
      getPoint(from, true, c);
      const sideNormal = ab.subVectors(c, a).cross(ac.subVectors(b, a)).normalize();
      append(from, false, sideNormal);
      append(from, true, sideNormal);
      append(to, false, sideNormal);
      append(to, false, sideNormal);
      append(from, true, sideNormal);
      append(to, true, sideNormal);
    }
    samples.positions[fragment * 4 + 3] = Math.sqrt(radiusSquared);
    fragment++;
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
  geometry.setAttribute("fragmentRestPosition", new THREE.BufferAttribute(restVertices, 3));
  geometry.setAttribute("fragmentInterior", new THREE.BufferAttribute(interiors, 1));
  geometry.setAttribute("normal", new THREE.BufferAttribute(shading, 3));
  geometry.setAttribute("particleUv", new THREE.BufferAttribute(particleUvs, 2));
  geometry.computeBoundingSphere();
  expanded.dispose();
  return { geometry, samples, count };
}

export function applySkullFragmentShader(material: THREE.Material, uniforms: SkullSimulationUniforms, exitDissolve = { value: 0 }) {
  const compile = material.onBeforeCompile;
  const cacheKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms.fragmentPositions = uniforms.positions;
    shader.uniforms.fragmentRest = uniforms.restPosition;
    shader.uniforms.fragmentSpin = { value: CONFIG.model.FRAGMENTS.SPIN };
    shader.uniforms.fragmentExit = exitDissolve;
    shader.vertexShader = `
      uniform sampler2D fragmentPositions;
      uniform sampler2D fragmentRest;
      uniform float fragmentSpin;
      uniform float fragmentExit;
      attribute vec2 particleUv;
      attribute vec3 fragmentRestPosition;
      attribute float fragmentInterior;
      varying float vFragmentInterior;
      varying float vFragmentOpening;
      mat3 fragmentRotation(vec3 axis, float angle) {
        float s = sin(angle);
        float c = cos(angle);
        float t = 1.0 - c;
        return mat3(
          t*axis.x*axis.x+c, t*axis.x*axis.y+s*axis.z, t*axis.x*axis.z-s*axis.y,
          t*axis.x*axis.y-s*axis.z, t*axis.y*axis.y+c, t*axis.y*axis.z+s*axis.x,
          t*axis.x*axis.z+s*axis.y, t*axis.y*axis.z-s*axis.x, t*axis.z*axis.z+c
        );
      }
    ` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace("#include <beginnormal_vertex>", `
      vec3 fragmentCenter = texture2D(fragmentPositions, particleUv).xyz;
      vec4 fragmentRestSample = texture2D(fragmentRest, particleUv);
      vec3 fragmentOrigin = fragmentRestSample.xyz;
      float fragmentDistance = length(fragmentCenter - fragmentOrigin);
      float fragmentOpening = smoothstep(${CONFIG.model.FRAGMENTS.SEAM_CLOSED_DISTANCE}, ${CONFIG.model.FRAGMENTS.SEAM_OPEN_DISTANCE}, fragmentDistance / max(fragmentRestSample.w, 0.0001));
      vFragmentInterior = fragmentInterior;
      vFragmentOpening = fragmentOpening;
      vec3 axis = normalize(vec3(sin(particleUv.x * 71.0), cos(particleUv.y * 53.0), 0.6));
      mat3 rotation = fragmentRotation(axis, fragmentDistance * fragmentSpin * fragmentOpening);
      #include <beginnormal_vertex>
      objectNormal = rotation * objectNormal;
    `).replace("#include <begin_vertex>", `
      vec3 transformed = mix(fragmentRestPosition, rotation * (position - fragmentOrigin) + fragmentCenter, fragmentOpening);
      float exitSeed = fract(sin(dot(particleUv, vec2(127.1, 311.7))) * 43758.5453);
      float exitScale = 1.0 - smoothstep(exitSeed * 0.25, 0.7 + exitSeed * 0.3, fragmentExit);
      transformed = fragmentCenter + (transformed - fragmentCenter) * exitScale;
    `);
    shader.fragmentShader = `
      varying float vFragmentInterior;
      varying float vFragmentOpening;
    ` + shader.fragmentShader.replace("void main() {", `
      void main() {
        if (vFragmentInterior > 0.5 && vFragmentOpening < ${CONFIG.model.FRAGMENTS.INTERIOR_REVEAL}) discard;
    `);
  };
  material.customProgramCacheKey = () => `${cacheKey.call(material)}:skull-fragments-v3`;
  material.needsUpdate = true;
  return () => {
    material.onBeforeCompile = compile;
    material.customProgramCacheKey = cacheKey;
    material.needsUpdate = true;
  };
}
