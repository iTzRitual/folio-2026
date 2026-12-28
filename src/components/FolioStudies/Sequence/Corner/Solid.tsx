import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { MathUtils, Vector2, Vector3, type Mesh, type Texture } from "three";
import { useProjectPreviewTextures } from "@/components/DetailsScene/ProjectPreviewOverlay";
import { CORNER } from "@/config/studyCorner";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { projectsData } from "@/data/content";
import { curlUniforms } from "@/lib/detailsCurl";
import { sweepUniforms } from "@/lib/themeSweep";
import { createReel } from "../../Optic/reel";
import type { ProjectionState } from "../../Projection/types";
import { advance, resetTurn, type Turn } from "./turn";
import { fragment, vertex } from "./surface";

const { film, motion } = CORNER;

function createScreen() {
  const reel = createReel();
  const uniforms = {
    ...curlUniforms, ...sweepUniforms,
    uPhase: { value: 0 },
    uAim: { value: new Vector2() },
    uLive: { value: new Vector2() },
    uMovie: reel.uniforms.uFrom,
    uLeft: { value: null as Texture | null },
    uRight: { value: null as Texture | null },
  };
  let playing = -1;

  function stop() {
    reel.clear();
    playing = -1;
    uniforms.uLive.value.set(0, 0);
  }

  function update(turn: Turn, posters: Record<string, Texture>, dt: number, reduced: boolean) {
    const { left, right, phase } = turn;
    const a = posters[projectsData[left].preview];
    const b = posters[projectsData[right].preview];
    uniforms.uPhase.value = phase;
    uniforms.uLeft.value = a ?? b;
    uniforms.uRight.value = b ?? a;
    const target = phase <= motion.shortcut ? left : phase >= 1 - motion.shortcut ? right : -1;
    if (playing !== -1 && (reduced || (left !== playing && right !== playing) || (target !== -1 && target !== playing))) stop();
    if (playing === -1 && target !== -1 && !reduced) playing = target;
    if (playing !== -1) {
      reel.advance(playing, posters[projectsData[playing].preview], dt, false, false);
      const live = reel.uniforms.uVideos.value.x;
      uniforms.uLive.value.set(playing === left ? live : 0, playing === right ? live : 0);
    }
  }

  return { uniforms, stop, update };
}

export function Solid({ height, turn, selection, gate, reduced }: ProjectionState & { height: number; turn: Turn }) {
  const ref = useRef<Mesh>(null);
  const center = useRef(new Vector3());
  const { viewport } = useHeroLayout();
  const posters = useProjectPreviewTextures();
  const [screen] = useState(createScreen);
  useEffect(() => screen.stop, [screen]);

  useFrame(({ pointer }, delta) => {
    const node = ref.current;
    if (!node || (!gate.current.visible && !node.visible)) return;
    const world = node.getWorldPosition(center.current);
    const { active } = selection.current;
    const aim = screen.uniforms.uAim.value;
    if (!gate.current.visible || world.y - height / 2 > curlUniforms.uCurlFoldY.value ||
      world.y + height / 2 < -viewport.height / 2 || active < 0 || !posters[projectsData[active].preview]) {
      if (node.visible) screen.stop();
      node.visible = false;
      resetTurn(turn);
      aim.set(0, 0);
      return;
    }
    const dt = Math.min(delta, motion.frame);
    advance(turn, selection.current, gate.current.position, dt, reduced);
    const x = (pointer.x * viewport.width - 2 * world.x) / (height * film.aspect);
    const y = (pointer.y * viewport.height - 2 * world.y) / height;
    const near = 1 - MathUtils.smoothstep(Math.max(Math.abs(x), Math.abs(y)), 1, 1.65);
    aim.set(
      reduced ? 0 : MathUtils.damp(aim.x, x * near, motion.aim, dt),
      reduced ? 0 : MathUtils.damp(aim.y, y * near, motion.aim, dt),
    );
    screen.update(turn, posters, dt, reduced);
    node.visible = true;
  }, -1);

  return (
    <mesh ref={ref} visible={false} scale={height} raycast={() => null} frustumCulled={false}>
      <boxGeometry args={[2, 2, 2, ...film.segments]} />
      <shaderMaterial uniforms={screen.uniforms} vertexShader={vertex} fragmentShader={fragment}
        toneMapped={false} transparent />
    </mesh>
  );
}
