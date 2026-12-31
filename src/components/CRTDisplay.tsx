"use client";

import { createPortal, useFrame } from "@react-three/fiber";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import * as THREE from "three";
import { CONFIG } from "@/config/constants";
import { inFront } from "./Collection/catalogue";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import {
  createMonitorUniforms,
  createMonitorScreenRuntime,
  mapMonitorScreenUv,
  monitorShader,
} from "@/lib/monitorScreen";
import type { MonitorState } from "@/lib/monitorState";
import { crtMorph } from "@/lib/crtScreen";
import { useSceneCapabilities } from "@/context/SceneCapabilitiesContext";
import { cameraSignalShader } from "./Workstation/cameraSignal";
import { createCRTLight } from "./Workstation/crtLight";
import type { LoopView } from "./Workstation/LoopView";
import type { WorkstationRedraw } from "./Workstation/WorkstationRedraw";

const vertexShader = `
attribute float screenEdge;
attribute vec2 screenUv;
varying float vEdge;
varying vec2 vUv;
varying vec2 vScreenUv;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vUv = uv;
  vScreenUv = screenUv;
  vEdge = screenEdge;
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = normalize(-view.xyz);
  gl_Position = projectionMatrix * view;
}
`;

const fragmentShader = `
varying float vEdge;
uniform sampler2D desktop;
uniform sampler2D heroFrame;
uniform float heroMix;
uniform float heroFit;
uniform vec2 frameSize;
uniform vec2 texel;
uniform vec2 desktopScale;
uniform float amount;
uniform float vignette;
uniform float scanlines;
uniform float scanStrength;
uniform float phosphor;
uniform float chromatic;
uniform float noise;
uniform float glow;
uniform float reflection;
varying vec2 vUv;
varying vec2 vScreenUv;
varying vec3 vNormal;
varying vec3 vView;
${monitorShader}
${cameraSignalShader}
void main() {
  vec2 p = vScreenUv * 2.0 - 1.0;
  #ifdef BLACK_GLASS_MARGIN
  vec3 color = vec3(0.0);
  #else
  vec2 raster = (vUv - 0.5) / monitorPowerSize + 0.5;
  raster = (raster - 0.5) / monitorUnderScan + 0.5;
  float rasterMask = step(0.0, raster.x) * step(raster.x, 1.0) * step(0.0, raster.y) * step(raster.y, 1.0);
  if (monitorDelay > 0.5) {
    raster = fract(raster + vec2(${CONFIG.monitor.HV_HORIZONTAL_SHIFT.toFixed(8)}, 0.5));
    rasterMask *= step(${CONFIG.monitor.HV_HORIZONTAL_BLANK.toFixed(8)}, raster.x) * step(${CONFIG.monitor.HV_VERTICAL_BLANK.toFixed(8)}, raster.y);
  }
  if (monitorSync > 0.0) {
    float roll = fract(monitorTime * ${CONFIG.monitor.SYNC_ROLL_SPEED.toFixed(8)}) * monitorSync;
    float drift = (sin(monitorTime * 2.1) * ${CONFIG.monitor.SYNC_DRIFT.toFixed(8)} + sin(raster.y * 18.0 + monitorTime) * 0.001) * monitorSync;
    float jump = step(0.985, sin(monitorTime * 1.7)) * ${CONFIG.monitor.SYNC_JUMP.toFixed(8)} * monitorSync;
    raster = fract(raster + vec2(drift + jump, roll));
  }
  vec2 split = p * dot(p,p) * chromatic * amount;
  vec2 reception = vec2(1., 0.);
  if (cameraSignal.y > 0.) reception = fpvReception(raster, split);
  vec3 color = monitorSample(raster);
  color.r = monitorSample(clamp(raster + split, 0.0, 1.0)).r;
  color.b = monitorSample(clamp(raster - split, 0.0, 1.0)).b;
  vec3 halo = monitorSample(raster + vec2(texel.x,0.0));
  halo += monitorSample(raster - vec2(texel.x,0.0));
  halo += monitorSample(raster + vec2(0.0,texel.y));
  halo += monitorSample(raster - vec2(0.0,texel.y));
  if (monitorInput != 1.0 && monitorAperture != 0.0) color += (color - halo * 0.25) * monitorAperture * ${CONFIG.monitor.APERTURE_STRENGTH.toFixed(8)};
  color += max(halo * 0.25 - 0.65, 0.0) * glow * amount;
  color = color * reception.x + reception.y * smoothstep(-.018, .08, color.g);
  if (cameraMeter >= 0.) color = cameraOverlay(color, vUv);
  float scanFootprint = fwidth(vUv.y) * scanlines;
  float scanVisibility = 1.0 - smoothstep(0.35, 0.9, scanFootprint);
  float scan = 0.5 + 0.5 * cos(vUv.y * scanlines * 6.2831853);
  color *= 1.0 - scan * scanStrength * scanVisibility * amount;
  vec3 triad = 0.5 + 0.5 * cos(vec3(0.0,2.0944,4.1888) + vUv.x / texel.x * 6.2831853 / 3.0);
  float triadVisibility = 1.0 - smoothstep(0.5, 1.5, fwidth(vUv.x) / texel.x);
  color *= 1.0 - triad * phosphor * triadVisibility * amount;
  color *= 1.0 - vignette * pow(dot(p,p) * 0.5, 1.6) * amount;
  float grain = fract(sin(dot(floor(vUv / texel), vec2(12.9898,78.233))) * 43758.5453) - 0.5;
  color += grain * noise * amount;
  vec2 distanceToEdge = abs(vUv * 2.0 - 1.0) - 1.0;
  vec2 antialias = max(fwidth(distanceToEdge), vec2(0.000001));
  vec2 coverage = 1.0 - smoothstep(-antialias, vec2(0.0), distanceToEdge);
  float image = coverage.x * coverage.y;
  color = monitorColor(color);
  if (heroMix > 0.0) {
    float aspect = frameSize.x / frameSize.y / ${CONFIG.workstation.PLANE_ASPECT};
    vec2 uv = (vUv - 0.5) * max(vec2(1.0), vec2(1.0 / aspect, aspect)) + 0.5;
    uv = mix(uv, gl_FragCoord.xy / frameSize, heroFit);
    vec2 fringe = vec2(0.0016, 0.0) * (1.0 - heroFit);
    vec3 hero = texture2D(heroFrame, uv).rgb;
    hero.r = texture2D(heroFrame, uv + fringe).r;
    hero.b = texture2D(heroFrame, uv - fringe).b;
    hero *= 1.0 - (1.0 - heroFit) * (0.18 * scan + 0.12 * dot(p, p));
    color = mix(color, hero, heroMix);
  }
  color = mix(color, vec3(0.8), monitorPowerFlash);
  color *= image * mix(rasterMask * monitorPowerLevel, 1.0, heroMix);
  #endif
  vec3 reflected = reflect(-normalize(vView), normalize(vNormal));
  float softbox = exp(-pow((reflected.x + 0.32) * 7.0, 2.0) - pow((reflected.y - 0.45) * 2.0, 2.0));
  float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0), 3.0);
  color += vec3(0.75,0.86,1.0) * reflection * (softbox + fresnel) * amount;
  gl_FragColor = vec4(max(color,0.0),1.0);
  #include <colorspace_fragment>
}
`;

export type CameraFeed = {
  camera: THREE.Camera;
  target: THREE.WebGLRenderTarget;
  dirty: boolean;
  signal: { field: number; loss: number; burst: number };
  hud: THREE.Texture;
  replay: { texture: THREE.Texture; alpha: number; energy: number };
  readonly meter: number;
  readonly stamp: number;
  readonly focused: boolean;
  frameDesk(camera: THREE.PerspectiveCamera, handheldFocus: number): void;
};

export type CRTDisplayHandle = {
  desktopScene: THREE.Scene;
  readonly cameraFeed: CameraFeed | null;
  setCameraFeed(feed: CameraFeed | null): void;
  light: THREE.Texture;
  emission: THREE.Color;
  readonly preparingFrame: boolean;
  prepareFrame(onRendered: () => void): void;
  rasterScale(target: THREE.Vector2): THREE.Vector2;
  mapContentUv(source: THREE.Vector2, target: THREE.Vector2): boolean;
};

export const CRTDisplay = forwardRef<CRTDisplayHandle, {
  monitorState: MonitorState;
  redraw: WorkstationRedraw | null;
  loopSignal: LoopView["signal"];
  width: number;
  height: number;
  geometry: THREE.BufferGeometry;
  borderGeometry: THREE.BufferGeometry;
  children: ReactNode;
}>(function CRTDisplay(
  { width, height, geometry, borderGeometry, monitorState, loopSignal, redraw, children },
  ref,
) {
  const { revealProgressRef } = useHeroTransition();
  const reducedMotion = usePrefersReducedMotion();
  const monitorRuntime = useMemo(createMonitorScreenRuntime, []);
  const monitorUniforms = useMemo(createMonitorUniforms, []);
  const meshRef = useRef<THREE.Mesh>(null);
  const { qualityTier } = useSceneCapabilities();
  const projectedCorners = useMemo(
    () => [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
    [],
  );

  const warmFrame = useRef<(() => void) | null>(null);
  const desktopReady = useRef(false);
  const feedRef = useRef<CameraFeed | null>(null);
  const resources = useMemo(() => {
    const tuning = CONFIG.workstation;
    const target = new THREE.WebGLRenderTarget(tuning.CRT_TARGET_MAX_SIZE,
      Math.round(tuning.CRT_TARGET_MAX_SIZE / tuning.PLANE_ASPECT),
      { depthBuffer: false, stencilBuffer: false });
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    camera.position.z = 1;
    const material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, toneMapped: false,
      uniforms: {
        ...monitorUniforms,
        ...loopSignal,
        amount: { value: 0 },
        desktop: { value: target.texture },
        desktopScale: { value: new THREE.Vector2(1, 1) },
        cameraSignal: { value: new THREE.Vector3() },
        cameraHud: { value: null },
        cameraTrace: { value: null },
        cameraInk: { value: new THREE.Vector2() },
        cameraMeter: { value: -1 },
        cameraStamp: { value: 0 },
        texel: { value: new THREE.Vector2(1 / target.width, 1 / target.height) },
        vignette: { value: tuning.CRT_VIGNETTE },
        scanlines: { value: tuning.CRT_SCANLINES },
        scanStrength: { value: tuning.CRT_SCANLINE_STRENGTH },
        phosphor: { value: tuning.CRT_PHOSPHOR_STRENGTH },
        chromatic: { value: tuning.CRT_CHROMATIC },
        noise: { value: tuning.CRT_NOISE },
        glow: { value: tuning.CRT_GLOW },
        reflection: { value: tuning.CRT_REFLECTION },
      },
    });
    const marginMaterial = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, toneMapped: false,
      defines: { BLACK_GLASS_MARGIN: 1 },
      uniforms: material.uniforms,
    });
    return { scene, camera, material, marginMaterial, target, light: createCRTLight(material.uniforms) };
  }, [monitorUniforms, loopSignal]);

  useImperativeHandle(
    ref,
    () => ({
      desktopScene: resources.scene,
      get cameraFeed() { return feedRef.current; },
      setCameraFeed: feed => { feedRef.current = feed; },
      light: resources.light.texture,
      emission: resources.light.emission,
      get preparingFrame() { return warmFrame.current !== null; },
      prepareFrame: onRendered => { warmFrame.current = onRendered; },
      rasterScale: target => target.copy(monitorUniforms.monitorPowerSize.value).multiplyScalar(monitorUniforms.monitorUnderScan.value),
      mapContentUv: (source, target) =>
        mapMonitorScreenUv(source, target, monitorUniforms),
    }),
    [monitorUniforms, resources],
  );

  useEffect(() => () => {
    resources.light.dispose();
    resources.target.dispose();
    resources.material.dispose();
    resources.marginMaterial.dispose();
  }, [resources]);

  useFrame(({ camera: mainCamera, gl, size, scene: world }, delta) => {
    const hadDesktop = desktopReady.current;
    desktopReady.current = false;
    if (inFront.has(gl)) return;
    monitorRuntime.update(monitorUniforms, monitorState, delta, reducedMotion);
    if (!meshRef.current) return;
    if (!warmFrame.current && (!meshRef.current.parent?.visible || revealProgressRef.current < CONFIG.workstation.BROWSER_REVEAL_START)) return;
    const { target, scene, camera: screenCamera, material } = resources;
    const feed = feedRef.current;
    const uniforms = material.uniforms;
    const live = warmFrame.current ? null : feed;
    uniforms.cameraHud.value = live?.hud ?? null;
    uniforms.cameraTrace.value = live?.replay.texture ?? null;
    uniforms.cameraInk.value.set(live?.replay.alpha ?? 0, live?.replay.energy ?? 0);
    uniforms.cameraMeter.value = live?.meter ?? -1;
    uniforms.cameraStamp.value = reducedMotion ? 0 : live?.stamp ?? 0;
    const signal = !reducedMotion && live?.signal;
    if (signal) uniforms.cameraSignal.value.set(signal.field, signal.loss, signal.burst);
    else uniforms.cameraSignal.value.set(0, 0, 0);
    if (feed && !warmFrame.current) {
      monitorUniforms.monitorPowerLevel.value = 1;
      monitorUniforms.monitorPowerSize.value.set(1, 1);
      monitorUniforms.monitorNoSignal.value = 0;
      if (!feed.dirty && uniforms.desktop.value === feed.target.texture) return;
      const screen = meshRef.current;
      const visible = screen.visible;
      const previous = gl.getRenderTarget();
      const autoClear = gl.autoClear;
      try {
        screen.visible = false;
        gl.autoClear = true;
        gl.setRenderTarget(feed.target);
        gl.render(world, feed.camera);
        uniforms.desktop.value = feed.target.texture;
        uniforms.desktopScale.value.set(1, 1);
        uniforms.texel.value.set(1 / feed.target.width, 1 / feed.target.height);
        feed.dirty = false;
      } finally {
        screen.visible = visible;
        gl.setRenderTarget(previous);
        gl.autoClear = autoClear;
      }
      return;
    }
    const restoring = uniforms.desktop.value !== target.texture;
    const updateRatio = redraw?.desktopUpdateRatio;
    if (!restoring && !warmFrame.current && redraw?.canReuseScreen(mainCamera)) {
      desktopReady.current = true;
      return;
    }
    const onRendered = warmFrame.current;
    warmFrame.current = null;
    const cameraLeft = -width / 2;
    const cameraRight = width / 2;
    const cameraTop = height / 2;
    const cameraBottom = -height / 2;
    if (
      screenCamera.left !== cameraLeft ||
      screenCamera.right !== cameraRight ||
      screenCamera.top !== cameraTop ||
      screenCamera.bottom !== cameraBottom
    ) {
      screenCamera.left = cameraLeft;
      screenCamera.right = cameraRight;
      screenCamera.top = cameraTop;
      screenCamera.bottom = cameraBottom;
      screenCamera.updateProjectionMatrix();
    }
    material.uniforms.amount.value = crtMorph(revealProgressRef.current, reducedMotion, !!onRendered);
    const [center, right, top] = projectedCorners;
    meshRef.current.localToWorld(center.set(0, 0, 0)).project(mainCamera);
    meshRef.current.localToWorld(right.set(width / 2, 0, 0)).project(mainCamera);
    meshRef.current.localToWorld(top.set(0, height / 2, 0)).project(mainCamera);
    const projectedWidth = Math.abs(right.x - center.x) * size.width;
    const projectedHeight = Math.abs(top.y - center.y) * size.height;
    const qualityMax =
      qualityTier === "low"
        ? CONFIG.workstation.CRT_TARGET_LOW_MAX_SIZE
        : qualityTier === "balanced"
          ? CONFIG.workstation.CRT_TARGET_BALANCED_MAX_SIZE
          : CONFIG.workstation.CRT_TARGET_MAX_SIZE;
    const desiredWidth = Math.ceil(
      Math.max(projectedWidth, projectedHeight * CONFIG.workstation.PLANE_ASPECT) *
        gl.getPixelRatio() *
        CONFIG.workstation.CRT_TARGET_PROJECTED_SCALE,
    );
    const minWidth = CONFIG.workstation.CRT_TARGET_MIN_SIZE;
    const aspect = CONFIG.workstation.PLANE_ASPECT;
    const capacity = THREE.MathUtils.clamp(Math.ceil(Math.max(size.width, size.height * aspect) *
      gl.getPixelRatio() * CONFIG.workstation.CRT_TARGET_PROJECTED_SCALE), minWidth, qualityMax);
    const resized = target.width !== capacity;
    if (resized) target.setSize(capacity, Math.round(capacity / aspect));
    const targetWidth = THREE.MathUtils.clamp(desiredWidth, minWidth, capacity);
    const resizeRatio = Math.abs(target.viewport.z - targetWidth) / target.viewport.z;
    const reset = restoring || resized || resizeRatio >= CONFIG.workstation.TARGET_RESIZE_THRESHOLD;
    if (reset) {
      uniforms.desktop.value = target.texture;
      const targetHeight = Math.round(targetWidth / aspect);
      target.viewport.set(0, 0, targetWidth, targetHeight);
      target.scissor.copy(target.viewport);
      target.scissorTest = true;
      material.uniforms.texel.value.set(1 / targetWidth, 1 / targetHeight);
      material.uniforms.desktopScale.value.set(targetWidth / target.width, targetHeight / target.height);
    }
    const previousTarget = gl.getRenderTarget();
    const fullHeight = target.scissor.w;
    const stableDesktop = updateRatio != null && !onRendered;
    if (hadDesktop && stableDesktop && !reset && target.scissorTest && updateRatio < 1) {
      target.scissor.w = Math.min(fullHeight, Math.ceil(target.viewport.w * updateRatio) + 1);
    }
    const autoClear = gl.autoClear;
    try {
      gl.autoClear = true;
      gl.setRenderTarget(target);
      gl.render(scene, screenCamera);
      resources.light.render(gl, screenCamera, delta);
      desktopReady.current = stableDesktop;
    } finally {
      target.scissor.w = fullHeight;
      gl.setRenderTarget(previousTarget);
      gl.autoClear = autoClear;
    }
    onRendered?.();
  }, 0.75);

  return <>
    {createPortal(children, resources.scene)}
    <mesh name="CRT_BlackGlassMargin" geometry={borderGeometry}
      material={resources.marginMaterial} raycast={() => null} />
    <mesh ref={meshRef} name="CRT_LiveScreen" geometry={geometry}
      material={resources.material} raycast={() => null} />

  </>;
});
