import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { CONFIG } from "@/config/constants";
import { isDrift } from "@/lib/scrollLoop";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useSceneCapabilities } from "@/context/SceneCapabilitiesContext";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { createSkullParticles } from "@/lib/skullParticles";
import { createSkullFragments } from "@/lib/skullFragments";
import { skullInteractionTransform } from "@/lib/skullInteraction";
import { SkullGlass } from "@/components/SkullGlass";
import { orbitCollisionTransform, type ProjectOrbitCollider } from "@/lib/projectOrbitCollision";
import { heroAssemblyAt } from "@/lib/heroAssembly";

export function SkullParticles({
  source,
  lowQuality,
  clippingPlanes,
  fragments = false,
  scatterOnHover = true,
  orbitCollider,
  entranceRef,
}: {
  entranceRef: RefObject<THREE.Group | null>;
  orbitCollider: RefObject<ProjectOrbitCollider>;
  fragments?: boolean;
  scatterOnHover?: boolean;
  source: THREE.Object3D;
  lowQuality: boolean;
  clippingPlanes: THREE.Plane[];
}) {
  const group = useRef<THREE.Group>(null);
  const simulation = useRef<ReturnType<typeof createSkullParticles> | null>(null);
  const previousDetails = useRef(false);
  const orbitTransform = useMemo(() => new THREE.Matrix4(), []);
  const worldScale = useMemo(() => new THREE.Vector3(), []);
  const { gl } = useThree();
  const { inputMode } = useSceneCapabilities();
  const { progressRef, revealProgressRef, loopProgressRef, loopVariant } = useHeroTransition();
  const reducedMotion = usePrefersReducedMotion();
  const { particles: settings } = useDebugSettings();
  const [initialLowQuality] = useState(lowQuality);
  const fragmentGeometry = useMemo(
    () => fragments && source instanceof THREE.Mesh ? new THREE.BufferGeometry() : null,
    [fragments, source],
  );
  const cells = initialLowQuality ? CONFIG.model.FRAGMENTS.CELLS_LOW : CONFIG.model.FRAGMENTS.CELLS;
  const fragmentUniforms = useMemo(() => ({
    positions: new THREE.Uniform<THREE.Texture | null>(null),
    restPosition: new THREE.Uniform<THREE.Texture | null>(null),
  }), []);
  const pointCount = initialLowQuality ? Math.min(settings.count, CONFIG.model.PARTICLE_COUNT_LOW) : settings.count;
  const pointer = useRef({
    position: new THREE.Vector2(),
    previous: new THREE.Vector2(),
    inside: false,
    initialized: false,
    raycaster: new THREE.Raycaster(),
    previousRaycaster: new THREE.Raycaster(),
    plane: new THREE.Plane(),
    normal: new THREE.Vector3(),
    center: new THREE.Vector3(),
    currentHit: new THREE.Vector3(),
    previousHit: new THREE.Vector3(),
    inverse: new THREE.Matrix4(),
    localRay: new THREE.Ray(),
  });

  useLayoutEffect(() => {
    if (!(source instanceof THREE.Mesh) || !group.current) return;
    const parent = group.current;
    const shell = fragmentGeometry ? createSkullFragments(source.geometry, cells, fragmentGeometry) : null;
    const particles = createSkullParticles(
      gl,
      source.geometry,
      shell?.count ?? pointCount,
      clippingPlanes,
      shell ? { samples: shell.samples, uniforms: fragmentUniforms } : undefined,
    );
    simulation.current = particles;
    if (!fragmentGeometry) parent.add(particles.points);
    return () => {
      parent.remove(particles.points);
      particles.dispose();
      fragmentGeometry?.dispose();
      simulation.current = null;
    };
  }, [gl, source, cells, pointCount, clippingPlanes, fragmentGeometry, fragmentUniforms]);

  useLayoutEffect(() => {
    if (!scatterOnHover) return;
    const state = pointer.current;
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const rect = gl.domElement.getBoundingClientRect();
      state.position.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      state.inside =
        Math.abs(state.position.x) <= 1 && Math.abs(state.position.y) <= 1;
    };
    const leave = () => {
      state.inside = false;
      state.initialized = false;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("blur", leave);
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("blur", leave);
      document.documentElement.removeEventListener("pointerleave", leave);
      leave();
    };
  }, [gl, scatterOnHover]);

  useFrame(({ camera, size }, delta) => {
    const particles = simulation.current;
    const object = group.current;
    if (!particles || !object) return;
    const inDetails = progressRef.current >= CONFIG.model.DETAILS_POPUP_START;
    const assembly = heroAssemblyAt(progressRef.current, reducedMotion);
    if (inDetails && !previousDetails.current) particles.reset();
    previousDetails.current = inDetails;
    object.updateWorldMatrix(true, false);
    worldScale.setFromMatrixScale(object.matrixWorld);
    let visible = worldScale.x !== 0 && worldScale.y !== 0 && worldScale.z !== 0;
    object.traverseAncestors(parent => { visible = visible && parent.visible; });
    const running = visible && object.visible && !document.hidden && settings.scale > 0
      && !inDetails && revealProgressRef.current <= 0.001;
    const returning = loopProgressRef.current;
    particles.uniforms.scrollScatter.value = returning > 0 && isDrift(loopVariant) && !reducedMotion
      ? CONFIG.scrollLoop.DRIFT_SCATTER * (1 - THREE.MathUtils.smoothstep(returning, 0.32, 0.8))
      : assembly.scatter;
    if (fragments) {
      particles.setEntranceScale(entranceRef.current?.scale.x ?? 0, delta,
        running && !reducedMotion
        && progressRef.current <= CONFIG.model.INTERACTION_LOCK_EPSILON && revealProgressRef.current === 0);
      const active = running && assembly.collisions && returning === 0 && orbitCollider.current.active
        && orbitCollisionTransform(object, orbitCollider.current, orbitTransform) !== null;
      particles.setOrbit(orbitTransform, active, orbitCollider.current.reveal, orbitCollider.current.phase, orbitCollider.current.shape, orbitCollider.current.curvature);
    }
    particles.uniforms.cursorRadius.value = settings.cursorRadius;
    particles.uniforms.cursorStrength.value = settings.cursorStrength;
    particles.uniforms.spring.value = settings.returnStrength;
    particles.uniforms.damping.value = settings.damping;
    particles.points.material.uniforms.pointRadius.value =
      settings.radius *
      (lowQuality
        ? CONFIG.model.PARTICLE_RADIUS_LOW / CONFIG.model.PARTICLE_RADIUS
        : 1);
    particles.points.material.uniforms.skullBackground.value = inDetails ? 0 : assembly.background;
    particles.points.material.uniforms.viewportHeight.value =
      size.height * gl.getPixelRatio();
    const state = pointer.current;
    const active =
      running &&
      state.inside &&
      inputMode === "fine" &&
      !reducedMotion &&
      returning === 0 &&
      progressRef.current <= CONFIG.model.INTERACTION_LOCK_EPSILON &&
      revealProgressRef.current === 0 &&
      skullInteractionTransform(object, state.inverse);
    particles.uniforms.cursorActive.value = active ? 1 : 0;
    particles.uniforms.cursorVelocity.value.set(0, 0, 0);
    if (active) {
      object.getWorldPosition(state.center);
      camera.getWorldDirection(state.normal);
      state.plane.setFromNormalAndCoplanarPoint(state.normal, state.center);
      state.raycaster.setFromCamera(state.position, camera);
      state.previousRaycaster.setFromCamera(
        state.initialized ? state.previous : state.position,
        camera,
      );
      const currentHit = state.raycaster.ray.intersectPlane(
        state.plane,
        state.currentHit,
      );
      const previousHit = state.previousRaycaster.ray.intersectPlane(
        state.plane,
        state.previousHit,
      );
      state.localRay.copy(state.raycaster.ray).applyMatrix4(state.inverse);
      particles.uniforms.cursorOrigin.value.copy(state.localRay.origin);
      particles.uniforms.cursorDirection.value.copy(state.localRay.direction);
      if (currentHit && previousHit && delta > 0) {
        currentHit.applyMatrix4(state.inverse);
        previousHit.applyMatrix4(state.inverse);
        particles.uniforms.cursorVelocity.value
          .copy(currentHit)
          .sub(previousHit)
          .divideScalar(delta)
          .clampLength(0, CONFIG.model.PARTICLE_MAX_CURSOR_SPEED);
      }
    } else {
      particles.uniforms.cursorOrigin.value.set(0, 0, 0);
      particles.uniforms.cursorDirection.value.set(0, 0, -1);
    }
    state.previous.copy(state.position);
    state.initialized = active;
    particles.update(delta, reducedMotion, running);
  }, -1);

  return (
    <group ref={group}>
      {fragmentGeometry && (
        <SkullGlass
          geometry={fragmentGeometry}
          fragments={fragmentUniforms}
          orbitCollider={orbitCollider}
          lowQuality={lowQuality}
          clippingPlanes={clippingPlanes}
        />
      )}
    </group>
  );
}
