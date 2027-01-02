"use client";

import { Canvas, flushSync as flushScene, useFrame, useLoader, useThree } from "@react-three/fiber";
import { flushSync as flushCanvas } from "react-dom";
import { Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type Group, PMREMGenerator, WebGLRenderer, type WebGLRendererParameters } from "three";
import Model from "./Model";
import { HeroText } from "./HeroText";
import { Header } from "./Header";
import { HeroLayoutProvider } from "../context/HeroLayoutProvider";
import { PortfolioEffects } from "./Effects/PortfolioEffects";
import { Stats, PerformanceMonitor, useEnvironment, useGLTF, useProgress, useTexture } from "@react-three/drei";
import { Details } from "./Details";
import { PortfolioEnd, SectionNavigation } from "./SectionNavigation";
import { CurlEdgeFade } from "./DetailsScene/CurlEdgeFade";
import { CaseStudyScene } from "./DetailsScene/CaseStudyScene";
import { HeroTransitionProvider } from "../context/HeroTransitionProvider";
import { ProjectHoverProvider } from "../context/ProjectHoverContext";
import { CaseStudyProvider } from "../context/CaseStudyContext";
import { ThemeSweep } from "./ThemeSweep";
import { ThemeBridge, type ThemeContextValue } from "@/context/ThemeContext";
import { DebugSettingsBridge } from "@/context/DebugSettingsContext";
import type { DebugSettings } from "@/config/debugSettings";
import type { BioVariant } from "@/data/content";
import { SceneCapabilitiesProvider } from "@/context/SceneCapabilitiesContext";
import type {
  SceneInputMode,
  SceneQualityTier,
} from "@/lib/responsiveScene";
import { WorkstationTextureLoader } from "./Workstation/WorkstationTextureLoader";
import type { WorkstationPreview } from "./Workstation/prepareWorkstation";
import { Wayfinding } from "./Wayfinding";
import { createStudioNavigation, WorkstationScene } from "./WorkstationScene";
import { HiddenOverlayRoot } from "./PortfolioHtml";
import { useStudioLoading } from "./Workstation/useStudioLoading";
import { deferStudio } from "@/lib/studioLoading";
import { WorkstationRedraw } from "./Workstation/WorkstationRedraw";
import { LoopView } from "./Workstation/LoopView";
import { GamingContext, GamingLayer, useGaming } from "./Workstation/Gaming";
import type { LoopVariant } from "@/lib/scrollLoop";
import { CONFIG } from "@/config/constants";
import { useStableSceneViewport } from "@/hooks/useStableSceneViewport";
import { SceneMotionProvider } from "@/context/SceneMotionContext";
import { SceneVisibilityContext } from "@/context/SceneVisibilityContext";
import { OrbitSignalContext, useOrbitSignal } from "@/context/OrbitSignalContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { PhoneReveal } from "./Mobile/PhoneReveal";
import { portraitDesk } from "@/lib/mobileComposition";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import { bioImage, educationData, experienceData, fallbackContent, thesisAppendix } from "@/data/content";
import { LINK_ARROW_URL } from "@/hooks/useColorTexture";
import { preloadSleeve } from "./RecordContact/Sleeve";
import { preloadWindow } from "./WindowLandscape";

const dprByTier = {
  low: CONFIG.performanceMonitor.LOW_DPR,
  balanced: CONFIG.performanceMonitor.BALANCED_DPR,
  high: CONFIG.performanceMonitor.HIGH_DPR,
} satisfies Record<SceneQualityTier, number>;

const W = CONFIG.workstation;
const roomModels = [
  W.KEYBOARD_MODEL_URL, W.DESK_MODEL_URL, W.TURNTABLE_MODEL_URL, W.SPEAKER_MODEL_URL,
  W.CABINET_MODEL_URL, W.SKATEBOARD_MODEL_URL,
  W.MOUSE_MODEL_URL, W.MOUSE_PAD_MODEL_URL, W.WINDOW_MODEL_URL,
];

if (typeof window !== "undefined") {
  useGLTF.preload(CONFIG.model.MODEL_URL);
  useTexture.preload(LINK_ARROW_URL);
  useTexture.preload(bioImage.src);
  for (const job of experienceData) if ("logo" in job) useTexture.preload(job.logo);
  for (const thesis of educationData) {
    useTexture.preload(`/theses/${thesis.id}.webp`);
    useTexture.preload(`/theses/${thesis.id}-next.webp`);
  }
  useTexture.preload(thesisAppendix.project.preview);
  useEnvironment.preload({ files: CONFIG.workstation.ENVIRONMENT_URL });
  if (!deferStudio()) preloadRoom();
}

function preloadRoom() {
  useGLTF.preload(W.CRT_MODEL_URL);
  if (portraitDesk(window.innerWidth, window.innerHeight)) {
    useGLTF.preload(CONFIG.mobile.DESK.HEADPHONES_URL);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      useGLTF.preload(CONFIG.mobile.PHONE.MODEL_URL);
    }
  } else {
    useGLTF.preload(W.HEADPHONES_MODEL_URL);
    useGLTF.preload(W.CONTROLLER_MODEL_URL);
  }
  if (W.LIGHTING_MODE === "day") useLoader.preload(WorkstationTextureLoader, CONFIG.mobile.DESK.FLOOR_URL);
  for (const url of roomModels) useGLTF.preload(url);
  if (W.ENERGY_CAN_VISIBLE) useGLTF.preload(W.ENERGY_CAN_MODEL_URL);
  useLoader.preload(WorkstationTextureLoader, [W.ARTWORK_PORTRAIT_URL, W.ARTWORK_RONALDO_URL]);
  useLoader.preload(WorkstationTextureLoader, W.RECORD_COVER_URL);
  if (W.LEVITATING_LAMP.VISIBLE) useLoader.preload(WorkstationTextureLoader, W.LEVITATING_LAMP.WOOD_URL);
}

function StudioEnvironment() {
  const gl = useThree(state => state.gl);
  const scene = useThree(state => state.scene);
  const environment = useEnvironment({ files: W.ENVIRONMENT_URL });
  useLayoutEffect(() => {
    const generator = new PMREMGenerator(gl);
    try {
      const target = generator.fromEquirectangular(environment);
      const previous = scene.environment;
      scene.environment = target.texture;
      return () => {
        scene.environment = previous;
        target.dispose();
      };
    } finally {
      generator.dispose();
    }
  }, [gl, scene, environment]);
  useEffect(() => () => environment.dispose(), [environment]);
  return null;
}

function SceneReady({ onReady }: { onReady: () => void }) {
  const reported = useRef(false);
  useFrame(() => {
    if (!reported.current) {
      reported.current = true;
      onReady();
    }
  }, 2);
  return null;
}

function SceneContent({
  isDebug,
  redraw,
  loadStudio,
  startAnimation,
  onWorkstationProgress,
  bioVariant,
  detailsOverflowViewports,
  loopVariant,
  onReady,
  onFailure,
}: {
  isDebug: boolean;
  redraw: WorkstationRedraw | null;
  loadStudio: boolean;
  startAnimation: boolean;
  onWorkstationProgress?: (progress: number) => void;
  bioVariant: BioVariant;
  detailsOverflowViewports: number;
  loopVariant?: LoopVariant;
  onReady: () => void;
  onFailure: (error: unknown) => void;
}) {
  useStableSceneViewport();
  const journey = useContext(SceneJourneyContext);
  const [navigation] = useState(createStudioNavigation);
  const workstationReady = useRef(false);
  const hiddenOverlayRoot = useRef<HTMLElement | null>(null);
  const page = useRef<Group>(null);
  const reduced = usePrefersReducedMotion();
  const mobile = useThree(state => portraitDesk(state.size.width, state.size.height));
  const workstationPreview = useRef<WorkstationPreview | null>(null);
  const loopView = useMemo(() => new LoopView(), []);
  const { page: pageRoot, surface: room } = loopView;

  return (
    <HeroLayoutProvider startAnimation={startAnimation}>
      <HeroTransitionProvider
        workstationReady={workstationReady}
        detailsOverflowViewports={detailsOverflowViewports}
        loopVariant={loopVariant}
      >
        <SceneMotionProvider>
          <ProjectHoverProvider>
            <CaseStudyProvider>
              <ThemeSweep />
              <StudioEnvironment />

              {journey?.contact && journey.visit && (
                <Wayfinding room={room} framing={navigation.framing} onPortfolio={keyboard => navigation.home?.(keyboard)} />
              )}
              {loadStudio && (
                <Suspense fallback={null}>
                  <WorkstationScene navigation={navigation} hiddenOverlayRoot={hiddenOverlayRoot} readyRef={workstationReady}
                    previewRef={workstationPreview} loopView={loopView} redraw={redraw}
                    onProgress={onWorkstationProgress} onFailure={onFailure} />
                </Suspense>
              )}
              <group ref={pageRoot}>
                <HiddenOverlayRoot value={hiddenOverlayRoot}>
                  <Suspense fallback={null}>
                    <group ref={page}>
                      <directionalLight intensity={3} position={[0, 3, 2]} />
                      <Model isDebug={isDebug} />
                      <Header />
                      <HeroText />
                      <Details bioVariant={bioVariant} />
                      <CurlEdgeFade />
                      <CaseStudyScene />
                    </group>
                    <SceneReady onReady={onReady} />
                  </Suspense>
                </HiddenOverlayRoot>
              </group>
              {loadStudio && reduced && mobile && (
                <Suspense fallback={null}>
                  <PhoneReveal still={page} scale={2} />
                </Suspense>
              )}
              <PortfolioEffects previewRef={workstationPreview} loopView={loopView} redraw={redraw} />
            </CaseStudyProvider>
          </ProjectHoverProvider>
        </SceneMotionProvider>
      </HeroTransitionProvider>
    </HeroLayoutProvider>
  );
}

export default function Scene({
  interactive = false,
  portfolioOnly = false,
  startAnimation,
  onWorkstationProgress,
  onAssetProgress,
  inputMode,
  detailsOverflowViewports,
  loopVariant,
  isDebug,
  bioVariant,
  themeContext,
  debugSettings,
  onFailure,
  onReady,
}: {
  startAnimation: boolean;
  onWorkstationProgress?: (progress: number) => void;
  interactive?: boolean;
  portfolioOnly?: boolean;
  onAssetProgress?: (progress: number) => void;
  inputMode: SceneInputMode;
  detailsOverflowViewports: number;
  loopVariant?: LoopVariant;
  isDebug: boolean;
  bioVariant: BioVariant;
  themeContext: ThemeContextValue;
  debugSettings: DebugSettings;
  onFailure: (error: unknown) => void;
  onReady: () => void;
}) {
  const eventWrapperRef = useRef<HTMLDivElement>(null!);
  const { gaming, phase, active, suspended } = useGaming(eventWrapperRef);
  const sceneVisible = useContext(SceneVisibilityContext);
  const journey = useContext(SceneJourneyContext);
  const { lighting } = debugSettings;
  const studio = useStudioLoading(interactive, portfolioOnly, onWorkstationProgress);
  useEffect(() => {
    if (!studio.requested) return;
    preloadRoom();
    if (journey?.skyline) useLoader.preload(WorkstationTextureLoader, W.WINDOW_VIEW.url);
    else preloadWindow(lighting);
    if (journey?.contact) preloadSleeve(Boolean(journey.contact.messages));
  }, [journey, lighting, studio.requested]);

  useEffect(() => {
    if (startAnimation || !onAssetProgress) return;
    const report = ({ loaded, total }: ReturnType<typeof useProgress.getState>) => {
      if (total > 0) onAssetProgress(loaded / total);
    };
    report(useProgress.getState());
    return useProgress.subscribe(report);
  }, [onAssetProgress, startAnimation]);
  const orbitSignal = useOrbitSignal();
  const createRenderer = useCallback((parameters: WebGLRendererParameters) => {
    try {
      const renderer = new WebGLRenderer({
        ...parameters,
        // EffectComposer renders into its own targets, so MSAA on the default
        // framebuffer is paid for and then discarded.
        antialias: false,
        powerPreference: "high-performance",
      });
      renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production" || isDebug;
      return renderer;
    } catch (error) {
      onFailure(error);
      throw error;
    }
  }, [isDebug, onFailure]);
  useEffect(() => {
    const container = eventWrapperRef.current;
    const onContextLost = (event: Event) => {
      event.preventDefault();
      onFailure(new Error("Portfolio WebGL context lost"));
    };
    container.addEventListener("webglcontextlost", onContextLost, { capture: true });
    return () => container.removeEventListener("webglcontextlost", onContextLost, { capture: true });
  }, [onFailure]);

  const [qualityTier, setQualityTier] = useState<SceneQualityTier>("balanced");
  const qualityTierRef = useRef<SceneQualityTier>("balanced");
  const lastQualityChangeRef = useRef(0);
  const redraw = useMemo(() => isDebug ? null : new WorkstationRedraw(), [isDebug]);

  const changeQuality = (
    direction: "incline" | "decline",
    cooldown: number,
  ) => {
    const now = performance.now();
    if (now - lastQualityChangeRef.current < cooldown) return;
    if (direction === "incline" && redraw && !redraw.canRaiseQuality(now)) return;

    const current = qualityTierRef.current;
    const next: SceneQualityTier =
      direction === "decline"
        ? current === "high"
          ? "balanced"
          : "low"
        : current === "low"
          ? "balanced"
          : "high";

    if (next === current) return;

    qualityTierRef.current = next;
    lastQualityChangeRef.current = now;
    if (dprByTier[current] === dprByTier[next]) {
      setQualityTier(next);
      return;
    }

    flushScene(() => flushCanvas(() => setQualityTier(next)));
  };

  return <GamingContext value={gaming}>
    <div
      ref={eventWrapperRef}
      data-studio-status={studio.ready ? "ready" : studio.requested ? "loading" : "idle"}
      inert={active}
      data-gaming={active || undefined}
      className="absolute inset-0 w-full h-full overflow-clip"
      style={{ touchAction: inputMode === "coarse" ? "pan-y pinch-zoom" : "auto" }}
    >
      <SectionNavigation />
      {studio.waiting && (
        <div role="status" className="fixed bottom-[8dvh] inset-x-0 z-10 text-center font-karla pointer-events-none">
          <span className="bg-(--bg) text-(--text-primary) px-4 py-2">{fallbackContent.studio}</span>
        </div>
      )}
      <Canvas
        className="bg-transparent workstation-canvas"
        key="main-canvas"
        frameloop={suspended ? "never" : startAnimation && sceneVisible ? "always" : "demand"}
        eventSource={eventWrapperRef}
        eventPrefix="client"
        dpr={dprByTier[qualityTier]}
        camera={{
          fov: CONFIG.scene.CAMERA_FOV,
          position: [0, 0, CONFIG.scene.CAMERA_REST_Z],
        }}
        gl={createRenderer}
        onCreated={(state) => {
          state.gl.localClippingEnabled = true;
        }}
      >
        <PerformanceMonitor
          bounds={() => [
            CONFIG.performanceMonitor.LOWER_FPS,
            CONFIG.performanceMonitor.UPPER_FPS,
          ]}
          step={1}
          onDecline={() => {
            changeQuality(
              "decline",
              CONFIG.performanceMonitor.DECLINE_COOLDOWN_MS,
            );
          }}
          onIncline={() => {
            changeQuality(
              "incline",
              CONFIG.performanceMonitor.INCLINE_COOLDOWN_MS,
            );
          }}
          flipflops={Infinity}
        />
        <SceneCapabilitiesProvider
          inputMode={inputMode}
          qualityTier={qualityTier}
        >
          <ThemeBridge value={themeContext}>
            <DebugSettingsBridge value={debugSettings}>
              <OrbitSignalContext.Provider value={orbitSignal}>
                <SceneContent
                  isDebug={isDebug}
                  redraw={redraw}
                  startAnimation={startAnimation}
                  loadStudio={studio.requested}
                  onWorkstationProgress={studio.progress}
                  bioVariant={bioVariant}
                  detailsOverflowViewports={detailsOverflowViewports}
                  loopVariant={loopVariant}
                  onReady={onReady}
                  onFailure={onFailure}
                />
              </OrbitSignalContext.Provider>
            </DebugSettingsBridge>
          </ThemeBridge>
        </SceneCapabilitiesProvider>
        {isDebug && <Stats />}
      </Canvas>
    </div>
    {!active && <PortfolioEnd />}
    <GamingLayer phase={phase} overflow={detailsOverflowViewports} />
  </GamingContext>;
}
