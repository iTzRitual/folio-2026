import { MathUtils, type Vector3 } from "three";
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
