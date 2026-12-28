import { BlendFunction, Effect, EffectAttribute } from "postprocessing";
import {
  HalfFloatType,
  Uniform,
  Vector4,
  WebGLRenderTarget,
  type Scene,
  type WebGLRenderer,
} from "three";
import { CONFIG } from "@/config/constants";
import { LOOP_VARIANTS, loopFamily, type LoopVariant } from "@/lib/scrollLoop";
import type { LoopView } from "../Workstation/LoopView";
import { loopShader } from "./loopShader";

export class ScrollLoopEffect extends Effect {
  private readonly room: WebGLRenderTarget;
  private readonly progress: Uniform<number>;
  private readonly mode: Uniform<number>;
  private readonly scene: Scene;
  private view?: LoopView;
  private maxSize: number = CONFIG.scrollLoop.TARGET_MAX_SIZE;

  constructor(scene: Scene, shader?: string) {
    const room = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
    const progress = new Uniform(0);
    const mode = new Uniform(0);
    super("ScrollLoop", shader ?? loopShader, {
      attributes: EffectAttribute.CONVOLUTION,
      blendFunction: BlendFunction.SRC,
      uniforms: new Map<string, Uniform<unknown>>([
        ["uRoom", new Uniform(room.texture)],
        ["uDriftFront", new Uniform(new Vector4())],
        ["uProgress", progress],
        ["uMode", mode],
      ]),
    });
    if (shader) {
      this.uniforms.set("uPrint", new Uniform(null));
      this.uniforms.set("uTitle", new Uniform(new Vector4()));
      this.uniforms.set("uLetterpress", new Uniform(null));
      this.uniforms.set("uPlate", new Uniform(new Vector4()));
    }
    this.scene = scene;
    this.room = room;
    this.progress = progress;
    this.mode = mode;
  }

  prepare(showInput = false) {
    this.view = undefined;
    if (showInput) {
      this.mode.value = LOOP_VARIANTS.indexOf("return");
      this.progress.value = 1;
    }
  }

  configure(view: LoopView, variant: LoopVariant, progress: number, reduced: boolean, lowQuality: boolean) {
    this.view = view;
    this.maxSize = lowQuality ? CONFIG.scrollLoop.TARGET_LOW_MAX_SIZE : CONFIG.scrollLoop.TARGET_MAX_SIZE;
    this.progress.value = progress;
    this.mode.value = reduced ? -1 : LOOP_VARIANTS.indexOf(loopFamily(variant));
  }

  update(renderer: WebGLRenderer, input: WebGLRenderTarget) {
    const view = this.view;
    const page = view?.page.current;
    const surface = view?.surface.current;
    if (!view || !page || !surface) return;
    if (this.mode.value === LOOP_VARIANTS.indexOf("signal") &&
      this.progress.value >= (1 + CONFIG.scrollLoop.LETTER_EXIT) / 2) return;
    this.uniforms.get("uDriftFront")!.value = view.driftFront;
    if (view.imprint) {
      this.uniforms.get("uLetterpress")!.value = view.imprint.capture(renderer, page);
      if (view.imprint.coversRoom) return;
    }
    const size = Math.min(1, this.maxSize / Math.max(input.width, input.height));
    this.room.setSize(Math.round(input.width * size), Math.round(input.height * size));
    const previous = renderer.getRenderTarget();
    const pageVisible = page.visible;
    const surfaceVisible = surface.visible;
    try {
      page.visible = false;
      surface.visible = true;
      view.signal.frameSize.value.set(this.room.width, this.room.height);
      view.signal.heroFrame.value = input.texture;
      renderer.setRenderTarget(this.room);
      renderer.clear();
      renderer.render(this.scene, view.camera);
    } finally {
      view.signal.heroFrame.value = null;
      renderer.setRenderTarget(previous);
      page.visible = pageVisible;
      surface.visible = surfaceVisible;
    }
  }
}
