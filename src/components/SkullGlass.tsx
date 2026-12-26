import { MeshTransmissionMaterial } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { DataTexture, Material, Vector3, type BufferGeometry, type Mesh, type MeshPhysicalMaterial, type Plane, type Texture } from "three";
import { CONFIG } from "@/config/constants";
import { applySkullFragmentShader } from "@/lib/skullFragments";
import type { SkullSimulationUniforms } from "@/lib/skullParticles";
import { applySkullOrbitLighting, createSkullOrbitLightingUniforms } from "@/lib/skullOrbitLighting";
import { orbitCollisionTransform, type ProjectOrbitCollider } from "@/lib/projectOrbitCollision";
import { useOrbitSignal } from "@/context/OrbitSignalContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { heroAssemblyAt } from "@/lib/heroAssembly";

type SkullTransmissionMaterial = MeshPhysicalMaterial & { buffer?: Texture };

export function SkullGlass({
  geometry,
  lowQuality,
  clippingPlanes,
  fragments,
  orbitCollider,
}: {
  orbitCollider: RefObject<ProjectOrbitCollider>;
  geometry: BufferGeometry;
  lowQuality: boolean;
  clippingPlanes: Plane[];
  fragments?: SkullSimulationUniforms;
}) {
  const mesh = useRef<Mesh<BufferGeometry, SkullTransmissionMaterial>>(null);
  const { config } = useOrbitSignal();
  const { progressRef } = useHeroTransition();
  const reducedMotion = usePrefersReducedMotion();
  const exitDissolve = useRef({ value: 0 });
  const orbitLighting = useRef(createSkullOrbitLightingUniforms());
  const material = useRef<SkullTransmissionMaterial>(null);
  const refractionBuffer = useRef<Texture | null>(null);
  const scale = useMemo(() => new Vector3(), []);
  const blankBuffer = useMemo(() => {
    const texture = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    texture.needsUpdate = true;
    return texture;
  }, []);

  useEffect(() => () => blankBuffer.dispose(), [blankBuffer]);

  useLayoutEffect(() => {
    const current = mesh.current?.material;
    if (!(current instanceof Material)) return;
    material.current = current;
    const restoreFragments = fragments ? applySkullFragmentShader(current, fragments, exitDissolve.current) : undefined;
    const restoreLighting = applySkullOrbitLighting(current, orbitLighting.current);
    return () => {
      restoreLighting();
      restoreFragments?.();
      if (material.current === current) material.current = null;
    };
  }, [fragments, lowQuality]);

  useFrame(({ camera }) => {
    if (!mesh.current || !material.current) return;
    const inDetails = progressRef.current >= CONFIG.model.DETAILS_POPUP_START;
    const assembly = heroAssemblyAt(progressRef.current, reducedMotion);
    exitDissolve.current.value = inDetails || reducedMotion ? 0 : assembly.dissolve;
    material.current.opacity = inDetails || (fragments && !reducedMotion) ? 1 : assembly.opacity;
    orbitLighting.current.skullBackground.value = inDetails ? 0 : assembly.background;
    mesh.current.renderOrder = inDetails ? 0 : CONFIG.heroAssembly.BACKGROUND_ORDER;
    const collider = orbitCollider.current;
    orbitLighting.current.skullOrbitHud.value = config.style === "cyberpunk" ? 1 : 0;
    orbitLighting.current.skullOrbitLight.value.set(0, config.illumination, config.occlusion, 0);
    if (collider.active && (config.illumination > 0 || config.occlusion > 0) && orbitCollisionTransform(mesh.current, collider, orbitLighting.current.skullOrbitFromLocal.value)) {
      orbitCollisionTransform(camera, collider, orbitLighting.current.skullOrbitFromView.value);
      orbitLighting.current.skullOrbitLight.value.x = collider.opacity ?? 1;
      orbitLighting.current.skullOrbitReveal.value = collider.reveal ?? 1;
      orbitLighting.current.skullOrbitPhase.value = collider.phase ?? 0;
      orbitLighting.current.skullOrbitCurvature.value = collider.curvature ?? 1;
      if (collider.shape) orbitLighting.current.skullOrbitShape.value.copy(collider.shape);
    }
    const current = material.current.buffer;
    if (current && current !== blankBuffer) refractionBuffer.current = current;
    mesh.current.updateWorldMatrix(true, false);
    scale.setFromMatrixScale(mesh.current.matrixWorld);
    let visible = scale.x > CONFIG.model.TRANSMISSION_MIN_SCALE;
    mesh.current.traverseAncestors((parent) => { visible = visible && parent.visible; });
    material.current.buffer = visible
      ? (refractionBuffer.current ?? undefined)
      : blankBuffer;
  });

  return (
    <mesh ref={mesh} geometry={geometry} frustumCulled={!fragments} raycast={() => null}>
      <MeshTransmissionMaterial
        {...CONFIG.model.GLASS}
        transparent
        clippingPlanes={clippingPlanes}
        resolution={lowQuality ? CONFIG.model.TRANSMISSION_RESOLUTION_LOW : CONFIG.model.TRANSMISSION_RESOLUTION}
        samples={lowQuality ? CONFIG.model.TRANSMISSION_SAMPLES_LOW : CONFIG.model.TRANSMISSION_SAMPLES}
      />
    </mesh>
  );
}
