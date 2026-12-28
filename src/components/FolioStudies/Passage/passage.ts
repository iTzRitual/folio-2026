import { ShaderPass } from "postprocessing";
import type { ComponentType, RefObject } from "react";
import {
  Box3, type BufferGeometry, type Camera, CanvasTexture, Group, LinearFilter, MathUtils, Matrix4, Mesh, MeshBasicMaterial,
  type Object3D, type Scene, ShaderMaterial, SRGBColorSpace, type Texture, Vector2, Vector3, Vector4, type WebGLRenderer,
} from "three";
import { PASSAGE as P, type Edit } from "@/config/studyPassage";
import { sequence, type Stop } from "./sequence";
import { openingFragment, openingVertex } from "./shaders";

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

class StudioPass extends ShaderPass {
  constructor(material: ShaderMaterial, foreground?: Group) {
    super(material);
    if (foreground) this.scene.add(foreground);
  }
}

export interface PiecesProps {
  original: RefObject<Mesh<BufferGeometry, ShaderMaterial> | null>;
}

export interface Transition {
  style: keyof typeof P.openingSeconds;
  fragment: string;
  focus?: string;
  edit?: Edit;
  pullback?: boolean;
  signalCut?: keyof typeof P.pieces;
  Pieces?: ComponentType<PiecesProps>;
}

export function createPassage(destination: Stop, wake = false, transition?: Transition) {
  const motion = sequence(destination, transition && P.openingSeconds[transition.style]);
  const readySize = new Vector2();
  const hold = { value: 0 };
  const display = new Vector4(.5, .5, .2, .24);
  const foreground = transition?.Pieces ? new Group() : undefined;
  const signalCut = transition?.signalCut;
  if (foreground) foreground.renderOrder = 1;
  const impact = new Vector2();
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

  const optics = {
    ...uniforms,
    uWallpaper: { value: null as Texture | null },
    uRepeat: { value: new Vector2() },
    uHold: hold,
    uImpact: { value: impact },
    uDisplay: { value: display },
    uPullback: { value: transition?.pullback ? P.rasterStrips.pullback : 0 },
    inputBuffer: { value: null },
  };

  function passes() {
    const material = {
      vertexShader: openingVertex,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    };
    const view = new StudioPass(new ShaderMaterial({
      ...material,
      fragmentShader: transition?.fragment ?? openingFragment,
      uniforms: optics,
    }), foreground);
    const focus = transition?.focus ? new ShaderPass(new ShaderMaterial({
      ...material,
      fragmentShader: transition.focus,
      uniforms: { ...optics, inputBuffer: { value: null } },
    })) : undefined;
    return { view, focus };
  }

  let illuminate: ((lens: Camera) => void) | undefined;
  let roomRoot: Object3D | null = null;
  const windows = new Set<Mesh>();

  function wallpaper(desktop: Scene, size: { width: number; height: number }) {
    if (readySize.x === size.width && readySize.y === size.height) return;
    desktop.traverseVisible(node => {
      if (!(node instanceof Mesh)) return;
      if (transition?.edit === "recoil" && node.material instanceof MeshBasicMaterial &&
          !node.material.transparent && node.material.map && !(node.material.map instanceof CanvasTexture)) {
        optics.uWallpaper.value = node.material.map;
        optics.uRepeat.value.copy(node.material.map.repeat);
      }
      if (node.material instanceof ShaderMaterial && node.material.uniforms.u_windowOpacity) {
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

  function lighting(update: (lens: Camera) => void, studio: Object3D | null) {
    illuminate = update;
    roomRoot = studio;
    return () => {
      if (illuminate !== update) return;
      illuminate = undefined;
      roomRoot = null;
    };
  }

  function prepare(lens: Camera) {
    lens.updateMatrixWorld();
    illuminate?.(lens);
    const glass = transition && roomRoot?.getObjectByName("CRT_Screen");
    if (!glass) return;
    glass.updateWorldMatrix(true, true);
    const clip = new Matrix4().multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse);
    const screen = new Box3().setFromObject(glass).applyMatrix4(clip);
    if (screen.isEmpty()) return;
    const center = screen.getCenter(new Vector3());
    const size = screen.getSize(new Vector3());
    display.set(.5 + center.x * .5, .5 + center.y * .5, size.x * .5, size.y * .5);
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
    const preview = Number(hover) * (signalCut ? 1 - motion.tension : 1);
    uniforms.uAim.value = reduced ? 0 : MathUtils.damp(uniforms.uAim.value, preview, P.aim.response, dt);
    hold.value = reduced || motion.phase === "dissolve" ? 0 : motion.tension;
    uniforms.uPress.value = transition ? 0 : hold.value;
    uniforms.uOpacity.value = reduced ? 0 : motion.covered ? motion.amount : Number(motion.amount > 0);
    uniforms.uOpening.value = motion.covered ? 1 : motion.amount;
  }

  function active() {
    return uniforms.uReady.value > 0 && (uniforms.uOpacity.value > 0 || (!!transition && hold.value > 0));
  }

  function opaque() {
    return !!foreground && motion.phase === "open" && motion.amount >= (signalCut ? P.raster.fold[1] : P.reveal.opaque);
  }

  function dispose() {
    restore();
    motion.reset();
    readySize.set(0, 0);
    hold.value = 0;
    uniforms.uRoom.value?.dispose();
    uniforms.uRoom.value = null;
    optics.uWallpaper.value = null;
    optics.uRepeat.value.setScalar(0);
    uniforms.uReady.value = uniforms.uOpacity.value = uniforms.uAim.value = uniforms.uPress.value = 0;
  }

  return {
    destination, style: transition?.style, edit: transition?.edit, Pieces: transition?.Pieces, signalCut, foreground, impact, optics, uniforms,
    motion, capture, passes, active, opaque, dispose, update, lighting, prepare, wallpaper, restore, ready,
  };
}

export type Passage = ReturnType<typeof createPassage>;
