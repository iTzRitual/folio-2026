"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { MathUtils, Vector2, Vector3, type Mesh, type ShaderMaterial } from "three";
import { CONFIG } from "@/config/constants";
import { LIGHT_FIELD as F } from "@/config/studyLightField";
import { SPACE } from "@/config/studySpace";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { sweepUniforms } from "@/lib/themeSweep";
import type { NotesProps } from "../Composition/types";
import type { Passage } from "../Passage/passage";
import { causticFragment, fieldVertex, rasterFragment } from "./light";
import { makeTrail } from "./trail";

const { damp, smoothstep } = MathUtils;

export function LightField({ frame, fragment, passage }: NotesProps & { fragment: string; passage?: Passage }) {
  const mesh = useRef<Mesh>(null);
  const material = useRef<ShaderMaterial>(null);
  const { size, viewport } = useHeroLayout();
  const { revealProgressRef, loopProgressRef } = useHeroTransition();
  const reduced = usePrefersReducedMotion();
  const trail = useMemo(() => makeTrail(), []);
  const uniforms = useMemo(() => ({
    ...sweepUniforms,
    ...passage?.uniforms,
    uTrace: { value: trail.nodes },
    uReach: { value: trail.reach },
    uEnergy: { value: 0 },
    uOpenness: { value: 0 },
    uHalo: { value: 1 },
    uSize: { value: new Vector2() },
    uLens: { value: new Vector3() },
    uLean: { value: new Vector2() },
    uTime: { value: 0 },
  }), [trail, passage]);
  const reactive = fragment !== causticFragment && !reduced;

  useEffect(() => {
    if (reactive) return trail.bind();
    trail.clear();
  }, [reactive, trail]);

  useFrame(({ pointer }, delta) => {
    const f = frame.current;
    const plane = mesh.current;
    const u = material.current?.uniforms;
    if (!u || !plane || !f) return;
    const continuous = reactive && !!passage?.style && !loopProgressRef.current &&
      revealProgressRef.current < CONFIG.workstation.BROWSER_REVEAL_START;
    const halo = f.type.title && (f.type.title.stacked || !f.type.title.page.horizontal)
      ? 1 - smoothstep(f.progress, 0, SPACE.close.labels * .62) : 1 - smoothstep(f.progress, ...F.fadeOut);
    const amount = f.alpha * smoothstep(f.entry, ...F.fadeIn) * (continuous ? 1 : halo);
    if (amount <= .001) {
      trail.clear();
      plane.visible = false;
      return;
    }
    const dt = Math.min(delta, .08);
    const energy = reactive ? trail.advance(dt, size.width / size.height) : 0;
    plane.visible = halo > .001 || energy > 0;
    if (!plane.visible) return;
    const height = f.glassHeight;
    u.uLens.value.set(
      .5 + (f.glassX + height * SPACE.glass.offsetX) / viewport.width,
      .5 + (f.glassY + height * SPACE.glass.offsetY) / viewport.height,
      Math.max(.03, height / viewport.height),
    );
    u.uSize.value.set(size.width, size.height);
    u.uLean.value.set(
      reduced ? 0 : damp(u.uLean.value.x, pointer.x, F.tilt, dt),
      reduced ? 0 : damp(u.uLean.value.y, pointer.y, F.tilt, dt),
    );
    u.uOpenness.value = amount;
    u.uHalo.value = continuous ? halo : 1;
    u.uTime.value = reduced ? 0 : u.uTime.value + dt;
    u.uEnergy.value = energy;
  }, -1);

  return (
    <mesh ref={mesh} frustumCulled={false} renderOrder={1} raycast={() => null}>
      <planeGeometry />
      <shaderMaterial ref={material} uniforms={uniforms}
        vertexShader={fieldVertex} fragmentShader={fragment}
        toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

export function Caustic(props: NotesProps) {
  return <LightField {...props} fragment={causticFragment} />;
}

export function Raster(props: NotesProps) {
  return <LightField {...props} fragment={rasterFragment} />;
}
