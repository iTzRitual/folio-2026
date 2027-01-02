import { useContext, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { MathUtils, NoToneMapping } from "three";
import { CONFIG } from "@/config/constants";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import { mobileComposition, portraitDesk } from "@/lib/mobileComposition";
import { useHeroLayout } from "@/context/HeroLayoutContext";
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
import { curlUniforms } from "@/lib/detailsCurl";
import { useProjectPost } from "@/context/WorkPreviewContext";
import { inFront } from "../Collection/catalogue";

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
  const compiled = useRef(false);
  const pipelineRef = useRef<PortfolioEffectPipeline | null>(null);
  const { gl, scene, camera, size, viewport } = useThree();
  const { headerExclusion, scrollBlur, header } = useDebugSettings();
  const layout = useHeroLayout();
  const { inputMode, qualityTier } = useSceneCapabilities();
  const { progressRef, revealProgressRef, loopProgressRef, loopVariant } = useHeroTransition();
  const post = useProjectPost();
  const study = useFolioStudy();
  const desktopStudy = study && !mobileComposition(size.width, size.height, study.device).compact ? study : undefined;
  const loopShader = desktopStudy?.loopShader;
  const passage = desktopStudy || study?.studioEntry ? study?.passage : undefined;
  const sampling = useMemo(() => desktopStudy?.reading?.createSampling(), [desktopStudy]);
  const journey = useContext(SceneJourneyContext);
  const links = loopShader ? journey?.contact?.links : undefined;
  const motion = useSceneMotion();
  const reducedMotion = usePrefersReducedMotion();

  useLayoutEffect(() => {
    const pipeline = new PortfolioEffectPipeline(gl, scene, camera, loopShader?.source, passage?.passes());
    if (loopShader) {
      const { uniforms } = pipeline.loop;
      loopView.imprint = new loopShader.Registration(
        camera, uniforms.get("uTitle")!.value, uniforms.get("uPlate")!.value, uniforms.get("uPrint")!, links,
      );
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
  }, [gl, scene, camera, loopShader, loopView, links, passage]);

  useLayoutEffect(() => {
    redraw?.invalidate();
    pipelineRef.current?.resize(size.width, size.height);
  }, [gl, scene, camera, size.width, size.height, viewport.dpr, redraw, qualityTier, loopShader, passage]);

  useFrame((_, delta) => {
    const pipeline = pipelineRef.current;
    if (!pipeline) return;
    const page = loopView.page.current;
    if (!compiled.current && portraitDesk(size.width, size.height) && page?.getObjectByName("BioPortrait")) {
      const target = gl.getRenderTarget();
      try {
        gl.setRenderTarget(pipeline.composer.inputBuffer);
        gl.compile(page, camera, scene);
        compiled.current = true;
      } finally {
        gl.setRenderTarget(target);
      }
    }
    if (post?.reader.prepare) {
      const target = gl.getRenderTarget();
      try {
        gl.setRenderTarget(pipeline.composer.inputBuffer);
        gl.compile(post.reader.prepare, camera, scene);
        post.reader.prepare = null;
      } finally {
        gl.setRenderTarget(target);
      }
    }
    const article = post?.reader.joined ? post.reader : null;
    if (inFront.has(gl) || (post?.covered() && !article)) {
      redraw?.invalidate();
      return;
    }
    const workstationSurfaceActive = !article && revealProgressRef.current >= CONFIG.workstation.BROWSER_REVEAL_START;
    const looping = loopProgressRef.current > 0 && !isCaseStudyActive();
    const pointerIntensity = !workstationSurfaceActive && inputMode === "fine" ? motion.pointerIntensityRef.current : 0;
    const fullPointer = desktopStudy?.heroAberration === "full" && !!passage?.style;
    const activePointer = desktopStudy?.heroAberration === "full" && (fullPointer || progressRef.current < 1) && pointerIntensity > 0;
    const enabled = !looping && !workstationSurfaceActive && !reducedMotion && (qualityTier !== "low" || activePointer);
    pipeline.header.configure(headerExclusion.strength, headerExclusion.threshold, headerExclusion.softness);
    const effect = pipeline.aberration;
    const taps = inputMode === "coarse" ? CONFIG.customAberration.SCROLL_TAPS_COARSE : CONFIG.customAberration.SCROLL_TAPS;
    effect.setTaps(Math.min(scrollBlur.taps, affordableTaps(size.width, size.height), taps), sampling);
    const aspect = size.width / size.height;
    effect.setGrid(CONFIG.customAberration.COLUMNS, CONFIG.customAberration.COLUMNS / aspect, aspect);
    const reading = desktopStudy?.heroAberration === "reading" ? 1 : MathUtils.smoothstep(progressRef.current, 0, 1);
    const { x, y } = motion.pointerVelocityRef.current;
    const limit = CONFIG.customAberration.READING_POINTER_LIMIT_PX;
    const pointerLimit = fullPointer ? 1 : MathUtils.lerp(1, limit / Math.hypot(limit, x * size.width, y * size.height), reading);
    const gain = pointerLimit * motion.pointerGainRef.current;
    effect.setPointer(
      motion.pointerRef.current,
      pointerIntensity,
      workstationSurfaceActive ? 0 : x * gain,
      workstationSurfaceActive ? 0 : y * gain,
    );
    const intensity = inputMode === "coarse" ? CONFIG.customAberration.SCROLL_INTENSITY_COARSE : 1;
    const split = scrollBlur.split * intensity * MathUtils.lerp(1, CONFIG.customAberration.READING_SPLIT_MULT, reading);
    effect.setScroll(
      workstationSurfaceActive || qualityTier === "low" ? 0 : motion.scrollVelocityRef.current,
      scrollBlur.blur * intensity,
      split,
      scrollBlur.vignetteXWeight,
      scrollBlur.vignetteInner,
      scrollBlur.vignetteOuter,
      scrollBlur.vignetteFloor,
    );
    if (enabled) sampling?.update(layout, header.fontSize, progressRef.current, motion, gain * pointerIntensity, split);
    const autoClear = gl.autoClear;
    const dim = curlUniforms.uCurlDim.value;
    gl.autoClear = true;
    try {
      const preview = previewRef.current;
      if (preview) {
        previewRef.current = null;
        pipeline.setAntialiasingMode("workstation");
        pipeline.setPassageEnabled(false);
        pipeline.loop.prepare(!!passage);
        pipeline.setLoopEnabled(!!loopVariant && !reducedMotion);
        pipeline.setAberrationEnabled(false);
        pipeline.header.setActive(false);
        preview(() => {
          passage?.prepare(camera);
          pipeline.composer.render(0);
          passage?.capture(gl);
          if (passage?.style && !reducedMotion) pipeline.preparePassage();
          if (portraitDesk(size.width, size.height) && !reducedMotion && loopVariant) {
            pipeline.setLoopEnabled(false);
            pipeline.composer.render(0);
          }
        });
      }
      pipeline.setAntialiasingMode(workstationSurfaceActive ? "workstation" : "msaa");
      pipeline.setAberrationEnabled(enabled);
      if (looping && loopVariant) {
        pipeline.loop.configure(loopView, loopVariant, loopProgressRef.current, reducedMotion, qualityTier === "low");
      }
      pipeline.setLoopEnabled(looping);
      const crossing = !looping && !!passage?.active();
      pipeline.setPassageEnabled(crossing);
      pipeline.header.setActive(!workstationSurfaceActive);
      if (crossing && passage?.opaque()) {
        redraw?.invalidate();
        pipeline.renderPassage();
      } else if (redraw && workstationSurfaceActive && !looping && !preview && !crossing) {
        redraw.render(pipeline.composer, camera, delta);
      } else {
        redraw?.invalidate();
        if (article) curlUniforms.uCurlDim.value = article.wash;
        pipeline.composer.render(delta);
      }
    } finally {
      curlUniforms.uCurlDim.value = dim;
      gl.autoClear = autoClear;
    }
  }, 1);

  return null;
}
