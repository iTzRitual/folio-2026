import {
  Camera, CanvasTexture, LinearFilter, MathUtils, Mesh, PlaneGeometry, Scene,
  ShaderMaterial, SRGBColorSpace, Vector2, Vector3, type WebGLRenderer,
} from "three";
import { PASSAGE as P } from "@/config/studyPassage";
import { fieldVertex } from "../LightField/light";
import { sequence, type Stop } from "./sequence";
import { openingFragment } from "./shaders";

function plate(canvas: HTMLCanvasElement) {
  const scale = Math.min(1, P.screen.width / canvas.width, P.screen.height / canvas.height);
  const frame = document.createElement("canvas");
  frame.width = Math.max(1, Math.round(canvas.width * scale));
  frame.height = Math.max(1, Math.round(canvas.height * scale));
  const paint = frame.getContext("2d", { alpha: false });
  if (!paint) return;
  paint.drawImage(canvas, 0, 0, frame.width, frame.height);
  const texture = new CanvasTexture(frame);
  texture.colorSpace = SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
  return texture;
}

export function createPassage(destination: Stop, wake = false) {
  const motion = sequence(destination);
  const readySize = new Vector2();
  const camera = new Camera();
  const scene = new Scene();
  const uniforms = {
    uRoom: { value: null as CanvasTexture | null },
    uRoomAspect: { value: 1 },
    uReady: { value: 0 },
    uWake: { value: Number(wake) },
    uLens: { value: new Vector3(.4,.52,.217) },
    uSize: { value: new Vector2(1,1) },
    uOpening: { value: 0 },
    uOpacity: { value: 0 },
    uAim: { value: 0 },
    uPress: { value: 0 },
  };
  const mask = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({
    vertexShader: fieldVertex,
    fragmentShader: openingFragment,
    transparent: true,
    uniforms,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  }));
  mask.frustumCulled = false;
  scene.add(mask);

  let illuminate: ((lens: Camera) => void) | undefined;
  const windows = new Set<Mesh>();

  function wallpaper(desktop: Scene, size: { width: number; height: number }) {
    if (readySize.x === size.width && readySize.y === size.height) return;
    desktop.traverseVisible(node => {
      if (node instanceof Mesh && node.material instanceof ShaderMaterial && node.material.uniforms.u_windowOpacity) {
        windows.add(node);
        node.visible = false;
      }
    });
  }

  function restore() {
    if (!windows.size) return;
    for (const mesh of windows) mesh.visible = true;
    windows.clear();
  }

  function lighting(update: (lens: Camera) => void) {
    illuminate = update;
    return () => { if (illuminate === update) illuminate = undefined; };
  }

  function prepare(lens: Camera) {
    lens.updateMatrixWorld();
    illuminate?.(lens);
  }

  function capture(renderer: WebGLRenderer) {
    renderer.getSize(readySize);
    let room: CanvasTexture | undefined;
    try {
      room = plate(renderer.domElement);
    } catch {
      return;
    }
    if (!room) return;
    uniforms.uRoom.value?.dispose();
    uniforms.uRoom.value = room;
    uniforms.uRoomAspect.value = room.image.width / room.image.height;
    uniforms.uReady.value = 1;
  }

  function ready() {
    return readySize.x > 0;
  }

  function update(lens: Vector3, size: Vector2, hover: boolean, dt: number, reduced: boolean) {
    uniforms.uSize.value.copy(size);
    if (!motion.covered) uniforms.uLens.value.copy(lens);
    uniforms.uAim.value = reduced ? 0 : MathUtils.damp(uniforms.uAim.value, Number(hover), P.aim.response, dt);
    uniforms.uPress.value = reduced || motion.phase === "dissolve" ? 0 : motion.charge;
    uniforms.uOpacity.value = reduced ? 0 : motion.covered ? motion.amount : Number(motion.amount > 0);
    uniforms.uOpening.value = motion.covered ? 1 : motion.amount;
  }

  function composite(renderer: WebGLRenderer) {
    if (uniforms.uOpacity.value <= 0 || !uniforms.uReady.value) return;
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    try {
      renderer.render(scene, camera);
    } finally {
      renderer.autoClear = autoClear;
    }
  }

  function dispose() {
    restore();
    motion.reset();
    readySize.set(0, 0);
    mask.geometry.dispose();
    mask.material.dispose();
    uniforms.uRoom.value?.dispose();
    uniforms.uRoom.value = null;
    uniforms.uReady.value = uniforms.uOpacity.value = uniforms.uAim.value = uniforms.uPress.value = 0;
  }

  return { destination, uniforms, motion, capture, composite, dispose, update, lighting, prepare, wallpaper, restore, ready };
}

export type Passage = ReturnType<typeof createPassage>;
