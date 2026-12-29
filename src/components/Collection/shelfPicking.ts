import { Box3, MathUtils, Matrix4, Plane, Ray, Vector3, type PerspectiveCamera, type Vector2 } from "three";
import { CONFIG } from "@/config/constants";
import { catalogue } from "./catalogue";
import { Cut } from "./choreography";

const point = new Vector3();
const local = new Ray();
const inverseDisc = new Matrix4();
const surface = new Plane(new Vector3(0,0,1));
const reach = 1 + CONFIG.workstation.VINYL.COLLECTION.RIM_TOLERANCE;

export function nearDiscRim(ray: Ray, world: Matrix4) {
  local.copy(ray).applyMatrix4(inverseDisc.copy(world).invert());
  if (!local.intersectPlane(surface,point)) return false;
  const radiusSq = point.lengthSq();
  return radiusSq >= 1 && radiusSq <= reach * reach;
}

export class ShelfPicking {
  private selected = -1;
  private slots = catalogue.map((album,i) => {
    const rest = new Cut(i);
    const half = rest.scale * .5;
    const min = new Vector3(-half,-half,-half*album.depth);
    return {
      rest, shape: new Box3(min,min.clone().negate()),
      inverse: rest.rotation.clone(), top: new Vector3(), bottom: new Vector3(),
    };
  });

  hit(ray: Ray, pointer: Vector2, camera: PerspectiveCamera, selected: number) {
    let candidate = -1;
    let nearest = Infinity;
    let gap = Infinity;
    let through = -1;
    for (const { rest, shape, inverse, top, bottom } of this.slots) {
      if (rest.index === selected) continue;
      if (selected !== this.selected) {
        rest.shelve(rest.index-selected);
        inverse.copy(rest.rotation).conjugate();
      }
      local.origin.copy(ray.origin).sub(rest.center).applyQuaternion(inverse);
      local.direction.copy(ray.direction).applyQuaternion(inverse);
      if (local.intersectBox(shape,point)) {
        const distance = local.origin.distanceToSquared(point);
        if (distance < nearest) {
          through = rest.index;
          nearest = distance;
        }
      }
      top.set(shape.min.x,shape.max.y,0).applyQuaternion(rest.rotation).add(rest.center).project(camera);
      bottom.set(shape.min.x,shape.min.y,0).applyQuaternion(rest.rotation).add(rest.center).project(camera);
      const t = (pointer.y-bottom.y)/(top.y-bottom.y);
      if (t < 0 || t > 1) continue;
      const delta = Math.abs(pointer.x-MathUtils.lerp(bottom.x,top.x,t));
      if (delta < gap) {
        gap = delta;
        candidate = rest.index;
      }
    }
    this.selected = selected;
    if (through >= 0) return through;
    return gap * Math.max(1,camera.aspect) < .084 ? candidate : -1;
  }
}
