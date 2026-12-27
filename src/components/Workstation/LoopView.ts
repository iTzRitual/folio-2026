import { createRef } from "react";
import { Group, MathUtils, PerspectiveCamera, Quaternion, Uniform, Vector2, Vector3, Vector4, type Texture } from "three";
import { CONFIG } from "@/config/constants";
import type { ImprintRegistration } from "../FolioStudies/Imprint/registration";
import type { LoopVariant } from "@/lib/scrollLoop";

const C = CONFIG.scrollLoop;

export class LoopView {
  readonly page = createRef<Group>();
  readonly surface = createRef<Group>();
  readonly camera = new PerspectiveCamera();
  imprint?: ImprintRegistration;
  readonly driftFront = new Vector4();
  readonly signal = {
    heroFrame: new Uniform<Texture | null>(null),
    heroMix: new Uniform(0),
    heroFit: new Uniform(0),
    frameSize: new Uniform(new Vector2()),
  };
  private readonly rotation = new Quaternion();
  private readonly axis = new Vector3(0, 1, 0);
  private readonly target = new Vector3();
  private readonly screen = new Vector3(0, 0, CONFIG.workstation.PLANE_Z);

  frame(variant: LoopVariant, progress: number, scale: number) {
    const { camera, target } = this;
    const t = MathUtils.smootherstep(progress, 0, 1);
    const distance = scale * .58;
    switch (variant) {
      case "drift":
        camera.translateY(-distance * C.DRIFT_DROP * t);
        camera.rotateX(-C.DRIFT_DROP * t);
        break;
      case "drift-slope":
        camera.translateX(distance * C.DRIFT_DROP * t);
        camera.rotateZ(-C.DRIFT_DROP * t);
        break;
      case "drift-vinyl":
        camera.translateZ(-distance * C.DRIFT_VINYL_PUSH * t);
        camera.rotateZ(C.DRIFT_VINYL_PUSH * t);
        break;
      case "orbit":
        camera.getWorldDirection(target).multiplyScalar(distance).add(camera.position);
        camera.position.sub(target).applyAxisAngle(this.axis, C.ORBIT_ANGLE * t).add(target);
        camera.rotateOnWorldAxis(this.axis, C.ORBIT_ANGLE * t);
        break;
      case "raster":
        camera.translateZ(distance * C.RASTER_PULLBACK * t);
        camera.translateY(distance * .12 * t);
        break;
      case "lens":
        camera.translateZ(-distance * C.LENS_PUSH * t);
        camera.rotateZ(.35 * t);
        break;
      case "prism":
        camera.translateX(-distance * C.PRISM_SLIDE * t);
        break;
      case "signal":
        camera.rotateX(C.SIGNAL_TILT * t);
        camera.translateZ(-distance * .15 * t);
        break;
      case "return": {
        const a = MathUtils.smootherstep(progress, .02, .97);
        const b = 1 - a;
        const arc = C.RETURN_ARC;
        const p = camera.position;
        const narrow = 1 - MathUtils.smoothstep(camera.aspect, .52, 1.42);
        camera.getWorldDirection(target).multiplyScalar(distance).add(p);
        target.lerp(this.screen, MathUtils.smootherstep(progress, .1, .71));
        this.rotation.copy(camera.quaternion);
        p.x = p.x * b * b * (1 + 2 * a) + 3 * a * b * b * scale * arc.x;
        p.y = p.y * b * b * b + 3 * a * b * scale * arc.y;
        p.z = p.z * b * b * b + 3 * a * b * scale * (arc.z + narrow * .34) * (1 - .34 * a)
          + a * a * a * CONFIG.scene.CAMERA_REST_Z * (1 - C.RETURN_PUSH);
        camera.lookAt(target);
        camera.quaternion.slerp(this.rotation, 1 - MathUtils.smootherstep(progress, .02, .28));
        camera.rotateZ(arc.roll * Math.sin(Math.PI * a * 2));
        camera.zoom = MathUtils.lerp(camera.zoom, 1, a);
        camera.updateProjectionMatrix();
        break;
      }
    }
    camera.layers.set(0);
    this.signal.heroMix.value = variant === "return" ? MathUtils.smoothstep(progress, 0.1, 0.37) : 0;
    this.signal.heroFit.value = MathUtils.smootherstep(progress, 0.58, C.RETURN_MATCH);
  }
}
