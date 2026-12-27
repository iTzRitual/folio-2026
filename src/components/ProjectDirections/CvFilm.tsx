"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { MathUtils, Vector2, Vector3, type Group, type MeshBasicMaterial, type WebGLProgramParametersWithUniforms } from "three";
import { CONFIG } from "@/config/constants";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor } from "@/context/ThemeContext";
import { cvPreviewActions, cvProjectNames, projectsData } from "@/data/content";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { cvFilmEdge } from "@/lib/cvFilmEdge";
import { advanceCvSignal, cvSignal, fitCvFilm, pointAtProject, releaseProjectFocus, type CvSelection } from "@/lib/cvPreview";
import { curlUniforms } from "@/lib/detailsCurl";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { createPreviewHud } from "@/lib/projectOrbitHud";
import { cvFilmStyle, projectProjection } from "@/lib/projectGallery";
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
  const light = new Vector3();
  const setup = previewShader({ value: new Vector2(C.RADIUS / P.ASPECT, C.RADIUS) }, u, frame ? "" : cvFilmEdge);
  return {
    prepare(shader: WebGLProgramParametersWithUniforms) {
      if (frame) shader.uniforms.uPreviewHud = { value: frame.texture };
      else shader.uniforms.uCvLight = { value: light };
      setup(shader);
    },
    background(hex: string) {
      u.uPreviewBg.value.set(hex);
    },
    tint(index: number) {
      u.uFilmTint.value.set(CONFIG.projectFlight.TINTS[index]);
    },
    illuminate(pointer: Vector2, dt: number, reduced: boolean) {
      if (reduced) light.set(0, 0, 0);
      else light.set(
        MathUtils.damp(light.x, pointer.x, C.EDGE.LIGHT_FOLLOW, dt),
        MathUtils.damp(light.y, pointer.y, C.EDGE.LIGHT_FOLLOW, dt),
        1,
      );
    },
    draw(time: number, reveal: number, glitch: number, dx: number, dy: number, width: number, height: number) {
      u.uPreviewTime.value = time;
      u.uPreviewReveal.value = reveal;
      u.uPreviewGlitch.value = frame ? glitch : Math.max(glitch, light.z * C.EDGE.REST_GLITCH);
      u.uPreviewBend.value.set(-dx * width * P.BEND_MULT, -dy * height * P.BEND_MULT);
      u.uPreviewSplit.value.set(dx * C.CHROMATIC_SPLIT, dy * C.CHROMATIC_SPLIT);
    },
  };
}

export interface CvFilmProps {
  stage: DetailsLayout["projectStage"];
  active: number;
  selection: RefObject<CvSelection>;
  origin: RefObject<number>;
  link: RefObject<HTMLAnchorElement | null>;
  from: RefObject<HTMLAnchorElement | null>;
}

export function CvFilm({ stage, active, selection, link, from, origin }: CvFilmProps) {
  const { viewport, pxTo3DWidth: unit } = useHeroLayout();
  const reduced = usePrefersReducedMotion();
  const project = projectsData[active];
  const stills = useProjectPreviewTextures();
  const posters = useFolioStudy()?.posters;
  useLayoutEffect(() => {
    if (!posters) return;
    for (const [url, texture] of Object.entries(stills)) posters.set(url, texture);
    return () => posters.clear();
  }, [posters, stills]);
  const [playing, setPlaying] = useState(false);
  const video = useProjectLoopTexture(!reduced && playing ? project?.loop : undefined);
  const map = video ?? (project && stills[project.preview]);
  const group = useRef<Group>(null);
  const material = useRef<MeshBasicMaterial>(null);
  const signal = useRef(cvSignal());
  const motion = useRef({ x: 0, y: 0, cursor: new Vector2(), velocity: new Vector2(), scroll: 0 });
  const [{ frame, defines }] = useState(() => {
    const style = cvFilmStyle(window.location.search);
    if (style === "cyber") return { frame: createPreviewHud(), defines: frameDefines };
    const defines: Record<string, number> = { CV_EDGE: 1 };
    if (style === "echo") defines.CV_ECHO = 1;
    return { frame: null, defines };
  });
  const shader = useMemo(() => createFilmShader(frame), [frame]);
  useEffect(() => () => frame?.texture.dispose(), [frame]);
  useLayoutEffect(() => {
    if (!project) return;
    if (!frame) {
      shader.tint(active);
      return;
    }
    const game = "litepaper" in project;
    frame.paint(active, game ? cvProjectNames[active] : project.title, game ? cvPreviewActions.litepaper : cvPreviewActions.video);
  }, [active, frame, project, shader]);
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
    const fx = signal.current;
    if (!node || !project || !map || width <= 0) {
      if (fx.index >= 0) {
        signal.current = cvSignal();
        setPlaying(false);
      }
      return;
    }
    const manual = selection.current.manualAt !== null && !selection.current.focused;
    const targetX = manual && !reduced ? pointer.x * width * C.FOLLOW_X : 0;
    const limit = height * C.MAX_SHIFT;
    const targetY = reduced ? 0 : MathUtils.clamp(((stage.rows - 1) / 2 - active) * stage.step * C.FOLLOW_Y * unit, -limit, limit);
    const step = Math.min(dt, CONFIG.detailsReveal.MAX_FRAME_DELTA);
    if (fx.index < 0) {
      m.x = targetX;
      m.y = targetY;
      m.scroll = origin.current;
      m.cursor.copy(pointer);
      m.velocity.set(0, 0);
    }
    m.x = reduced ? 0 : MathUtils.damp(m.x, targetX, P.VELOCITY_SMOOTHING, step);
    m.y = reduced ? 0 : MathUtils.damp(m.y, targetY, P.VELOCITY_SMOOTHING, step);
    const fold = (origin.current - curlUniforms.uCurlFoldY.value) / unit;
    const bottom = (origin.current - curlUniforms.uCurlBottomY.value) / unit;
    const fit = fitCvFilm(stage, stage.previewTop - (m.y + height / 2) / unit, height / unit, fold, bottom);
    const effect = advanceCvSignal(fx, active, fit.room / stage.fontSize, step, reduced);
    node.visible = effect.reveal > 0;
    const play = fx.visible || node.visible;
    if (playing !== play) setPlaying(play);
    link.current?.toggleAttribute("hidden", !fx.visible || !node.visible);
    node.position.set(stage.previewX * unit + m.x, -fit.top * unit - height / 2, 0);
    node.scale.setScalar(effect.scale);

    const travel = 2 * (origin.current - m.scroll) / viewport.height;
    const seconds = Math.max(dt, 1e-4);
    m.velocity.set(
      MathUtils.damp(m.velocity.x, manual ? (pointer.x - m.cursor.x) / seconds : 0, P.VELOCITY_SMOOTHING, step),
      MathUtils.damp(m.velocity.y, ((manual ? pointer.y - m.cursor.y : 0) + travel) / seconds, P.VELOCITY_SMOOTHING, step),
    );
    m.scroll = origin.current;
    m.cursor.copy(pointer);
    const scale = reduced || !fx.visible ? 0 : 1 / P.VELOCITY_FULL_SCALE;
    const clearance = Math.min(fit.top - fold, bottom - fit.top - height / unit);
    const maxY = MathUtils.clamp(clearance * unit / (height * (P.BEND_MULT + C.CHROMATIC_SPLIT)), 0, 1);
    shader.illuminate(pointer, step, reduced);
    shader.draw(reduced ? 0 : clock.elapsedTime, effect.reveal, effect.glitch,
      MathUtils.clamp(m.velocity.x * scale, -1, 1),
      MathUtils.clamp(m.velocity.y * scale, -maxY, maxY), width, height);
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
          defines={defines}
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
