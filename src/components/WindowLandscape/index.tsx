"use client";

import { useFrame, useLoader } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BackSide, ShaderMaterial } from "three";
import { CONFIG } from "@/config/constants";
import { studioSky, type DebugSettings } from "@/config/debugSettings";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { WorkstationTextureLoader } from "../Workstation/WorkstationTextureLoader";
import valley from "./valley.webp";
import moonlit from "./moonlit.webp";
import lake from "./lake.png";
import { panorama } from "./view";

const { left, arc, top, span, radius } = panorama;
const water = CONFIG.workstation.LAKE;
const noRaycast = () => null;

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = vec2(1.0 - uv.x, uv.y);
    vec3 p = position;
    p.y += ${(radius * (top - span / 2)).toFixed(2)};
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    gl_Position.z = gl_Position.w * 0.99999;
  }
`;

const fragmentShader = `
  varying vec2 vUv;
  uniform sampler2D valley;
  uniform sampler2D shoreline;
  uniform vec3 glint;
  uniform float time;
  void main() {
    float water = smoothstep(.5, 1., texture2D(shoreline, vUv).r);
    vec2 cell = floor(vUv * vec2(340., 470.));
    float phase = cell.x * .72 + 2. * cell.y + time;
    float swell = sin(phase + sin(time * 1.37 + .31 * cell.y));
    float wave = cos(.43 * cell.x + cell.y * 1.2 - time * 1.51);
    float caustic = pow(max(0., .5 * (swell + wave)), 12.);
    vec2 ripple = water * vec2(wave, swell) * ${water.ripple};
    vec3 view = texture2D(valley, vUv + ripple).rgb;
    gl_FragColor = vec4(view + glint * caustic * water * ${water.shimmer}, 1.);
    #include <colorspace_fragment>
  }
`;

const valleyMaps = [valley.src, lake.src];
const windowMaps = {
  moon: [moonlit.src, lake.src],
  sunset: valleyMaps,
  day: valleyMaps,
};

export function preloadWindow(lighting: DebugSettings["lighting"]) {
  useLoader.preload(WorkstationTextureLoader, windowMaps[studioSky(lighting)]);
}

export function WindowLandscape() {
  const { lighting } = useDebugSettings();
  const sky = studioSky(lighting);
  const night = sky === "moon";
  const [map, mask] = useLoader(WorkstationTextureLoader, windowMaps[sky]);
  const material = useRef<ShaderMaterial>(null);
  const reduced = usePrefersReducedMotion();
  const uniforms = useMemo(() => ({
    valley: { value: map }, shoreline: { value: mask },
    glint: { value: night ? [.38, .72, 1] : [1, .64, .29] }, time: { value: 0 },
  }), [map, mask, night]);
  useFrame((_, dt) => {
    if (!reduced && material.current) material.current.uniforms.time.value += Math.min(.09, dt) * water.speed;
  });
  return <mesh name="WindowLandscape" raycast={noRaycast} renderOrder={1}>
    <cylinderGeometry args={[radius, radius, span * radius, 64, 1, true, Math.PI - left - arc, arc]} />
    <shaderMaterial ref={material} side={BackSide} toneMapped={false} uniforms={uniforms}
      vertexShader={vertexShader} fragmentShader={fragmentShader} />
  </mesh>;
}
