import { MathUtils, Vector3, Vector4, type Camera, type Material } from "three";
import { SKATE_PARK } from "@/config/skatePark";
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
  const point = new Vector3();
  const focus = { value: new Vector4() };
  const onBeforeRender: Material["onBeforeRender"] = (_renderer, _scene, camera, _geometry, object) => {
    if (camera !== view || board.mode === "fall") {
      focus.value.z = -1;
      return;
    }
    const matrix = object.modelViewMatrix;
    point.copy(board.support).applyMatrix4(matrix).negate();
    focus.value.set(point.x, point.y, point.z, matrix.getMaxScaleOnAxis() * SKATE_PARK.boardLength);
  };
  const onBeforeCompile: Material["onBeforeCompile"] = shader => {
    shader.uniforms.deckFocus = focus;
    shader.fragmentShader = "uniform vec4 deckFocus;\n" + shader.fragmentShader.replace("#include <clipping_planes_fragment>", `
      #include <clipping_planes_fragment>
      if (vViewPosition.z < deckFocus.z - deckFocus.w * .48) {
        vec2 lateral = vViewPosition.xy * (deckFocus.z / vViewPosition.z) - deckFocus.xy;
        float range = length(lateral) / deckFocus.w;
        if (range < 2.2) {
          float coverage = 1. - smoothstep(.83, 2.2, range);
          coverage *= smoothstep(.48, .85, (deckFocus.z - vViewPosition.z) / deckFocus.w);
          float screen = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          if (screen < coverage) discard;
        }
      }
    `);
  };
  return { onBeforeCompile, onBeforeRender };
}
