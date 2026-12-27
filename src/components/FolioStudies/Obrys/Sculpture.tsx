import { useGLTF } from "@react-three/drei";
import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { Euler, FileLoader, MathUtils, Mesh, Uint8BufferAttribute, Vector2, type Group, type ShaderMaterial } from "three";
import { CONFIG } from "@/config/constants";
import { OBRYS } from "@/config/studyObrys";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSceneMotion } from "@/context/SceneMotionContext";
import { desktopSheetTop, detailsEntryOffset } from "@/lib/detailsLayout";
import { sweepUniforms } from "@/lib/themeSweep";
import type { Phase } from "../Prism/Caption";
import { polishedSurface } from "../surface";
import { fragment, vertex } from "./stone";

const { damp, smoothstep, smootherstep, clamp } = MathUtils;
const { head, exit } = OBRYS;
const pose = new Euler(head.pitch, head.yaw, head.roll, "ZXY");
const depth = 1 - CONFIG.model.DEPTH_Z / CONFIG.scene.CAMERA_REST_Z;

interface SculptureProps {
  phase: RefObject<Phase & { center: number; size: number }>;
  reduced: boolean;
}

export function Sculpture({ phase, reduced }: SculptureProps) {
  const { nodes } = useGLTF(CONFIG.model.MODEL_URL, "/draco/");
  const light = useLoader(FileLoader, OBRYS.lightPath, loader => loader.setResponseType("arraybuffer"));
  const { x, y, z } = useDebugSettings().skullRotation;
  const { viewport, leftX, rightX, marginY } = useHeroLayout();
  const { pointerRef } = useSceneMotion();
  const surface = useMemo(() => {
    if (!(nodes.Sphere instanceof Mesh) || !(light instanceof ArrayBuffer)) return null;
    const result = polishedSurface(nodes.Sphere.geometry, x, y, z, pose);
    if (result.shape.getAttribute("position").count * 4 !== light.byteLength) {
      result.shape.dispose();
      throw new Error("Skull lighting does not match the surface");
    }
    result.shape.setAttribute("baked", new Uint8BufferAttribute(light, 4, true));
    return result;
  }, [nodes, light, x, y, z]);
  useEffect(() => () => surface?.shape.dispose(), [surface]);
  const material = useRef<ShaderMaterial>(null);
  const sculpture = useRef<Group>(null);
  const aim = useRef({ x: 0, y: 0, time: 0, beam: new Vector2() });
  const uniforms = useMemo(() => ({
    ...sweepUniforms,
    uBounds: { value: new Vector2(surface?.height, surface?.center) },
    uBeam: { value: new Vector2() },
    uName: { value: new Vector2() },
    uExit: { value: 0 },
    uPresence: { value: 0 },
    uPageTop: { value: 0 },
  }), [surface]);
  const width = rightX - leftX;
  const height = Math.min(viewport.height * head.height, width * head.widthLimit);

  useFrame((_, delta) => {
    const node = sculpture.current;
    const shader = material.current;
    if (!node || !surface || !shader) return;
    const { intro, progress: p, presence } = phase.current;
    node.visible = presence > 0 && intro > 0 && p < (reduced ? exit.reduced : exit.end);
    if (!node.visible) return;
    const dt = Math.min(.07, delta);
    const cursor = pointerRef.current;
    const exitTurn = reduced ? 0 : smootherstep(p, exit.start, exit.end);
    const lift = reduced ? 0 : (1 - intro) ** 3;
    const gaze = aim.current;
    const motion = reduced ? 0 : 1 - exitTurn;
    const mx = clamp((cursor.x - .5) * 2.45, -1, 1) * motion;
    const my = clamp((cursor.y - .5) * 2.45, -1, 1) * motion;
    if (!reduced) gaze.time += dt;
    gaze.x = damp(gaze.x, mx, head.response, dt);
    gaze.y = damp(gaze.y, my, head.response, dt);
    gaze.beam.x = damp(gaze.beam.x, mx, head.lightResponse, dt);
    gaze.beam.y = damp(gaze.beam.y, my, head.lightResponse, dt);
    const time = gaze.time * CONFIG.model.IDLE_ROTATION_SPEED;
    const idle = head.drift * motion;
    const pitch = head.pitch - head.nod * gaze.y + idle * Math.sin(time) + head.exitTilt * exitTurn;
    const yaw = head.yaw + head.look * gaze.x + idle * Math.sin(time * .82) + head.turn * exitTurn - head.approach * lift;
    const roll = head.roll + .5 * idle * Math.sin(time * 1.15) - head.roll * exitTurn;
    const scale = height / surface.height * (1 + head.exitZoom * exitTurn - lift * .13);
    const top = viewport.height * (.5 - head.center) - height * (head.exitDrop * exitTurn + lift * .12);
    node.position.set(width * head.offset * depth, (top - surface.center * scale) * depth, CONFIG.model.DEPTH_Z);
    node.scale.setScalar(scale * depth);
    node.rotation.set(pitch, yaw, roll, "ZXY");
    const u = shader.uniforms;
    u.uName.value.set(phase.current.center, phase.current.size);
    u.uPageTop.value = .5 + CONFIG.detailsLayout.TARGET_BASE_Y_MULT
      + (desktopSheetTop(viewport.height, marginY) - detailsEntryOffset(viewport.height, p)) / viewport.height;
    u.uBeam.value.set(gaze.beam.x + idle * Math.sin(time) * 3 - lift, gaze.beam.y);
    u.uExit.value = reduced ? 0 : smoothstep(p, exit.start, exit.end);
    const fade = reduced ? smoothstep(p, 0, exit.reduced) : smoothstep(p, exit.shade, exit.end);
    u.uPresence.value = presence * (1 - fade) * smoothstep(intro, 0, .45);
  }, -2);

  if (!surface) return null;
  return (
    <group ref={sculpture} visible={false}>
      <mesh geometry={surface.shape} rotation={[x, y, z]} raycast={() => null}>
        <shaderMaterial ref={material} uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} toneMapped={false} />
      </mesh>
    </group>
  );
}
