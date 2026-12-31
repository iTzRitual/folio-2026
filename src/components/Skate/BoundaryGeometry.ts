import {
  BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, DynamicDrawUsage, Group,
  InstancedBufferAttribute, InstancedMesh, LatheGeometry, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh,
  MeshStandardMaterial, Quaternion, RepeatWrapping, SRGBColorSpace, Vector2, Vector3, Vector4,
} from "three";
import { SKATE_BOUNDARY } from "@/config/skateBoundary";
import { SKATE_PARK } from "@/config/skatePark";
import { BoundaryMotion, type BoundarySpan } from "@/lib/skate/boundaryMotion";
import type { Course } from "@/lib/skate/course";
import { H } from "@/lib/skate/klodzkoPlan";
import type { SkateBoard } from "@/lib/skate/ride";
import { groundAt } from "@/lib/skate/terrain";
import { playfieldDefines } from "@/lib/studioMist";

const { post, ribbon } = SKATE_BOUNDARY;
const up = new Vector3(0, 1, 0);
const { divisions } = ribbon;
const vertices = (divisions + 1) * 2;

function hardware(motion: BoundaryMotion, course: Course) {
  const { footRadius: r, footHeight: h, radius: s, height: top, rubber, steel, rim, cap } = post;
  const profile: [number, number, string][] = [
    [0, 0, rubber], [r * .94, 0, rubber], [r, .011, rubber], [r, .035, rubber],
    [r * .95, .045, rubber], [r * .57, h, rubber], [s * 1.56, h, rubber],
    [s * 1.56, .084, rim], [s * 1.26, .097, steel], [s, .098, steel],
    [s, .13, steel], [s, ribbon.height - .071, steel], [s * 1.28, ribbon.height - .064, rim],
    [s * 1.28, top - .049, steel], [s * 1.33, top - .047, cap], [s * 1.33, top - .017, cap],
    [s * 1.39, top - .015, rim], [s * 1.33, top - .005, steel], [s, top, steel], [0, top, steel],
  ];
  const geometry = new LatheGeometry(profile.map(([x, y]) => new Vector2(H(x), H(y))), post.sides);
  const colors = new BufferAttribute(new Float32Array(geometry.getAttribute("position").count * 3), 3);
  const palette = profile.map(([, , color]) => new Color(color));
  for (let i = 0; i < colors.count; i++) {
    const color = palette[i % profile.length];
    colors.setXYZ(i, color.r, color.g, color.b);
  }
  geometry.setAttribute("color", colors);
  const slopes = new InstancedBufferAttribute(new Float32Array(motion.posts.length * 2), 2);
  const d = H(r * .75);
  const y = (x: number, z: number) => groundAt(course.ramps, x, z);
  for (const [i, { home: { x, z } }] of motion.posts.entries()) {
    slopes.setXY(i, (y(x + d, z) - y(x - d, z)) / (2 * d), (y(x, z + d) - y(x, z - d)) / (2 * d));
  }
  geometry.setAttribute("footSlope", slopes);
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: .54, metalness: .36 });
  const mesh = new InstancedMesh(geometry, material, motion.posts.length);
  mesh.name = "BoundaryPosts";
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  return mesh;
}

function vinyl() {
  const width = 128, height = 32;
  const data = new Uint8Array(width * height * 4);
  const yellow = parseInt(ribbon.yellow.slice(1), 16), ink = parseInt(ribbon.ink.slice(1), 16);
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const phase = i / width + (j / height) * ribbon.width / ribbon.repeat;
    const stripe = phase % 1 < .46 && j > 0 && j < height - 1;
    const color = stripe ? ink : yellow;
    const k = (j * width + i) * 4;
    data[k] = color >> 16;
    data[k + 1] = color >> 8;
    data[k + 2] = color;
    data[k + 3] = 255;
  }
  const map = new DataTexture(data, width, height);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

function band(spans: BoundarySpan[]) {
  const count = spans.length;
  const phase = new Float64Array(count);
  const cuts = new Float64Array(count);
  for (let i = 1; i < count; i++) {
    if (spans[i - 1].b === spans[i].a)
      phase[i] = (phase[i - 1] + spans[i - 1].length / H(ribbon.repeat)) % 1;
  }
  const geometry = new BufferGeometry();
  const size = vertices * 2 * count;
  const position = new BufferAttribute(new Float32Array(size * 3), 3).setUsage(DynamicDrawUsage);
  const normal = new BufferAttribute(new Float32Array(size * 3), 3).setUsage(DynamicDrawUsage);
  const uv = new BufferAttribute(new Float32Array(size * 2), 2).setUsage(DynamicDrawUsage);
  geometry.setAttribute("position", position);
  geometry.setAttribute("normal", normal);
  geometry.setAttribute("uv", uv);
  const indices: number[] = [];
  for (let j = 0; j < count * 2; j++) {
    for (let i = 0; i < divisions; i++) {
      const k = j * vertices + i * 2;
      if (j % 2) indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
      else indices.push(k, k + 2, k + 1, k + 2, k + 3, k + 1);
    }
  }
  geometry.setIndex(indices);
  const material = new MeshStandardMaterial({ map: vinyl(), side: DoubleSide, roughness: .51 });
  const mesh = new Mesh(geometry, material);
  mesh.name = "BoundaryRibbon";
  const across = new Vector3(), tangent = new Vector3(), face = new Vector3();

  function write(span: BoundarySpan, index: number, reverse: boolean) {
    const anchor = reverse ? span.b : span.a;
    const points = reverse ? span.right.points : span.left.points;
    const start = (index * 2 + Number(reverse)) * vertices;
    const remap = cuts[index] !== span.cut;
    if (anchor.fallen) across.subVectors(anchor.head, anchor.base).normalize();
    else across.copy(up);
    for (let i = 0; i <= divisions; i++) {
      const p = points[i];
      tangent.subVectors(points[Math.min(i + 1, divisions)], points[Math.max(0, i - 1)]);
      if (reverse) tangent.negate();
      if (span.torn && i) {
        tangent.normalize();
        across.addScaledVector(tangent, -across.dot(tangent));
        if (across.lengthSq() < 1e-8) across.set(span.dx, 0, span.dz);
        across.normalize();
      }
      face.crossVectors(tangent, across).normalize();
      if (remap) {
        const t = reverse ? 1 - (1 - span.cut) * i / divisions : span.cut * i / divisions;
        const s = phase[index] + t * span.length / H(ribbon.repeat);
        uv.setXY(start + i * 2, s, 0);
        uv.setXY(start + i * 2 + 1, s, 1);
      }
      for (let j = 0; j <= 1; j++) {
        const k = start + i * 2 + j;
        const w = anchor.lost ? 0 : (j - .5) * H(ribbon.width);
        position.setXYZ(k, p.x + w * across.x, p.y + w * across.y, p.z + w * across.z);
        normal.setXYZ(k, face.x, face.y, face.z);
      }
    }
    if (reverse && remap) {
      cuts[index] = span.cut;
      uv.needsUpdate = true;
    }
  }

  return { mesh, write, position, normal };
}

function sightline(material: MeshStandardMaterial, board: SkateBoard) {
  const center = new Vector3(), focus = { value: new Vector4() };
  material.defines = { ...playfieldDefines, SKATE_BOUNDARY: 1 };
  material.onBeforeRender = (_gl, _scene, _camera, _geometry, object) => {
    const view = object.modelViewMatrix;
    center.copy(board.mode === "fall" || board.mode === "bail" ? board : board.support).applyMatrix4(view).negate();
    focus.value.set(center.x, center.y, center.z, view.getMaxScaleOnAxis() * SKATE_PARK.boardLength);
  };
  material.onBeforeCompile = shader => {
    shader.uniforms.boundaryFocus = focus;
    shader.vertexShader = "#ifdef USE_INSTANCING\nattribute vec2 footSlope;\n#endif\n" + shader.vertexShader
      .replace("#include <begin_vertex>", `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          transformed.y += dot(footSlope, position.xz) * (1. - smoothstep(${H(post.footHeight)}, ${H(.13)}, position.y));
        #endif
      `);
    shader.fragmentShader = "uniform vec4 boundaryFocus;\n" + shader.fragmentShader
      .replace("#include <color_fragment>", `
        #include <color_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * smoothstep(.3, .7, diffuseColor.r) * .14;
      `)
      .replace("#include <clipping_planes_fragment>", `
        #include <clipping_planes_fragment>
        float depth = vViewPosition.z / boundaryFocus.w;
        float hide = 1. - smoothstep(.16, .6, depth);
        if (boundaryFocus.z > vViewPosition.z) {
          vec2 offAxis = vViewPosition.xy * (boundaryFocus.z / vViewPosition.z) - boundaryFocus.xy;
          float overDeck = 1. - smoothstep(.52, 1.08, length(offAxis) / boundaryFocus.w);
          hide = max(hide, overDeck * smoothstep(.04, .35, (boundaryFocus.z - vViewPosition.z) / boundaryFocus.w));
        }
        if (hide > fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;
      `);
  };
}

export function createBoundaryModel(course: Course, board: SkateBoard) {
  const motion = new BoundaryMotion(course);
  const group = new Group();
  group.name = "ParkBoundary";
  const posts = hardware(motion, course);
  const tape = band(motion.spans);
  for (const mesh of [posts, tape.mesh]) {
    mesh.frustumCulled = false;
    mesh.raycast = () => null;
    sightline(mesh.material, board);
    group.add(mesh);
  }
  const matrix = new Matrix4(), axis = new Vector3(), rotation = new Quaternion();
  const postVersions = new Uint32Array(motion.posts.length);
  const spanVersions = new Uint32Array(motion.spans.length);

  function sync() {
    let moved = false, changed = false;
    for (let i = 0; i < motion.posts.length; i++) {
      const p = motion.posts[i];
      if (postVersions[i] === p.version) continue;
      postVersions[i] = p.version;
      axis.subVectors(p.head, p.base).normalize();
      rotation.setFromUnitVectors(up, axis);
      if (p.lost) matrix.makeScale(0, 0, 0);
      else matrix.makeRotationFromQuaternion(rotation);
      posts.setMatrixAt(i, matrix.setPosition(p.base));
      moved = true;
    }
    for (let i = 0; i < motion.spans.length; i++) {
      const s = motion.spans[i];
      if (spanVersions[i] === s.version) continue;
      spanVersions[i] = s.version;
      tape.write(s, i, false);
      tape.write(s, i, true);
      changed = true;
    }
    if (moved) posts.instanceMatrix.needsUpdate = true;
    if (changed) tape.position.needsUpdate = tape.normal.needsUpdate = true;
  }

  sync();
  return {
    group, motion, sync,
    dispose() {
      posts.dispose();
      posts.geometry.dispose();
      posts.material.dispose();
      tape.mesh.geometry.dispose();
      tape.mesh.material.map?.dispose();
      tape.mesh.material.dispose();
    },
  };
}
