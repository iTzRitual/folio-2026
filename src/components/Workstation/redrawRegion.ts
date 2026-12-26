import {
  Box2, Frustum, InstancedMesh, Matrix4, Mesh, ShaderMaterial, SkinnedMesh, Vector2, Vector4,
  type Camera, type Group, type Object3D,
} from "three";
import { CONFIG } from "@/config/constants";

const { IDLE_REDRAW, WINDOW_SIZE, VINYL } = CONFIG.workstation;

export function redrawRegion(surface: Group, camera: Camera, width: number, height: number) {
  const opening = surface.getObjectByName("Window");
  const spindle = surface.getObjectByName("VinylRecord")?.parent;
  if (!opening || !spindle || !opening.getObjectByName("WindowLandscape")) return null;

  const projection = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const clip = new Matrix4();
  const corner = new Vector4();
  const pixel = new Vector2();
  const bounds = new Box2();
  const project = (object: Object3D, x: number, y: number, back: number, front: number) => {
    clip.multiplyMatrices(projection, object.matrixWorld);
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? x : -x, i & 2 ? y : -y, i & 4 ? front : back, 1).applyMatrix4(clip);
      if (corner.w <= 0) return false;
      pixel.set((1 + corner.x / corner.w) * width / 2, (1 + corner.y / corner.w) * height / 2);
      bounds.expandByPoint(pixel);
    }
    return true;
  };
  if (!project(opening, WINDOW_SIZE.x / 2, WINDOW_SIZE.y / 2, -WINDOW_SIZE.z, 0) ||
      !project(spindle, VINYL.RADIUS, VINYL.RADIUS, -VINYL.THICKNESS, 0)) return null;

  bounds.expandByScalar(IDLE_REDRAW.PADDING_PX);
  const left = Math.max(0, Math.floor(bounds.min.x));
  const bottom = Math.max(0, Math.floor(bounds.min.y));
  const w = Math.min(width, Math.ceil(bounds.max.x)) - left;
  const h = Math.min(height, Math.ceil(bounds.max.y)) - bottom;
  if (!(w > 0 && h > 0 && w * h < width * height)) return null;

  clip.makeScale(width / w, height / h, 1).setPosition((width - 2 * left) / w - 1, (height - 2 * bottom) / h - 1, 0);
  const frustum = new Frustum().setFromProjectionMatrix(clip.multiply(projection));
  const excluded: Mesh[] = [];
  surface.traverseVisible(mesh => {
    if (!(mesh instanceof Mesh) || !mesh.frustumCulled || mesh.children.length || mesh.morphTargetInfluences ||
        mesh instanceof SkinnedMesh || mesh instanceof InstancedMesh ||
        mesh.material instanceof ShaderMaterial || Array.isArray(mesh.material) || mesh.name === "ContactSheet" ||
        mesh.name === "VinylRecord" || mesh.name.startsWith("Shadow_")) return;
    if (!frustum.intersectsObject(mesh)) excluded.push(mesh);
  });
  return { scissor: new Vector4(left, bottom, w, h), excluded };
}
