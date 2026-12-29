import { mobileComposition } from "@/lib/mobileComposition";
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { useAnimationContext } from "@/context/AnimationContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { curlScrimCoverY } from "@/lib/detailsCurl";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { CONFIG } from "../config/constants";
import { useSceneCapabilities } from "@/context/SceneCapabilitiesContext";
import { ProjectOrbit } from "@/components/ProjectOrbit";
import { SkullParticles } from "@/components/SkullParticles";
import { SkullGlass } from "@/components/SkullGlass";
import type { ProjectOrbitCollider } from "@/lib/projectOrbitCollision";
import { heroAssemblyAt } from "@/lib/heroAssembly";
import { heroModelPlacement, landscapeOrbitDrop } from "@/lib/heroModelPlacement";

// Nothing of the model may show above the details gradient. Cutting it there
// rather than fading it keeps the model's own opacity out of it: the cut edge
// lands where the gradient is already at full cover, so it never shows. Module
// scope like the curl's own uniforms, for the one model in the scene.
const CLIP_DISABLED = 1e6;
const FOLD_CLIP = new THREE.Plane(new THREE.Vector3(0, -1, 0), CLIP_DISABLED);
const FOLD_CLIP_PLANES = [FOLD_CLIP];

useGLTF.setDecoderPath("/draco/");

export default function Model({ isDebug }: { isDebug: boolean }) {
  const { size } = useHeroLayout();
  const study = useFolioStudy();
  const desktop = !!study && !mobileComposition(size.width, size.height).compact;
  if ((desktop || study?.device) && study?.Hero) return null;
  if (!desktop && study?.MobileModel) return <study.MobileModel />;
  return <PortfolioModel isDebug={isDebug} hideOrbit={desktop ? study.hideOrbit : study?.hideMobileOrbit} />;
}

export function PortfolioModel({ isDebug, hideOrbit, turn }: { isDebug: boolean; hideOrbit?: boolean; turn?: THREE.Euler }) {
  const animGroupRef = useRef<THREE.Group>(null);
  const transitionScaleGroupRef = useRef<THREE.Group>(null);
  const orbitAnchorRef = useRef<THREE.Group>(null);
  const mesh = useRef<THREE.Group>(null);
  const skullSurfaceRef = useRef<THREE.Group>(null);
  const orbitCollider = useRef<ProjectOrbitCollider>({ object: null, radius: 1, active: false });
  const entranceProgressRef = useRef({ progress: 0, orbitElapsed: 0 });
  const { nodes } = useGLTF(CONFIG.model.MODEL_URL);
  const surface = useMemo(() => {
    const source = nodes.Sphere;
    return source instanceof THREE.Mesh ? source.geometry.clone().center() : null;
  }, [nodes]);
  useEffect(() => () => surface?.dispose(), [surface]);

  const heroLayout = useHeroLayout();
  const { size } = heroLayout;
  const mobile = mobileComposition(size.width, size.height);
  const { startTrigger } = useAnimationContext();
  const { progressRef, revealProgressRef, modelAnchorRef, loopProgressRef, loopVariant } = useHeroTransition();
  const prefersReducedMotion = usePrefersReducedMotion();
  const { inputMode, qualityTier } =
    useSceneCapabilities();
  const lowQuality = !isDebug && (inputMode === "coarse" || qualityTier === "low");

  const modelDepth = useRef(new THREE.Vector3(0, 0, CONFIG.model.DEPTH_Z));
  const previousStage = useRef(0);

  const { viewport } = useThree();

  const skullRotationGroupRef = useRef<THREE.Group>(null);

  const debug = useDebugSettings();

  useGSAP(() => {
    if (!animGroupRef.current) return;
    entranceProgressRef.current.progress = 0;
    entranceProgressRef.current.orbitElapsed = 0;

    if (!startTrigger) {
      animGroupRef.current.scale.set(0, 0, 0);
      return;
    }

    if (prefersReducedMotion) {
      animGroupRef.current.scale.set(0.95, 0.95, 0.95);
      const timeline = gsap.timeline({ delay: 0.5 });
      timeline.to(animGroupRef.current.scale, {
        x: 1,
        y: 1,
        z: 1,
        duration: 0.4,
        ease: "power2.out",
      }, 0);
      timeline.to(entranceProgressRef.current, { progress: 1, duration: 0.4, ease: "none" }, 0);
      return;
    }

    const duration = debug.skullAppearance.mode === "fragments" ? CONFIG.model.FRAGMENTS.ENTRANCE_DURATION : 1.5;
    const timeline = gsap.timeline({ delay: mobile.compact ? .5 : 1 });
    timeline.to(animGroupRef.current.scale, {
      x: 1,
      y: 1,
      z: 1,
      duration,
      ease: debug.skullAppearance.mode === "fragments" ? CONFIG.model.FRAGMENTS.ENTRANCE_EASE : "elastic.out(1, 0.5)",
    }, 0);
    timeline.to(entranceProgressRef.current, { progress: 1, duration, ease: "none" }, 0);
    timeline.to(entranceProgressRef.current, {
      orbitElapsed: CONFIG.projectOrbit.ENTRANCE_DURATION,
      duration: CONFIG.projectOrbit.ENTRANCE_DURATION,
      ease: "none",
    }, duration * CONFIG.projectOrbit.ENTRANCE_START);
  }, { dependencies: [startTrigger, prefersReducedMotion, mobile.compact], revertOnUpdate: true });



  const responsiveScale = heroLayout.responsiveScale * debug.particles.scale;
  const skullRotation = debug.skullRotation;
  const modelHeight = useMemo(() => {
    if (!surface) return 0;
    const rotation = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(skullRotation.x, skullRotation.y, skullRotation.z));
    const box = new THREE.Box3();
    const point = new THREE.Vector3();
    const positions = surface.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      box.expandByPoint(point.fromBufferAttribute(positions, i).applyMatrix4(rotation));
    }
    return box.max.y - box.min.y;
  }, [surface, skullRotation.x, skullRotation.y, skullRotation.z]);

  useFrame((state, delta) => {
    const scrollProgress = THREE.MathUtils.clamp(progressRef.current, 0, 1);
    const portfolioVisible = revealProgressRef.current <= 0.001 && caseStudyStage.dim < 1;
    const inDetails = scrollProgress >= CONFIG.model.DETAILS_POPUP_START;
    const assembly = heroAssemblyAt(scrollProgress, prefersReducedMotion, mobile.compact && !mobile.horizontal);
    const returning = loopProgressRef.current;
    const arrival = returning > 0 && !prefersReducedMotion ? 1 - THREE.MathUtils.smootherstep(returning, 0.25, 1) : 0;
    if (skullRotationGroupRef.current) {
      skullRotationGroupRef.current.rotation.y = skullRotation.y + (loopVariant === "orbit" ? arrival * Math.PI : 0);
    }

    const stage = inDetails ? 1 : 0;
    const teleported = stage !== previousStage.current;
    previousStage.current = stage;
    const dt = Math.min(delta, 1 / 30);
    const entryRamp = THREE.MathUtils.clamp(
      (scrollProgress - CONFIG.model.DETAILS_POPUP_START) /
        CONFIG.model.POPUP_RAMP_SPAN,
      0,
      1,
    );
    const detailsScale = modelAnchorRef.current.scale * entryRamp;

    const modelViewport = state.viewport.getCurrentViewport(
      state.camera,
      modelDepth.current,
    );
    const heroX = mobile.compact && mobile.horizontal ? modelViewport.width * .231 : 0;
    const placement = mobile.compact ? {
      y: (mobile.horizontal ? -.02 : .034) + assembly.rise * .96,
      scale: 1,
    } : heroModelPlacement(heroLayout, scrollProgress, modelHeight * responsiveScale / modelViewport.height);
    // The scrim is authored against the details sheet at z≈0; the model hangs a
    // depth closer, so the cut's world Y has to travel through this to land on
    // the same screen height.
    const foldDepthScale = modelViewport.height / viewport.height;

    if (orbitAnchorRef.current && animGroupRef.current) {
      orbitAnchorRef.current.visible = portfolioVisible && assembly.orbitOpacity > 0;
      const orbitLift = mobile.compact && mobile.horizontal && !prefersReducedMotion
        ? -landscapeOrbitDrop(scrollProgress, size.width / size.height)
        : assembly.orbitLift;
      orbitAnchorRef.current.position.set(
        heroX,
        (placement.y + orbitLift) * modelViewport.height,
        CONFIG.model.DEPTH_Z,
      );
      orbitAnchorRef.current.scale.copy(animGroupRef.current.scale);
    }

    FOLD_CLIP.constant =
      inDetails
        ? curlScrimCoverY() * foldDepthScale
        : CLIP_DISABLED;

    if (animGroupRef.current) {
      animGroupRef.current.visible = portfolioVisible && (inDetails || assembly.opacity > 0);
      const heroYCurrent = placement.y * modelViewport.height;
      const detailsTargetY =
        modelAnchorRef.current.yFraction * modelViewport.height;
      const detailsTargetX =
        modelAnchorRef.current.xFraction * modelViewport.width;
      const targetX = inDetails ? detailsTargetX : heroX;
      const targetY =
        inDetails ? detailsTargetY : heroYCurrent;

      animGroupRef.current.position.x = teleported
        ? targetX
        : THREE.MathUtils.damp(
            animGroupRef.current.position.x,
            targetX,
            10,
            dt,
          );
      animGroupRef.current.position.z = CONFIG.model.DEPTH_Z - (loopVariant === "return" || loopVariant === "lens" ? arrival : 0);
      animGroupRef.current.position.y = !inDetails || teleported
        ? targetY
        : THREE.MathUtils.damp(
            animGroupRef.current.position.y,
            targetY,
            10,
            dt,
          );
    }

    if (transitionScaleGroupRef.current) {
      if (turn) transitionScaleGroupRef.current.rotation.copy(turn);
      const currentScale = teleported
        ? 0
        : transitionScaleGroupRef.current.scale.x;
      const smoothScale = !inDetails ? placement.scale * assembly.scale : THREE.MathUtils.damp(
        currentScale,
        detailsScale,
        10,
        dt,
      );
      transitionScaleGroupRef.current.scale.setScalar(smoothScale);
    }

    if (mesh.current) {
      const t = state.clock.elapsedTime * CONFIG.model.IDLE_ROTATION_SPEED;
      const idle = prefersReducedMotion ? 0 : CONFIG.model.IDLE_MAX_ANGLE;
      const pointer = !prefersReducedMotion && inputMode === "fine" && !inDetails
        ? CONFIG.model.CURSOR_MAX_ANGLE
        : 0;
      const x = -THREE.MathUtils.clamp(state.pointer.y, -1, 1) * pointer;
      const y = THREE.MathUtils.clamp(state.pointer.x, -1, 1) * pointer;
      const length = Math.hypot(x, y);
      const limit = length > pointer && length > 0 ? pointer / length : 1;
      mesh.current.rotation.x = THREE.MathUtils.damp(mesh.current.rotation.x, x * limit, CONFIG.model.TILT_RESPONSE, dt);
      mesh.current.rotation.y = THREE.MathUtils.damp(mesh.current.rotation.y, y * limit, CONFIG.model.TILT_RESPONSE, dt);
      mesh.current.rotation.z = Math.sin(t) * idle;
    }
  }, -3);

  return (
    <group>
      <group ref={orbitAnchorRef}>
        {!hideOrbit && surface && <ProjectOrbit colliderRef={orbitCollider} entranceProgressRef={entranceProgressRef} skullGeometry={surface} skullRef={skullSurfaceRef} />}
      </group>
      <group position={[0, 0.1, CONFIG.model.DEPTH_Z]} ref={animGroupRef}>
        <group ref={transitionScaleGroupRef}>
          <group ref={mesh}>
            <group
              ref={skullRotationGroupRef}
              rotation={[skullRotation.x, skullRotation.y, skullRotation.z]}
            >
              <group ref={skullSurfaceRef} scale={responsiveScale}>
                {debug.skullAppearance.mode === "glass" && surface && (
                  <SkullGlass
                    geometry={surface}
                    orbitCollider={orbitCollider}
                    lowQuality={lowQuality}
                    clippingPlanes={FOLD_CLIP_PLANES}
                  />
                )}
                {debug.skullAppearance.mode !== "glass" && (
                  <SkullParticles
                    scatterOnHover={!turn}
                    entranceRef={animGroupRef}
                    orbitCollider={orbitCollider}
                    fragments={debug.skullAppearance.mode === "fragments"}
                    source={nodes.Sphere}
                    lowQuality={lowQuality}
                    clippingPlanes={FOLD_CLIP_PLANES}
                  />
                )}
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
