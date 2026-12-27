import { useEnvironment, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { Euler, MathUtils, Mesh, Vector2, type Group, type ShaderMaterial } from "three";
import { polishedSurface } from "../surface";
import { CONFIG } from "@/config/constants";
import { OFFSET } from "@/config/studyOffset";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { sweepUniforms } from "@/lib/themeSweep";
import { type createReflection, crystalFragment, crystalVertex } from "./crystal";
import { surnameFit, surnameTravel } from "./motion";

const C = OFFSET.skull;
const depthRatio = 1 + CONFIG.model.DEPTH_Z / CONFIG.scene.CAMERA_REST_Z;
const pose = new Euler(C.pitch, C.yaw, C.roll, "ZXY");
const incomingLight = { INCOMING_LIGHT: 1 };

interface SkullProps {
  intro: RefObject<number>;
  reduced: boolean;
  surnameY: number;
  reflection: ReturnType<typeof createReflection>;
}

export function Skull({ intro, reduced, surnameY, reflection }: SkullProps) {
  const { nodes } = useGLTF(CONFIG.model.MODEL_URL, "/draco/");
  const environment = useEnvironment({ files: CONFIG.workstation.ENVIRONMENT_URL });
  const study = useFolioStudy();
  const edition = !!study?.loopShader;
  const glint = study?.entryProgress?.glint;
  const silhouette = study?.entryProgress?.silhouette;
  const { x, y, z } = useDebugSettings().skullRotation;
  const { leftX, rightX, viewport, size, titleSettledBottomY, titleSettledFontSize } = useHeroLayout();
  const { progressRef } = useHeroTransition();
  const mesh = useRef<Group>(null);
  const material = useRef<ShaderMaterial>(null);
  const tilt = useRef({ x: 0, y: 0 });
  const surface = useMemo(() => nodes.Sphere instanceof Mesh
    ? polishedSurface(nodes.Sphere.geometry, x, y, z, pose) : null, [nodes, x, y, z]);
  useEffect(() => () => surface?.shape.dispose(), [surface]);
  const uniforms = useMemo(() => ({
    ...sweepUniforms,
    uEnvironment: { value: environment },
    uTitle: { value: new Vector2() },
    uWeave: { value: new Vector2() },
    uDissolve: { value: 0 },
    uIncoming: { value: 0 },
    uContact: { value: 0 },
    uInk: { value: edition ? 1 : 0 },
    shift: { value: 0 },
    illumination: { value: 0 },
  }), [environment, edition]);
  const width = rightX - leftX;
  const height = Math.min(width * C.widthLimit, viewport.height * C.height);
  const centerX = leftX + width * C.center;
  const top = viewport.height * (.5 - C.top);

  useFrame(({ pointer, clock }, delta) => {
    const object = mesh.current;
    const shader = material.current;
    if (!object || !surface || !shader) return;
    const p = progressRef.current;
    object.visible = p < C.fade[1] && caseStudyStage.dim < 1 && intro.current > OFFSET.intro.glass;
    if (!object.visible) {
      reflection.glass.setScalar(0);
      return;
    }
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
    let yaw = C.yaw + motion * (C.cursor * aim.x + C.drift * Math.sin(time) + C.turnIn * (1 - enter));
    let pitch = C.pitch - motion * (C.cursor * aim.y + C.drift * Math.cos(time));
    let roll = C.roll + motion * C.drift * Math.sin(time * 1.4);
    if (silhouette && !reduced && intro.current < silhouette.release[1]) {
      const release = MathUtils.smoothstep(intro.current, ...silhouette.release);
      yaw = MathUtils.lerp(silhouette.yaw, yaw, release);
      pitch = MathUtils.lerp(silhouette.pitch, pitch, release);
      roll = MathUtils.lerp(silhouette.roll, roll, release);
    }
    const turn = reduced ? 0 : leave;
    const lineY = MathUtils.lerp(surnameY, titleSettledBottomY + titleSettledFontSize, surnameTravel(p));
    const lineSize = MathUtils.lerp(width * OFFSET.lastSize, titleSettledFontSize, surnameFit(p));
    const scale = height / surface.height * (1 - .34 * (1 - enter) + C.growth * turn);
    const contact = MathUtils.smoothstep(p, ...OFFSET.contact);
    const rise = reduced ? 0 : contact * C.clearance * viewport.height;
    const centerY = top - height / 2 + C.lift * height * turn + rise;
    const skullX = centerX + width * C.travel * turn;
    object.position.set(
      skullX * depthRatio,
      (centerY - surface.center * scale) * depthRatio,
      -CONFIG.model.DEPTH_Z,
    );
    object.scale.setScalar(scale * depthRatio);
    object.rotation.set(pitch, yaw + C.turnOut * turn, roll + .28 * turn, "ZXY");
    shader.uniforms.uWeave.value.set(size.width / C.engraving, size.height / C.engraving);
    shader.uniforms.uTitle.value.set(.5 + lineY / viewport.height, lineSize / viewport.height);
    shader.uniforms.uDissolve.value = leave;
    if (glint) shader.uniforms.uIncoming.value = MathUtils.smoothstep(intro.current, ...glint);
    shader.uniforms.shift.value = motion * (.55 * aim.x + .14 * Math.sin(time) - (1 - enter));
    const presence = (1 - MathUtils.smoothstep(p, ...C.fade)) ** C.falloff;
    shader.uniforms.illumination.value = MathUtils.smoothstep(t, 0, .35) * presence * (1 - caseStudyStage.dim);
    const bottom = centerY - surface.height * scale / 2;
    const overlap = MathUtils.smoothstep((lineY - bottom) / lineSize, ...OFFSET.overlapEm);
    shader.uniforms.uContact.value = contact;
    reflection.glass.set(skullX, 1 / lineSize, contact * overlap * shader.uniforms.illumination.value);
  }, -2);

  if (!surface) return null;
  return (
    <group ref={mesh} visible={false}>
      <mesh geometry={surface.shape} rotation={[x, y, z]} raycast={() => null}>
        <shaderMaterial ref={material} uniforms={uniforms} vertexShader={crystalVertex} defines={glint ? incomingLight : undefined}
          fragmentShader={crystalFragment} toneMapped={false} />
      </mesh>
    </group>
  );
}
