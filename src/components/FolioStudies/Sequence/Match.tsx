import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { MathUtils, SRGBColorSpace, TextureLoader, Vector2, Vector3, Vector4, type Group, type Texture } from "three";
import { useProjectPreviewTextures } from "@/components/DetailsScene/ProjectPreviewOverlay";
import { MATCH, SEQUENCE } from "@/config/studySequence";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { projectsData } from "@/data/content";
import { curlUniforms } from "@/lib/detailsCurl";
import { sweepUniforms } from "@/lib/themeSweep";
import { clip } from "../Optic/reel";
import { filmIntent } from "../Projection/intent";
import type { ProjectionState } from "../Projection/types";
import { matchFragment, matchVertex } from "./matchGlass";
import { alignment, createCut, nextCut } from "./montage";

function createMatch() {
  const edit = createCut();
  let intent = filmIntent();
  const transition = new Vector2();
  const uniforms = {
    ...curlUniforms,
    ...sweepUniforms,
    uAim: { value: transition },
    uDirection: { value: 1 },
    uEnter: { value: 1 },
    uChange: { value: 0 },
    uLive: { value: 0 },
    uVideo: { value: null as Texture | null },
    uPrint: { value: null as Texture | null },
    uOut: { value: null as Texture | null },
    uIn: { value: null as Texture | null },
    uPointA: { value: new Vector4() },
    uPointB: { value: new Vector4() },
  };
  const stills: Texture[] = [];
  let playing: ReturnType<typeof clip> | null = null;
  let stopped = false;
  let entered = 0;

  function stop() {
    playing?.dispose();
    playing = null;
    intent = filmIntent();
    edit.from = edit.to = -1;
    edit.phase = entered = 0;
    uniforms.uVideo.value = null;
    transition.set(0, 0);
  }

  function load() {
    const loader = new TextureLoader();
    let closed = false;
    MATCH.files.forEach((url, i) => {
      loader.load(url, texture => {
        if (closed) {
          texture.dispose();
          return;
        }
        texture.colorSpace = SRGBColorSpace;
        stills[i] = texture;
      });
    });
    return () => {
      closed = true;
      stop();
      stills.forEach(texture => texture.dispose());
      stills.length = 0;
    };
  }

  function update(posters: Record<string, Texture>, target: number, x: number, y: number, dt: number,
    reduced: boolean, focused: boolean, manual: boolean) {
    const active = intent(target, y, dt, manual && !focused && !reduced);
    const previous = edit.from;
    nextCut(edit, active, dt, reduced || focused);
    const { from, to, phase } = edit;
    const image = (i: number) => posters[projectsData[i].preview];
    if (previous !== from || !playing || reduced !== stopped) {
      playing?.dispose();
      const entry = reduced || focused ? MATCH.first : alignment(previous, from)[1];
      const first = stills[entry.frame] ?? image(from);
      playing = clip(from, first, 0, entry.at);
      stopped = reduced;
    }

    const [exit, entry] = alignment(from, to);
    entered = reduced || focused ? 1 : Math.min(1, entered + dt / MATCH.enter);
    transition.x = reduced ? 0 : MathUtils.damp(transition.x, MathUtils.clamp(x, -1, 1), SEQUENCE.motion.pointer, dt);
    transition.y = reduced ? 0 : MathUtils.damp(transition.y, MathUtils.clamp(y, -1, 1), SEQUENCE.motion.pointer, dt);
    uniforms.uDirection.value = to >= from ? 1 : -1;
    uniforms.uEnter.value = (1 - entered) ** 3;
    uniforms.uChange.value = phase;
    uniforms.uPrint.value = playing.poster;
    uniforms.uVideo.value = reduced ? playing.poster : playing.sample(dt);
    uniforms.uLive.value = reduced ? 0 : playing.live;
    uniforms.uOut.value = stills[exit.frame] ?? image(from);
    uniforms.uIn.value = stills[entry.frame] ?? image(to);
    uniforms.uPointA.value.fromArray(exit.focus);
    uniforms.uPointB.value.fromArray(entry.focus);
  }

  return { uniforms, load, update, stop };
}

export function Match({ height, selection, gate, reduced }: ProjectionState & { height: number }) {
  const group = useRef<Group>(null);
  const position = useRef(new Vector3());
  const { viewport } = useHeroLayout();
  const posters = useProjectPreviewTextures();
  const [cut] = useState(createMatch);
  useEffect(() => cut.load(), [cut]);

  useFrame(({ pointer }, delta) => {
    const node = group.current;
    if (!node || (!node.visible && !gate.current.visible)) return;
    const { active, manualAt, focused } = selection.current;
    const world = node.getWorldPosition(position.current);
    const visible = world.y - height * .53 < curlUniforms.uCurlFoldY.value && world.y + height * .53 > -viewport.height * .5;
    if (!gate.current.visible || !visible || active < 0 || !posters[projectsData[active].preview]) {
      if (node.visible) cut.stop();
      node.visible = false;
      return;
    }
    const x = (pointer.x * viewport.width - 2 * world.x) / (height * SEQUENCE.match.aspect);
    const y = (pointer.y * viewport.height - 2 * world.y) / height;
    cut.update(posters, active, x, y, Math.min(delta, SEQUENCE.motion.frame), reduced, focused, manualAt !== null);
    node.visible = true;
  });

  return (
    <group ref={group} visible={false} scale={height}>
      <mesh raycast={() => null} frustumCulled={false}>
        <planeGeometry args={[1, 1, 96, 40]} />
        <shaderMaterial uniforms={cut.uniforms} vertexShader={matchVertex} fragmentShader={matchFragment}
          toneMapped={false} transparent depthWrite={false} />
      </mesh>
    </group>
  );
}
