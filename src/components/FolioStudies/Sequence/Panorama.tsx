import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { MathUtils, Vector2, Vector3, type Group, type Texture } from "three";
import { useProjectPreviewTextures } from "@/components/DetailsScene/ProjectPreviewOverlay";
import { SEQUENCE as S } from "@/config/studySequence";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { projectsData } from "@/data/content";
import { curlUniforms } from "@/lib/detailsCurl";
import { sweepUniforms } from "@/lib/themeSweep";
import { createReel } from "../Optic/reel";
import type { ProjectionState } from "../Projection/types";
import { screenFragment, screenVertex } from "./screen";
import { createTravel, travel } from "./travel";

const P = S.panorama;
const M = S.motion;
const count = projectsData.length;

function theatre() {
  const film = createReel();
  const aim = new Vector2();
  const common = { ...curlUniforms, ...sweepUniforms, uAim: { value: aim }, uSpeed: { value: 0 }, uEnter: { value: 1 } };
  const frames = projectsData.map(() => ({
    ...common,
    uOffset: { value: 0 },
    uPoster: { value: null as Texture | null },
    uSource: { value: null as Texture | null },
    uLive: { value: 0 },
  }));
  const motion = createTravel();
  let player = -1;

  function stop() {
    film.clear();
    motion.target = player = -1;
    aim.set(0, 0);
    for (const f of frames) f.uSource.value = null;
  }

  function update(posters: Record<string, Texture>, dt: number, reduced: boolean, x: number, y: number) {
    const { target, phase, arrival, position } = motion;
    const poster = posters[projectsData[target].preview];
    if (player >= 0 && (reduced || Math.abs(position - player) > M.poster)) {
      film.clear();
      player = -1;
    }
    if (!reduced && Math.abs(position - target) < M.startVideo && poster) {
      player = film.advance(target, poster, dt, false, false, 1) ?? -1;
    }
    common.uSpeed.value = phase;
    common.uEnter.value = (1 - arrival) ** 3;
    aim.x = reduced ? 0 : MathUtils.damp(aim.x, MathUtils.clamp(x, -1, 1), M.pointer, dt);
    aim.y = reduced ? 0 : MathUtils.damp(aim.y, MathUtils.clamp(y, -1, 1), M.pointer, dt);
    for (let i = 0; i < frames.length; i++) {
      const frame = frames[i];
      const offset = MathUtils.euclideanModulo(i - position + count * .5, count) - count * .5;
      const live = i === player ? film.uniforms.uVideos.value.x * (1 - MathUtils.smoothstep(Math.abs(offset), M.threshold, M.poster)) : 0;
      frame.uOffset.value = offset;
      frame.uLive.value = live;
      frame.uPoster.value = posters[projectsData[i].preview] ?? null;
      frame.uSource.value = live > 0 ? film.uniforms.uFrom.value : frame.uPoster.value;
    }
  }

  return { motion, frames, stop, update };
}

export function Panorama({ height, selection, gate, reduced }: ProjectionState & { height: number }) {
  const ref = useRef<Group>(null);
  const center = useRef(new Vector3());
  const { viewport } = useHeroLayout();
  const posters = useProjectPreviewTextures();
  const [strip] = useState(theatre);
  useEffect(() => strip.stop, [strip]);

  useFrame(({ pointer }, delta) => {
    const node = ref.current;
    if (!node || (!gate.current.visible && !node.visible)) return;
    const { active } = selection.current;
    const world = node.getWorldPosition(center.current);
    const floor = world.y - height * .5;
    const ceiling = world.y + height * .5;
    if (!gate.current.visible || floor > curlUniforms.uCurlFoldY.value || ceiling < -viewport.height * .5 ||
      active < 0 || !posters[projectsData[active].preview]) {
      if (node.visible) strip.stop();
      node.visible = false;
      return;
    }
    const dt = Math.min(delta, M.frame);
    travel(strip.motion, selection.current, gate.current.position, dt, reduced);
    strip.update(posters, dt, reduced, pointer.x, (pointer.y * viewport.height - 2 * world.y) / height);
    node.visible = true;
    for (let i = 0; i < node.children.length; i++) {
      const frame = strip.frames[i];
      node.children[i].visible = !!frame.uPoster.value && Math.abs(frame.uOffset.value) < 1.94;
    }
  });

  return (
    <group ref={ref} visible={false} scale={height}>
      {projectsData.map(({ slug }, index) => (
        <mesh key={slug} raycast={() => null} frustumCulled={false}>
          <planeGeometry args={[1, 1, ...P.segments]} />
          <shaderMaterial uniforms={strip.frames[index]} vertexShader={screenVertex} fragmentShader={screenFragment}
            toneMapped={false} transparent depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}
