import { mobileComposition } from "@/lib/mobileComposition";
import { useColorTexture } from "@/hooks/useColorTexture";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Box3, BufferGeometry, DoubleSide, Group, MathUtils, Matrix4, ShaderMaterial, SRGBColorSpace, Vector2, Vector3, Vector4, VideoTexture } from "three";
import { CONFIG } from "@/config/constants";
import { PROJECT_ORBIT_MEDIA } from "@/data/content";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useAnimationContext } from "@/context/AnimationContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { createProjectOrbitGeometry, projectOrbitLayout, PROJECT_ORBIT_ASPECT, projectOrbitFragmentShader, projectOrbitVertexShader } from "@/lib/projectOrbit";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { projectOrbitCollisionShape, type ProjectOrbitCollider } from "@/lib/projectOrbitCollision";
import { projectOrbitEntranceAt } from "@/lib/projectOrbitEntrance";
import { useProjectOrbitDrag } from "@/hooks/useProjectOrbitDrag";
import { hasCyberFrame } from "@/lib/projectGallery";
import { createProjectOrbitHud } from "@/lib/projectOrbitHud";
import { useOrbitSignal } from "@/context/OrbitSignalContext";
import { heroAssemblyAt } from "@/lib/heroAssembly";
import { fitHeroOrbitSlot, heroModelSlot } from "@/lib/heroModelPlacement";
import { useSceneCapabilities } from "@/context/SceneCapabilitiesContext";

const C = CONFIG.projectOrbit;

function tileCover(width: number, height: number) {
  const aspect = width * PROJECT_ORBIT_MEDIA.rows / (height * PROJECT_ORBIT_MEDIA.columns);
  return new Vector2(Math.max(1, PROJECT_ORBIT_ASPECT / aspect), Math.max(1, aspect / PROJECT_ORBIT_ASPECT));
}

export function ProjectOrbit({ colliderRef, entranceProgressRef, skullGeometry, skullRef }: {
  colliderRef: RefObject<ProjectOrbitCollider>;
  entranceProgressRef: RefObject<{ progress: number; orbitElapsed: number }>;
  skullGeometry: BufferGeometry;
  skullRef: RefObject<Group | null>;
}) {
  const texture = useColorTexture(PROJECT_ORBIT_MEDIA.preview);
  const heroLayout = useHeroLayout();
  const { responsiveScale, size } = heroLayout;
  const { compact, horizontal } = mobileComposition(size.width, size.height);
  const { qualityTier } = useSceneCapabilities();
  const modelDepth = useMemo(() => new Vector3(0, 0, CONFIG.model.DEPTH_Z), []);
  const { progressRef, revealProgressRef, loopProgressRef } = useHeroTransition();
  const { startTrigger } = useAnimationContext();
  const reducedMotion = usePrefersReducedMotion();
  const videoAllowed = !reducedMotion && qualityTier !== "low";
  const signal = useOrbitSignal();
  const [framed] = useState(() => typeof window !== "undefined" && hasCyberFrame(window.location.search));
  const skullBounds = useMemo(() => {
    skullGeometry.computeBoundingBox();
    const bounds = skullGeometry.boundingBox!;
    return {
      corners: Array.from({ length: 8 }, (_, i) => new Vector3(
        i & 1 ? bounds.max.x : bounds.min.x,
        i & 2 ? bounds.max.y : bounds.min.y,
        i & 4 ? bounds.max.z : bounds.min.z,
      )),
      center: bounds.getCenter(new Vector3()),
      projected: new Box3(),
      point: new Vector3(),
    };
  }, [skullGeometry]);
  const group = useRef<Group>(null);
  const rotation = useRef<Group>(null);
  const advanceOrbit = useProjectOrbitDrag(rotation, group, compact);
  const materialRef = useRef<ShaderMaterial>(null);
  const entrance = useRef({ elapsed: 0, started: false, complete: false });
  const scrollSpin = useRef(0);
  const playback = useRef<{ video: HTMLVideoElement; active: boolean } | null>(null);
  const worldScale = useMemo(() => new Vector3(), []);
  const settings = signal.config;
  const radius = responsiveScale * settings.radius;
  const layout = useMemo(() => projectOrbitLayout({ count: settings.count, gap: settings.gap, cardScale: settings.cardScale }), [settings.count, settings.gap, settings.cardScale]);
  const collisionShape = useMemo(() => projectOrbitCollisionShape(layout), [layout]);
  const geometries = useMemo(() => Array.from({ length: layout.count }, (_, index) => createProjectOrbitGeometry(radius, layout, index)), [radius, layout]);
  const hudTexture = useMemo(() => createProjectOrbitHud(), []);
  useEffect(() => () => hudTexture.dispose(), [hudTexture]);
  const posterCover = useMemo(() => {
    const image = texture.image as HTMLImageElement;
    return tileCover(image.width, image.height);
  }, [texture]);
  const material = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: projectOrbitVertexShader,
      fragmentShader: projectOrbitFragmentShader,
      uniforms: {
        uMap: { value: texture },
        uHudMap: { value: hudTexture },
        uHudStyle: { value: 0 },
        uHudDetail: { value: 0 },
        uHudPanel: { value: C.HUD.PANEL_OPACITY },
        uVideo: { value: false },
        uCover: { value: posterCover },
        uAspect: { value: PROJECT_ORBIT_ASPECT },
        uRadius: { value: C.CORNER_RADIUS },
        uBorder: { value: C.BORDER_WIDTH },
        uOpacity: { value: 0 },
        uExitOpacity: { value: 1 },
        uOrbitCenter: { value: new Vector3() },
        uOrbitRadius: { value: 1 },
        uFarBrightness: { value: C.FAR_BRIGHTNESS },
        uOrbitWorld: { value: new Matrix4() },
        uRibbon: { value: new Vector4(radius, layout.pitch, layout.arc, 0) },
        uPhase: { value: 0 },
        uReveal: { value: 0 },
        uTime: { value: 0 },
        uGlitch: { value: 0 },
        uGlitchMediaOnly: { value: 0 },
        uGlitchParams: { value: new Vector4(CONFIG.projectPreview.GLITCH_BANDS, CONFIG.projectPreview.GLITCH_SLICE, CONFIG.projectPreview.GLITCH_SPLIT, CONFIG.projectPreview.GLITCH_HZ) },
        uSkullBounds: { value: new Vector4() },
        uSkullDepth: { value: 0 },
        uFadeReach: { value: 1 },
        uContentOpacity: { value: 0 },
        uFrontOpacity: { value: 0 },
        uGlow: { value: 0 },
        uHologramTint: { value: C.HOLOGRAM_TINT },
        uScan: { value: new Vector3(C.HOLOGRAM_SCAN_LINES, C.HOLOGRAM_SCAN_STRENGTH, C.HOLOGRAM_SCAN_SPEED) },
      },
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      toneMapped: false,
    });
  }, [texture, hudTexture, posterCover, radius, layout]);

  useEffect(() => {
    if (!videoAllowed) return;
    const video = document.createElement("video");
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "none";
    const videoTexture = new VideoTexture(video);
    videoTexture.colorSpace = SRGBColorSpace;
    const current = { video, active: false };
    playback.current = current;
    const play = () => {
      if (current.active) void video.play().catch(() => undefined);
    };
    const ready = () => {
      if (!video.videoWidth || !video.videoHeight) return;
      material.uniforms.uMap.value = videoTexture;
      material.uniforms.uVideo.value = true;
      material.uniforms.uCover.value = tileCover(video.videoWidth, video.videoHeight);
    };
    const showPoster = () => {
      material.uniforms.uMap.value = texture;
      material.uniforms.uVideo.value = false;
      material.uniforms.uCover.value = posterCover;
    };
    const visibility = () => {
      if (document.hidden) {
        current.active = false;
        video.pause();
      }
    };
    video.addEventListener("playing", ready);
    video.addEventListener("error", showPoster);
    document.addEventListener("pointerdown", play);
    document.addEventListener("visibilitychange", visibility);
    video.src = PROJECT_ORBIT_MEDIA.loop;
    return () => {
      playback.current = null;
      video.removeEventListener("playing", ready);
      video.removeEventListener("error", showPoster);
      document.removeEventListener("pointerdown", play);
      document.removeEventListener("visibilitychange", visibility);
      video.pause();
      video.removeAttribute("src");
      video.load();
      showPoster();
      videoTexture.dispose();
    };
  }, [material, texture, posterCover, videoAllowed]);

  useEffect(() => () => geometries.forEach((geometry) => geometry.dispose()), [geometries]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => { colliderRef.current.object = null; colliderRef.current.active = false; }, [colliderRef]);

  useFrame((state, delta) => {
    const currentMaterial = materialRef.current;
    if (!currentMaterial) return;
    const dt = Math.min(delta, 1 / 30);
    const assembly = heroAssemblyAt(progressRef.current, reducedMotion, compact && !horizontal);
    const exit = 1 - assembly.orbitOpacity;
    const present = startTrigger && revealProgressRef.current === 0 && !caseStudyStage.open;
    const frame = framed && !compact && settings.style === "cyberpunk" ? CONFIG.cvProjects.HUD : null;
    currentMaterial.uniforms.uHudPanel.value = frame?.ORBIT_PANEL ?? C.HUD.PANEL_OPACITY;
    currentMaterial.uniforms.uContentOpacity.value = MathUtils.lerp(frame?.ORBIT_CONTENT ?? settings.contentOpacity, 1, assembly.unfold);
    currentMaterial.uniforms.uFrontOpacity.value = MathUtils.lerp(frame?.ORBIT_FRONT ?? settings.frontOpacity, 1, assembly.unfold);
    currentMaterial.uniforms.uFadeReach.value = settings.fadeReach;
    currentMaterial.uniforms.uGlow.value = settings.glow;
    currentMaterial.uniforms.uHudStyle.value = settings.style === "cyberpunk" ? 1 : 0;
    currentMaterial.uniforms.uHudDetail.value = settings.hudDetail;
    currentMaterial.uniforms.uTime.value = reducedMotion ? 0 : state.clock.elapsedTime;
    currentMaterial.uniforms.uGlitch.value = reducedMotion ? 0 : settings.glitch;
    currentMaterial.uniforms.uGlitchMediaOnly.value = settings.glitchScope === "media" ? 1 : 0;
    const intro = entrance.current;
    const videoActive = present && intro.complete && exit < 1 && videoAllowed && !document.hidden;
    const currentPlayback = playback.current;
    if (currentPlayback && currentPlayback.active !== videoActive) {
      currentPlayback.active = videoActive;
      if (videoActive) void currentPlayback.video.play().catch(() => undefined);
      else currentPlayback.video.pause();
    }
    if (!startTrigger) {
      intro.elapsed = 0;
      intro.started = false;
      intro.complete = false;
    }
    if (startTrigger && entranceProgressRef.current.progress >= C.ENTRANCE_START) intro.started = true;
    if (intro.started && reducedMotion) intro.complete = true;
    if (rotation.current && present && exit < 1 && intro.started && !reducedMotion && !document.hidden) {
      if (!intro.complete) {
        intro.elapsed = entranceProgressRef.current.orbitElapsed;
        rotation.current.rotation.y = projectOrbitEntranceAt(intro.elapsed, layout.arc).phase;
        intro.complete = intro.elapsed >= C.ENTRANCE_DURATION;
      }
    }
    const moving = present && exit < 1 && intro.complete && !document.hidden;
    const scrollAngle = intro.complete ? assembly.spin - scrollSpin.current : 0;
    advanceOrbit(delta, moving && loopProgressRef.current === 0 && progressRef.current <= CONFIG.heroAssembly.UNFOLD_START, reducedMotion, moving, scrollAngle);
    if (rotation.current) {
      rotation.current.rotation.y += scrollAngle;
      scrollSpin.current = intro.complete ? assembly.spin : 0;
      currentMaterial.uniforms.uPhase.value = rotation.current.rotation.y;
    }
    currentMaterial.uniforms.uRibbon.value.set(radius, layout.pitch, layout.arc, assembly.unfold);
    const reveal = intro.complete ? 1 : projectOrbitEntranceAt(intro.elapsed, layout.arc).reveal;
    currentMaterial.uniforms.uReveal.value = reveal;
    const targetOpacity = present && intro.started ? 1 : 0;
    const opacityResponse = targetOpacity > currentMaterial.uniforms.uOpacity.value ? C.ENTRANCE_RESPONSE : C.RESPONSE;
    currentMaterial.uniforms.uOpacity.value = reducedMotion ? targetOpacity : MathUtils.damp(currentMaterial.uniforms.uOpacity.value, targetOpacity, opacityResponse, dt);
    currentMaterial.uniforms.uExitOpacity.value = assembly.orbitOpacity;
    if (group.current) {
      const orbitScale = compact ? 1 + .26 * assembly.orbitExpansion : fitHeroOrbitSlot(
        heroModelSlot(heroLayout, progressRef.current),
        radius * layout.height / state.viewport.getCurrentViewport(state.camera, modelDepth).height,
        assembly.orbitExpansion,
      );
      group.current.scale.setScalar(orbitScale);
      group.current.position.z = -radius * orbitScale * assembly.unfold;
      group.current.rotation.x = MathUtils.degToRad(settings.tiltX) * (1 - assembly.unfold);
      group.current.rotation.z = MathUtils.degToRad(settings.tiltZ) * (1 - assembly.unfold);
      group.current.visible = currentMaterial.uniforms.uOpacity.value > 0.001 && exit < 1;
      group.current.getWorldPosition(currentMaterial.uniforms.uOrbitCenter.value);
      group.current.updateWorldMatrix(true, false);
      worldScale.setFromMatrixScale(group.current.matrixWorld);
      currentMaterial.uniforms.uOrbitRadius.value = radius * worldScale.x;
      currentMaterial.uniforms.uOrbitWorld.value.copy(group.current.matrixWorld);
      if (group.current.visible && skullRef.current) {
        const skull = skullRef.current;
        skull.updateWorldMatrix(true, false);
        const { corners, center, projected, point } = skullBounds;
        projected.makeEmpty();
        for (const corner of corners) {
          point.copy(corner).applyMatrix4(skull.matrixWorld).project(state.camera);
          projected.expandByPoint(point);
        }
        currentMaterial.uniforms.uSkullBounds.value.set(
          (projected.min.x + projected.max.x) / 2,
          (projected.min.y + projected.max.y) / 2,
          (projected.max.x - projected.min.x) / 2,
          (projected.max.y - projected.min.y) / 2,
        );
        point.copy(center).applyMatrix4(skull.matrixWorld).applyMatrix4(state.camera.matrixWorldInverse);
        currentMaterial.uniforms.uSkullDepth.value = -point.z;
      }
    }
    colliderRef.current.object = rotation.current;
    colliderRef.current.radius = radius;
    colliderRef.current.shape = collisionShape;
    colliderRef.current.active = present && exit < 1 && reveal > 0 && currentMaterial.uniforms.uOpacity.value > 0.01;
    colliderRef.current.opacity = currentMaterial.uniforms.uOpacity.value * assembly.orbitOpacity;
    colliderRef.current.reveal = reveal;
    colliderRef.current.phase = rotation.current?.rotation.y ?? 0;
    colliderRef.current.curvature = 1 - assembly.unfold;
  }, -2);

  return (
    <group ref={group} position={[0, responsiveScale * settings.offsetY, 0]} rotation={[MathUtils.degToRad(settings.tiltX), 0, MathUtils.degToRad(settings.tiltZ)]}>
      <group ref={rotation}>
        {Array.from({ length: layout.count }, (_, index) => {
          const angle = index / layout.count * Math.PI * 2;
          return (
            <mesh
              key={index}
              frustumCulled={false}
              geometry={geometries[index]}
              position={[Math.sin(angle) * radius, 0, Math.cos(angle) * radius]}
              rotation={[0, angle, 0]}
            >
              <primitive object={material} attach="material" ref={index === 0 ? materialRef : undefined} />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}
