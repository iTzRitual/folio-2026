import { Light, Mesh, MeshStandardMaterial, Scene, type Camera, type Group, type WebGLRenderer, type WebGLRenderTarget } from "three";
import { compilePrograms } from "../Workstation/prepareWorkstation";

export function preparePark(
  gl: WebGLRenderer, camera: Camera, world: Scene, park: Group, target: WebGLRenderTarget, ready: () => void,
) {
  const stage = new Scene();
  stage.environment = world.environment;
  stage.fog = world.fog;
  world.traverseVisible(object => {
    if (object instanceof Light) stage.children.push(object);
    if (object instanceof Mesh && object.material instanceof MeshStandardMaterial) {
      stage.children.push(object.children.length ? object.clone(false) : object);
    }
  });
  stage.children.push(...park.children);
  const old = gl.getRenderTarget();
  const face = gl.getActiveCubeFace();
  const mip = gl.getActiveMipmapLevel();
  let linked: () => boolean;
  try {
    gl.setRenderTarget(target);
    linked = compilePrograms(gl, [stage], camera);
  } finally {
    gl.setRenderTarget(old, face, mip);
  }
  let frame: number;
  const step = () => {
    if (linked()) ready();
    else frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}
