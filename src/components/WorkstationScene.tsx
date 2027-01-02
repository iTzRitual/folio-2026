"use client";

import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject, type ReactNode } from "react";
import * as THREE from "three";
import { CONFIG } from "@/config/constants";
import { MonitorLogin } from "./Mobile/MonitorLogin";
import { MonitorFocus } from "./Mobile/MonitorFocus";
import { Wayfinding } from "./Wayfinding";
import { RecordCollection } from "./Collection/RecordCollection";
import { SpeakerControls } from "./Workstation/SpeakerControls";
import { DeskFocus } from "./Workstation/DeskFocus";
import { MonitorKeyboard } from "./Workstation/MonitorKeyboard";
import { desktopGameAt, drawGameStrip, gameCanvas, loadGameArtwork, shortcutLayout } from "@/lib/desktopGames";
import { pageFrame } from "@/lib/crtApps/edition";
import type { Toolbox } from "@/lib/crtApps/toolbox";
import { isCanvasApp } from "@/lib/crtApps/state";
import { SceneHints } from "./Workstation/Discovery/SceneHints";
import { discovered } from "@/lib/sceneHints";
import { PhoneReveal } from "./Mobile/PhoneReveal";
import { workstationReveal } from "@/lib/phoneReveal";
import { portraitDesk } from "@/lib/mobileComposition";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import type { DesktopFocus } from "@/lib/desktopFocus";
import { isCaseStudyActive } from "@/lib/caseStudyStage";
import { rootScrollLock } from "@/lib/rootScrollLock";
import { useSceneCapabilities } from "@/context/SceneCapabilitiesContext";
import { SceneJourneyContext, type ReadingDestination } from "@/context/SceneJourneyContext";
import { useSceneMotion } from "@/context/SceneMotionContext";
import { useTheme } from "@/context/ThemeContext";
import { createWorkstationScrollbarController } from "@/lib/workstationScrollbar";
import {
  WorkstationDesktop,
  windowDockId,
  type DesktopPresentation,
  type DesktopReturn,
  type WindowAppId,
} from "@/lib/workstationDesktop";
import {
  drawVSCodeRenderer,
  handleVSCodeClick,
  handleVSCodeWheel,
  restoreVSCodeSession,
  setVSCodeLoadError,
  setVSCodeSources,
  updateVSCodeHover,
} from "@/lib/vscodeRenderer";
import {
  loadSourceManifest,
  refreshSourceManifest,
  type SourceManifest,
} from "@/lib/sourceManifest";
import { createMonitorState, monitorHasSignal } from "@/lib/monitorState";
import { CRTMonitor } from "./CRTMonitor";
import {
  createWorkstationCameraPath,
  focusDesktopMonitor,
  frameMobileMonitor,
  mobileMonitorWidth,
  workstationCameraProgress,
} from "@/lib/workstationFrame";
import { applyPointerCamera, bindPointerCameraInput, createPointerCameraRuntime } from "@/lib/pointerCamera";
import { scheduleWork, warmWorkstation, type WorkstationPreview } from "./Workstation/prepareWorkstation";
import { WorkstationTextureLoader } from "./Workstation/WorkstationTextureLoader";
import { PortfolioCapture } from "./Workstation/PortfolioCapture";
import { useGamingController } from "./Workstation/Gaming";
import { GamingSignal } from "./Workstation/GamingSignal";
import type { LoopView } from "./Workstation/LoopView";
import type { WorkstationRedraw } from "./Workstation/WorkstationRedraw";
import { StudioRoom } from "./Workstation/StudioRoom";
import { WorkstationEnvironment } from "./WorkstationEnvironment";
import { HiddenOverlayRoot } from "./PortfolioHtml";
import {
  CRTDisplay,
  type CRTDisplayHandle,
} from "./CRTDisplay";
import {
  PlayStationSignal,
  type PlayStationSignalHandle,
} from "./PlayStationSignal";
import { createCRTGeometry, crtMorph, getCRTReferenceFrame } from "@/lib/crtScreen";
import {
  WORKSTATION_WALLPAPER_SRC,
  affordableAberrationTaps,
  configureGenieGeometry,
  configurePageAberrationMaterial,
  createPageAberrationMaterial,
  createPlaneGeometry,
  createWindowChromeMaterial,
  drawToolbar,
  easeInOutQuint,
  getBrowserControlHit,
  getDockHoveredIndex,
  getDockItemBounds,
  getToolbarHit,
  getToolbarMenuItems,
  isThemeToggleHit,
  setDockAppRunning,
  setGeniePresentation,
  updateDockRenderer,
  updateToolbarRenderer,
  type GenieUniforms,
} from "@/lib/virtualDesktop";

export function WorkstationScene({ children, readyRef, previewRef, loopView, redraw, onProgress, onFailure }: {
  children: ReactNode;
  loopView: LoopView;
  redraw: WorkstationRedraw | null;
  readyRef: RefObject<boolean>;
  previewRef: RefObject<WorkstationPreview | null>;
  onProgress?: (progress: number) => void;
  onFailure: (error: unknown) => void;
}) {
  const roomRef = useRef<THREE.Group>(null);
  const monitorState = useMemo(createMonitorState, []);
  const { scene: crtModel } = useGLTF(CONFIG.workstation.CRT_MODEL_URL);
  const crtFrame = useMemo(() => getCRTReferenceFrame(crtModel), [crtModel]);
  const {
    viewport,
    size: layoutSize,
    leftX,
    rightX,
  } = useHeroLayout();
  const { revealProgressRef, loopProgressRef, loopVariant } = useHeroTransition();
  const { passage, studioEntry } = useFolioStudy() ?? {};
  const { scrollVelocityRef, scrollSpeedRef } = useSceneMotion();
  const { camera, gl, scene, size, invalidate } = useThree();
  if (!(camera instanceof THREE.PerspectiveCamera)) {
    throw new Error("The workstation scene requires a perspective camera");
  }
  const prefersReducedMotion = usePrefersReducedMotion();
  const settings = useDebugSettings();
  const portrait = portraitDesk(size.width, size.height);
  const { scrollBlur: scroll } = settings;
  const phoneApps = portrait && Math.min(size.width, size.height) < CONFIG.mobile.STUDIO.COLUMN_WIDTH;
  const desktop = useMemo(() => portrait ? {
    ...settings.desktop,
    compact: true,
    phoneApps,
    safariChromeScale: CONFIG.mobile.DESK.CHROME_SCALE,
    dockScale: CONFIG.mobile.DESK.DOCK_SCALE,
    dockMagnification: 0,
  } : settings.desktop, [portrait, phoneApps, settings.desktop]);
  const waitingForMonitor = useRef(false);
  const blockedPress = useRef(false);
  const pressFocus = useRef<Element | null>(null);
  const tilePress = useRef<{
    tools: Toolbox; pointer: number; index: number; x: number; y: number;
    origin: { x: number; y: number }; moved: boolean;
  } | null>(null);
  const galleryPress = useRef<{ pointer: number; x: number; y: number; origin: number; stride: number } | null>(null);
  const consumedPress = useRef(false);
  const previousPortrait = useRef(portrait);
  const [panelOpen, setPanel] = useState(false);
  const framing = useRef({
    active: false, focused: false, zoom: 0, time: 0, ride: undefined as ((keyboard: boolean) => void) | undefined, openCode: false, controls: false,
    height: Number(CONFIG.workstation.TV_FOCUS.SCREEN_HEIGHT), panel: 0,
  });
  const setPanelOpen = useCallback((open: boolean) => {
    framing.current.controls = open;
    setPanel(open);
  }, []);
  const resizeMonitor = useCallback((height: number) => {
    framing.current.height = height;
    setPanelOpen(false);
  }, [setPanelOpen]);
  const focusMonitor = useCallback((focused: boolean, code = false, controls = false) => {
    if (focused && !framing.current.active) return;
    if (focused && portrait) discovered.mark("screen");
    framing.current.focused = focused;
    framing.current.openCode = focused && code;
    if (focused) {
      if (!framing.current.zoom) framing.current.panel = Number(controls);
      setPanelOpen(controls);
    }
    if (focused && !controls && !monitorState.power) monitorState.power = true;
  }, [monitorState, portrait, setPanelOpen]);
  const { inputMode, qualityTier } = useSceneCapabilities();
  const { theme, setTheme } = useTheme();
  const { page: pageGroupRef, surface: surfaceGroupRef } = loopView;
  const windowGroupRef = useRef<THREE.Group>(null);
  const appWindowGroupRef = useRef<THREE.Group>(null);
  const skippedFolio = useRef(false);
  const appLayer = useRef<WindowAppId | null>(null);
  const gameStrip = shortcutLayout(phoneApps);
  const shortcuts = useMemo(() => {
    const ctx = gameCanvas();
    drawGameStrip(ctx);
    const texture = new THREE.CanvasTexture(ctx.canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return { ctx, texture, highlight: undefined as string | undefined };
  }, []);
  const gameMaterial = useRef<THREE.MeshBasicMaterial>(null);
  useEffect(() => {
    const unsubscribe = loadGameArtwork(() => {
      drawGameStrip(shortcuts.ctx, shortcuts.highlight);
      shortcuts.texture.needsUpdate = true;
    });
    return () => {
      unsubscribe();
      shortcuts.texture.dispose();
    };
  }, [shortcuts]);
  const wallpaperSettled = useRef(false);
  const wallpaperMaterialRef = useRef<THREE.MeshBasicMaterial>(null);
  const chromeMaterialRef = useRef<THREE.ShaderMaterial | null>(null);
  const appMaterialRef = useRef<THREE.ShaderMaterial | null>(null);
  const dockMesh = useRef<THREE.Mesh>(null);
  const toolbarMesh = useRef<THREE.Mesh>(null);
  const dockMaterialRef = useRef<THREE.MeshBasicMaterial>(null);
  const toolbarMaterialRef = useRef<THREE.MeshBasicMaterial>(null);
  const interactionMeshRef = useRef<THREE.Mesh>(null);
  const crtScreenRef = useRef<CRTDisplayHandle>(null);
  const pageAberrationMaterialRef = useRef<THREE.ShaderMaterial | null>(null);
  const capture = useMemo(() => new PortfolioCapture(), []);
  useEffect(() => () => capture.dispose(), [capture]);
  const sourceManifestRef = useRef<SourceManifest | null>(null);
  const desktopSignalGroupRef = useRef<THREE.Group>(null);
  const playStationSignalRef = useRef<PlayStationSignalHandle>(null);
  const syncPlayStationSignal = useCallback(() => {
    playStationSignalRef.current?.syncFromMonitor();
  }, []);
  useFrame(() => {
    if (desktopSignalGroupRef.current) {
      desktopSignalGroupRef.current.visible = monitorHasSignal(monitorState);
    }
  });
  const capturePendingRef = useRef(false);
  const hiddenOverlayRoot = useRef<HTMLElement | null>(null);
  const desktopController = useMemo(() => new WorkstationDesktop(), []);
  const desktopHost = useRef<HTMLDivElement>(null);
  const panelHost = useRef<HTMLDivElement>(null);
  const keyboardFocus = useRef<DesktopFocus | null>(null);
  const returnBridgeRef = useRef<DesktopReturn | null>(null);
  const [portfolioShortcut] = useState(() => process.env.NODE_ENV === "development" &&
    typeof window !== "undefined" && new URLSearchParams(location.search).get("wayfinding") === "portfolio");
  const readerReturn = useRef<{ section: ReadingDestination; keyboard: boolean } | null>(null);
  const returningFromReader = useRef(false);
  const previousRevealRef = useRef<number | null>(null);
  const sourceLoadStartedRef = useRef(false);
  const sourceRefreshPendingRef = useRef(false);
  const scrollbarController = useMemo(() => createWorkstationScrollbarController({
    terminalTarget: window,
    camera,
    getBounds: () => gl.domElement.getBoundingClientRect(),
    getSurface: () => interactionMeshRef.current,
    getRenderer: () => capture.desktop?.vscode ?? null,
    mapContentUv: (source, target) =>
      crtScreenRef.current?.mapContentUv(source, target) ?? false,
  }), [camera, capture, gl]);
  useEffect(() => scrollbarController.connect(), [scrollbarController]);
  useFrame(() => {
    if (scrollbarController.pointerId === null) return;
    if (
      monitorLocked() || !monitorHasSignal(monitorState) || isCaseStudyActive() ||
      returnBridgeRef.current !== null || desktopController.activeApp !== "vscode" ||
      desktopController.runtimes.vscode.state !== "open"
    ) scrollbarController.cancel();
  });
  const currentMouseRef = useRef(new THREE.Vector2(0.5, 0.5));
  const targetMouseRef = useRef(new THREE.Vector2(0.5, 0.5));
  const prevMouseRef = useRef(new THREE.Vector2(0.5, 0.5));
  const mouseIntensityRef = useRef(0);
  const intersectionsRef = useRef<THREE.Intersection[]>([]);
  const interactionUvRef = useRef(new THREE.Vector2());

  const mapContentUv = useCallback(
    (source: THREE.Vector2 | undefined, target: THREE.Vector2) =>
      source && crtScreenRef.current?.mapContentUv(source, target)
        ? target
        : null,
    [],
  );

  const taps = Math.min(
    scroll.taps,
    affordableAberrationTaps(size.width, size.height),
    inputMode === "coarse" ? 4 : CONFIG.customAberration.SCROLL_TAPS,
  );

  const genieUniforms = useMemo<GenieUniforms>(
    () => ({
      progress: { value: 0 },
      opacity: { value: 1 },
      window: { value: new THREE.Vector4(0, 0, 1, 1) },
      target: { value: new THREE.Vector3(0, 0, 0.05) },
    }),
    [],
  );
  const appGenieUniforms = useMemo<GenieUniforms>(
    () => ({
      progress: { value: 0 },
      opacity: { value: 1 },
      window: { value: new THREE.Vector4(0, 0, 1, 1) },
      target: { value: new THREE.Vector3(0, 0, 0.05) },
    }),
    [],
  );
  const pageAberrationMaterial = useMemo(
    () => createPageAberrationMaterial(taps, genieUniforms),
    [genieUniforms, taps],
  );
  const windowChromeMaterial = useMemo(
    () => createWindowChromeMaterial(genieUniforms),
    [genieUniforms],
  );
  const appWindowMaterial = useMemo(
    () => createWindowChromeMaterial(appGenieUniforms),
    [appGenieUniforms],
  );

  const planeWidth = Math.max(
    viewport.width,
    viewport.height *
      (1 + CONFIG.workstation.BROWSER_CHROME_HEIGHT_MULT) *
      CONFIG.workstation.PLANE_ASPECT,
  );
  const planeHeight = planeWidth / CONFIG.workstation.PLANE_ASPECT;
  const cameraPath = useMemo(
    () => createWorkstationCameraPath(crtFrame, settings, planeWidth, size.width / size.height),
    [crtFrame, settings, planeWidth, size.width, size.height],
  );
  const cameraTarget = useMemo(() => new THREE.Vector3(), []);
  const journey = useContext(SceneJourneyContext);
  const desktopFocus = !portrait && !!journey?.visit;
  const phoneReveal = portrait || Boolean(journey?.phone);
  const gaming = useGamingController();
  const pointerCamera = useMemo(createPointerCameraRuntime, []);
  const monitorCovered = useCallback(
    () => !!gaming.session || (portrait && (!framing.current.focused || framing.current.zoom < 1)),
    [gaming, portrait],
  );
  useLayoutEffect(
    () => bindPointerCameraInput(pointerCamera, gl.domElement),
    [pointerCamera, gl],
  );
  const monitorLocked = useCallback(() => {
    const lens = framing.current;
    return monitorCovered() || (desktopFocus && (!lens.active || !lens.focused || lens.zoom < 1));
  }, [desktopFocus, monitorCovered]);
  useLayoutEffect(() => gaming.bind(() => {
    return !!surfaceGroupRef.current?.visible && capture.ready && monitorHasSignal(monitorState) &&
      !monitorLocked() && (!portrait || framing.current.active) && !isCaseStudyActive() &&
      !returnBridgeRef.current && scrollbarController.pointerId === null &&
      !desktopController.pendingApp && !desktopController.animating &&
      !gl.domElement.closest("[inert]");
  }, desktopFocus), [capture, desktopController, desktopFocus, gaming, gl, monitorLocked, monitorState, portrait, scrollbarController, surfaceGroupRef]);
  const desktopGeometry = useMemo(
    () => createPlaneGeometry(planeWidth, planeHeight),
    [planeWidth, planeHeight],
  );
  useEffect(() => () => desktopGeometry.dispose(), [desktopGeometry]);
  const { surface: planeGeometry, border: borderGeometry, updateSurface } = useMemo(
    () => createCRTGeometry(crtModel, planeWidth),
    [crtModel, planeWidth],
  );

  useEffect(() => {
    return () => {
      planeGeometry.dispose();
      borderGeometry.dispose();
    };
  }, [planeGeometry, borderGeometry]);

  useEffect(() => {
    return () => pageAberrationMaterial.dispose();
  }, [pageAberrationMaterial]);

  useEffect(() => {
    let wallpaperTexture: THREE.Texture | null = null;
    let cancelled = false;

    wallpaperSettled.current = false;
    new WorkstationTextureLoader().load(WORKSTATION_WALLPAPER_SRC, (texture) => {
      if (cancelled) {
        texture.dispose();
        return;
      }

      const imageAspect = texture.image.width / texture.image.height;
      const planeAspect = CONFIG.workstation.PLANE_ASPECT;
      const repeatX = Math.min(1, planeAspect / imageAspect);
      const repeatY = Math.min(1, imageAspect / planeAspect);

      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.repeat.set(repeatX, repeatY);
      texture.offset.set((1 - repeatX) / 2, (1 - repeatY) / 2);
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      texture.needsUpdate = true;
      wallpaperTexture = texture;
      wallpaperSettled.current = true;

      if (wallpaperMaterialRef.current) {
        wallpaperMaterialRef.current.map = texture;
        wallpaperMaterialRef.current.needsUpdate = true;
      }
    }, undefined, () => { if (!cancelled) wallpaperSettled.current = true; });

    return () => {
      cancelled = true;
      wallpaperTexture?.dispose();
    };
  }, []);

  useEffect(() => {
    chromeMaterialRef.current = windowChromeMaterial;
    return () => {
      if (chromeMaterialRef.current === windowChromeMaterial) {
        chromeMaterialRef.current = null;
      }
      windowChromeMaterial.dispose();
    };
  }, [windowChromeMaterial]);

  useEffect(() => {
    appMaterialRef.current = appWindowMaterial;
    return () => {
      if (appMaterialRef.current === appWindowMaterial) {
        appMaterialRef.current = null;
      }
      appWindowMaterial.dispose();
    };
  }, [appWindowMaterial]);

  useEffect(() => {
    pageAberrationMaterialRef.current = pageAberrationMaterial;
    return () => {
      if (pageAberrationMaterialRef.current === pageAberrationMaterial) {
        pageAberrationMaterialRef.current = null;
      }
    };
  }, [pageAberrationMaterial]);

  useEffect(() => {
    const target = capture.target;
    const pageMask = capture.desktop?.mask;
    const bounds = capture.desktop?.bounds;

    if (target && pageMask && bounds) {
      configurePageAberrationMaterial(
        pageAberrationMaterial,
        target,
        pageMask,
        bounds,
      );
    }
  }, [capture, pageAberrationMaterial]);

  useEffect(() => {
    scrollbarController.cancel();
    capturePendingRef.current = false;
    capture.reset();

    if (pageGroupRef.current) pageGroupRef.current.visible = true;
    if (surfaceGroupRef.current) {
      surfaceGroupRef.current.visible = false;
      surfaceGroupRef.current.position.y = 0;
      surfaceGroupRef.current.scale.setScalar(1);
    }
  }, [
    capture,
    pageGroupRef,
    surfaceGroupRef,
    genieUniforms,
    desktop.dockScale,
    desktop.dockOffsetX,
    desktop.dockOffsetY,
    desktop.safariAddressScale,
    desktop.safariBottomSafeArea,
    desktop.safariChromeScale,
    desktop.safariControlsScale,
    size.height,
    size.width,
    appGenieUniforms,
    scrollbarController,
  ]);

  useEffect(() => {
    if (readyRef.current && gaming.session) return;
    let cancel: () => void;
    let cancelled = false;
    const prepareDesktop = () => {
      const surface = surfaceGroupRef.current;
      const crt = crtScreenRef.current;
      const page = pageGroupRef.current;
      const bioPortrait = page?.getObjectByName("BioPortrait");
      if (bioPortrait && !capture.ready) {
        capturePendingRef.current = true;
        invalidate();
      }
      if (!capture.ready || !wallpaperSettled.current || !surface || !crt || !page || !bioPortrait) {
        cancel = scheduleWork(prepareDesktop);
        return;
      }
      const finish = () => {
        crt.prepareFrame(() => {
          if (cancelled) return;
          previewRef.current = draw => {
            const position = camera.position.clone();
            const rotation = camera.quaternion.clone();
            const scale = surface.scale.clone();
            const y = surface.position.y;
            const pageVisible = page.visible;
            const roomVisible = surface.visible;
            try {
              page.visible = false;
              surface.visible = true;
              surface.scale.setScalar(1);
              surface.position.y = 0;
              if (portrait) frameMobileMonitor(camera, cameraTarget, planeWidth);
              else cameraPath.sample(settings.sceneFraming.maxZoomOut, camera.position, cameraTarget);
              camera.lookAt(cameraTarget);
              draw();
              readyRef.current = true;
              onProgress?.(1);
            } catch (error) {
              onFailure(error);
            } finally {
              camera.position.copy(position);
              camera.quaternion.copy(rotation);
              camera.updateMatrixWorld();
              surface.scale.copy(scale);
              surface.position.y = y;
              page.visible = pageVisible;
              surface.visible = roomVisible;
            }
          };
          invalidate();
        });
        invalidate();
      };
      cancel = warmWorkstation({
        gl, camera, world: scene, surface: null, portfolio: { desktop: crt.desktopScene, page, portrait: bioPortrait },
        progress: fraction => onProgress?.(0.85 + fraction * 0.1),
        complete: finish, fail: onFailure,
      });
    };
    const prepareRoom = () => {
      const surface = surfaceGroupRef.current;
      if (!roomRef.current || !surface) {
        cancel = scheduleWork(prepareRoom);
        return;
      }
      if (readyRef.current) {
        prepareDesktop();
        return;
      }
      cancel = warmWorkstation({
        gl, camera, world: scene, surface,
        progress: fraction => onProgress?.(fraction * 0.85),
        complete: prepareDesktop, fail: onFailure,
      });
    };
    cancel = scheduleWork(prepareRoom);
    return () => {
      cancelled = true;
      cancel();
      previewRef.current = null;
    };
  }, [capture, gl, camera, scene, readyRef, previewRef, pageGroupRef, surfaceGroupRef, cameraPath, cameraTarget, settings.sceneFraming.maxZoomOut, size.height, size.width, desktop, portrait, planeWidth, onProgress, onFailure, invalidate, gaming]);

  const syncOverlayRoot = useCallback((root: HTMLElement | null) => {
    if (hiddenOverlayRoot.current === root) return;
    hiddenOverlayRoot.current?.classList.remove("workstation-html-overlay-hidden");
    root?.classList.add("workstation-html-overlay-hidden");
    hiddenOverlayRoot.current = root;
  }, []);

  useLayoutEffect(() => () => syncOverlayRoot(null), [syncOverlayRoot]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;

    const refreshSources = async () => {
      const renderer = capture.desktop?.vscode;
      if (
        gaming.session || !sourceLoadStartedRef.current ||
        !renderer ||
        sourceRefreshPendingRef.current
      ) {
        return;
      }

      sourceRefreshPendingRef.current = true;
      try {
        const manifest = await refreshSourceManifest(renderer.sourceVersion);
        if (manifest) {
          sourceManifestRef.current = manifest;
          setVSCodeSources(renderer, manifest);
        }
      } catch {
        return;
      } finally {
        sourceRefreshPendingRef.current = false;
      }
    };
    const interval = window.setInterval(
      refreshSources,
      CONFIG.workstation.VSCODE_SOURCE_REFRESH_MS,
    );

    return () => window.clearInterval(interval);
  }, [capture, gaming]);

  useEffect(() => {
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const contentUv = new THREE.Vector2();
    const intersections: THREE.Intersection[] = [];
    const screenPoint = (event: Pick<MouseEvent, "clientX" | "clientY">) => {
      if (!surfaceGroupRef.current?.visible || monitorLocked() || !monitorHasSignal(monitorState) || gl.domElement.closest("[inert]")) return;
      const renderer = capture.desktop?.vscode;
      const interactionMesh = interactionMeshRef.current;

      if (
        !renderer ||
        !interactionMesh ||
        !capture.ready ||
        returnBridgeRef.current !== null ||
        !desktopController.activeApp ||
        desktopController.runtimes[desktopController.activeApp].state !== "open"
      ) {
        return;
      }

      const bounds = gl.domElement.getBoundingClientRect();
      if (
        event.clientX < bounds.left ||
        event.clientX > bounds.right ||
        event.clientY < bounds.top ||
        event.clientY > bounds.bottom
      ) {
        return;
      }

      pointer.set(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      intersections.length = 0;
      raycaster.intersectObject(interactionMesh, false, intersections);
      const pageUv = mapContentUv(intersections[0]?.uv, contentUv);

      if (!pageUv) return;
      const x = pageUv.x * renderer.canvas.width;
      const y = (1 - pageUv.y) * renderer.canvas.height;
      const scale = renderer.canvas.width / (bounds.width * mobileMonitorWidth(bounds.width / bounds.height, true));
      return { renderer, x, y, scale };
    };
    const endPress = (event?: PointerEvent) => {
      const edition = capture.apps.edition;
      if (galleryPress.current && (!event || galleryPress.current.pointer === event.pointerId)) {
        galleryPress.current = null;
        const cancel = event?.type !== "pointerup" || desktopController.openApp !== "reader" ||
          capture.apps.section !== "projects" || !!capture.apps.tools || edition.menu;
        if (edition.gallery.motion.end(performance.now(), cancel)) capture.apps.version++;
      }
      const press = tilePress.current;
      if (!press || (event && press.pointer !== event.pointerId)) return;
      tilePress.current = null;
      if (press.moved) press.tools.release();
      else if (event?.type === "pointerup" && capture.apps.tools === press.tools && desktopController.openApp === "reader") {
        press.tools.bounce(press.index, event.pointerType === "touch");
      }
    };
    const cancelPress = () => endPress();
    const movePress = (event: PointerEvent) => {
      const gallery = galleryPress.current;
      const edition = capture.apps.edition;
      if (gallery && gallery.pointer === event.pointerId) {
        if (desktopController.openApp !== "reader" || capture.apps.section !== "projects" || capture.apps.tools || edition.menu) return cancelPress();
        if (!edition.gallery.motion.dragging) {
          const dx = Math.abs(event.clientX - gallery.x);
          const dy = Math.abs(event.clientY - gallery.y);
          if (Math.max(dx, dy) < 6) return;
          if (dy > dx) return cancelPress();
        }
        const point = screenPoint(event);
        if (!point) return;
        consumedPress.current = true;
        edition.gallery.motion.pull(point.x - gallery.origin, performance.now(), gallery.stride);
        return;
      }
      const press = tilePress.current;
      if (!press || press.pointer !== event.pointerId) return;
      if (capture.apps.tools !== press.tools || desktopController.openApp !== "reader") return cancelPress();
      const point = screenPoint(event);
      if (!point || !capture.desktop) return;
      if (!press.moved) {
        if (Math.hypot(event.clientX - press.x, event.clientY - press.y) <= 4) return;
        press.moved = true;
        press.tools.grab(press.index, press.origin);
      }
      press.tools.move(capture.desktop.apps.tilePoint(point.x, point.y));
    };
    window.addEventListener("pointermove", movePress, true);
    window.addEventListener("pointerup", endPress, true);
    window.addEventListener("pointercancel", endPress, true);
    window.addEventListener("blur", cancelPress);
    const blocked = (event: Event) => event.defaultPrevented || rootScrollLock.active ||
      gaming.session || readerReturn.current || isCaseStudyActive() ||
      (event.target instanceof Element && event.target.closest("[data-lenis-prevent]"));
    const scrollApp = (point: ReturnType<typeof screenPoint>, dx: number, dy: number, units: number) => {
      if (!point || !capture.desktop) return false;
      const { renderer, x, y } = point;
      const app = desktopController.activeApp;
      if (isCanvasApp(app)) return capture.desktop.apps.wheel(app, x, y, dy * units);
      return app === "vscode" && handleVSCodeWheel(renderer, x, y, dx, dy);
    };
    let lastExit = -Infinity;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || blocked(event)) return;
      const { deltaX, deltaY, deltaMode, timeStamp } = event;
      const units = deltaMode === 1 ? 18 : deltaMode === 2 ? size.height : 1;
      if (!scrollApp(screenPoint(event), deltaX, deltaY, units)) {
        const lens = framing.current;
        if (!lens.active || !deltaY || Math.abs(deltaX) > Math.abs(deltaY)) return;
        if (!lens.focused && !lens.zoom && timeStamp - lastExit >= CONFIG.workstation.DESK_STOP.WHEEL_IDLE_MS) return;
        lastExit = timeStamp;
        if (lens.focused) focusMonitor(false);
      }
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    let pan: { point: ReturnType<typeof screenPoint>; startX: number; startY: number; lastY: number } | undefined;
    const touchStart = (event: TouchEvent) => {
      pan = undefined;
      if (event.touches.length !== 1 || !framing.current.focused || blocked(event)) return;
      const touch = event.touches[0];
      pan = { point: screenPoint(touch), startX: touch.clientX, startY: touch.clientY, lastY: touch.clientY };
    };
    const touchMove = (event: TouchEvent) => {
      if (!pan || event.touches.length !== 1 || !event.cancelable) return;
      event.preventDefault();
      if (!framing.current.focused || rootScrollLock.active || tilePress.current || galleryPress.current) return;
      const { point, lastY, startX, startY } = pan;
      const { clientX, clientY } = event.touches[0];
      const dy = lastY - clientY;
      if (!dy) return;
      pan.lastY = clientY;
      if (point && point.renderer === capture.desktop?.vscode && !monitorLocked() &&
        scrollApp(point, 0, dy * point.scale, 1 / capture.desktop.apps.layout.scale)) return;
      if (Math.abs(clientY - startY) > Math.max(CONFIG.monitor.TAP_SLOP, Math.abs(clientX - startX))) focusMonitor(false);
    };
    const touchEnd = () => { pan = undefined; };

    window.addEventListener("wheel", onWheel, {
      capture: true,
      passive: false,
    });
    if (portrait || navigator.maxTouchPoints > 0) {
      window.addEventListener("touchstart", touchStart, { capture: true, passive: true });
      window.addEventListener("touchmove", touchMove, { capture: true, passive: false });
      window.addEventListener("touchend", touchEnd, true);
      window.addEventListener("touchcancel", touchEnd, true);
    }
    return () => {
      cancelPress();
      window.removeEventListener("pointermove", movePress, true);
      window.removeEventListener("pointerup", endPress, true);
      window.removeEventListener("pointercancel", endPress, true);
      window.removeEventListener("blur", cancelPress);
      window.removeEventListener("wheel", onWheel, { capture: true });
      window.removeEventListener("touchstart", touchStart, true);
      window.removeEventListener("touchmove", touchMove, true);
      window.removeEventListener("touchend", touchEnd, true);
      window.removeEventListener("touchcancel", touchEnd, true);
    };
  }, [camera, capture, monitorLocked, desktopController, focusMonitor, gaming, gl, mapContentUv, monitorState, portrait, surfaceGroupRef, size.height]);

  const getWindowGroup = (appId: WindowAppId) =>
    appId === "safari" ? windowGroupRef.current : appWindowGroupRef.current;

  const getWindowGenie = (appId: WindowAppId) =>
    appId === "safari" ? genieUniforms : appGenieUniforms;

  const getWindowDockIndex = (appId: WindowAppId) =>
    Math.max(0, capture.desktop?.dock.layout.apps.findIndex(app => app.id === windowDockId(appId)) ?? 0);

  const startSourceLoad = () => {
    if (sourceLoadStartedRef.current) return;
    sourceLoadStartedRef.current = true;

    loadSourceManifest()
      .then((manifest) => {
        sourceManifestRef.current = manifest;
        const renderer = capture.desktop?.vscode;
        if (renderer) {
          setVSCodeSources(renderer, manifest);
          if (capture.session) {
            restoreVSCodeSession(renderer, capture.session);
          }
        }
      })
      .catch(() => {
        const renderer = capture.desktop?.vscode;
        if (renderer) setVSCodeLoadError(renderer);
      });
  };

  const desktopPresentation: DesktopPresentation = {
    canPresent: (appId) => Boolean(
      capture.desktop?.layout && capture.desktop?.dock && getWindowGroup(appId),
    ),
    isVisible: (appId) => (appId === "safari" || appLayer.current === appId) && getWindowGroup(appId)?.visible === true,
    prepareAnimation: (appId) => {
      const layout = isCanvasApp(appId) ? capture.desktop?.apps.layout :
        appId === "vscode" ? capture.desktop?.editorLayout : capture.desktop?.layout;
      const dock = capture.desktop?.dock;
      if (!layout || !dock) return;
      configureGenieGeometry(
        getWindowGenie(appId),
        layout,
        dock,
        planeWidth,
        planeHeight,
        getWindowDockIndex(appId),
      );
    },
    present: (appId, amount, visible, reducedMotion) => {
      if (appId !== "safari") {
        if (!visible && appLayer.current !== appId) return;
        if (!visible && appId === "reader") capture.apps.edition.stop();
        appLayer.current = visible ? appId : null;
      }
      setGeniePresentation(getWindowGenie(appId), amount, reducedMotion);
      const group = getWindowGroup(appId);
      if (group) group.visible = visible;
    },
  };

  const beginReturnBridge = (): DesktopReturn | null => {
    const logicalBridge = desktopController.beginReturn(prefersReducedMotion, desktopPresentation);
    if (!logicalBridge) return null;
    const layout = capture.desktop?.layout;
    const dock = capture.desktop?.dock;
    if (layout && dock) {
      updateDockRenderer(dock, desktop.dockMagnification, null, false, 1);
      desktopPresentation.prepareAnimation("safari");
      if (logicalBridge.sourceApp) desktopPresentation.prepareAnimation(logicalBridge.sourceApp);
    }
    return logicalBridge;
  };

  const restoreReturnBridge = (bridge: DesktopReturn) =>
    desktopController.restore(bridge.snapshot, prefersReducedMotion, desktopPresentation);

  const commitReturnBridge = (bridge: DesktopReturn) =>
    desktopController.commitReturn(bridge.sourceApp, prefersReducedMotion, desktopPresentation);

  const animateWindowTo = (appId: WindowAppId, target: 0 | 1) =>
    desktopController.animateTo(appId, target, prefersReducedMotion, desktopPresentation);

  const switchToApp = (appId: WindowAppId) => {
    const dockRenderer = capture.desktop?.dock;
    if (dockRenderer) {
      setDockAppRunning(
        dockRenderer,
        windowDockId(appId),
        1 + desktop.dockMagnification,
      );
    }
    if (appId === "vscode") startSourceLoad();

    desktopController.switchTo(appId, prefersReducedMotion, desktopPresentation);
  };

  const openSection = (section: ReadingDestination, keyboard: boolean) => {
    if (readerReturn.current) return;
    if (!framing.current.focused || prefersReducedMotion || !desktopPresentation.canPresent("safari")) {
      focusMonitor(false);
      journey?.openSection?.(section, keyboard);
      return;
    }
    readerReturn.current = { section, keyboard };
    if (!phoneReveal) switchToApp("safari");
    else if (desktopController.activeApp) animateWindowTo(desktopController.activeApp, 1);
  };

  const playClips = useCallback((selected: boolean) => {
    monitorState.inputMode = "LINE";
    monitorState.lineInput = selected ? "B" : "A";
    syncPlayStationSignal();
  }, [monitorState, syncPlayStationSignal]);

  const returnToPortfolio = (keyboard: boolean) => {
    if (!monitorHasSignal(monitorState)) {
      monitorState.power = true;
      monitorState.syncExternal = false;
      playClips(false);
    }
    openSection("hero", keyboard);
  };

  const commands: Partial<Record<string, (delta: number, origin?: Element | null) => void>> = {
    gaming: (delta, origin) => { if (delta <= CONFIG.monitor.TAP_SLOP) gaming.launch(origin); },
    skate: delta => {
      if (delta > CONFIG.monitor.TAP_SLOP || !framing.current.ride) return;
      if (desktopController.activeApp) animateWindowTo(desktopController.activeApp, 1);
      const keyboard = keyboardFocus.current !== null;
      focusMonitor(false);
      framing.current.ride(keyboard);
    },
    clips: () => playClips(true),
    finder: () => switchToApp("finder"),
    safari: () => switchToApp("reader"),
    mail: () => switchToApp("mail"),
    music: () => switchToApp("music"),
    vscode: () => switchToApp("vscode"),
  };

  const closeWindow = (appId: WindowAppId) =>
    desktopController.close(appId, desktopPresentation, prefersReducedMotion);

  const runAction = (action: string) => {
    if (action === "Go to Top") {
      if (keyboardFocus.current && journey?.visit) journey.visit("home");
      else window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
    }
    if (action === "Toggle Theme") setTheme(theme === "Light" ? "Dark" : "Light");
    if (action === "Game results") gaming.toggleOutcome(!gaming.resultsEnabled);
    if (action === "Close Folio-2026") closeWindow(desktopController.activeApp === "reader" ? "reader" : "safari");
  };

  const placeSurface = (surface: THREE.Group, transform: { scale: number; y: number }, reveal: number) => {
    const progress = portrait ? 1 : prefersReducedMotion ? reveal :
      THREE.MathUtils.clamp(THREE.MathUtils.mapLinear(reveal, CONFIG.workstation.CRT_MORPH_END, 1, 0, 1), 0, 1);
    surface.scale.setScalar(THREE.MathUtils.lerp(transform.scale, 1, progress));
    surface.position.y = THREE.MathUtils.lerp(transform.y, 0, progress);
  };

  useFrame((_, delta) => {
    if (gaming.session || returnBridgeRef.current || isCaseStudyActive()) {
      readerReturn.current = null;
      return;
    }
    desktopController.update(delta, prefersReducedMotion, desktopPresentation);
    const request = readerReturn.current;
    if (!request) return;
    const phase = desktopController.readerReturnPhase(phoneReveal);
    if (!framing.current.active || !framing.current.focused || phase === "cancelled") {
      readerReturn.current = null;
      return;
    }
    if (phase === "ready") {
      readerReturn.current = null;
      returningFromReader.current = true;
      focusMonitor(false);
      journey?.openSection?.(request.section, request.keyboard);
    }
  });

  useFrame(({ events }, delta) => {
    if (isCaseStudyActive()) {
      if (pageGroupRef.current) pageGroupRef.current.visible = true;
      if (surfaceGroupRef.current) surfaceGroupRef.current.visible = false;
      syncOverlayRoot(null);
      return;
    }
    const returning = loopProgressRef.current;
    const scrollReveal = returning > 0 ? 1 : THREE.MathUtils.clamp(revealProgressRef.current, 0, 1);
    const previousReveal = previousRevealRef.current;
    const reveal = workstationReveal(scrollReveal, prefersReducedMotion);
    const { SLEEP_AT, WAKE_AT } = CONFIG.mobile.DESK;
    const breakpoint = CONFIG.workstation.RETURN_BRIDGE_REVEAL_BREAKPOINT;
    const switchedLayout = previousPortrait.current !== portrait;
    previousPortrait.current = portrait;
    if (portrait && reveal < SLEEP_AT && !waitingForMonitor.current && !studioEntry?.pending && !passage?.motion.covered) {
      monitorState.power = false;
      waitingForMonitor.current = true;
    } else if (waitingForMonitor.current && (!portrait || reveal >= WAKE_AT)) {
      waitingForMonitor.current = false;
      monitorState.power = true;
    }
    const start = CONFIG.workstation.BROWSER_REVEAL_START;
    const returnedToPage = previousReveal !== null && previousReveal >= start && scrollReveal < start;
    let bridge = returnBridgeRef.current;
    if (bridge && (scrollReveal > breakpoint || switchedLayout || prefersReducedMotion)) {
      restoreReturnBridge(bridge);
      returnBridgeRef.current = null;
      bridge = null;
    }

    if (gaming.session && switchedLayout && portrait) {
      framing.current.focused = true;
      framing.current.zoom = 1;
    } else if (!gaming.session && portrait && (switchedLayout || previousReveal === null || returnedToPage)) {
      if (monitorState.lineInput === "B") playClips(false);
      if (desktopController.secondary) desktopController.reset(desktopController.secondary, desktopPresentation);
      desktopController.reset("safari", desktopPresentation);
    } else if (!gaming.session && switchedLayout && !portrait && (scrollReveal <= breakpoint || !desktopController.activeApp)) {
      desktopController.commitReturn(desktopController.secondary, prefersReducedMotion, desktopPresentation);
    }

    if (!gaming.session && !phoneReveal && !bridge) {
      const directEntry = passage?.motion.covered && reveal >= CONFIG.workstation.GENIE_MINIMIZE_AT;
      desktopController.syncSafariReveal(reveal, prefersReducedMotion || !!directEntry, desktopPresentation);
    }

    if (
      !portrait &&
      !gaming.session &&
      !prefersReducedMotion &&
      !bridge &&
      previousReveal !== null &&
      previousReveal > breakpoint &&
      scrollReveal <= breakpoint
    ) {
      bridge = beginReturnBridge();
      returnBridgeRef.current = bridge;
    }

    if (bridge) {
      const returnProgress = THREE.MathUtils.clamp(
        (breakpoint - scrollReveal) / breakpoint,
        0,
        1,
      );
      const appSpan = bridge.sourceApp
        ? CONFIG.workstation.RETURN_BRIDGE_APP_SCROLL_SPAN
        : 0;
      const safariProgress = THREE.MathUtils.clamp(
        (returnProgress - appSpan) / (1 - appSpan),
        0,
        1,
      );
      const safariAmount = THREE.MathUtils.lerp(
        bridge.safariStartAmount,
        0,
        easeInOutQuint(safariProgress),
      );

      if (bridge.sourceApp) {
        const sourceProgress = THREE.MathUtils.clamp(
          returnProgress / appSpan,
          0,
          1,
        );
        const sourceAmount = THREE.MathUtils.lerp(
          bridge.sourceAmount,
          1,
          easeInOutQuint(sourceProgress),
        );
        desktopPresentation.present(bridge.sourceApp, sourceAmount, sourceProgress < 1, prefersReducedMotion);
      }

      desktopPresentation.present("safari", safariAmount, safariAmount < 1, prefersReducedMotion);

      if (returnProgress >= 1 || scrollReveal < start) {
        commitReturnBridge(bridge);
        returnBridgeRef.current = null;
        bridge = null;
      }
    }

    previousRevealRef.current = scrollReveal;
    const handheld = portrait && reveal >= CONFIG.workstation.BROWSER_REVEAL_START;
    gaming.advance(delta, prefersReducedMotion, capture.ready);
    updateSurface(handheld ? 1 : crtMorph(reveal, prefersReducedMotion, crtScreenRef.current?.preparingFrame));
    const hideHtmlOverlays = reveal >= CONFIG.workstation.BROWSER_REVEAL_START;

    syncOverlayRoot(hideHtmlOverlays && events.connected instanceof HTMLElement ? events.connected : null);
    const lens = framing.current;
    const focus = CONFIG.workstation.TV_FOCUS;
    const atDesk = reveal >= (portrait ? CONFIG.mobile.DESK.INTERACTION_START : focus.READY)
      && !returning && !journey?.contact?.progress;
    const cabinet = journey?.contact?.cabinet;
    if (cabinet?.wanted && (scrollReveal < CONFIG.workstation.TV_FOCUS.READY || returning)) cabinet.approach(false);
    lens.active = !cabinet?.wanted && !cabinet?.amount && atDesk && (handheld || desktopFocus) && capture.ready && !bridge;
    if (returningFromReader.current && atDesk && previousReveal !== null && scrollReveal > previousReveal) {
      lens.zoom = 1;
      returningFromReader.current = false;
    }
    if (reveal < start || switchedLayout || returning || prefersReducedMotion || lens.focused || gaming.session || cabinet?.wanted) {
      returningFromReader.current = false;
    }
    if (!gaming.session && !lens.active && lens.focused) focusMonitor(false);
    const feed = crtScreenRef.current?.cameraFeed;
    const zoomed = feed?.focused ?? lens.focused;
    const duration = portrait ? CONFIG.mobile.DESK.FOCUS_DURATION : zoomed ? focus.ENTER_SECONDS : focus.EXIT_SECONDS;
    const step = Math.min(delta, .08) / duration;
    lens.zoom = (!handheld && !desktopFocus) || prefersReducedMotion || returning || reveal < start
      ? Number(zoomed)
      : THREE.MathUtils.clamp(lens.zoom + (zoomed ? step : -step), 0, 1);
    if (reveal < start) skippedFolio.current = false;
    if (passage?.motion.covered && atDesk) skippedFolio.current = true;
    if (skippedFolio.current && lens.active && (!portrait || lens.focused) && !gaming.session && desktopPresentation.canPresent("reader")) {
      skippedFolio.current = false;
      if (!lens.openCode && !desktopController.activeApp && !desktopController.pendingApp) switchToApp("reader");
    }
    if (lens.openCode && !monitorLocked()) {
      lens.openCode = false;
      monitorState.syncExternal = false;
      playClips(false);
      if (desktopController.activeApp !== "vscode") switchToApp("vscode");
    }
    if (desktopFocus && !lens.focused && capture.desktop?.toolbar.menuType) {
      const { toolbar } = capture.desktop;
      toolbar.menuType = null;
      toolbar.hoveredMenuItem = null;
      drawToolbar(toolbar);
    }
    if (portrait && !lens.focused && !gaming.session && desktopController.secondary && !desktopController.pendingApp &&
        desktopController.runtimes[desktopController.secondary].animation?.to !== 1) {
      animateWindowTo(desktopController.secondary, 1);
    }
    const unlocked = portrait ? THREE.MathUtils.smoothstep(lens.zoom, .58, 1) : 1;
    if (dockMaterialRef.current) dockMaterialRef.current.opacity = unlocked;
    if (toolbarMaterialRef.current) toolbarMaterialRef.current.opacity = unlocked;
    if (gameMaterial.current) gameMaterial.current.opacity = unlocked;
    if (!gaming.session && portrait && !lens.focused && lens.zoom < .58) {
      if (desktopController.secondary) desktopController.reset(desktopController.secondary, desktopPresentation);
      if (monitorState.lineInput === "B") playClips(false);
      const toolbar = capture.desktop?.toolbar;
      if (toolbar?.menuType) {
        toolbar.menuType = null;
        drawToolbar(toolbar);
      }
    }
    const view = returning > 0 && loopVariant ? loopView.camera : camera;
    if (view !== camera) {
      camera.position.set(0, 0, CONFIG.scene.CAMERA_REST_Z);
      camera.rotation.set(0, 0, 0);
      if (camera.zoom !== 1) {
        camera.zoom = 1;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
      view.copy(camera, false);
    }
    const deskReveal = returningFromReader.current ? 0 : reveal;
    const cameraDelta = passage?.motion.automatic ? 0 : delta;
    if (handheld) {
      if (!prefersReducedMotion && lens.zoom < 1) lens.time += Math.min(cameraDelta, .08);
      const focus = returningFromReader.current ? 1 :
        lens.zoom * THREE.MathUtils.smoothstep(reveal, CONFIG.mobile.PHONE.LOWER_START, CONFIG.mobile.DESK.INTERACTION_START);
      frameMobileMonitor(view, cameraTarget, planeWidth, focus, prefersReducedMotion ? 0 : lens.time);
    } else {
      const cameraProgress = workstationCameraProgress(deskReveal, settings.sceneFraming.maxZoomOut);
      cameraPath.sample(cameraProgress, view.position, cameraTarget);
    }
    view.up.set(0, 1, 0);
    view.lookAt(cameraTarget);
    applyPointerCamera(pointerCamera, view, cameraTarget, settings.pointerCamera,
      deskReveal * (1 - returning), scrollSpeedRef.current, gaming.session ? 0 : cameraDelta,
      inputMode === "fine" && !portrait && !prefersReducedMotion);
    feed?.frameDesk(view, handheld ? lens.zoom : 0);
    const monitorZoom = returningFromReader.current ? 1 : lens.zoom;
    if (desktopFocus && monitorZoom) {
      const target = Number(lens.controls && !feed && !gaming.session);
      const travel = Math.min(delta, .08) / focus.PANEL_SECONDS;
      lens.panel = prefersReducedMotion ? target : THREE.MathUtils.clamp(target, lens.panel - travel, lens.panel + travel);
      focusDesktopMonitor(view, planeWidth, monitorZoom * reveal, lens.height, lens.panel);
    }
    if (journey?.contact) {
      if (journey.contact.exitView && !returning && scrollReveal < .99) {
        journey.contact.seek(0);
        journey.contact.progress = 0;
      }
      journey.contact.exitView = returning > 0 ? loopView : null;
    }
    journey?.frame(view, crtFrame, settings, planeWidth, portrait, cameraDelta);
    if (returning > 0 && loopVariant) {
      loopView.frame(loopVariant, prefersReducedMotion ? 0 : returning, planeWidth / crtFrame.screenWidth);
    } else {
      loopView.signal.heroMix.value = 0;
    }
    view.updateMatrixWorld();

    if (!capture.ready && reveal >= CONFIG.workstation.BROWSER_REVEAL_START) {
      if (!capturePendingRef.current) {
        capturePendingRef.current = true;
        return;
      }
    }

    if (capture.ready && pageGroupRef.current) {
      pageGroupRef.current.visible =
        returning > 0 || reveal < CONFIG.workstation.BROWSER_REVEAL_START;
    }

    if (surfaceGroupRef.current && capture.ready) {
      const transform = capture.desktop?.transform;

      if (transform) placeSurface(surfaceGroupRef.current, transform, reveal);
      surfaceGroupRef.current.visible =
        returning === 0 && reveal >= CONFIG.workstation.BROWSER_REVEAL_START;
    }

  });

  useFrame((state, delta) => {
    if (
      isCaseStudyActive() ||
      !capture.ready ||
      returnBridgeRef.current !== null ||
      revealProgressRef.current < CONFIG.workstation.BROWSER_REVEAL_START ||
      monitorCovered() ||
      !interactionMeshRef.current ||
      !capture.desktop?.bounds ||
      !pageAberrationMaterialRef.current
    ) {
      return;
    }

    const intersections = intersectionsRef.current;
    intersections.length = 0;
    if (!monitorLocked()) {
      state.raycaster.setFromCamera(state.pointer, state.camera);
      state.raycaster.intersectObject(interactionMeshRef.current, false, intersections);
    }
    const pageUv = mapContentUv(
      intersections[0]?.uv,
      interactionUvRef.current,
    );
    const bounds = capture.desktop?.bounds;
    const mouseX = pageUv ? (pageUv.x - bounds.x) / bounds.width : -1;
    const mouseY = pageUv ? (pageUv.y - bounds.y) / bounds.height : -1;
    const pointerInsidePage =
      mouseX >= 0 && mouseX <= 1 && mouseY >= 0 && mouseY <= 1;
    const dockRenderer = capture.desktop?.dock;
    const pointerX =
      pageUv && dockRenderer
        ? pageUv.x * dockRenderer.screen.width
        : null;
    const pointerY =
      pageUv && dockRenderer
        ? (1 - pageUv.y) * dockRenderer.screen.height
        : null;
    const activeFocus = framing.current.focused && !gaming.session ? keyboardFocus.current : null;
    const toolbarRenderer = capture.desktop?.toolbar;
    if (toolbarRenderer) {
      updateToolbarRenderer(toolbarRenderer, pointerX, pointerY, gaming.status,
        activeFocus?.kind === "menu" || activeFocus?.kind === "safari" ? activeFocus : undefined, gaming.resultsEnabled, theme === "Dark");
    }
    if (toolbarMesh.current) toolbarMesh.current.renderOrder = toolbarRenderer?.menuType ? 15 : 13;
    const game = activeFocus?.kind === "game" ? activeFocus.id :
      !desktopController.activeApp && !toolbarRenderer?.menuType && pageUv && !activeFocus
        ? desktopGameAt(pageUv.x, 1 - pageUv.y, gameStrip)?.id : undefined;
    if (shortcuts.highlight !== game) {
      shortcuts.highlight = game;
      drawGameStrip(shortcuts.ctx, game);
      shortcuts.texture.needsUpdate = true;
    }
    const layer = appLayer.current;
    if (appMaterialRef.current && layer) {
      const shown = desktopController.runtimes[layer].state === "open" && !toolbarRenderer?.menuType;
      const activeMap = isCanvasApp(layer)
        ? capture.desktop.apps.render(layer, shown ? pointerX : null, shown ? pointerY : null, activeFocus, theme === "Dark", inputMode === "coarse")
        : capture.desktop.vscode.texture;
      appMaterialRef.current.uniforms.u_texture.value = activeMap;
    }
    const vscodeRenderer = capture.desktop?.vscode;
    if (vscodeRenderer) {
      if (layer === "vscode" && vscodeRenderer.dark !== (theme === "Dark")) {
        vscodeRenderer.dark = theme === "Dark";
        drawVSCodeRenderer(vscodeRenderer);
      }
      updateVSCodeHover(
        vscodeRenderer,
        desktopController.activeApp === "vscode" && !activeFocus ? pointerX : null,
        desktopController.activeApp === "vscode" && !activeFocus ? pointerY : null,
        activeFocus?.kind === "vscode" ? activeFocus.control : undefined,
      );
    }
    const pointerInsideDockContainer =
      dockRenderer !== null &&
      pointerX !== null &&
      pointerY !== null &&
      pointerX >= dockRenderer.layout.x &&
      pointerX <= dockRenderer.layout.x + dockRenderer.layout.width &&
      pointerY >= dockRenderer.layout.y &&
      pointerY <= dockRenderer.layout.y + dockRenderer.layout.height;
    const maxIconScale = dockRenderer
      ? Math.max(...dockRenderer.scales)
      : 1;
    const expandedDockTop = dockRenderer
      ? dockRenderer.layout.y +
        dockRenderer.layout.height -
        dockRenderer.layout.height * 0.16 -
        dockRenderer.layout.itemSize * maxIconScale
      : 0;
    const pointerInsideExpandedDock =
      dockRenderer !== null &&
      dockRenderer.isHovering &&
      pointerX !== null &&
      pointerY !== null &&
      pointerX >= dockRenderer.x &&
      pointerX <= dockRenderer.x + dockRenderer.width &&
      pointerY >= expandedDockTop &&
      pointerY <= dockRenderer.layout.y + dockRenderer.layout.height;
    const pointerInsideDock =
      pointerInsideDockContainer || pointerInsideExpandedDock;

    if (dockRenderer) {
      updateDockRenderer(
        dockRenderer,
        desktop.dockMagnification,
        !activeFocus && inputMode === "fine" && pointerInsideDock ? pointerX : null,
        inputMode === "fine",
        prefersReducedMotion && (activeFocus?.kind === "dock" || dockRenderer.focus) ? 1 : delta,
        activeFocus?.kind === "dock" ? activeFocus : undefined,
      );
      const safari = desktopController.runtimes.safari;
      if (!phoneReveal && !prefersReducedMotion && safari.animation) {
        desktopPresentation.prepareAnimation("safari");
      }
    }

    if (pointerInsidePage) {
      const dx = mouseX - targetMouseRef.current.x;
      const dy = mouseY - targetMouseRef.current.y;

      if (
        inputMode === "fine" &&
        (Math.abs(dx) > 0.0001 || Math.abs(dy) > 0.0001)
      ) {
        mouseIntensityRef.current = 1;
      }

      targetMouseRef.current.set(mouseX, mouseY);
    }

    prevMouseRef.current.copy(currentMouseRef.current);
    currentMouseRef.current.lerp(
      targetMouseRef.current,
      1 - Math.exp(-CONFIG.customAberration.LERP_FACTOR_MULT * delta),
    );
    mouseIntensityRef.current = THREE.MathUtils.lerp(
      mouseIntensityRef.current,
      0,
      1 - Math.exp(-CONFIG.customAberration.INTENSITY_LERP_MULT * delta),
    );

    if (mouseIntensityRef.current < CONFIG.customAberration.INTENSITY_MIN) {
      mouseIntensityRef.current = 0;
    }

    const safeDelta = Math.max(delta, CONFIG.customAberration.SAFE_DELTA_MIN);
    const mouseVelocityX =
      mouseIntensityRef.current > 0
        ? ((currentMouseRef.current.x - prevMouseRef.current.x) *
            CONFIG.customAberration.VEL_MULT) /
          safeDelta
        : 0;
    const mouseVelocityY =
      mouseIntensityRef.current > 0
        ? ((currentMouseRef.current.y - prevMouseRef.current.y) *
            CONFIG.customAberration.VEL_MULT) /
          safeDelta
        : 0;
    const uniforms = pageAberrationMaterialRef.current.uniforms;
    uniforms.u_mouse.value.copy(currentMouseRef.current);
    uniforms.u_aberrationIntensity.value =
      inputMode === "fine" && qualityTier !== "low"
        ? mouseIntensityRef.current
        : 0;
    uniforms.u_mouseVelocity.value.set(mouseVelocityX, mouseVelocityY);
    uniforms.u_scrollVelocity.value = scrollVelocityRef.current;
    const mobileIntensity =
      qualityTier === "low" ? 0.25 : inputMode === "coarse" ? 0.55 : 1;
    uniforms.u_scrollBlur.value = scroll.blur * mobileIntensity;
    uniforms.u_scrollSplit.value = scroll.split * mobileIntensity;
    uniforms.u_scrollVignette.value.set(
      scroll.vignetteXWeight,
      scroll.vignetteInner,
      scroll.vignetteOuter,
      scroll.vignetteFloor,
    );
  });

  useFrame(() => {
    if (gaming.session && capture.ready) return;
    if (!capture.ready && pageGroupRef.current?.getObjectByName("BioPortrait")) capturePendingRef.current = true;
    if (
      (isCaseStudyActive() && !capturePendingRef.current) ||
      (!capturePendingRef.current && !capture.ready) ||
      (capture.ready &&
        revealProgressRef.current < CONFIG.workstation.BROWSER_REVEAL_START) ||
      !pageGroupRef.current ||
      !surfaceGroupRef.current
    ) {
      return;
    }

    if (
      capture.ready &&
      !(portrait && !prefersReducedMotion && revealProgressRef.current < CONFIG.mobile.PHONE.HIDE_AT) &&
      (!monitorHasSignal(monitorState) ||
        windowGroupRef.current?.visible !== true ||
        (!returnBridgeRef.current && desktopController.runtimes.safari.state === "minimized"))
    ) {
      return;
    }

    const target = capture.render(
      gl, scene, camera, pageGroupRef.current, surfaceGroupRef.current, size, qualityTier,
    );
    if (capture.ready) return;
    if (
      !chromeMaterialRef.current || !appMaterialRef.current ||
      !dockMaterialRef.current || !toolbarMaterialRef.current
    ) return;
    const textures = capture.createDesktop(desktop, { width: planeWidth, height: planeHeight }, sourceManifestRef.current);
    if (!textures) {
      onFailure(new Error("Could not create workstation desktop textures"));
      return;
    }
    const {
      chrome: chromeTexture,
      dock: dockRenderer,
      toolbar: toolbarRenderer,
      vscode: vscodeRenderer,
      mask: pageMask,
      layout,
      bounds,
      transform,
    } = textures;
    chromeMaterialRef.current.uniforms.u_texture.value = chromeTexture;
    appMaterialRef.current.uniforms.u_texture.value = vscodeRenderer.texture;
    dockMaterialRef.current.map = dockRenderer.texture;
    dockMaterialRef.current.needsUpdate = true;
    toolbarMaterialRef.current.map = toolbarRenderer.texture;
    toolbarMaterialRef.current.needsUpdate = true;
    configureGenieGeometry(
      genieUniforms,
      layout,
      dockRenderer,
      planeWidth,
      planeHeight,
      getWindowDockIndex("safari"),
    );
    configureGenieGeometry(
      appGenieUniforms,
      textures.editorLayout,
      dockRenderer,
      planeWidth,
      planeHeight,
      getWindowDockIndex("vscode"),
    );
    configurePageAberrationMaterial(
      pageAberrationMaterial,
      target,
      pageMask,
      bounds,
    );
    capturePendingRef.current = false;
    const revealVisible =
      revealProgressRef.current >= CONFIG.workstation.BROWSER_REVEAL_START;
    pageGroupRef.current.visible = !revealVisible;
    placeSurface(surfaceGroupRef.current, transform, workstationReveal(revealProgressRef.current, prefersReducedMotion));
    surfaceGroupRef.current.visible = revealVisible;
  }, 0.5);

  useFrame(() => {
    const surface = surfaceGroupRef.current;
    const contact = journey?.contact;
    const textures = capture.desktop;
    if (dockMesh.current && dockMaterialRef.current && textures) {
      const ratio = textures.dock.heightRatio;
      const unlocked = dockMaterialRef.current.opacity;
      dockMesh.current.scale.y = ratio;
      dockMesh.current.position.y = planeHeight * ((ratio - 1) * .5 - (1 - unlocked) * .245);
    }
    if (!redraw || monitorCovered() || inputMode !== "fine" || phoneReveal || prefersReducedMotion || !readyRef.current ||
        !surface?.visible || !textures || !contact || contact.progress !== 0 || contact.arrival < 1 ||
        revealProgressRef.current < CONFIG.workstation.GENIE_MINIMIZE_AT || loopProgressRef.current ||
        isCaseStudyActive() || returnBridgeRef.current || !wallpaperSettled.current ||
        desktopController.activeApp || desktopController.pendingApp ||
        windowGroupRef.current?.visible || appWindowGroupRef.current?.visible ||
        !monitorState.power || monitorState.syncExternal || monitorState.inputMode !== "LINE" ||
        monitorState.lineInput !== "A") return;
    redraw.prepare(surface, textures.dock.texture, textures.toolbar.texture, monitorState, textures.dock.heightRatio, shortcuts.texture.version);
  }, .7);

  const handlePageClick = (event: ThreeEvent<MouseEvent>) => {
    if (gaming.session || !surfaceGroupRef.current?.visible) return;
    if (portrait && (event.delta > CONFIG.monitor.TAP_SLOP || !framing.current.active)) return;
    if (monitorLocked() || (event.nativeEvent.detail > 0 && blockedPress.current)) {
      event.stopPropagation();
      if (portrait && !framing.current.zoom) focusMonitor(true);
      return;
    }
    if (!monitorHasSignal(monitorState)) {
      if (portrait && monitorState.power) playClips(false);
      return;
    }
    if (returnBridgeRef.current) {
      event.stopPropagation();
      return;
    }

    if (consumedPress.current || scrollbarController.consumeClick(event.nativeEvent.detail)) {
      event.stopPropagation();
      return;
    }

    const pageUv = mapContentUv(event.uv, interactionUvRef.current);
    const bounds = capture.desktop?.bounds;

    if (!pageUv || !bounds) return;

    const toolbarRenderer = capture.desktop?.toolbar;
    const dockRenderer = capture.desktop?.dock;
    const textureWidth =
      dockRenderer?.screen.width ?? toolbarRenderer?.canvas.width;
    const textureHeight =
      dockRenderer?.screen.height ?? toolbarRenderer?.canvas.height;

    if (!textureWidth || !textureHeight) return;

    const pointerX = pageUv.x * textureWidth;
    const pointerY = (1 - pageUv.y) * textureHeight;

    if (portrait && desktopController.activeApp === "vscode" && capture.desktop?.vscode) {
      const editor = capture.desktop.vscode;
      event.stopPropagation();
      if (pointerY <= editor.layout.y + editor.layout.chromeHeight && pointerX > textureWidth * .82) {
        animateWindowTo("vscode", 1);
      } else {
        handleVSCodeClick(editor, pointerX, pointerY);
      }
      return;
    }

    const fullApp = phoneApps && isCanvasApp(desktopController.activeApp);
    if (toolbarRenderer && !fullApp) {
      const toolbarHit = getToolbarHit(
        toolbarRenderer.layout,
        toolbarRenderer.menuType,
        pointerX,
        pointerY,
      );

      if (toolbarHit?.type === "actions" || toolbarHit?.type === "go") {
        event.stopPropagation();
        toolbarRenderer.menuType =
          toolbarRenderer.menuType === toolbarHit.type ? null : toolbarHit.type;
        toolbarRenderer.hoveredMenuItem = null;
        drawToolbar(toolbarRenderer);
        return;
      }

      if (toolbarHit?.type === "menu-item") {
        event.stopPropagation();
        const menuType = toolbarRenderer.menuType;
        toolbarRenderer.menuType = null;
        toolbarRenderer.hoveredMenuItem = null;

        if (menuType === "actions") runAction(getToolbarMenuItems(menuType, toolbarRenderer.layout.apps)[toolbarHit.index]);
        if (menuType === "go") {
          const appId = toolbarRenderer.layout.apps[toolbarHit.index]?.id;
          if (appId) commands[appId]?.(event.delta, pressFocus.current);
          pressFocus.current = null;
        }

        drawToolbar(toolbarRenderer);
        return;
      }

      if (toolbarRenderer.menuType) {
        event.stopPropagation();
        toolbarRenderer.menuType = null;
        toolbarRenderer.hoveredMenuItem = null;
        drawToolbar(toolbarRenderer);
        return;
      }
    }

    if (dockRenderer && !fullApp) {
      const dockIndex = getDockHoveredIndex(
        dockRenderer.layout,
        dockRenderer.scales,
        dockRenderer.x,
        pointerX,
      );
      const dockItem = getDockItemBounds(
        dockRenderer.layout,
        dockRenderer.scales,
        dockRenderer.x,
        dockIndex,
      );
      const dockItemHit = portrait || inputMode === "coarse"
        ? pointerX >= dockRenderer.layout.x && pointerX <= dockRenderer.layout.x + dockRenderer.layout.width &&
          pointerY >= dockRenderer.layout.y
        : pointerX >= dockItem.x && pointerX <= dockItem.x + dockItem.width &&
          pointerY >= dockItem.y && pointerY <= dockRenderer.layout.y + dockRenderer.layout.height;

      if (dockItemHit) {
        event.stopPropagation();

        commands[dockRenderer.layout.apps[dockIndex].id]?.(event.delta);
        return;
      }
    }

    if (!desktopController.activeApp && !desktopController.pendingApp) {
      const shortcut = desktopGameAt(pageUv.x, 1 - pageUv.y, gameStrip);
      if (shortcut) {
        event.stopPropagation();
        commands[shortcut.id]?.(event.delta, pressFocus.current);
        pressFocus.current = null;
        return;
      }
    }
    if (desktopController.runtimes.safari.animation) return;

    const activeApp = desktopController.activeApp;
    if (isCanvasApp(activeApp)) {
      event.stopPropagation();
      if (desktopController.runtimes[activeApp].state !== "open" || !capture.desktop) return;
      const surface = capture.desktop.apps;
      const id = surface.hit(pointerX, pointerY);
      if (id === "close") closeWindow(activeApp);
      else if (id === "minimize") animateWindowTo(activeApp, 1);
      else if (id) {
        const element = desktopHost.current?.querySelector<HTMLElement>('[data-crt-item="' + id + '"]');
        if ((id === "subject" || id === "body") && (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) {
          element.focus({ preventScroll: true });
          const index = surface.indexAt(id, pointerX, pointerY);
          element.setSelectionRange(index, index);
          capture.apps.updateField(id, element.value, index, index);
        } else element?.click();
      }
      return;
    }
    const browserLayout = activeApp === "vscode" ? capture.desktop?.editorLayout : capture.desktop?.layout;
    const activeGroup = activeApp ? getWindowGroup(activeApp) : null;
    const windowIsVisible = activeGroup?.visible === true;

    if (browserLayout && activeApp && windowIsVisible) {
      const browserControl = getBrowserControlHit(
        browserLayout,
        desktop,
        pointerX,
        pointerY,
        textureWidth / size.width,
      );

      if (browserControl === "close") {
        event.stopPropagation();
        closeWindow(activeApp);
        return;
      }

      if (browserControl === "minimize") {
        event.stopPropagation();

        if (desktopController.runtimes[activeApp].animation?.to !== 1) {
          animateWindowTo(activeApp, 1);
        }
        return;
      }
    }

    if (!activeApp || desktopController.runtimes[activeApp].state !== "open") {
      return;
    }

    if (
      activeApp === "vscode" &&
      capture.desktop?.vscode &&
      handleVSCodeClick(capture.desktop?.vscode, pointerX, pointerY)
    ) {
      event.stopPropagation();
      return;
    }

    if (activeApp !== "safari") return;

    const pageX = (pageUv.x - bounds.x) / bounds.width;
    const pageY = (pageUv.y - bounds.y) / bounds.height;

    if (
      !isThemeToggleHit({
        pageX,
        pageY,
        viewport,
        size: layoutSize,
        leftX,
        rightX,
      })
    ) {
      return;
    }

    event.stopPropagation();
    setTheme(theme === "Light" ? "Dark" : "Light");
  };

  const handlePagePointerDown = (event: ThreeEvent<PointerEvent>) => {
    consumedPress.current = false;
    blockedPress.current = monitorLocked();
    if (!surfaceGroupRef.current?.visible || blockedPress.current || !monitorHasSignal(monitorState) || gl.domElement.closest("[inert]")) return;
    if (!capture.desktop?.toolbar.menuType || document.activeElement !== document.body) {
      pressFocus.current = document.activeElement;
    }
    const tools = capture.apps.tools;
    const edition = capture.apps.edition;
    const gallery = !edition.menu && !tools && capture.apps.section === "projects";
    if ((tools || gallery) && desktopController.openApp === "reader" && capture.desktop && !returnBridgeRef.current &&
        !capture.desktop.toolbar.menuType && !tilePress.current && event.button === 0 && event.isPrimary) {
      const uv = mapContentUv(event.uv, interactionUvRef.current);
      if (!uv) return;
      const { apps, dock } = capture.desktop;
      const x = uv.x * dock.screen.width;
      const y = (1 - uv.y) * dock.screen.height;
      const id = apps.hit(x, y);
      if (gallery && (id?.startsWith("row-") || id?.startsWith("project-"))) {
        edition.gallery.motion.begin(0, performance.now());
        const stride = apps.layout.scale * pageFrame(apps.phone).scale * edition.gallery.stride;
        galleryPress.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, origin: x, stride };
        return;
      }
      if (!tools || !id?.startsWith("tile-")) return;
      event.stopPropagation();
      consumedPress.current = true;
      tilePress.current = {
        tools, pointer: event.pointerId, index: Number(id.slice(5)), x: event.clientX, y: event.clientY,
        origin: apps.tilePoint(x, y), moved: false,
      };
      return;
    }
    if (
      returnBridgeRef.current !== null ||
      desktopController.activeApp !== "vscode" ||
      desktopController.runtimes.vscode.state !== "open"
    ) {
      return;
    }

    if (!portrait) scrollbarController.begin(event);
  };

  const handlePagePointerMove = (event: ThreeEvent<PointerEvent>) => {
    scrollbarController.move(event);
  };

  const finishVSCodeScrollbarDrag = (event: ThreeEvent<PointerEvent>) => {
    scrollbarController.finish(event);
  };

  return (
    <group>
      {portrait && <MonitorFocus framing={framing} onFocus={focusMonitor} desktopHost={desktopHost} />}
      {journey?.contact && journey.visit && <Wayfinding room={surfaceGroupRef} framing={framing}
        onPortfolio={portfolioShortcut ? returnToPortfolio : undefined} />}
      {journey?.contact && <RecordCollection room={surfaceGroupRef} framing={framing} portrait={portrait} gaming={gaming} />}
      {journey?.contact && <SpeakerControls room={surfaceGroupRef} framing={framing} contact={journey.contact} />}
      <SceneHints room={surfaceGroupRef} portrait={portrait} />
      {!portrait && journey?.contact && journey.visit && (
        <DeskFocus room={surfaceGroupRef} framing={framing} contact={journey.contact} visit={journey.visit}
          desktopHost={desktopHost} panelHost={panelHost}
          onFocus={focusMonitor} panel={panelOpen} onPanel={setPanelOpen} onResize={resizeMonitor}
          onDesktop={() => {
            if (!framing.current.active) return;
            focusMonitor(true);
            playClips(false);
            if (desktopController.activeApp) animateWindowTo(desktopController.activeApp, 1);
          }} />
      )}
      <MonitorKeyboard framing={framing} portrait={portrait} panelHost={panelHost} monitor={monitorState}
        desktop={desktopController} capture={capture} sources={sourceManifestRef} playClips={playClips}
        host={desktopHost} focusRef={keyboardFocus} commands={commands} runAction={runAction}
        openSection={openSection}
        minimize={app => animateWindowTo(app, 1)} close={closeWindow} onSignal={syncPlayStationSignal}
        controlsScale={desktop.safariControlsScale} />
      <group ref={pageGroupRef}>
        <HiddenOverlayRoot value={hiddenOverlayRoot}>
          <Suspense fallback={null}>{children}</Suspense>
        </HiddenOverlayRoot>
      </group>

      <group
        ref={surfaceGroupRef}
        position={[0, 0, CONFIG.workstation.PLANE_Z]}
        visible={false}
      >
        <Suspense fallback={null}>
          <StudioRoom room={roomRef} screen={crtScreenRef} portrait={portrait} deskY={crtFrame.supportY - crtFrame.screenCenter.y}>
            <CRTMonitor
              width={planeWidth}
              monitorState={monitorState}
              onButtonPress={syncPlayStationSignal}
              locked={monitorLocked}
            />
            <WorkstationEnvironment width={planeWidth} portrait={portrait} framing={framing} />
            {phoneReveal && !prefersReducedMotion && (
              <Suspense fallback={null}>
                <PhoneReveal surface={surfaceGroupRef} capture={capture} scale={planeWidth / crtFrame.screenWidth} />
              </Suspense>
            )}
          </StudioRoom>
        </Suspense>
        <CRTDisplay ref={crtScreenRef} redraw={redraw} loopSignal={loopView.signal} monitorState={monitorState} width={planeWidth} height={planeHeight} geometry={planeGeometry} borderGeometry={borderGeometry}>
        <group ref={desktopSignalGroupRef}>
        <mesh
          geometry={desktopGeometry}
          renderOrder={9}
          frustumCulled={false}
          raycast={() => null}
        >
          <meshBasicMaterial
            ref={wallpaperMaterialRef}
            color="#ffffff"
            depthTest={false}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        <mesh geometry={desktopGeometry} renderOrder={9.5} frustumCulled={false} raycast={() => null}
          scale={[gameStrip.width, gameStrip.height, 1]}
          position={[(gameStrip.left + gameStrip.width / 2 - .5) * planeWidth, (.5 - gameStrip.top - gameStrip.height / 2) * planeHeight, 0]}>
          <meshBasicMaterial ref={gameMaterial} map={shortcuts.texture} transparent depthTest={false} depthWrite={false} toneMapped={false} />
        </mesh>
        <group ref={windowGroupRef}>
          <mesh
            geometry={desktopGeometry}
            renderOrder={10}
            frustumCulled={false}
            raycast={() => null}
          >
            <primitive object={windowChromeMaterial} attach="material" />
          </mesh>
          <mesh
            geometry={desktopGeometry}
            renderOrder={11}
            frustumCulled={false}
            raycast={() => null}
          >
            <primitive object={pageAberrationMaterial} attach="material" />
          </mesh>
        </group>
        <group ref={appWindowGroupRef} visible={false}>
          <mesh
            geometry={desktopGeometry}
            renderOrder={portrait ? 14 : 11}
            frustumCulled={false}
            raycast={() => null}
          >
            <primitive object={appWindowMaterial} attach="material" />
          </mesh>
        </group>
        {portrait && <MonitorLogin framing={framing} geometry={desktopGeometry} />}
        <mesh
          ref={dockMesh}
          geometry={desktopGeometry}
          renderOrder={12}
          frustumCulled={false}
          raycast={() => null}
        >
          <meshBasicMaterial
            ref={dockMaterialRef}
            color="#ffffff"
            transparent
            depthTest={false}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        <mesh
          ref={toolbarMesh}
          geometry={desktopGeometry}
          renderOrder={13}
          frustumCulled={false}
          raycast={() => null}
        >
          <meshBasicMaterial
            ref={toolbarMaterialRef}
            color="#ffffff"
            transparent
            depthTest={false}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        </group>
        <PlayStationSignal
          ref={playStationSignalRef}
          returnOnEnd={portrait}
          geometry={desktopGeometry}
          monitorState={monitorState}
        />
        {journey?.signal?.(desktopGeometry)}
        <GamingSignal geometry={desktopGeometry} glass={interactionMeshRef} display={crtScreenRef} />
        </CRTDisplay>
        <mesh
          ref={interactionMeshRef}
          geometry={planeGeometry}
          renderOrder={14}
          frustumCulled={false}
          onClick={handlePageClick}
          onPointerDown={handlePagePointerDown}
          onPointerMove={handlePagePointerMove}
          onPointerUp={finishVSCodeScrollbarDrag}
        >
          <meshBasicMaterial
            colorWrite={false}
            depthTest={false}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  );
}
