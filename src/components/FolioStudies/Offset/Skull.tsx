import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { Euler, MathUtils, Mesh, Vector3, type Group, type ShaderMaterial, type BufferGeometry } from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CONFIG } from "@/config/constants";
import { OFFSET } from "@/config/studyOffset";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { sweepUniforms } from "@/lib/themeSweep";
import { crystalFragment, crystalVertex } from "./crystal";
import { surnameFit, surnameTravel } from "./motion";

const C = OFFSET.skull;
const depthRatio = 1 - CONFIG.model.DEPTH_Z / CONFIG.scene.CAMERA_REST_Z;
const pose = new Euler(C.pitch, C.yaw, C.roll, "ZXY");

function polishedSurface(source: BufferGeometry, x: number, y: number, z: number) {
  const shape = mergeVertices(source.clone().deleteAttribute("normal"), 0.00001);
  shape.computeVertexNormals();
  const triangles = shape.index!.array;
  const normal = shape.attributes.normal;
  const mixed = new Float32Array(normal.count * 3);
  const average = new Vector3();
  const original = new Vector3();
  for (let pass = 0; pass < 3; pass++) {
    mixed.fill(0);
    for (let i = 0; i < triangles.length; i++) {
      const current = triangles[i] * 3;
      const next = triangles[i % 3 === 2 ? i - 2 : i + 1] * 3;
      mixed[current] += normal.array[next];
      mixed[current + 1] += normal.array[next + 1];
      mixed[current + 2] += normal.array[next + 2];
    }
    for (let i = 0; i < normal.count; i++) {
      average.fromArray(mixed, i * 3).normalize();
      original.fromBufferAttribute(normal, i).lerp(average, .58).normalize();
      normal.setXYZ(i, original.x, original.y, original.z);
    }
  }
  const base = new Euler(x, y, z);
  const position = shape.attributes.position;
  const point = new Vector3();
  let bottom = Infinity;
  let top = -Infinity;
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyEuler(base).applyEuler(pose);
    bottom = Math.min(bottom, point.y);
    top = Math.max(top, point.y);
  }
  return { shape, height: top - bottom, center: (bottom + top) / 2 };
}

export function Skull({ intro, reduced, surnameY }: { intro: RefObject<number>; reduced: boolean; surnameY: number }) {
  const { nodes } = useGLTF(CONFIG.model.MODEL_URL, "/draco/");
  const { x, y, z } = useDebugSettings().skullRotation;
  const { leftX, rightX, viewport, titleSettledBottomY, titleSettledFontSize } = useHeroLayout();
  const { progressRef } = useHeroTransition();
  const mesh = useRef<Group>(null);
  const material = useRef<ShaderMaterial>(null);
  const tilt = useRef({ x: 0, y: 0 });
  const surface = useMemo(() => nodes.Sphere instanceof Mesh
    ? polishedSurface(nodes.Sphere.geometry, x, y, z) : null, [nodes, x, y, z]);
  useEffect(() => () => surface?.shape.dispose(), [surface]);
  const uniforms = useMemo(() => ({
    ...sweepUniforms,
    shift: { value: 0 },
    illumination: { value: 0 },
  }), []);
  const width = rightX - leftX;
  const height = Math.min(width * C.widthLimit, viewport.height * C.height);
  const centerX = leftX + width * C.center;
  const top = viewport.height * (.5 - C.top);

  useFrame(({ pointer, clock }, delta) => {
    const object = mesh.current;
    const shader = material.current;
    if (!object || !surface || !shader) return;
    const p = progressRef.current;
    object.visible = p < C.exit && caseStudyStage.dim < 1 && intro.current > OFFSET.intro.glass;
    if (!object.visible) return;
    const t = MathUtils.smoothstep(intro.current, OFFSET.intro.glass, .94);
    const enter = 1 - (1 - t) ** 2;
    const leave = MathUtils.smoothstep(p, 0, C.exit);
    const motion = reduced ? 0 : 1 - leave;
    const time = clock.elapsedTime * CONFIG.model.IDLE_ROTATION_SPEED;
    const response = CONFIG.model.TILT_RESPONSE;
    const dt = Math.min(delta, .07);
    const aim = tilt.current;
    aim.x = MathUtils.damp(aim.x, MathUtils.clamp(pointer.x, -1, 1), response, dt);
    aim.y = MathUtils.damp(aim.y, MathUtils.clamp(pointer.y, -1, 1), response, dt);
    const yaw = C.yaw + motion * (C.cursor * aim.x + C.drift * Math.sin(time) + C.turnIn * (1 - enter));
    const pitch = C.pitch - motion * (C.cursor * aim.y + C.drift * Math.cos(time));
    const roll = C.roll + motion * C.drift * Math.sin(time * 1.4);
    const turn = reduced ? 0 : leave;
    const upperEdge = MathUtils.lerp(surnameY, titleSettledBottomY + titleSettledFontSize, surnameTravel(p))
      - .09 * MathUtils.lerp(width * OFFSET.lastSize, titleSettledFontSize, surnameFit(p));
    const room = top - upperEdge - viewport.height * C.gutter;
    const target = height * (1 - .35 * leave);
    const blend = Math.max(0, 1 - Math.abs(target - room) / (height * .12));
    const size = Math.min(target, room) - height * .03 * blend * blend;
    const scale = size / surface.height * (1 - .34 * (1 - enter));
    const centerY = top - size / 2;
    object.position.set(
      (centerX + width * C.travel * turn) * depthRatio,
      (centerY - surface.center * scale) * depthRatio,
      CONFIG.model.DEPTH_Z,
    );
    object.scale.setScalar(scale * depthRatio);
    object.rotation.set(pitch, yaw + C.turnOut * turn, roll + .28 * turn, "ZXY");
    shader.uniforms.shift.value = motion * (.55 * aim.x + .14 * Math.sin(time) - (1 - enter));
    shader.uniforms.illumination.value = MathUtils.smoothstep(t, 0, .35) *
      (1 - MathUtils.smoothstep(p, .13, C.exit)) * (1 - caseStudyStage.dim);
  }, -2);

  if (!surface) return null;
  return (
    <group ref={mesh} visible={false}>
      <mesh geometry={surface.shape} rotation={[x, y, z]} raycast={() => null}>
        <shaderMaterial ref={material} uniforms={uniforms} vertexShader={crystalVertex}
          fragmentShader={crystalFragment} toneMapped={false} />
      </mesh>
    </group>
  );
}
