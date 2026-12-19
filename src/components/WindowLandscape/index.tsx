"use client";

import { useLoader } from "@react-three/fiber";
import { BackSide } from "three";
import { WorkstationTextureLoader } from "../Workstation/WorkstationTextureLoader";
import valley from "./valley.webp";
import { panorama } from "./view";

const { left, arc, top, span, radius } = panorama;
const noRaycast = () => null;

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = vec2(1.0 - uv.x, uv.y);
    vec3 p = position;
    p.y += ${(radius * (top - span / 2)).toFixed(2)} - 0.130 * p.z - 0.090 * p.x;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    gl_Position.z = gl_Position.w * 0.99999;
  }
`;

const fragmentShader = `
  varying vec2 vUv;
  uniform sampler2D valley;
  void main() {
    gl_FragColor = texture2D(valley, vUv);
    #include <colorspace_fragment>
  }
`;

export function WindowLandscape() {
  const map = useLoader(WorkstationTextureLoader, valley.src);
  return <mesh name="WindowLandscape" raycast={noRaycast} renderOrder={1}>
    <cylinderGeometry args={[radius, radius, span * radius, 64, 1, true, Math.PI - left - arc, arc]} />
    <shaderMaterial side={BackSide} toneMapped={false} uniforms={{ valley: { value: map } }}
      vertexShader={vertexShader} fragmentShader={fragmentShader} />
  </mesh>;
}
