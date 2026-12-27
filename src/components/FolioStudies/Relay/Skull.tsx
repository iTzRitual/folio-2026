import { useEnvironment, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Euler, MathUtils, Mesh, Vector2, type Group, type ShaderMaterial, type Texture } from "three";
import { CONFIG } from "@/config/constants";
import { RELAY } from "@/config/studyRelay";
import { useAnimationContext } from "@/context/AnimationContext";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useSceneMotion } from "@/context/SceneMotionContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { IS_REPEAT_VISIT } from "@/lib/visitSession";
import { mobileComposition } from "@/lib/mobileComposition";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { desktopSheetTop, detailsEntryOffset } from "@/lib/detailsLayout";
import { sweepUniforms } from "@/lib/themeSweep";
import { polishedSurface } from "../surface";
import { fragment, vertex } from "./silver";

const C = RELAY.skull;
const { damp, smoothstep, clamp } = MathUtils;
const pose = new Euler(C.pitch, C.yaw, C.roll, "ZXY");
const depth = 1 + CONFIG.model.DEPTH_Z / CONFIG.scene.CAMERA_REST_Z;

export default function Skull() {
  const reduced = usePrefersReducedMotion();
  const { startTrigger } = useAnimationContext();
  const { nodes } = useGLTF(CONFIG.model.MODEL_URL, "/draco/");
  const environment = useEnvironment({ files: CONFIG.workstation.ENVIRONMENT_URL });
  const relay = useFolioStudy()!.relay!;
  const { x, y, z } = useDebugSettings().skullRotation;
  const { leftX, rightX, viewport, marginY, size } = useHeroLayout();
  const { compact, horizontal } = mobileComposition(size.width, size.height);
  const { progressRef, revealProgressRef, loopProgressRef } = useHeroTransition();
  const { pointerRef } = useSceneMotion();
  const shader = useRef<ShaderMaterial>(null);
  const head = useRef<Group>(null);
  const surface = useMemo(() => nodes.Sphere instanceof Mesh
    ? polishedSurface(nodes.Sphere.geometry, x, y, z, pose) : null, [nodes, x, y, z]);
  useEffect(() => () => surface?.shape.dispose(), [surface]);
  const uniforms = useMemo(() => ({
    ...sweepUniforms,
    uEnvironment: { value: environment },
    uReflection: { value: null as Texture | null },
    uStrength: { value: 0 },
    uLight: { value: new Vector2() },
    uPresence: { value: 0 },
    uPageTop: { value: 0 },
    uLeave: { value: 0 },
  }), [environment]);
  const width = rightX - leftX;
  const frame = compact ? (horizontal ? RELAY.mobile.landscape : RELAY.mobile.portrait) : C;
  const { fade, exit } = compact ? RELAY.mobile : C;
  const height = Math.min(width * frame.limit, viewport.height * frame.height);
  const centerX = leftX + width * frame.center;
  const centerY = viewport.height * (.5 - frame.y);
  const gaze = useRef(new Vector2());

  useFrame((_, dt) => {
    relay.enter(startTrigger, reduced || loopProgressRef.current > 0, progressRef.current, dt, IS_REPEAT_VISIT);
  }, -4);

  useFrame(({ clock }, delta) => {
    const node = head.current;
    if (!node || !surface || !shader.current) return;
    const u = shader.current.uniforms as typeof uniforms;
    const p = progressRef.current;
    const intro = smoothstep(relay.intro, RELAY.intro.glass, .92);
    node.visible = p < exit && intro > 0 && caseStudyStage.dim < 1 && !revealProgressRef.current;
    if (!node.visible) return;
    const leave = smoothstep(p, 0, exit);
    const motion = reduced ? 0 : 1 - leave;
    const turn = reduced ? 0 : leave;
    const time = clock.elapsedTime * CONFIG.model.IDLE_ROTATION_SPEED;
    const dt = Math.min(delta, .08);
    const aim = gaze.current;
    const pointer = pointerRef.current;
    const dx = (pointer.x - .5) * viewport.width - centerX;
    const dy = (pointer.y - .5) * viewport.height - centerY;
    aim.x = damp(aim.x, clamp(dx / height * 1.7, -1, 1), C.response, dt);
    aim.y = damp(aim.y, clamp(dy / height * 2, -1, 1), C.response, dt);
    const pitch = C.pitch - motion * (C.tilt * aim.y * .61 + C.drift * Math.cos(time));
    const yaw = C.yaw + motion * (C.tilt * aim.x + C.drift * Math.sin(time) + .55 * (1 - intro) ** 2);
    node.rotation.set(pitch, yaw + turn * C.turn, C.roll + motion * C.drift * Math.sin(time * .82) - turn * .16, "ZXY");
    const scale = height / surface.height;
    node.scale.setScalar(scale * depth);
    node.position.set(centerX * depth,
      (centerY - surface.center * scale + height * (C.lift * turn + .007 * motion * Math.sin(time))) * depth,
      -CONFIG.model.DEPTH_Z);
    u.uLight.value.set(motion * (.4 * aim.x + .08 * Math.cos(time)), motion * .3 * aim.y);
    u.uLeave.value = turn;
    u.uPageTop.value = compact ? 0 : .5 + CONFIG.detailsLayout.TARGET_BASE_Y_MULT +
      (desktopSheetTop(viewport.height, marginY) - detailsEntryOffset(viewport.height, p)) / viewport.height;
    const returning = loopProgressRef.current;
    const reveal = returning > 0 ? smoothstep(returning, ...RELAY.loop.skull) : smoothstep(intro, 0, .35);
    u.uPresence.value = reveal * (1 - smoothstep(p, fade, exit)) * (1 - caseStudyStage.dim);
    u.uReflection.value = relay.reflection;
    u.uStrength.value = relay.reflection ? C.glint * (1 + relay.focus) : 0;
  }, -1);

  if (!surface) return null;
  return (
    <group ref={head} visible={false}>
      <mesh geometry={surface.shape} rotation={[x, y, z]} raycast={() => null}>
        <shaderMaterial ref={shader} uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} toneMapped={false} />
      </mesh>
    </group>
  );
}
