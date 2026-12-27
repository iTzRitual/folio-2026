"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { MathUtils, Vector2, Vector3, type Group } from "three";
import type { CvFilmProps } from "@/components/ProjectDirections/types";
import { CONFIG } from "@/config/constants";
import { PORTRAIT as P } from "@/config/studyPortrait";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useSceneCapabilities } from "@/context/SceneCapabilitiesContext";
import { bioImage, projectsData } from "@/data/content";
import { useColorTexture } from "@/hooks/useColorTexture";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { OpticLink, updateFilmLink, useOptic } from "../Optic";
import { portraitFragment, portraitVertex } from "./glass";
import { portraitFrame } from "./motion";

const { lerp, damp, smoothstep } = MathUtils;

export default function Portrait(props: CvFilmProps & { layout: DetailsLayout }) {
  const { layout, selection, stage, origin } = props;
  const { size, leftX, viewport, pxTo3DWidth: unit } = useHeroLayout();
  const { revealProgressRef } = useHeroTransition();
  const { inputMode } = useSceneCapabilities();
  const group = useRef<Group>(null);
  const { uniforms, sample, close, reel, stills, reduced } = useOptic(props, group);
  const photo = useColorTexture(bioImage.src);
  const last = useRef(projectsData.length - 1);
  const lens = useMemo(() => {
    const pane = new Vector2(CONFIG.projectPreview.ASPECT, 1);
    const crop = new Vector3();
    const look = new Vector2();
    const develop = { value: 0 };
    const matte = { value: 0 };
    return {
      look,
      uniforms: {
        ...uniforms,
        uPortrait: { value: photo },
        pane: { value: pane },
        uCrop: { value: crop },
        uLook: { value: look },
        uDevelop: develop,
        matte,
      },
      expose(frame: NonNullable<ReturnType<typeof portraitFrame>>, reference: number) {
        pane.set(frame.width / reference, frame.height / reference);
        crop.set(frame.centerX, frame.centerY, frame.source / reference);
        develop.value = frame.develop;
        matte.value = frame.develop * lerp(...P.matte, frame.close);
      },
    };
  }, [photo, uniforms]);
  const aperture = (fold: number) => smoothstep(fold, -stage.step, stage.first);
  const filmHeight = stage.previewWidth / CONFIG.projectPreview.ASPECT;

  useFrame(({ pointer }, delta) => {
    const node = group.current;
    if (!node) return;
    const active = selection.current.active;
    if (active < 0 && origin.current < 0) {
      node.visible = false;
      close();
      return;
    }
    if (active >= 0) last.current = active;
    const index = last.current;
    const film = sample(index, pointer, delta, aperture);
    const frame = portraitFrame(layout, size.height, film);
    if (!frame || (active < 0 && frame.turn === 0)) {
      node.visible = false;
      close();
      return;
    }
    const { x, y, width, height, turn, develop } = frame;
    const { open, dt, pressed } = film;
    let displayed: number | null = null;
    if (open === 0 || frame.close === 1) {
      if (uniforms.uFrom.value) reel.clear();
    } else if (develop === 1) {
      reel.hold(true);
    } else {
      reel.hold(false);
      const automatic = selection.current.manualAt === null && index === projectsData.length - 1;
      const advance = automatic ? Math.min(P.maxAdvance, film.scrollRows / P.changeRows) : 0;
      displayed = reel.advance(index, stills[projectsData[index].preview], dt, reduced, pressed, advance);
    }
    node.visible = develop === 1 || displayed !== null;
    updateFilmLink(props.link.current, displayed, develop < .5 && film.visible, width / stage.previewWidth);
    if (!node.visible || width <= 0) return;
    node.position.set(x * unit, -y * unit, 0);

    const scale = lerp(film.scale, 1, turn);
    const reference = filmHeight * scale;
    node.scale.setScalar(reference * unit);
    lens.expose(frame, reference);

    const dx = (pointer.x * viewport.width / 2 - leftX - x * unit) / (width * unit);
    const dy = (pointer.y * viewport.height / 2 - origin.current + y * unit) / (height * unit);
    const hover = inputMode === "fine" && !revealProgressRef.current
      ? frame.close * (1 - smoothstep(Math.max(Math.abs(dx), Math.abs(dy)), .43, .6)) : 0;
    const { look } = lens;
    look.set(damp(look.x, dx * hover, P.focus, film.dt), damp(look.y, dy * hover, P.focus, film.dt));
  });

  return (
    <group ref={group}>
      <mesh name="BioPortrait" raycast={() => null} renderOrder={CONFIG.projectPreview.RENDER_ORDER} frustumCulled={false}>
        <planeGeometry />
        <shaderMaterial
          uniforms={lens.uniforms}
          vertexShader={portraitVertex}
          fragmentShader={portraitFragment}
          transparent
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <OpticLink {...props} />
    </group>
  );
}
