import { useEnvironment, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { CanvasTexture, Euler, MathUtils, Mesh, Vector2, type BufferGeometry, type Group, type ShaderMaterial } from "three";
import { CONFIG } from "@/config/constants";
import { SPACE } from "@/config/studySpace";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSceneCapabilities } from "@/context/SceneCapabilitiesContext";
import { useFontsReady } from "@/hooks/useFontsReady";
import { mobileComposition } from "@/lib/mobileComposition";
import { getFontFamily } from "@/lib/textMetrics";
import { sweepUniforms } from "@/lib/themeSweep";
import { polishedSurface } from "../surface";
import { first, last, type Frame } from "./layout";
import { fragment, vertex } from "./light";

const { damp, smoothstep, clamp } = MathUtils;
const { glass, close } = SPACE;
const depth = 1 + CONFIG.model.DEPTH_Z / CONFIG.scene.CAMERA_REST_Z;
const pose = new Euler(glass.pitch, glass.yaw, glass.roll, "ZXY");

function lettering() {
  const canvas = document.createElement("canvas");
  canvas.width = glass.mapWidth;
  canvas.height = glass.mapHeight;
  const ctx = canvas.getContext("2d")!;
  const em = glass.mapEm;
  ctx.font = `800 ${em}px ${getFontFamily()}`;
  ctx.letterSpacing = `${SPACE.karla.tracking * em}px`;
  ctx.fillStyle = "#fff";
  const baseline = (canvas.height + em * SPACE.karla.cap) / 2;
  ctx.textAlign = "right";
  ctx.fillText(first, (glass.seam - glass.separation / 2) * em, baseline);
  ctx.textAlign = "left";
  ctx.fillText(last, (glass.seam + glass.separation / 2) * em, baseline);
  return new CanvasTexture(canvas);
}

interface GlassProps {
  frame: RefObject<Frame | null>;
  reduced: boolean;
  signal: boolean;
}

export function Glass({ frame, reduced, signal }: GlassProps) {
  const { nodes } = useGLTF(CONFIG.model.MODEL_URL, "/draco/");
  const environment = useEnvironment({ files: CONFIG.workstation.ENVIRONMENT_URL });
  const { x, y, z } = useDebugSettings().skullRotation;
  const { viewport, size } = useHeroLayout();
  const { inputMode } = useSceneCapabilities();
  const ready = useFontsReady();
  const map = useMemo(() => ready ? lettering() : null, [ready]);
  const surface = useMemo(() => nodes.Sphere instanceof Mesh
    ? polishedSurface(nodes.Sphere.geometry, x, y, z, pose) : null, [nodes, x, y, z]);
  useEffect(() => () => surface?.shape.dispose(), [surface]);
  useEffect(() => () => map?.dispose(), [map]);
  const head = useRef<Group>(null);
  const original = useRef<Mesh<BufferGeometry, ShaderMaterial>>(null);
  const study = useFolioStudy();
  const compact = study?.device && mobileComposition(size.width, size.height, study.device).compact;
  const Pieces = compact && !study?.studioEntry ? undefined : study?.passage?.Pieces;
  const shader = useRef<ShaderMaterial>(null);
  const aim = useRef({ x: 0, y: 0, time: 0, active: false });
  const uniforms = useMemo(() => ({
    ...sweepUniforms,
    uEnvironment: { value: environment },
    uLetters: { value: map },
    uBounds: { value: new Vector2(surface?.height, surface?.center) },
    uLight: { value: new Vector2() },
    uTime: { value: 0 },
    uMotion: { value: 0 },
    uPresence: { value: 0 },
    uBeam: { value: new Vector2(1, 1) },
  }), [surface, map, environment]);

  useFrame(({ pointer }, delta) => {
    const node = head.current;
    const f = frame.current;
    if (!node || !f || !surface || !shader.current) return;
    node.visible = f.glassHeight > 0 && f.progress < close.disappear && f.alpha > 0 && f.entry > 0;
    if (!node.visible) return;
    const target = aim.current;
    const dt = Math.min(delta, .07);
    if (pointer.x || pointer.y) target.active = true;
    const hover = target.active && inputMode === "fine" && !reduced;
    const width = f.type.em * SPACE.gap;
    const dx = (pointer.x * viewport.width / 2 - f.glassX) / width;
    const dy = (pointer.y * viewport.height / 2 - f.glassY) / width;
    const strength = hover ? 1 - smoothstep(Math.hypot(dx * .46, dy), .46, 1.5) : 0;
    target.x = damp(target.x, clamp(dx * 1.6, -1, 1) * strength, glass.response, dt);
    target.y = damp(target.y, clamp(dy * 2, -1, 1) * strength, glass.response, dt);
    if (!reduced) target.time += dt;
    const time = target.time * CONFIG.model.IDLE_ROTATION_SPEED;
    const enter = signal ? 1 - smoothstep(f.entry, ...SPACE.signal.turn) : (1 - f.entry) ** 3;
    const motion = reduced ? 0 : 1 - f.closing;
    const light = (target.x + .14 * Math.sin(time) - enter) * motion;
    const yaw = glass.yaw + motion * (glass.cursorYaw * target.x + glass.drift * Math.sin(time) - .38 * enter)
      + (reduced ? 0 : glass.turn * f.closing);
    const pitch = glass.pitch - motion * (glass.cursorPitch * target.y + glass.drift * Math.sin(time * 1.3));
    const roll = glass.roll * (reduced ? 1 : 1 - f.closing) + motion * glass.drift * .5 * Math.sin(time * .86);
    const height = f.glassHeight;
    const scale = height / surface.height;
    node.rotation.set(pitch, yaw, roll, "ZXY");
    node.position.set(
      (f.glassX + height * glass.offsetX) * depth,
      (f.glassY + height * glass.offsetY - surface.center * scale) * depth,
      -CONFIG.model.DEPTH_Z,
    );
    node.scale.setScalar(scale * depth);
    const u = shader.current.uniforms;
    u.uLight.value.set(light, target.y * motion);
    u.uTime.value = target.time;
    u.uMotion.value = motion;
    const presence = signal ? 1 : smoothstep(f.entry, 0, .48);
    u.uPresence.value = f.alpha * presence * (1 - smoothstep(f.progress, close.fade, close.disappear));
    if (signal && f.entry < SPACE.signal.vertical[1]) {
      u.uBeam.value.set(smoothstep(f.entry, ...SPACE.signal.horizontal), smoothstep(f.entry, ...SPACE.signal.vertical));
    } else u.uBeam.value.set(1, 1);
  }, -2);

  if (!surface || !map) return null;
  return (
    <group ref={head} visible={false}>
      <mesh ref={original} geometry={surface.shape} rotation={[x, y, z]} raycast={() => null}>
        <shaderMaterial ref={shader} uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} toneMapped={false} />
      </mesh>
      {Pieces && <Pieces original={original} key={surface.shape.uuid} />}
    </group>
  );
}
