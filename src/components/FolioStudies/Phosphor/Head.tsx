import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { Euler, MathUtils, Mesh, Vector2, type Group, type ShaderMaterial, type Texture } from "three";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { CONFIG } from "@/config/constants";
import { PHOSPHOR } from "@/config/studyPhosphor";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useSceneMotion } from "@/context/SceneMotionContext";
import { projectsData } from "@/data/content";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { heroTextOffsets } from "@/lib/heroModelPlacement";
import { sweepUniforms } from "@/lib/themeSweep";
import { polishedSurface } from "../surface";
import { vertex, fragment } from "./print";

const { frame, phosphor } = PHOSPHOR;
const { lerp, clamp, smoothstep, smootherstep, damp } = MathUtils;
const pose = new Euler(frame.pitch, frame.yaw, frame.roll, "ZXY");
const depth = 1 + CONFIG.model.DEPTH_Z / CONFIG.scene.CAMERA_REST_Z;

export function Head({ intro, reduced }: { intro: RefObject<number>; reduced: boolean }) {
  const { nodes } = useGLTF(CONFIG.model.MODEL_URL, "/draco/");
  const { x, y, z } = useDebugSettings().skullRotation;
  const { viewport, size, leftX, rightX, pxTo3DHeight, titleY, titleSettledFontSize } = useHeroLayout();
  const { progressRef, revealProgressRef } = useHeroTransition();
  const { pointerRef } = useSceneMotion();
  const posters = useFolioStudy()?.posters;
  const head = useRef<Group>(null);
  const surface = useMemo(() => nodes.Sphere instanceof Mesh
    ? polishedSurface(nodes.Sphere.geometry, x, y, z, pose) : null, [nodes, x, y, z]);
  useEffect(() => () => surface?.shape.dispose(), [surface]);
  const shader = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(() => ({
    ...sweepUniforms,
    uSpot: { value: new Vector2() },
    uResolution: { value: new Vector2() },
    uTitle: { value: new Vector2() },
    uA: { value: null as Texture | null },
    uB: { value: null as Texture | null },
    uMix: { value: 0 },
    uAlpha: { value: 0 },
    uReach: { value: 0 },
    uScan: { value: 0 },
    uSweep: { value: 0 },
    uScroll: { value: 0 },
    uPitch: { value: 1 },
    uHeight: { value: 1 },
    uCenter: { value: 0 },
  }), []);
  const motion = useRef({ time: 0, focus: false, project: 0, scan: 0 });
  const height = Math.min(viewport.height * frame.height, (rightX - leftX) * frame.maxWidth);
  const centerY = viewport.height * (.5 - frame.center);

  useFrame((_, delta) => {
    const object = head.current;
    if (!object || !surface || !shader.current) return;
    const u = shader.current.uniforms as typeof uniforms;
    const p = progressRef.current;
    const end = reduced ? frame.reducedEnd : frame.exitEnd;
    object.visible = p < end && caseStudyStage.dim < 1 && intro.current > 0 && !revealProgressRef.current;
    if (!object.visible) return;
    const state = motion.current;
    const dt = Math.min(delta, .075);
    const enter = 1 - (1 - intro.current) ** 3;
    const leave = smoothstep(p, frame.exitStart, end);
    const move = reduced ? 0 : (1 - leave);
    const turn = reduced ? 0 : leave;
    const aim = u.uSpot.value;
    const pointer = pointerRef.current;
    const mx = (pointer.x - .5) * viewport.width / height;
    const my = ((pointer.y - .5) * viewport.height - centerY) / height;
    if (pointer.x !== .5 || pointer.y !== .5) state.focus = true;
    const hover = state.focus ? 1 - smoothstep(Math.hypot(mx * 1.48, my), .27, .49) : 0;
    const speed = phosphor.response;
    const reach = damp(u.uReach.value, hover * move, speed, dt);
    state.time += dt * (1 - reach) * move;
    const t = state.time;
    const idle = Math.sin(t * CONFIG.model.IDLE_ROTATION_SPEED);
    const count = projectsData.length;
    const resting = t / phosphor.projectPeriod;
    const dwell = Math.floor(resting) + smoothstep(resting % 1, .77, 1);
    const selection = clamp(.5 + mx / phosphor.projectWidth, 0, 1) * (count - 1);
    const target = lerp(dwell % count, selection, smoothstep(reach, .14, .7));
    state.project = reach < .015 ? target : damp(state.project, target, speed, dt);
    const index = Math.floor(state.project);
    const view = posters?.get(projectsData[index % count].preview);
    const next = posters?.get(projectsData[(index + 1) % count].preview);
    const scan = lerp(.013 + .167 * Math.sin(t * .81), my, reach);
    state.scan = damp(state.scan, clamp(scan, -.39, .39), speed * 1.42, dt);
    aim.x = damp(aim.x, clamp(mx * 1.6, -1, 1) * move, speed, dt);
    aim.y = damp(aim.y, clamp(my * 2, -1, 1) * move, speed, dt);
    const yaw = frame.yaw + frame.pointerYaw * aim.x
      + move * (frame.drift * idle + frame.enterYaw * (1 - enter)) + turn * frame.exitYaw;
    const pitch = frame.pitch - aim.y * frame.pointerPitch + move * frame.drift * .5 * Math.sin(t * .58);
    const roll = frame.roll + move * frame.drift * .39 * idle - turn * .16;
    object.rotation.set(pitch, yaw, roll, "ZXY");
    const scale = height / surface.height * (1 + frame.exitZoom * turn);
    object.scale.setScalar(scale * depth);
    object.position.set(
      frame.exitTravel * height * depth * turn,
      (centerY - surface.center * scale + height * (.15 * turn + .007 * move * Math.sin(t * .72))) * depth,
      -CONFIG.model.DEPTH_Z,
    );
    u.uHeight.value = surface.height;
    u.uCenter.value = surface.center;
    const title = titleY + heroTextOffsets(p, viewport.height).title;
    u.uTitle.value.set(.5 + (title - titleSettledFontSize * .5) / viewport.height, titleSettledFontSize / viewport.height);
    u.uResolution.value.set(size.width, size.height);
    u.uPitch.value = clamp(height / pxTo3DHeight / phosphor.rows, phosphor.minPitch, phosphor.maxPitch);
    u.uA.value = view ?? null;
    u.uB.value = next ?? view ?? null;
    u.uMix.value = smoothstep(state.project - index, .15, .85);
    u.uScan.value = state.scan + turn * .44;
    u.uReach.value = reach;
    u.uAlpha.value = (1 - caseStudyStage.dim) * (reduced ? 1 - leave : 1 - smoothstep(p, .42, end));
    u.uSweep.value = reduced ? 1.25 : -.25 + smootherstep(intro.current, 0, PHOSPHOR.reveal) * 1.5;
    u.uScroll.value = reduced ? -.25 : -.25 + leave * 1.5;
  }, -2);

  if (!surface) return null;
  return (
    <group ref={head} visible={false}>
      <mesh geometry={surface.shape} rotation={[x, y, z]} raycast={() => null}>
        <shaderMaterial ref={shader} uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} toneMapped={false} />
      </mesh>
    </group>
  );
}
