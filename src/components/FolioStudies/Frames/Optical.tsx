import { useEnvironment, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { Euler, MathUtils, Mesh, Vector2, Vector3, type Group, type Texture } from "three";
import { useProjectPreviewTextures } from "@/components/DetailsScene/ProjectPreviewOverlay";
import { CONFIG } from "@/config/constants";
import { closeProfile as C, framePoses as F, type FrameStudy, type ProfileStudy } from "@/config/studyFrames";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { projectsData } from "@/data/content";
import { curlUniforms } from "@/lib/detailsCurl";
import { sweepUniforms } from "@/lib/themeSweep";
import { createReel } from "../Optic/reel";
import type { PictureProps } from "../Projection";
import { filmIntent } from "../Projection/intent";
import { glassVertex, plateVertex } from "../Projection/light";
import { polishedSurface } from "../surface";
import { lensFilm, openFilm } from "./exposure";
import { lensInspection } from "./inspection";
import { createProfileFit, fitProfile } from "./profile";

type View = Extract<FrameStudy, keyof typeof F>;
const { clamp, lerp, damp, smoothstep } = MathUtils;
const settings = { visor: { VISOR: 1 }, profile: { PROFILE: 1 }, print: { PRINT: 1 }, near: { FOREGROUND: 1 } };

interface OpticalProps extends PictureProps {
  view: View;
  glass?: ProfileStudy;
  column?: number;
}

export function Optical({ view, gate, reduced, selection, height, width, glass = "profile", column = 0 }: OpticalProps) {
  const { nodes } = useGLTF(CONFIG.model.MODEL_URL, "/draco/");
  const env = useEnvironment({ files: CONFIG.workstation.ENVIRONMENT_URL });
  const { x, y, z } = useDebugSettings().skullRotation;
  const { viewport } = useHeroLayout();
  const close = glass !== "profile";
  const pose = close ? C : F[view];
  const [fit] = useState(createProfileFit);
  const surface = useMemo(() => {
    const source = nodes.Sphere;
    if (!(source instanceof Mesh)) return null;
    const orientation = new Euler(pose.pitch, pose.angle, pose.roll, "ZXY");
    return polishedSurface(source.geometry, x, y, z, orientation);
  }, [nodes, pose, x, y, z]);
  useEffect(() => () => surface?.shape.dispose(), [surface]);
  const posters = useProjectPreviewTextures();
  const [reel] = useState(createReel);
  const [intent] = useState(filmIntent);
  const [inspect] = useState(lensInspection);
  useEffect(() => reel.clear, [reel]);
  const field = useRef<Group>(null);
  const head = useRef<Group>(null);
  const origin = useRef(new Vector3());
  const motion = useRef({ time: 0, progress: 0, focus: 0, index: 0, x: 0, y: 0, dx: 0, dy: 0 });
  const { uniforms, expose } = useMemo(() => {
    const values = {
      ...curlUniforms,
      ...sweepUniforms,
      ...reel.uniforms,
      uEnvironment: { value: env },
      uBounce: { value: null as Texture | null },
      uBounds: { value: new Vector2(surface?.height, surface?.center) },
      uShell: { value: new Vector3() },
      uFilm: { value: new Vector3() },
      uAim: { value: new Vector2() },
      uOpen: { value: 0 },
      uPresence: { value: 0 },
      uTime: { value: 0 },
      uBehind: { value: 0 },
      uLens: { value: new Vector2() },
      uFinish: { value: new Vector2() },
    };
    return {
      uniforms: values,
      expose(texture: Texture, focus: number, entry: number, time: number, presence: number) {
        values.uBounce.value = texture;
        values.uBehind.value = focus;
        values.uOpen.value = entry;
        values.uTime.value = time;
        values.uPresence.value = presence;
      },
    };
  }, [reel, env, surface]);

  useFrame(({ pointer }, delta) => {
    const root = field.current;
    const skull = head.current;
    if (!root || !skull || !surface) return;
    const m = motion.current;
    const state = selection.current;
    const visible = gate.current.visible && state.active >= 0;
    const center = origin.current;
    if (visible) root.getWorldPosition(center);
    const reveal = Math.min(curlUniforms.uCurlFoldY.value - center.y, center.y + viewport.height / 2) / height;
    if (!visible || reveal < -.65) {
      root.visible = false;
      if (m.time > 0) {
        reel.clear();
        m.time = m.focus = m.x = m.y = m.dx = m.dy = 0;
      }
      return;
    }

    const dt = Math.min(delta, CONFIG.detailsReveal.MAX_FRAME_DELTA);
    const inspecting = state.manualAt !== null;
    const chosen = intent(state.active, pointer.y * .5, dt, inspecting && !state.focused && !reduced);
    const distance = m.time > 0 ? Math.abs(m.progress - gate.current.position) : 0;
    m.progress = gate.current.position;
    const playing = reel.advance(chosen, posters[projectsData[chosen].preview], dt, reduced, false, distance);
    root.visible = playing !== null;
    if (playing === null) return;
    const px = (pointer.x * viewport.width / 2 - center.x) / height;
    const py = (pointer.y * viewport.height / 2 - center.y) / height;
    const initial = reduced || m.time === 0;
    const poster = view === "print";
    const room = width / height;
    const idleSpan = Math.min(room * F.maxSpan, pose.width);
    const follow = inspect(poster && !initial ? chosen : -1, pointer.x, pointer.y, px, py, idleSpan);
    const near = reduced ? 0 : poster ? follow : 1 - smoothstep(Math.hypot((px - pose.left) * .81, py - pose.top), ...F.reach);
    const focus = reduced ? 0 : inspecting ? 1 : near;
    const n = projectsData.length - 1;
    const index = reduced ? 0 : chosen / n - .5;
    m.index = initial ? index : damp(m.index, index, F.ease, dt);
    m.focus = reduced ? 0 : damp(m.focus, focus, focus > m.focus ? F.rise : F.ease, dt);
    m.x = reduced ? 0 : damp(m.x, clamp((px - pose.center) * 1.65, -1, 1) * near, F.cursor, dt);
    m.y = reduced ? 0 : damp(m.y, clamp(py * 2.2, -1, 1) * near, F.cursor, dt);
    m.time = reduced ? F.enter : m.time + dt;
    const enter = 1 - (1 - Math.min(1, m.time / F.enter)) ** 3;
    const open = reduced ? 1 : smoothstep(reveal, -.52, .11) * enter;
    const aim = smoothstep(m.focus, .012, .98);
    const rest = reduced ? 0 : Math.sin(m.time * .69);
    if (close) {
      fitProfile(fit, room, aim, m.x, column);
      uniforms.uLens.value.set(fit.depth, 1 / C.distance);
      uniforms.uFinish.value.set(Number(glass === "scatter"), Number(glass === "diffuse"));
    }
    const span = close ? fit.span : Math.min(room * F.maxSpan, lerp(pose.width, pose.inspect, aim));
    const yaw = pose.angle + pose.turn * m.x + (close ? C.rest : .042) * rest + m.index * (close ? C.yawStep : .115);
    const tilt = pose.pitch - pose.nod * m.y - m.index * (close ? C.tiltStep : .055) + .013 * rest;
    const roll = pose.roll + pose.lean * m.x - .014 * rest;
    const side = view === "profile";
    const filmX = close ? fit.left : pose.left + (side ? .022 * aim : .022 * m.x);
    const filmY = pose.top + (side ? -.051 : -.016) * m.index + .017 * m.y;
    const factor = pose.scale * (1 - .092 * (1 - enter)) * (poster ? lerp(...F.print.size, aim) : 1);
    const edge = Math.min(F.print.rest[0], room * .24 - factor * .405, span * .43);
    const restingX = pose.center + (side ? .027 * aim : .015 * m.x);
    const ax = close ? fit.center : poster ? lerp(edge, clamp(px, -edge, edge), near) : restingX;
    const ay = close ? C.centerY : poster ? lerp(F.print.rest[1] - .024 * m.index, clamp(py, -.249, .246), near) : 0;
    m.dx = initial ? ax : damp(m.dx, ax, F.cursor, dt);
    m.dy = initial ? ay : damp(m.dy, ay, F.cursor, dt);
    skull.rotation.set(tilt, yaw - (1 - enter) * .32, roll, "ZXY");
    skull.scale.setScalar(factor / surface.height);
    skull.position.set(m.dx, m.dy - surface.center * factor / surface.height, 0);
    uniforms.uShell.value.set(m.dx, m.dy, factor);
    uniforms.uFilm.value.set(filmX, filmY, span);
    uniforms.uAim.value.set(m.x, m.y);
    expose(posters[projectsData[playing].preview], aim, smoothstep(enter, .12, .965), reduced ? 0 : m.time, open);
  });

  if (!surface) return null;
  const lens = close ? "near" : view;
  const defines = settings[lens];
  return (
    <group ref={field} visible={false} scale={height}>
      <mesh raycast={() => null}>
        <planeGeometry args={[close ? C.plateWidth : view === "print" ? 2.34 : 1.82, 1.34]} />
        <shaderMaterial key={lens} defines={defines} uniforms={uniforms} vertexShader={plateVertex}
          fragmentShader={openFilm} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      <group ref={head}>
        <mesh geometry={surface.shape} rotation={[x, y, z]} raycast={() => null}>
          <shaderMaterial key={lens} defines={defines} uniforms={uniforms} vertexShader={glassVertex}
            fragmentShader={lensFilm} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}
