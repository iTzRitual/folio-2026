import { useEnvironment, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { DoubleSide, Euler, MathUtils, Matrix4, Mesh, Vector2, Vector3, type Group } from "three";
import { useProjectPreviewTextures } from "@/components/DetailsScene/ProjectPreviewOverlay";
import { CONFIG } from "@/config/constants";
import { CLEAVAGE as C } from "@/config/studyCleavage";
import { PROJECTION } from "@/config/studyProjection";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { projectsData } from "@/data/content";
import { curlUniforms } from "@/lib/detailsCurl";
import { sweepUniforms } from "@/lib/themeSweep";
import { createReel } from "../Optic/reel";
import { polishedSurface } from "../surface";
import { cutFragment, cutVertex, filmFragment } from "./cleavageGlass";
import { filmIntent } from "./intent";
import { plateVertex } from "./light";
import type { ProjectionState } from "./types";

const H = PROJECTION.head;
const orientation = new Euler(H.pitch, H.angle, C.roll, "ZXY");
const { clamp, damp, lerp, smoothstep } = MathUtils;

export function Cleavage({ selection, gate, reduced, height }: ProjectionState & { height: number }) {
  const { nodes } = useGLTF(CONFIG.model.MODEL_URL, "/draco/");
  const environment = useEnvironment({ files: CONFIG.workstation.ENVIRONMENT_URL });
  const { x, y, z } = useDebugSettings().skullRotation;
  const { viewport, titleSettledBottomY } = useHeroLayout();
  const shape = useMemo(() => {
    if (!(nodes.Sphere instanceof Mesh)) return null;
    const surface = polishedSurface(nodes.Sphere.geometry, x, y, z, orientation);
    const basis = new Matrix4().makeRotationFromEuler(orientation)
      .multiply(new Matrix4().makeRotationFromEuler(new Euler(x, y, z)))
      .scale(new Vector3().setScalar(1 / surface.height))
      .setPosition(0, -surface.center / surface.height - C.cut, 0);
    return surface.shape.applyMatrix4(basis);
  }, [nodes, x, y, z]);
  useEffect(() => () => shape?.dispose(), [shape]);
  const posters = useProjectPreviewTextures();
  const [reel] = useState(createReel);
  const [chooseFilm] = useState(filmIntent);
  useEffect(() => reel.clear, [reel]);
  const group = useRef<Group>(null);
  const crown = useRef<Mesh>(null);
  const cheek = useRef<Mesh>(null);
  const world = useRef(new Vector3());
  const motion = useRef({ time: 0, turn: 0, open: 0, progress: 0 });
  const light = useMemo(() => {
    const shared = {
      ...reel.uniforms,
      ...sweepUniforms,
      uCurlDim: curlUniforms.uCurlDim,
      uOpen: { value: 0 },
      uPresence: { value: 0 },
      uFade: { value: new Vector2() },
    };
    const glass = { ...shared, uEnvironment: { value: environment } };
    return {
      film: shared,
      top: { ...glass, uSide: { value: 1 } },
      bottom: { ...glass, uSide: { value: -1 } },
      expose(open: number, presence: number, ceiling: number, height: number) {
        shared.uOpen.value = open;
        shared.uPresence.value = presence;
        shared.uFade.value.set(ceiling - C.fade * height, ceiling);
      },
    };
  }, [environment, reel]);

  useFrame(({ pointer }, delta) => {
    const node = group.current;
    const top = crown.current;
    const bottom = cheek.current;
    if (!node || !top || !bottom) return;
    const { active, manualAt, focused } = selection.current;
    const m = motion.current;
    const fold = curlUniforms.uCurlFoldY.value;
    const center = world.current;
    const visible = gate.current.visible && active >= 0 && height > 0;
    if (visible) node.getWorldPosition(center);
    const exposure = visible ? Math.min(center.y + viewport.height / 2, fold - center.y) / height : -1;
    if (exposure <= C.presence[0]) {
      if (reel.uniforms.uFrom.value) reel.clear();
      node.visible = false;
      m.open = m.time = m.turn = 0;
      return;
    }

    const dt = Math.min(delta, CONFIG.detailsReveal.MAX_FRAME_DELTA);
    const progress = gate.current.position;
    const travel = node.visible ? Math.abs(progress - m.progress) : 0;
    m.progress = progress;
    const film = chooseFilm(active, pointer.y * .5, dt, manualAt !== null && !focused && !reduced);
    const display = reel.advance(film, posters[projectsData[film].preview], dt, reduced, false, travel);
    node.visible = display !== null;
    if (display === null) return;

    const dx = (pointer.x * viewport.width / 2 - center.x) / height;
    const dy = (pointer.y * viewport.height / 2 - center.y) / height;
    const aim = clamp(dx * 2, -1, 1) * (1 - smoothstep(Math.hypot(dx, dy), ...C.reach));
    const bias = display / (projectsData.length - 1) - .5;
    m.turn = reduced ? 0 : damp(m.turn, C.turn * aim + C.drift * bias, H.follow, dt);
    m.time = reduced ? 0 : m.time + dt;
    m.open = reduced ? 1 : damp(m.open, smoothstep(exposure, ...C.reveal), C.opening, dt);
    const open = smoothstep(m.open, 0, 1);
    const yaw = m.turn + C.float * Math.sin(m.time * C.frequency);
    const size = lerp(C.closedSize, C.size, open);
    top.scale.setScalar(size);
    bottom.scale.setScalar(size);
    top.position.set(C.shear * open, C.cut * size + C.lift * open, 0);
    bottom.position.set(-C.shear * open, C.cut * size - C.lift * open, 0);
    top.rotation.set(-C.crownTilt * open, yaw, C.crownRoll * open, "ZXY");
    bottom.rotation.set(C.cheekTilt * open, yaw, C.cheekRoll * open, "ZXY");
    const ceiling = Math.min(titleSettledBottomY - C.titleGap * height, fold + curlUniforms.uCurlFadeEndRise.value);
    light.expose(open, smoothstep(exposure, ...C.presence), ceiling, height);
  });

  if (!shape) return null;
  const glass = { vertexShader: cutVertex, fragmentShader: cutFragment, side: DoubleSide, toneMapped: false };
  return (
    <group ref={group} scale={height} visible={false}>
      <mesh position={[0, C.cut * C.size, 0]} raycast={() => null}>
        <planeGeometry args={[1.06, .68]} />
        <shaderMaterial uniforms={light.film} vertexShader={plateVertex} fragmentShader={filmFragment}
          toneMapped={false} transparent depthWrite={false} />
      </mesh>
      <mesh ref={crown} geometry={shape} raycast={() => null}>
        <shaderMaterial {...glass} uniforms={light.top} />
      </mesh>
      <mesh ref={cheek} geometry={shape} raycast={() => null}>
        <shaderMaterial {...glass} uniforms={light.bottom} />
      </mesh>
    </group>
  );
}
