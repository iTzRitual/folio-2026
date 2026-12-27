import { useContext, useLayoutEffect, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { MathUtils, NoToneMapping, Uniform, type Texture } from "three";
import { CONFIG } from "@/config/constants";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import { mobileComposition } from "@/lib/mobileComposition";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useSceneCapabilities } from "@/context/SceneCapabilitiesContext";
import { useSceneMotion } from "@/context/SceneMotionContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { HEADER_LAYER } from "./HeaderExclusionEffect";
import type { WorkstationPreview } from "../Workstation/prepareWorkstation";
import { PortfolioEffectPipeline } from "./PortfolioEffectPipeline";
import type { LoopView } from "../Workstation/LoopView";
import type { WorkstationRedraw } from "../Workstation/WorkstationRedraw";
import { isCaseStudyActive } from "@/lib/caseStudyStage";

function affordableTaps(width: number, height: number) {
  const config = CONFIG.customAberration;
  const devicePixels = width * height * config.SCROLL_TAP_DPR_CEILING ** 2;
  return devicePixels <= 0 ? config.SCROLL_TAPS : MathUtils.clamp(
    Math.round(config.SCROLL_TAPS * config.SCROLL_TAP_PIXEL_BUDGET / devicePixels),
    config.SCROLL_TAPS_MIN,
    config.SCROLL_TAPS,
  );
}

export function PortfolioEffects({ previewRef, loopView, redraw }: {
  previewRef: RefObject<WorkstationPreview | null>;
  loopView: LoopView;
  redraw: WorkstationRedraw | null;
}) {
  const pipelineRef = useRef<PortfolioEffectPipeline | null>(null);
  const { gl, scene, camera, size, viewport } = useThree();
  const { headerExclusion, scrollBlur } = useDebugSettings();
  const { inputMode, qualityTier } = useSceneCapabilities();
  const { progressRef, revealProgressRef, loopProgressRef, loopVariant } = useHeroTransition();
  const study = useFolioStudy();
  const loopShader = study?.loopShader && !mobileComposition(size.width, size.height).compact ? study.loopShader : undefined;
  const links = useContext(SceneJourneyContext)?.contact?.links;
  const motion = useSceneMotion();
  const reducedMotion = usePrefersReducedMotion();

  useLayoutEffect(() => {
    const pipeline = new PortfolioEffectPipeline(gl, scene, camera, loopShader);
    if (loopShader) {
      const print = new Uniform<Texture | null>(null);
      pipeline.loop.uniforms.set("uPrint", print);
      pipeline.loop.dispatchEvent({ type: "change" });
      void import("../FolioStudies/Imprint/registration").then(({ ImprintRegistration }) => {
        if (pipelineRef.current !== pipeline) return;
        loopView.imprint = new ImprintRegistration(
          camera, pipeline.loop.uniforms.get("uTitle")!.value, pipeline.loop.uniforms.get("uPlate")!.value, print, links,
        );
      });
    }
    pipelineRef.current = pipeline;
    const toneMapping = gl.toneMapping;
    const mask = camera.layers.mask;
    gl.toneMapping = NoToneMapping;
    camera.layers.disable(HEADER_LAYER);
    return () => {
      if (loopShader) {
        loopView.imprint?.dispose();
        loopView.imprint = undefined;
      }
      pipelineRef.current = null;
      gl.toneMapping = toneMapping;
      camera.layers.mask = mask;
      pipeline.dispose();
    };
  }, [gl, scene, camera, loopShader, loopView, links]);

  useLayoutEffect(() => {
    redraw?.invalidate();
    pipelineRef.current?.resize(size.width, size.height);
  }, [gl, scene, camera, size.width, size.height, viewport.dpr, redraw, qualityTier, loopShader]);

  useFrame((_, delta) => {
    const pipeline = pipelineRef.current;
    if (!pipeline) return;
    const workstationSurfaceActive = revealProgressRef.current >= CONFIG.workstation.BROWSER_REVEAL_START;
    const looping = loopProgressRef.current > 0 && !isCaseStudyActive();
    const enabled = !looping && !workstationSurfaceActive && qualityTier !== "low" && !reducedMotion;
    pipeline.header.configure(headerExclusion.strength, headerExclusion.threshold, headerExclusion.softness);
    const effect = pipeline.aberration;
    effect.setTaps(Math.min(scrollBlur.taps, affordableTaps(size.width, size.height), inputMode === "coarse" ? CONFIG.customAberration.SCROLL_TAPS_COARSE : CONFIG.customAberration.SCROLL_TAPS));
    const aspect = size.width / size.height;
    effect.setGrid(CONFIG.customAberration.COLUMNS, CONFIG.customAberration.COLUMNS / aspect, aspect);
    const reading = MathUtils.smoothstep(progressRef.current, 0, 1);
    const { x, y } = motion.pointerVelocityRef.current;
    const limit = CONFIG.customAberration.READING_POINTER_LIMIT_PX;
    const gain = MathUtils.lerp(1, limit / Math.hypot(limit, x * size.width, y * size.height), reading);
    effect.setPointer(
      motion.pointerRef.current,
      !workstationSurfaceActive && inputMode === "fine" ? motion.pointerIntensityRef.current : 0,
      workstationSurfaceActive ? 0 : x * gain,
      workstationSurfaceActive ? 0 : y * gain,
    );
    const intensity = inputMode === "coarse" ? CONFIG.customAberration.SCROLL_INTENSITY_COARSE : 1;
    effect.setScroll(
      workstationSurfaceActive ? 0 : motion.scrollVelocityRef.current,
      scrollBlur.blur * intensity,
      scrollBlur.split * intensity * MathUtils.lerp(1, CONFIG.customAberration.READING_SPLIT_MULT, reading),
      scrollBlur.vignetteXWeight,
      scrollBlur.vignetteInner,
      scrollBlur.vignetteOuter,
      scrollBlur.vignetteFloor,
    );
    const autoClear = gl.autoClear;
    gl.autoClear = true;
    try {
      const preview = previewRef.current;
      if (preview) {
        previewRef.current = null;
        pipeline.setAntialiasingMode("workstation");
        pipeline.loop.prepare();
        pipeline.setLoopEnabled(!!loopVariant && !reducedMotion);
        pipeline.setAberrationEnabled(false);
        pipeline.header.setActive(false);
        preview(() => pipeline.composer.render(0));
      }
      pipeline.setAntialiasingMode(workstationSurfaceActive ? "workstation" : "msaa");
      pipeline.setAberrationEnabled(enabled);
      if (looping && loopVariant) {
        pipeline.loop.configure(loopView, loopVariant, loopProgressRef.current, reducedMotion, qualityTier === "low");
      }
      pipeline.setLoopEnabled(looping);
      pipeline.header.setActive(!workstationSurfaceActive);
      if (redraw && workstationSurfaceActive && !looping && !preview) {
        redraw.render(pipeline.composer, camera, delta);
      } else {
        redraw?.invalidate();
        pipeline.composer.render(delta);
      }
    } finally {
      gl.autoClear = autoClear;
    }
  }, 1);

  return null;
}
