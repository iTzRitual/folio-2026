"use client";

import { PortfolioHtml } from "../PortfolioHtml";
import { Text } from "@react-three/drei";
import { LINK_ARROW_URL, useColorTexture } from "@/hooks/useColorTexture";
import { useFrame } from "@react-three/fiber";
import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import { Color, MathUtils, Vector3, type Group, type MeshBasicMaterial } from "three";
import { CONFIG, FONTS } from "@/config/constants";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useProjectHoverActions } from "@/context/ProjectHoverContext";
import { useSweptColor, type ThemeRole } from "@/context/ThemeContext";
import { projectsData } from "@/data/content";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { projectOffset } from "@/lib/projectFlight";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { applyCurlShader, curlAngle, curlDropOpacity } from "@/lib/detailsCurl";
import { CurlRevealBlock } from "./CurlRevealBlock";

interface ProjectRowProps {
  index: number;
  stage: DetailsLayout["projectStage"];
  pitch: number;
  startTrigger: boolean;
  signal: boolean;
}

function useRowColor(role: ThemeRole, group: RefObject<Group | null>) {
  const tone = useRef(new Color());
  const color = useSweptColor(role, group, useCallback((hex: string) => {
    tone.current.set(hex);
  }, []));
  useLayoutEffect(() => { tone.current.set(color); }, [color]);
  return tone;
}

const lamp = new Color(CONFIG.projectGallery.SIGNAL_INK);
const print = new Color(CONFIG.projectGallery.SIGNAL_PAPER);

export function ProjectRow({ index, stage, pitch, startTrigger, signal }: ProjectRowProps) {
  const item = projectsData[index];
  const { pxTo3DWidth: unit } = useHeroLayout();
  const { progressRef, revealProgressRef } = useHeroTransition();
  const { selectProject, reelRef } = useProjectHoverActions();
  const reduced = usePrefersReducedMotion();
  const arrow = useColorTexture(LINK_ARROW_URL);
  const group = useRef<Group>(null);
  const links = useRef<HTMLDivElement>(null);
  const location = useRef(new Vector3());
  const copy = useRef<Group>(null);
  const title = useRef<Group>(null);
  const mask = useRef<Group>(null);
  const ink = useRef<MeshBasicMaterial>(null);
  const block = useRef<MeshBasicMaterial>(null);
  const arrowInk = useRef<MeshBasicMaterial>(null);
  const numberInk = useRef<MeshBasicMaterial>(null);
  const shown = useRef(false);
  const strength = useRef(0);
  const primary = useRowColor("textPrimary", group);
  const detail = useRowColor("textSecondary", group);
  const color = useSweptColor("textBody", group, useCallback((hex: string) => {
    block.current?.color.set(hex);
  }, []));
  const { rowWidth: width, fontSize } = stage;
  const { annotation, prefix, noteSize, titleSpan, focusSize, extraWidth } = stage.type[index];
  const revealNow = () => {
    shown.current = true;
    if (mask.current) mask.current.visible = false;
  };
  const layout = CONFIG.detailsLayout;
  const size = fontSize * unit;
  const line = width * unit;
  const hasLink = "litepaper" in item;
  const text = {
    anchorY: "middle",
    font: FONTS.karlaLight,
    letterSpacing: layout.LETTER_SPACING,
    glyphGeometryDetail: CONFIG.detailsCurl.GLYPH_DETAIL,
  } as const;
  const material = { color, transparent: true, depthWrite: false, onBeforeCompile: applyCurlShader };

  useFrame((_, dt) => {
    const row = group.current;
    const target = links.current;
    if (!row || !target) return;
    row.getWorldPosition(location.current);
    const y = location.current.y;
    const cursor = reelRef.current;
    const active = cursor.index === index;
    const visible = startTrigger && (row.parent?.visible ?? true);
    const enabled = visible && progressRef.current >= .99 && revealProgressRef.current <= .001 &&
      caseStudyStage.progress < .001 && curlAngle(y) === 0 && curlDropOpacity(y) > .6;
    if (target.inert === enabled) target.inert = !enabled;
    if (target.hidden === enabled) target.hidden = !enabled;
    const main = target.firstElementChild as HTMLAnchorElement;
    if (main.dataset.active !== String(active)) main.dataset.active = String(active);
    row.visible = visible;
    if (!visible) return;
    const linger = layout.PROJECT_TITLE_LINGER;
    const weight = cursor.manual ? Number(active) :
      1 - MathUtils.smoothstep(Math.abs(projectOffset(cursor.flight, index)), linger, 1 - linger);
    const amount = strength.current = reduced || cursor.keyboard ? Number(active) :
      MathUtils.damp(strength.current, weight, layout.PROJECT_ROW_EASE, dt);
    const scale = MathUtils.lerp(1, focusSize / fontSize, amount);
    if (copy.current) copy.current.visible = shown.current;
    title.current?.scale.setScalar(scale);
    ink.current?.color.lerpColors(detail.current, primary.current, amount);
    const accent = signal ? (primary.current.r > .5 ? lamp : print) : primary.current;
    if (signal && numberInk.current) numberInk.current.color.lerpColors(detail.current, accent, amount);
    if (arrowInk.current) {
      arrowInk.current.color.copy(accent);
      arrowInk.current.opacity = amount;
    }
    const span = annotation ? width : prefix + (titleSpan + 1) * scale * fontSize;
    mask.current?.scale.set(span / width, scale, 1);
  });

  return (
    <group ref={group}>
      <group ref={copy} visible={false}>
        <Text {...text} anchorX="left" fontSize={size * .72}>
          {String(index + 1).padStart(2, "0")}
          <meshBasicMaterial ref={numberInk} {...material} />
        </Text>
        <group ref={title} position={[prefix * unit, 0, 0]}>
          <Text {...text} anchorX="left" font={FONTS.karlaExtraBold}
            letterSpacing={layout.PROJECT_TYPE_TRACKING} fontSize={size}>
            {item.title}
            <meshBasicMaterial ref={ink} {...material} />
          </Text>
          <mesh position={[(titleSpan + .52) * size, .025 * size, 0]}>
            <planeGeometry args={[size * .53, size * .53]} />
            <meshBasicMaterial ref={arrowInk} {...material} map={arrow} />
          </mesh>
        </group>
        {annotation && (
          <Text {...text} anchorX="right" position={[line - (hasLink ? noteSize * unit : 0), 0, 0]} fontSize={noteSize * unit}>
            {annotation}
            <meshBasicMaterial {...material} />
          </Text>
        )}
        {hasLink && (
          <mesh position={[line - noteSize * unit * .32, 0, 0]}>
            <planeGeometry args={[noteSize * unit * .62, noteSize * unit * .62]} />
            <meshBasicMaterial {...material} map={arrow} />
          </mesh>
        )}
      </group>
      <group ref={mask}>
        <CurlRevealBlock bounds={{ minX: 0, maxX: line, minY: -size * .52, maxY: size * .52 }}
          color={color} cornerRadius={CONFIG.detailsReveal.BLOCK_RADIUS_PX * unit}
          direction="leftToRight" delay={CONFIG.detailsTimings.BODY_DELAY + index * CONFIG.detailsTimings.BODY_STAGGER_STEP}
          duration={signal ? CONFIG.projectGallery.ROW_WIPE : layout.PROJECT_WIPE_DURATION} startTrigger={startTrigger} materialRef={block}
          onHalfway={() => { shown.current = true; }} />
      </group>
      <PortfolioHtml center position={[line / 2, 0, 0]}>
        <div ref={links} className="flex pointer-events-auto font-karla font-light text-transparent"
          style={{ width, height: pitch, fontSize }}
          onPointerDown={revealNow}
          onPointerMove={event => {
            if (event.pointerType === "mouse") selectProject("pointer", index);
          }}
          onFocus={event => {
            if (event.target.matches(":focus-visible")) {
              revealNow();
              selectProject("focus", index);
            }
          }}
          onBlur={() => selectProject("focus", -1)}>
          <a data-featured-project={item.slug} className="scene-focus flex flex-1 items-center cursor-pointer"
            style={{ paddingLeft: prefix, color: "transparent" }}
            href={item.link} target="_blank" rel="noopener noreferrer">
            {item.name}
          </a>
          {hasLink && (
            <a href={item.litepaper} target="_blank" rel="noopener noreferrer"
              aria-label="Galactic Reborn Litepaper" className="scene-focus flex items-center justify-center cursor-pointer"
              style={{ width: extraWidth, color: "transparent" }}>
              Litepaper
            </a>
          )}
        </div>
      </PortfolioHtml>
    </group>
  );
}
