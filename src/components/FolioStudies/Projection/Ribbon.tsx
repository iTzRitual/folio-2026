import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { MathUtils, Vector2, Vector3, type Group, type Texture } from "three";
import { useProjectPreviewTextures } from "@/components/DetailsScene/ProjectPreviewOverlay";
import { CONFIG } from "@/config/constants";
import { RIBBON as R } from "@/config/studyRibbon";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { projectsData } from "@/data/content";
import { curlUniforms } from "@/lib/detailsCurl";
import { sweepUniforms } from "@/lib/themeSweep";
import { createReel } from "../Optic/reel";
import { filmIntent } from "./intent";
import { ribbonFragment, ribbonVertex } from "./ribbonFilm";
import type { ProjectionState } from "./types";

const { clamp, damp, euclideanModulo, smoothstep } = MathUtils;
const count = projectsData.length;
const wrap = (distance: number) => euclideanModulo(distance + count / 2, count) - count / 2;

function createStrip() {
  const reel = createReel();
  const aim = new Vector2();
  const flow = { value: 0 };
  const frames = projectsData.map(() => ({
    ...curlUniforms,
    ...sweepUniforms,
    uAim: { value: aim },
    uFlow: flow,
    uOffset: { value: 0 },
    uSource: { value: null as Texture | null },
    uPoster: { value: null as Texture | null },
    uLive: { value: 0 },
  }));
  let target = -1;
  let playing = -1;
  let position = 0;
  let velocity = 0;

  function clear() {
    if (target < 0) return;
    reel.clear();
    for (const frame of frames) frame.uSource.value = null;
    aim.set(0, 0);
    target = playing = -1;
  }

  function advance(film: number, posters: Record<string, Texture>, dt: number, instant: boolean,
    reduced: boolean, x: number, y: number) {
    if (target < 0 || instant) {
      position = film;
      velocity = 0;
    } else if (target !== film) {
      position = film + wrap(position - film);
    }
    target = film;
    const distance = position - target;
    const impulse = (velocity + R.spring * distance) * dt;
    const decay = Math.exp(-R.spring * dt);
    velocity = (velocity - R.spring * impulse) * decay;
    position = target + (distance + impulse) * decay;
    flow.value = clamp(velocity / R.fullSpeed, -1, 1);
    aim.x = reduced ? 0 : damp(aim.x, clamp(x, -1, 1), R.follow, dt);
    aim.y = reduced ? 0 : damp(aim.y, clamp(y, -1, 1), R.follow, dt);

    if (playing >= 0 && (reduced || Math.abs(wrap(position - playing)) >= R.posterAt)) {
      reel.clear();
      playing = -1;
    }
    const poster = posters[projectsData[film].preview];
    if (!reduced && poster && Math.abs(position - target) < R.playAt) {
      playing = reel.advance(film, poster, dt, false, false, 1) ?? -1;
    }
    frames.forEach((frame, index) => {
      const offset = wrap(position - index);
      const live = playing === index ? reel.uniforms.uVideos.value.x * (1 - smoothstep(Math.abs(offset), .1, R.posterAt)) : 0;
      frame.uOffset.value = offset;
      frame.uLive.value = live;
      frame.uPoster.value = posters[projectsData[index].preview] ?? null;
      frame.uSource.value = live > 0 ? reel.uniforms.uFrom.value : frame.uPoster.value;
    });
  }

  return { frames, advance, clear };
}

export function Ribbon({ selection, gate, reduced, height }: ProjectionState & { height: number }) {
  const { viewport } = useHeroLayout();
  const group = useRef<Group>(null);
  const world = useRef(new Vector3());
  const posters = useProjectPreviewTextures();
  const [chooseFilm] = useState(filmIntent);
  const [strip] = useState(createStrip);
  useEffect(() => strip.clear, [strip]);

  useFrame(({ pointer }, delta) => {
    const node = group.current;
    if (!node || (!gate.current.visible && !node.visible)) return;
    const { active, manualAt, focused } = selection.current;
    const center = node.getWorldPosition(world.current);
    const exposure = Math.min(curlUniforms.uCurlFoldY.value - center.y, center.y + viewport.height / 2);
    if (!gate.current.visible || active < 0 || height <= 0 || exposure <= -height * R.extent) {
      node.visible = false;
      strip.clear();
      return;
    }
    const dt = Math.min(delta, CONFIG.detailsReveal.MAX_FRAME_DELTA);
    const hovering = node.visible && manualAt !== null && !focused && !reduced;
    const film = chooseFilm(active, pointer.y * .5, dt, hovering);
    if (!node.visible && !posters[projectsData[film].preview]) return;
    const x = (pointer.x * viewport.width - 2 * center.x) / height;
    const pull = manualAt === null ? clamp(gate.current.position - film, -.5, .5) : 0;
    const y = (pointer.y * viewport.height - 2 * center.y) / height + pull;
    strip.advance(film, posters, dt, reduced || focused, reduced, x, y);
    node.visible = true;
  });

  return (
    <group ref={group} visible={false} scale={height}>
      {projectsData.map(({ slug, preview }, index) => (
        <mesh key={slug} visible={!!posters[preview]} raycast={() => null} frustumCulled={false}>
          <planeGeometry args={[1.05, 1, 20, 72]} />
          <shaderMaterial uniforms={strip.frames[index]} vertexShader={ribbonVertex} fragmentShader={ribbonFragment}
            toneMapped={false} transparent depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}
