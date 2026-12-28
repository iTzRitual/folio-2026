import { EffectComposer, EffectPass, RenderPass, type ShaderPass, SMAAEffect, SMAAPreset } from "postprocessing";
import { HalfFloatType, type Camera, type Scene, type WebGLRenderer, type WebGLRenderTarget } from "three";
import { CONFIG } from "@/config/constants";
import { CustomAberrationEffect } from "./CustomAberrationEffect";
import { HeaderExclusionEffect } from "./HeaderExclusionEffect";
import { ScrollLoopEffect } from "./ScrollLoopEffect";

export function selectAntialiasingSamples(colorSamples: Iterable<number>, depthSamples: Iterable<number>, budget: number = CONFIG.antialiasing.MSAA_SAMPLES) {
  const depth = new Set(depthSamples);
  return Math.max(0, ...Array.from(colorSamples).filter(samples =>
    samples > 1 && samples <= budget && depth.has(samples),
  ));
}

export class PortfolioEffectPipeline {
  readonly composer: EffectComposer;
  readonly header: HeaderExclusionEffect;
  readonly aberration: CustomAberrationEffect;
  readonly loop: ScrollLoopEffect;
  readonly antialiasing: SMAAEffect;
  private readonly headerPass: EffectPass;
  private readonly aberrationPass: EffectPass;
  private readonly loopPass: EffectPass;
  private readonly antialiasingPass: EffectPass;
  private readonly passagePasses: ShaderPass[] = [];
  private readonly multisampling: number;
  private readonly workstationMultisampling: number;
  private readonly inputBuffers = new Map<number, WebGLRenderTarget>();
  private readonly renderer: WebGLRenderer;
  private readonly autoClear: boolean;
  private disposed = false;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera, loopShader?: string, passage?: { view: ShaderPass; focus?: ShaderPass }) {
    this.renderer = renderer;
    this.autoClear = renderer.autoClear;
    const context = renderer.getContext() as WebGL2RenderingContext;
    const colorSamples: Int32Array = context.getInternalformatParameter(context.RENDERBUFFER, context.RGBA16F, context.SAMPLES);
    const depthSamples: Int32Array = context.getInternalformatParameter(context.RENDERBUFFER, context.DEPTH_COMPONENT24, context.SAMPLES);
    this.workstationMultisampling = selectAntialiasingSamples(colorSamples, depthSamples, CONFIG.antialiasing.WORKSTATION_MSAA_SAMPLES);
    this.multisampling = selectAntialiasingSamples(colorSamples, depthSamples) || this.workstationMultisampling;
    this.header = new HeaderExclusionEffect(scene, camera);
    this.aberration = new CustomAberrationEffect();
    this.loop = new ScrollLoopEffect(scene, loopShader);
    this.antialiasing = new SMAAEffect({ preset: SMAAPreset[CONFIG.antialiasing.SMAA_PRESET] });
    this.headerPass = new EffectPass(camera, this.header);
    this.aberrationPass = new EffectPass(camera, this.aberration);
    this.loopPass = new EffectPass(camera, this.loop);
    this.loopPass.enabled = false;
    this.composer = new EffectComposer(renderer, { multisampling: this.multisampling, frameBufferType: HalfFloatType });
    this.composer.inputBuffer.resolveDepthBuffer = false;
    this.composer.outputBuffer.samples = 0;
    this.inputBuffers.set(this.multisampling, this.composer.inputBuffer);
    this.composer.autoRenderToScreen = false;
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(this.headerPass);
    this.composer.addPass(this.aberrationPass);
    this.composer.addPass(this.loopPass);
    this.antialiasingPass = new EffectPass(camera, this.antialiasing);
    this.composer.addPass(this.antialiasingPass);
    if (passage) {
      this.passagePasses.push(passage.view);
      if (passage.focus) this.passagePasses.push(passage.focus);
      for (const pass of this.passagePasses) {
        pass.enabled = false;
        this.composer.addPass(pass);
      }
      this.passagePasses[this.passagePasses.length - 1].renderToScreen = true;
    }
    this.setAntialiasingMode("msaa");
    this.setAberrationEnabled(true);
  }

  resize(width: number, height: number) {
    this.composer.setSize(width, height);
    const active = this.composer.inputBuffer;
    for (const target of this.inputBuffers.values()) {
      if (target !== active && (target.width !== active.width || target.height !== active.height)) {
        target.setSize(active.width, active.height);
        this.renderer.initRenderTarget(target);
      }
    }
  }

  setAberrationEnabled(enabled: boolean) {
    this.aberrationPass.enabled = enabled;
    this.updateOutput();
  }

  setLoopEnabled(enabled: boolean) {
    this.loopPass.enabled = enabled;
    this.updateOutput();
  }

  setPassageEnabled(enabled: boolean) {
    if (!this.passagePasses.length || this.passagePasses[0].enabled === enabled) return;
    for (const pass of this.passagePasses) pass.enabled = enabled;
    this.updateOutput();
  }

  preparePassage() {
    const { inputBuffer, outputBuffer } = this.composer;
    const header = this.headerPass.renderToScreen;
    const aberration = this.aberrationPass.renderToScreen;
    const previous = this.renderer.getRenderTarget();
    try {
      if (!header) {
        this.headerPass.renderToScreen = true;
        this.headerPass.render(this.renderer, inputBuffer, outputBuffer, 0);
      }
      this.aberrationPass.renderToScreen = false;
      this.aberrationPass.render(this.renderer, inputBuffer, outputBuffer, 0);
      this.renderPassage();
    } finally {
      this.headerPass.renderToScreen = header;
      this.aberrationPass.renderToScreen = aberration;
      this.renderer.setRenderTarget(previous);
    }
  }

  renderPassage() {
    let input = this.composer.inputBuffer;
    let output = this.composer.outputBuffer;
    for (const pass of this.passagePasses) {
      pass.render(this.renderer, input, output);
      [input, output] = [output, input];
    }
  }

  setAntialiasingMode(mode: "msaa" | "smaa" | "workstation") {
    const samples = mode === "workstation" ? this.workstationMultisampling : mode === "msaa" ? this.multisampling : 0;
    if (this.composer.multisampling !== samples) {
      const current = this.composer.inputBuffer;
      let target = this.inputBuffers.get(samples);
      if (!target) {
        target = current.clone();
        target.samples = samples;
        this.inputBuffers.set(samples, target);
      }
      target.setSize(current.width, current.height);
      this.composer.inputBuffer = target;
    }
    this.antialiasingPass.enabled = samples === 0;
    this.updateOutput();
  }

  private updateOutput() {
    const last = this.passagePasses[0]?.enabled ? this.passagePasses[0]
      : this.antialiasingPass.enabled ? this.antialiasingPass
      : this.loopPass.enabled ? this.loopPass
      : this.aberrationPass.enabled ? this.aberrationPass
      : this.headerPass;
    this.headerPass.renderToScreen = last === this.headerPass;
    this.aberrationPass.renderToScreen = last === this.aberrationPass;
    this.loopPass.renderToScreen = last === this.loopPass;
    this.antialiasingPass.renderToScreen = last === this.antialiasingPass;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const target of this.inputBuffers.values()) {
      if (target !== this.composer.inputBuffer) target.dispose();
    }
    this.inputBuffers.clear();
    this.composer.dispose();
    this.renderer.autoClear = this.autoClear;
  }
}
