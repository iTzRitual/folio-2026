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
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { applyCurlShader, curlAngle, curlDropOpacity } from "@/lib/detailsCurl";
import { LinkButtonPlate } from "./LinkButtonPlate";

interface ProjectRowProps {
  index: number;
  width: number;
  pitch: number;
  fontSize: number;
  compact?: boolean;
  startTrigger: boolean;
}

function useRowColor(role: ThemeRole, group: RefObject<Group | null>) {
  const tone = useRef(new Color());
  const color = useSweptColor(role, group, useCallback((hex: string) => {
    tone.current.set(hex);
  }, []));
  useLayoutEffect(() => { tone.current.set(color); }, [color]);
  return tone;
}

export function ProjectRow({ index, width, pitch, fontSize, compact, startTrigger }: ProjectRowProps) {
  const item = projectsData[index];
  const { pxTo3DWidth: unit } = useHeroLayout();
  const { progressRef, revealProgressRef } = useHeroTransition();
  const { selectProject, reelRef } = useProjectHoverActions();
  const reduced = usePrefersReducedMotion();
  const arrow = useColorTexture(LINK_ARROW_URL);
  const group = useRef<Group>(null);
  const links = useRef<HTMLDivElement>(null);
  const location = useRef(new Vector3());
  const ink = useRef<MeshBasicMaterial>(null);
  const number = useRef<MeshBasicMaterial>(null);
  const marker = useRef<MeshBasicMaterial>(null);
  const paper = useRowColor("bg", group);
  const title = useRowColor("textBody", group);
  const detail = useRowColor("textSecondary", group);
  const secondary = useRef<MeshBasicMaterial>(null);
  const arrowInk = useRef<MeshBasicMaterial>(null);
  const rule = useRef<MeshBasicMaterial>(null);
  const strength = useRef(0);
  const color = useSweptColor("textPrimary", group, useCallback((hex: string) => {
    marker.current?.color.set(hex);
    rule.current?.color.set(hex);
  }, []));

  const split = compact && item.slug === "magscan" && width < fontSize * 18;
  const annotation = "litepaper" in item ? "Litepaper" : item.slug === "folio-2026" ? "You’re here" : "";
  const size = fontSize * unit;
  const line = width * unit;
  const prefix = size * 1.94;
  const extraWidth = "litepaper" in item ? Math.max(76, fontSize * 5.35) : 0;
  const text = {
    anchorY: "middle",
    font: FONTS.karlaLight,
    letterSpacing: CONFIG.detailsLayout.LETTER_SPACING,
    glyphGeometryDetail: CONFIG.detailsCurl.GLYPH_DETAIL,
  } as const;
  const material = { color, transparent: true, depthWrite: false, onBeforeCompile: applyCurlShader };

  useFrame((_, dt) => {
    const row = group.current;
    const target = links.current;
    if (!row || !target) return;
    row.getWorldPosition(location.current);
    const y = location.current.y;
    const active = reelRef.current.index === index;
    const visible = startTrigger && (row.parent?.visible ?? true);
    const enabled = visible && progressRef.current >= .99 && revealProgressRef.current <= .001 &&
      caseStudyStage.progress < .001 && curlAngle(y) === 0 && curlDropOpacity(y) > .6;
    if (target.inert === enabled) target.inert = !enabled;
    if (target.hidden === enabled) target.hidden = !enabled;
    const main = target.firstElementChild as HTMLAnchorElement;
    if (main.dataset.active !== String(active)) main.dataset.active = String(active);
    row.visible = visible;
    if (!visible) return;
    const amount = strength.current = reduced ? Number(active) :
      MathUtils.damp(strength.current, Number(active), CONFIG.detailsLayout.PROJECT_ROW_EASE, dt);
    if (marker.current) {
      const primary = marker.current.color;
      marker.current.opacity = amount;
      ink.current?.color.lerpColors(title.current, primary, amount);
      secondary.current?.color.lerpColors(detail.current, primary, amount);
      arrowInk.current?.color.lerpColors(detail.current, primary, amount);
      number.current?.color.lerpColors(detail.current, paper.current, amount);
    }
    if (rule.current) rule.current.opacity = .17 + amount * .78;
  });

  return (
    <group ref={group}>
      <LinkButtonPlate color={color} materialRef={marker} cornerRadius={size * .18}
        bounds={{ minX: 0, minY: -size * .52, maxX: size * 1.32, maxY: size * .52 }} />
      <Text {...text} anchorX="center" position={[size * .66, 0, 0]} fontSize={size * .8}>
        {String(index + 1).padStart(2, "0")}
        <meshBasicMaterial ref={number} {...material} />
      </Text>
      <Text {...text} anchorX="left" position={[prefix, 0, 0]} fontSize={size} lineHeight={1.1}>
        {split ? item.name.replace(" - ", "\n") : item.name}
        <meshBasicMaterial ref={ink} {...material} />
      </Text>
      {annotation && (
        <Text {...text} anchorX="right" position={[line - size * 1.45, 0, 0]} fontSize={size * .8}>
          {annotation}
          <meshBasicMaterial ref={secondary} {...material} />
        </Text>
      )}
      <mesh position={[line - size * .5, 0, 0]}>
        <planeGeometry args={[size * .56, size * .56]} />
        <meshBasicMaterial ref={arrowInk} {...material} map={arrow} />
      </mesh>
      <mesh position={[line / 2, -pitch * unit * .47, 0]}>
        <planeGeometry args={[line, unit]} />
        <meshBasicMaterial ref={rule} {...material} />
      </mesh>
      <PortfolioHtml center position={[line / 2, 0, 0]}>
        <div ref={links} className="flex pointer-events-auto font-karla font-light text-transparent"
          style={{ width, height: pitch, fontSize }}
          onPointerMove={event => {
            if (event.pointerType === "mouse") selectProject("pointer", index);
          }}
          onFocus={event => {
            if (event.target.matches(":focus-visible")) selectProject("focus", index);
          }}
          onBlur={() => selectProject("focus", -1)}>
          <a data-featured-project={item.slug} className="scene-focus flex flex-1 items-center cursor-pointer"
            style={{ paddingLeft: prefix / unit, color: "transparent" }}
            href={item.link} target="_blank" rel="noopener noreferrer">
            {item.name}
          </a>
          {"litepaper" in item && (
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
