import {
  Color, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, OrthographicCamera, Scene, ShaderMaterial, Uniform, Vector2, Vector4, WebGLRenderTarget,
  type Camera, type WebGLRenderer,
} from "three";
import { SCENE_HINTS, sceneTargets, type SceneTarget } from "@/config/sceneHints";
import { fragmentShader, vertexShader } from "./shader";
import { makeSurface, maskColors, newMasks, type Surface } from "./surface";

export function createHintPass(portrait: boolean) {
  const matte = new Scene();
  const materials = newMasks();
  const ids = Object.keys(sceneTargets) as SceneTarget[];
  const items = ids.filter(id => !portrait || id === "screen" || id === "deck" || id === "record" || id === "cabinetPlayer" ||
      id === "leftSpeaker" || id === "rightSpeaker")
    .map(id => makeSurface(id, matte, materials));
  const paper = makeSurface(null, matte, materials);
  const target = new WebGLRenderTarget(1, 1, { stencilBuffer: false });
  const scene = new Scene();
  const view = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute([-1,-1,0, 1,-1,0, -1,1,0, 1,1,0], 3));
  geometry.setIndex([0, 1, 2, 1, 3, 2]);
  const slot = (name: string, size: number) => {
    const attr = new InstancedBufferAttribute(new Float32Array(items.length * size), size);
    geometry.setAttribute(name, attr);
    return attr;
  };
  const rect = slot("box", 4);
  const point = slot("mark", 4);
  const light = slot("signal", 2);
  const channels = slot("pick", 4);
  const attributes = [rect, point, light, channels];
  const screen = new Vector2();
  const source = new Vector2();
  const settings = new Vector4();
  const radius = new Uniform(0);
  const maskMap = new Uniform<typeof target.texture | null>(null);
  const ink = new ShaderMaterial({
    uniforms: { maskMap, radius, screen: new Uniform(screen), source: new Uniform(source), settings: new Uniform(settings) },
    vertexShader, fragmentShader, transparent: true, side: DoubleSide, depthWrite: false, depthTest: false,
    toneMapped: false, forceSinglePass: true,
  });
  const plane = new Mesh(geometry, ink);
  plane.frustumCulled = false;
  scene.add(plane);
  const clear = new Color();
  let used = 0;

  function pack(object: Surface, opacity: number, brightness: number) {
    const { x, y, w, h, u, v, heat, approach, channel } = object;
    rect.setXYZW(used, x, y, w, h);
    point.setXYZW(used, u, v, opacity, brightness);
    light.setXY(used, heat, approach);
    const color = maskColors[channel];
    channels.setXYZW(used, color.x, color.y, color.z, color.w);
    used++;
  }

  function draw(gl: WebGLRenderer, camera: Camera, width: number, height: number, wave: number | null) {
    if (!used) return;
    geometry.instanceCount = used;
    used = 0;
    if (gl.getRenderTarget()) return;
    for (const attr of attributes) attr.needsUpdate = true;
    const { maskScale, maskLimit, markerSize, padding } = SCENE_HINTS;
    screen.set(width, height);
    settings.set(+(wave !== null), markerSize, portrait ? 1 : Math.min(1.28, Math.max(1.02, width / 1280)), padding);
    const autoClear = gl.autoClear;
    gl.autoClear = false;
    try {
      if (wave !== null) {
        const scale = Math.min(maskScale, maskLimit / Math.max(width, height));
        target.setSize(Math.round(width * scale), Math.round(height * scale));
        const alpha = gl.getClearAlpha();
        gl.getClearColor(clear);
        gl.setRenderTarget(target);
        gl.setClearColor(0, 0);
        gl.clear(true, true, false);
        gl.setClearColor(clear, alpha);
        gl.render(matte, camera);
        gl.setRenderTarget(null);
        maskMap.value = target.texture;
        radius.value = wave;
      }
      gl.render(scene, view);
    } finally {
      if (gl.getRenderTarget()) gl.setRenderTarget(null);
      gl.autoClear = autoClear;
    }
  }

  return {
    items, paper, source, pack, draw,
    dispose() {
      target.dispose();
      geometry.dispose();
      ink.dispose();
      for (const material of materials) material.dispose();
      matte.clear();
    },
  };
}
