"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Color, MathUtils, Vector2, type Group } from "three";
import { useProjectPreviewTextures } from "@/components/DetailsScene/ProjectPreviewOverlay";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import type { CvFilmProps } from "@/components/ProjectDirections/types";
import { CONFIG } from "@/config/constants";
import { OPTIC } from "@/config/studyOptic";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor } from "@/context/ThemeContext";
import { projectsData } from "@/data/content";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { fitCvFilm, pointAtProject, releaseProjectFocus } from "@/lib/cvPreview";
import { curlUniforms } from "@/lib/detailsCurl";
import { projectProjection } from "@/lib/projectGallery";
import { opticFragment, opticVertex } from "./glass";
import { createReel } from "./reel";

const C = CONFIG.cvProjects;
const P = CONFIG.projectPreview;
const { damp, clamp } = MathUtils;

function syncFilmLink(anchor: HTMLAnchorElement, index: number) {
  const project = projectsData[index];
  if (anchor.dataset.projectFilm === project.slug) return;
  const litepaper = "litepaper" in project;
  const title = litepaper ? "Open Galactic Reborn litepaper" : `Play ${project.title} preview`;
  anchor.href = litepaper ? project.litepaper : project.loop;
  anchor.title = title;
  anchor.setAttribute("aria-label", title);
  anchor.dataset.projectFilm = project.slug;
}

export function updateFilmLink(anchor: HTMLAnchorElement | null, displayed: number | null, visible: boolean, scale: number) {
  if (!anchor) return;
  if (displayed !== null) syncFilmLink(anchor, displayed);
  anchor.toggleAttribute("hidden", displayed === null || !visible);
  const zoom = scale === 1 ? "" : String(Math.round(scale * 10000) / 10000);
  if (anchor.style.scale !== zoom) anchor.style.setProperty("scale", zoom);
}

export function filmClearance(stage: CvFilmProps["stage"], fold: number, height: number) {
  const gap = stage.fontSize * C.FOLD_GAP_EM;
  const available = (stage.previewEnd ?? stage.block) - fold - gap - height * OPTIC.MIN_FOLD_SCALE;
  return MathUtils.smoothstep(Math.min(stage.block - fold, available), 0, stage.step * OPTIC.EXIT_ROWS);
}

export function createOptic() {
  const reel = createReel();
  const uniforms = {
    ...reel.uniforms,
    uOpen: { value: 0 },
    uClearance: { value: 1 },
    uTime: { value: 0 },
    uMotion: { value: 0 },
    uAim: { value: new Vector2() },
    uTravel: { value: 0 },
    uBg: { value: new Color() },
  };
  return {
    reel,
    uniforms,
    draw(open: number, clearance: number, pointer: Vector2, speed: number, dt: number, reduced: boolean, rest: boolean) {
      uniforms.uOpen.value = open;
      uniforms.uClearance.value = clearance;
      const travel = uniforms.uTravel;
      const aim = uniforms.uAim.value;
      travel.value = rest ? 0 : damp(travel.value, clamp(speed / P.VELOCITY_FULL_SCALE, -1, 1), OPTIC.TRACKING, dt);
      if (reduced) aim.set(0, 0);
      else aim.lerp(pointer, 1 - Math.exp(-OPTIC.TRACKING * dt));
      uniforms.uMotion.value = Number(!reduced);
      uniforms.uTime.value = reduced ? 0 : uniforms.uTime.value + dt;
    },
    background(hex: string) {
      uniforms.uBg.value.set(hex);
    },
  };
}

export function useOptic({ stage, selection, link, origin }: CvFilmProps, group: RefObject<Group | null>) {
  const { viewport, pxTo3DWidth: unit } = useHeroLayout();
  const reduced = usePrefersReducedMotion();
  const stills = useProjectPreviewTextures();
  const motion = useRef({ x: 0, y: 0, scroll: 0, open: 0, visible: false });
  const [{ reel, uniforms, draw, background }] = useState(createOptic);
  const bg = useSweptColor("bg", group, background);
  useLayoutEffect(() => background(bg), [bg, background]);
  useEffect(() => reel.clear, [reel]);

  const width = stage.previewWidth;
  const height = width / P.ASPECT;

  function close() {
    const m = motion.current;
    if (m.open > 0) reel.clear();
    m.open = 0;
    m.visible = false;
  }

  function sample(active: number, pointer: Vector2, delta: number, continuation?: (fold: number) => number) {
    const m = motion.current;
    const anchor = link.current;
    const pressed = anchor?.matches(":active") ?? false;
    const dt = Math.min(delta, CONFIG.detailsReveal.MAX_FRAME_DELTA);
    const manual = selection.current.manualAt !== null && !selection.current.focused;
    const shift = ((stage.rows - 1) / 2 - active) * stage.step * C.FOLLOW_Y;
    const x = manual && !reduced ? width * C.FOLLOW_X * pointer.x : 0;
    const y = reduced ? 0 : clamp(shift, -height * C.MAX_SHIFT, height * C.MAX_SHIFT);
    const rest = reduced || m.open === 0;
    if (!pressed) {
      m.x = rest ? x : damp(m.x, x, P.VELOCITY_SMOOTHING, dt);
      m.y = rest ? y : damp(m.y, y, P.VELOCITY_SMOOTHING, dt);
    }

    const fold = (origin.current - curlUniforms.uCurlFoldY.value) / unit;
    const bottom = (origin.current - curlUniforms.uCurlBottomY.value) / unit;
    const fit = fitCvFilm(stage, stage.previewTop - m.y - height / 2, height, fold, bottom);
    const room = Math.min(stage.block - fold, bottom - stage.first, fit.room + height * (1 - OPTIC.MIN_FOLD_SCALE));
    const minimum = continuation?.(fold) ?? 0;
    const clearance = Math.max(minimum, filmClearance(stage, fold, height));
    const scale = clamp(1 + fit.room / height, 0, 1);
    m.visible = room >= (m.visible ? 0 : stage.fontSize * C.REENTRY_GAP_EM);
    const target = Number(m.visible);
    const advance = m.visible ? dt / OPTIC.OPEN_SECONDS : -dt / C.EXIT_SECONDS;
    m.open = reduced || room < -stage.fontSize ? target : clamp(m.open + advance, 0, 1);
    m.open = Math.max(minimum, m.open);
    const travel = origin.current - m.scroll;
    const speed = 2 * travel / (viewport.height * Math.max(delta, .0001));
    m.scroll = origin.current;
    draw(m.open, clearance, pointer, speed, dt, reduced, rest);
    return {
      x: stage.previewX + m.x, top: fit.top, scale, fold, origin: origin.current / unit,
      dt, pressed, scrollRows: Math.abs(travel) / (stage.step * unit), open: m.open, visible: m.visible && clearance > 0,
    };
  }

  return { uniforms, sample, close, reel, stills, reduced };
}

export function OpticLink({ stage, active, selection, link, from }: Omit<CvFilmProps, "origin">) {
  if (!projectsData[active]) return null;
  const width = stage.previewWidth;
  const height = width / P.ASPECT;
  return (
    <PortfolioHtml center style={{ pointerEvents: "none" }}>
      <a
        ref={link}
        className="scene-focus block pointer-events-auto cursor-pointer"
        style={{ width: width * projectProjection, aspectRatio: P.ASPECT, borderRadius: height * OPTIC.RADIUS * projectProjection }}
        hidden
        aria-keyshortcuts="ArrowLeft"
        onFocus={() => pointAtProject(selection.current, selection.current.active, true)}
        onBlur={() => releaseProjectFocus(selection.current)}
        onKeyDown={(event) => {
          const row = from.current;
          if (event.key !== "ArrowLeft" || !row) return;
          if (row.dataset.featuredProject !== projectsData[selection.current.active]?.slug) return;
          event.preventDefault();
          row.focus({ preventScroll: true });
        }}
        target="_blank"
        rel="noopener noreferrer"
      />
    </PortfolioHtml>
  );
}

export default function Optic(props: CvFilmProps) {
  const { stage, active, link } = props;
  const { pxTo3DWidth: unit } = useHeroLayout();
  const group = useRef<Group>(null);
  const { uniforms, sample, close, reel, stills, reduced } = useOptic(props, group);
  const project = projectsData[active];
  const width = stage.previewWidth;
  const height = width / P.ASPECT;

  useFrame(({ pointer }, delta) => {
    const node = group.current;
    if (!node || !project || width <= 0) return close();
    const { x, top, scale, dt, open, visible, pressed } = sample(active, pointer, delta);
    node.scale.setScalar(scale);
    node.position.set(x * unit, -(top + height * scale / 2) * unit, 0);
    const displayed = open > 0 ? reel.advance(active, stills[project.preview], dt, reduced, pressed) : null;
    node.visible = displayed !== null;
    if (open === 0 && uniforms.uFrom.value) reel.clear();
    updateFilmLink(link.current, displayed, visible, scale);
  });

  if (!project || width <= 0) return null;
  return (
    <group ref={group}>
      <mesh raycast={() => null} renderOrder={P.RENDER_ORDER}>
        <planeGeometry args={[(width + height * 2 * OPTIC.PAD) * unit, height * (1 + 2 * OPTIC.PAD) * unit]} />
        <shaderMaterial
          uniforms={uniforms}
          vertexShader={opticVertex}
          fragmentShader={opticFragment}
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
