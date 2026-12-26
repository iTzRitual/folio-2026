import { useMemo } from "react";
import { Color, DoubleSide } from "three";
import { CONFIG } from "@/config/constants";
import { studioSky } from "@/config/debugSettings";
import { useDebugSettings } from "@/context/DebugSettingsContext";

const blind = CONFIG.workstation.BLIND;
const ignore = () => null;
const vertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    p.y -= .004 * (1. - pow(abs(uv.x * 2. - 1.), 2.));
    p.z += .002 * cos(uv.x * 27.) + .003 * sin(uv.y * 8.);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }
`;
const fragment = `
  varying vec2 vUv;
  uniform vec3 dye;
  float thread(float t) {
    return sin(t) * (1. - smoothstep(.8, 3.14, fwidth(t)));
  }
  void main() {
    float grain = .04 * thread(vUv.x * 725.) + .045 * thread(vUv.y * 274.);
    float fold = .91 + .038 * sin(vUv.x * 44.) + .032 * sin(vUv.x * 19.);
    float hem = 1. - smoothstep(.054, .068, vUv.y);
    float seam = 1. - smoothstep(.003, .013, abs(vUv.y - .076));
    float rim = min(vUv.x, 1. - vUv.x);
    float shade = smoothstep(0., .16, rim) * (1. - smoothstep(.7, 1., vUv.y));
    vec3 linen = dye * (.2 + shade * .36) * (fold + grain - hem * .32 - seam * .17);
    gl_FragColor = vec4(linen, ${1 - blind.transmission} + .05 * hem + .06 * grain);
    #include <colorspace_fragment>
  }
`;

export function LinenBlind() {
  const { lighting } = useDebugSettings();
  const color = studioSky(lighting) === "moon" ? blind.shade.moon : blind.shade.sunset;
  const uniforms = useMemo(() => ({ dye: { value: new Color(color) } }), [color]);
  return <group name="LinenBlind" position={[0, blind.top, blind.inset]}>
    <mesh position-y={-blind.drop / 2} raycast={ignore} renderOrder={2}>
      <planeGeometry args={[blind.width, blind.drop, 28, 12]} />
      <shaderMaterial transparent depthWrite={false} toneMapped={false} side={DoubleSide}
        forceSinglePass uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} />
    </mesh>
    <mesh position-y={-blind.drop - .003} rotation-z={Math.PI / 2} raycast={ignore}>
      <cylinderGeometry args={[.0055, .0055, blind.width, 16]} />
      <meshStandardMaterial color="#564944" roughness={.6} metalness={.16} />
    </mesh>
    <mesh position-y={-.009} rotation-z={Math.PI / 2} raycast={ignore}>
      <cylinderGeometry args={[.018, .018, blind.width + .014, 24]} />
      <meshStandardMaterial color={color} roughness={.94} />
    </mesh>
    <group position={[blind.width / 2 + .009, 0, .013]}>
      <mesh position-y={-blind.pull / 2} raycast={ignore}>
        <cylinderGeometry args={[.0017, .0017, blind.pull, 7]} />
        <meshStandardMaterial color="#cdb28a" roughness={.95} />
      </mesh>
      <mesh position-y={-blind.pull - .006} raycast={ignore}>
        <cylinderGeometry args={[.004, .008, .021, 16]} />
        <meshStandardMaterial color="#b68045" roughness={.34} metalness={.33} />
      </mesh>
    </group>
  </group>;
}
