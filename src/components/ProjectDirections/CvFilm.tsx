"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { MathUtils, Vector2, type Group, type MeshBasicMaterial, type WebGLProgramParametersWithUniforms } from "three";
import { CONFIG } from "@/config/constants";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor } from "@/context/ThemeContext";
import { cvPreviewActions, cvProjectNames, projectsData } from "@/data/content";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { cvFilmTop, pointAtProject, releaseProjectFocus, type CvSelection } from "@/lib/cvPreview";
import { applyCurlShader, curlUniforms } from "@/lib/detailsCurl";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { createPreviewHud } from "@/lib/projectOrbitHud";
import { hasCyberFrame, projectProjection } from "@/lib/projectGallery";
import { PortfolioHtml } from "../PortfolioHtml";
import {
  createPreviewUniforms,
  previewShader,
  useProjectLoopTexture,
  useProjectPreviewTextures,
} from "../DetailsScene/ProjectPreviewOverlay";

const C = CONFIG.cvProjects;
const P = CONFIG.projectPreview;

const frameDefines = {
  CV_HUD: 1,
  CV_MEDIA_WIDTH: C.HUD.MEDIA_WIDTH,
  CV_MEDIA_HEIGHT: CONFIG.projectOrbit.HUD.MEDIA_SCALE,
};

function createFilmShader(frame: ReturnType<typeof createPreviewHud> | null) {
  const u = createPreviewUniforms();
  u.uFilmBox.value.set(0, 0, 1, 0);
  u.uPreviewBleed.value.set(...C.BLEED);
  u.uPreviewGlitchParams.value.set(P.GLITCH_BANDS, C.GLITCH_SLICE, C.GLITCH_SPLIT, P.GLITCH_HZ);
  const setup = previewShader({ value: new Vector2(C.RADIUS / P.ASPECT, C.RADIUS) }, u);
  return {
    prepare(shader: WebGLProgramParametersWithUniforms) {
      if (frame) shader.uniforms.uPreviewHud = { value: frame.texture };
      applyCurlShader(shader);
      setup(shader);
    },
    background(hex: string) {
      u.uPreviewBg.value.set(hex);
    },
    draw(time: number, reveal: number, glitch: number, dx: number, dy: number, width: number, height: number) {
      u.uPreviewTime.value = time;
      u.uPreviewReveal.value = reveal;
      u.uPreviewGlitch.value = glitch;
      u.uPreviewBend.value.set(-dx * width * P.BEND_MULT, -dy * height * P.BEND_MULT);
      u.uPreviewSplit.value.set(dx * P.ABERRATION_MULT, dy * P.ABERRATION_MULT);
    },
  };
}

interface CvFilmProps {
  stage: DetailsLayout["projectStage"];
  active: number;
  selection: RefObject<CvSelection>;
  origin: RefObject<number>;
  link: RefObject<HTMLAnchorElement | null>;
  from: RefObject<HTMLAnchorElement | null>;
}

export function CvFilm({ stage, active, selection, link, from, origin }: CvFilmProps) {
  const { pxTo3DWidth: unit } = useHeroLayout();
  const reduced = usePrefersReducedMotion();
  const project = projectsData[active];
  const stills = useProjectPreviewTextures();
  const video = useProjectLoopTexture(reduced ? undefined : project?.loop);
  const map = video ?? (project && stills[project.preview]);
  const group = useRef<Group>(null);
  const material = useRef<MeshBasicMaterial>(null);
  const motion = useRef({ active: -1, entry: 0, change: 0, x: 0, y: 0 });
  const [frame] = useState(() => hasCyberFrame(window.location.search) ? createPreviewHud() : null);
  const shader = useMemo(() => createFilmShader(frame), [frame]);
  useEffect(() => () => frame?.texture.dispose(), [frame]);
  useLayoutEffect(() => {
    if (!frame || !project) return;
    const game = "litepaper" in project;
    frame.paint(active, game ? cvProjectNames[active] : project.title, game ? cvPreviewActions.litepaper : cvPreviewActions.video);
  }, [active, frame, project]);
  const bg = useSweptColor("bg", group, shader.background);
  useLayoutEffect(() => shader.background(bg), [bg, shader]);
  const width = stage.previewWidth * unit;
  const aspect = frame ? P.ASPECT * frameDefines.CV_MEDIA_HEIGHT / frameDefines.CV_MEDIA_WIDTH : P.ASPECT;
  const height = width / aspect;

  useLayoutEffect(() => {
    if (material.current) material.current.needsUpdate = true;
  }, [map]);

  useFrame(({ clock, pointer }, dt) => {
    const node = group.current;
    const m = motion.current;
    if (!node || !project || !map || width <= 0) {
      m.active = -1;
      return;
    }
    const manual = selection.current.manualAt !== null && !selection.current.focused;
    const targetX = manual && !reduced ? pointer.x * width * C.FOLLOW_X : 0;
    const limit = height * C.MAX_SHIFT;
    const targetY = reduced ? 0 : MathUtils.clamp(((stage.rows - 1) / 2 - active) * stage.step * C.FOLLOW_Y * unit, -limit, limit);
    const step = Math.min(dt, CONFIG.detailsReveal.MAX_FRAME_DELTA);
    if (active !== m.active) {
      if (m.active < 0) {
        m.x = targetX;
        m.y = targetY;
        m.entry = 0;
      }
      m.active = active;
      m.change = 0;
    }
    m.entry = reduced ? 1 : Math.min(1, m.entry + step / C.ENTER_SECONDS);
    m.change = reduced ? 1 : Math.min(1, m.change + step / C.SWITCH_SECONDS);
    m.x = reduced ? 0 : MathUtils.damp(m.x, targetX, P.VELOCITY_SMOOTHING, step);
    m.y = reduced ? 0 : MathUtils.damp(m.y, targetY, P.VELOCITY_SMOOTHING, step);
    const top = cvFilmTop(stage, stage.previewTop - (m.y + height / 2) / unit, height / unit,
      (origin.current - curlUniforms.uCurlFoldY.value) / unit,
      (origin.current - curlUniforms.uCurlBottomY.value) / unit);
    node.position.set(stage.previewX * unit + m.x, -top * unit - height / 2, 0);
    node.scale.setScalar(1 - (1 - C.SCALE_FROM) * (1 - m.entry) ** 3);
    const glitch = Math.max((1 - m.entry) ** 2, (manual ? .9 : .45) * (1 - m.change) ** 2);
    const velocity = P.VELOCITY_SMOOTHING / P.VELOCITY_FULL_SCALE;
    shader.draw(clock.elapsedTime, 1 - (1 - m.entry) ** 3, glitch,
      MathUtils.clamp((targetX - m.x) * velocity / width, -1, 1),
      MathUtils.clamp((targetY - m.y) * velocity / height, -1, 1), width, height);
    if (link.current) {
      const y = origin.current + node.position.y;
      const hidden = y > curlUniforms.uCurlFoldY.value || y < curlUniforms.uCurlBottomY.value;
      link.current.toggleAttribute("hidden", hidden);
    }
  });

  if (!project || !map || width <= 0) return null;
  const litepaper = "litepaper" in project;
  const title = litepaper ? "Open Galactic Reborn litepaper" : `Play ${project.title} preview`;
  return (
    <group ref={group} position={[stage.previewX * unit, -stage.previewTop * unit, 0]}>
      <mesh raycast={() => null} renderOrder={P.RENDER_ORDER}>
        <planeGeometry args={[width * (1 + C.BLEED[0] * 2), height * (1 + C.BLEED[1] * 2), P.BEND_SEGMENTS_X, P.BEND_SEGMENTS_Y]} />
        <meshBasicMaterial
          ref={material}
          map={map}
          defines={frame ? frameDefines : undefined}
          transparent
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
          onBeforeCompile={shader.prepare}
        />
      </mesh>
      <PortfolioHtml center style={{ pointerEvents: "none" }}>
        <a
          ref={link}
          className="scene-focus block pointer-events-auto cursor-pointer"
          style={{ width: stage.previewWidth * projectProjection, aspectRatio: aspect, borderRadius: C.RADIUS * stage.previewWidth / aspect }}
          data-project-film={project.slug}
          aria-keyshortcuts="ArrowLeft"
          onFocus={() => pointAtProject(selection.current, active, true)}
          onBlur={() => releaseProjectFocus(selection.current)}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft" && from.current?.dataset.featuredProject === project.slug) {
              event.preventDefault();
              from.current.focus({ preventScroll: true });
            }
          }}
          aria-label={title}
          title={title}
          href={litepaper ? project.litepaper : project.loop}
          target="_blank"
          rel="noopener noreferrer"
        />
      </PortfolioHtml>
    </group>
  );
}
