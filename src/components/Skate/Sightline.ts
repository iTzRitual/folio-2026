import { MathUtils, Matrix4, Vector3, Vector4, type Camera, type Material, type Object3D } from "three";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { contains, rampHeight, type Park, type Ramp } from "@/lib/skate/park";
import type { SkateBoard } from "@/lib/skate/ride";

type Occluder = Ramp | Park["walls"][number];

export function occludes(occluder: Occluder, b: SkateBoard, eye: Vector3) {
  const y = b.y + .009;
  const wall = "height" in occluder;
  if (wall && occluder.name === "DustCover") return false;
  if (!wall && contains(occluder, b.x, b.z) && b.ground >= rampHeight(occluder, b.x, b.z) - .001) return false;
  const height = wall ? occluder.height : .5;
  if (height <= y || eye.y <= y) return false;
  const dx = (eye.x - b.x) / (eye.y - y);
  const dz = (eye.z - b.z) / (eye.y - y);
  const { left, right, back, front } = occluder;
  for (let h = .001; h <= height - y; h += .009) {
    const x = b.x + dx * h, z = b.z + dz * h;
    if (x < left - .012 || x > right + .012 || z < back - .012 || z > front + .012) continue;
    if (wall || Math.abs(rampHeight(occluder, MathUtils.clamp(x, left, right), z) - h - y) < .02) return true;
  }
  return false;
}

export function deckSightline(board: SkateBoard, view: Camera) {
  const matrix = new Matrix4();
  const center = { value: new Vector4(0, 0, 0, 0) };
  const axis = { value: new Vector3() };
  let deck: Object3D | undefined;
  const onBeforeRender: Material["onBeforeRender"] = (_renderer, _scene, camera, _geometry, object) => {
    center.value.w = 0;
    if (camera !== view || board.mode === "fall") return;
    if (!deck?.parent) deck = object.parent?.parent?.children.find(child => child.name === "FingerboardDeck");
    if (!deck?.visible) return;
    matrix.multiplyMatrices(camera.matrixWorldInverse, deck.matrixWorld);
    const { elements: m } = matrix;
    center.value.set(-m[12], -m[13], -m[14], matrix.getMaxScaleOnAxis() * BOARD_SHAPE.clearance);
    axis.value.setFromMatrixColumn(matrix, 0).multiplyScalar(BOARD_SHAPE.front);
  };
  const onBeforeCompile: Material["onBeforeCompile"] = shader => {
    shader.uniforms.deckCenter = center;
    shader.uniforms.deckAxis = axis;
    shader.fragmentShader = "uniform vec4 deckCenter;\nuniform vec3 deckAxis;\n" + shader.fragmentShader.replace("#include <opaque_fragment>", `
      if (deckCenter.w > 0. && vViewPosition.z < deckCenter.z + abs(deckAxis.z)) {
        vec3 ray = normalize(vViewPosition);
        vec3 offset = cross(deckCenter.xyz, ray);
        float reach = length(deckAxis) + deckCenter.w;
        if (dot(offset, offset) < reach * reach) {
          vec3 span = cross(deckAxis, ray);
          float t = clamp(-dot(span, offset) / max(dot(span, span), 1e-10), -1., 1.);
          float gap = dot(deckCenter.xyz + t * deckAxis - vViewPosition, ray);
          float d = length(offset + t * span) / deckCenter.w;
          if (gap > deckCenter.w && d < .88) {
            vec3 ink = mix(vec3(.71, 1., .07), vec3(.014, .018, .027), smoothstep(.38, .62, d));
            outgoingLight = mix(outgoingLight, ink, .78 * (1. - smoothstep(.65, .88, d)));
          }
        }
      }
      #include <opaque_fragment>
    `);
  };
  return { onBeforeCompile, onBeforeRender };
}
