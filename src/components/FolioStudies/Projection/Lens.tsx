import { useEnvironment, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { Euler, MathUtils, Mesh, Vector2, Vector3, type Group, type Texture } from "three";
import { useProjectPreviewTextures } from "@/components/DetailsScene/ProjectPreviewOverlay";
import { CONFIG } from "@/config/constants";
import { PROJECTION } from "@/config/studyProjection";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { projectsData } from "@/data/content";
import { curlUniforms } from "@/lib/detailsCurl";
import { sweepUniforms } from "@/lib/themeSweep";
import { createReel } from "../Optic/reel";
import { polishedSurface } from "../surface";
import { glassFragment, glassVertex, plateFragment, plateVertex } from "./light";
import { filmIntent } from "./intent";
import type { ProjectionState } from "./types";

const H = PROJECTION.head;
const orientation = new Euler(H.pitch, H.angle, H.roll, "ZXY");
const { damp, clamp, smoothstep, lerp } = MathUtils;
const prismatic = { PRISMATIC_EMISSION: 1 };
const neutral = {};

export type ProjectionView = "core" | "glass" | "focus" | "spectrum";

interface LensProps extends ProjectionState {
  height: number;
  view: ProjectionView;
}

export function Lens({ selection, gate, reduced, height, view }: LensProps) {
  const { nodes } = useGLTF(CONFIG.model.MODEL_URL, "/draco/");
  const environment = useEnvironment({ files: CONFIG.workstation.ENVIRONMENT_URL });
  const { x, y, z } = useDebugSettings().skullRotation;
  const { viewport } = useHeroLayout();
  const surface = useMemo(() => nodes.Sphere instanceof Mesh ?
    polishedSurface(nodes.Sphere.geometry, x, y, z, orientation) : null, [nodes, x, y, z]);
  useEffect(() => () => surface?.shape.dispose(), [surface]);
  const posters = useProjectPreviewTextures();
  const [reel] = useState(createReel);
  const [chooseFilm] = useState(filmIntent);
  useEffect(() => reel.clear, [reel]);
  const world = useRef(new Vector3());
  const pivot = useRef<Group>(null);
  const sculpture = useRef<Group>(null);
  const motion = useRef({ x: 0, y: 0, time: 0, drift: 0, was: 0, open: 0, focus: 0 });
  const { uniforms, expose } = useMemo(() => {
    const values = {
      ...reel.uniforms,
      ...sweepUniforms,
      ...curlUniforms,
      uEnvironment: { value: environment },
      uBounce: { value: null as Texture | null },
      uBehind: { value: 0 },
      uBounds: { value: new Vector2(surface?.height, surface?.center) },
      uFilm: { value: new Vector3() },
      uAim: { value: new Vector2() },
      uPresence: { value: 0 },
      uOpen: { value: 0 },
      uTime: { value: 0 },
    };
    return {
      uniforms: values,
      expose(poster: Texture, x: number, y: number, time: number, open: number, presence: number, focus: number) {
        const { core, glass } = PROJECTION;
        values.uBehind.value = focus;
        values.uFilm.value.set(lerp(core.x, glass.x, focus), lerp(core.y, glass.y, focus), lerp(core.film, glass.film, focus));
        values.uBounce.value = poster;
        values.uAim.value.set(x, y);
        values.uTime.value = time;
        values.uOpen.value = open;
        values.uPresence.value = presence;
      },
    };
  }, [reel, surface, environment]);

  useFrame(({ pointer }, delta) => {
    const node = pivot.current;
    const skull = sculpture.current;
    if (!node || !skull || !surface) return;
    const active = selection.current.active;
    const m = motion.current;
    node.getWorldPosition(world.current);
    const center = world.current;
    const below = (curlUniforms.uCurlFoldY.value - center.y) / height;
    const above = (center.y + viewport.height / 2) / height;
    const exposure = Math.min(above, below);
    if (!gate.current.visible || exposure < -.5 || active < 0) {
      node.visible = false;
      if (m.open > 0) {
        reel.clear();
        m.open = 0;
        m.focus = 0;
      }
      return;
    }
    const progress = gate.current.position;
    const dt = Math.min(delta, CONFIG.detailsReveal.MAX_FRAME_DELTA);
    const travel = m.open > 0 ? Math.abs(progress - m.was) : 0;
    m.was = progress;
    const inspecting = selection.current.manualAt !== null;
    const hovering = inspecting && !selection.current.focused && !reduced;
    const film = chooseFilm(active, pointer.y * .5, dt, hovering);
    const display = reel.advance(film, posters[projectsData[film].preview], dt, reduced, false, travel);
    node.visible = display !== null;
    if (display === null) return;
    const x = (pointer.x * viewport.width / 2 - center.x) / height;
    const y = (pointer.y * viewport.height / 2 - center.y) / height;
    const proximity = reduced ? 0 : 1 - smoothstep(Math.hypot(x, y), .4, 1.5);
    if (view === "focus" && !reduced) {
      const { reach, expand, retreat } = PROJECTION.magnifier;
      const aim = inspecting ? 1 : 1 - smoothstep(Math.hypot(x, y), ...reach);
      m.focus = damp(m.focus, aim, aim > m.focus ? expand : retreat, dt);
    }
    const inspection = reduced ? 1 : smoothstep(m.focus, .029, .976);
    const focus = view === "focus" ? inspection * PROJECTION.magnifier.extent : Number(view === "glass");
    m.x = reduced ? 0 : damp(m.x, clamp(x * 2, -1, 1) * proximity, H.follow, dt);
    m.y = reduced ? 0 : damp(m.y, clamp(y * 2, -1, 1) * proximity, H.follow, dt);
    const bias = film / (projectsData.length - 1) - .5;
    m.drift = reduced ? 0 : damp(m.drift, bias, H.ease, dt);
    m.open = reduced ? 1 : Math.min(1, m.open + dt / H.open);
    if (!reduced) m.time += dt;
    const appear = 1 - (1 - m.open) ** 3;
    const scroll = reduced ? 1 : smoothstep(exposure, -.45, H.close);
    const rest = reduced ? 0 : .065 * Math.sin(m.time * .69);
    const enter = reduced ? 0 : (1 - appear * scroll);
    skull.rotation.set(
      H.pitch - H.nod * m.y + rest * .37 - .04 * m.drift,
      H.angle + H.turn * m.x + rest + m.drift * .215 - enter * .48,
      H.roll - rest * .22 + .048 * m.x - .068 * m.drift, "ZXY",
    );
    skull.scale.setScalar(height / surface.height);
    skull.position.y = -surface.center * height / surface.height;
    node.scale.setScalar(1 - enter * H.settle);
    expose(posters[projectsData[display].preview], m.x, m.y, m.time,
      reduced ? 1 : smoothstep(m.open, .08, .95), appear * scroll, focus);
  });

  if (!surface) return null;
  const defines = view === "spectrum" ? prismatic : neutral;
  return (
    <group ref={pivot} visible={false}>
      <mesh raycast={() => null} scale={height}>
        <planeGeometry args={[1.62, 1.42]} />
        <shaderMaterial defines={defines} uniforms={uniforms} vertexShader={plateVertex} fragmentShader={plateFragment}
          toneMapped={false} transparent depthWrite={false} />
      </mesh>
      <group ref={sculpture}>
        <mesh geometry={surface.shape} rotation={[x, y, z]} raycast={() => null}>
          <shaderMaterial defines={defines} uniforms={uniforms} vertexShader={glassVertex} fragmentShader={glassFragment} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}
