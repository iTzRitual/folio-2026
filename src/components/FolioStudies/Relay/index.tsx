"use client";

import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useRef } from "react";
import { MathUtils, type Group, type MeshBasicMaterial } from "three";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { CONFIG, FONTS } from "@/config/constants";
import { RELAY } from "@/config/studyRelay";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useSweptColor } from "@/context/ThemeContext";
import { heroContent } from "@/data/content";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { caseStudyStage } from "@/lib/caseStudyStage";
import Skull from "./Skull";

const { type, intro } = RELAY;
const { lerp, smoothstep } = MathUtils;
const [first, last] = heroContent.title.split(" ");
const advance = type.firstAdvance + type.space + (first.length + 1) * type.tracking;

export default function Relay() {
  const reduced = usePrefersReducedMotion();
  const { viewport, leftX, rightX, titleSettledFontSize, titleSettledBottomY } = useHeroLayout();
  const width = rightX - leftX;
  const foot = viewport.height * (.5 - type.foot);
  const mid = viewport.height * (.5 - type.center);
  const top = titleSettledBottomY + titleSettledFontSize / 2;

  return (
    <>
      <Skull />
      <Signature reduced={reduced} />
      <Copy label="roles" x={leftX} y={mid} size={width * type.roles}>{heroContent.professions.join("\n")}</Copy>
      <Copy label="sticky" x={rightX} y={top} size={width * CONFIG.heroLayout.PROFESSION_FONT_SIZE}>
        {heroContent.professions.join("\n")}
      </Copy>
      <Copy label="caption" x={leftX} y={foot} size={width * type.caption}>
        {heroContent.subtitle.replace(" and ", "\nand ")}
      </Copy>
      <Copy label="hint" x={rightX} y={foot} size={width * type.hint}>{`( ${heroContent.scrollHint} )`}</Copy>
    </>
  );
}

function Signature({ reduced }: { reduced: boolean }) {
  const { leftX, rightX, pxTo3DWidth, viewport, titleFontSize, titleSettledFontSize, titleSettledBottomY } = useHeroLayout();
  const { progressRef } = useHeroTransition();
  const relay = useFolioStudy()!.relay!;
  const group = useRef<Group>(null);
  const twin = useRef<HTMLHeadingElement>(null);
  const size = (rightX - leftX) * type.size;

  useFrame(() => {
    const node = group.current;
    if (!node) return;
    const enter = smoothstep(relay.intro, 0, .56);
    const fit = smoothstep(progressRef.current, 0, type.fit);
    const em = lerp(size, titleSettledFontSize, fit);
    const y = lerp(viewport.height * (.5 - type.top), titleSettledBottomY + titleSettledFontSize, fit);
    node.position.set(leftX - lerp(size * type.bearing, titleFontSize * CONFIG.title.VISUAL_FONT_CORRECTION_X, fit),
      y - (reduced ? 0 : size * .18 * (1 - enter) ** 2), 0);
    const scale = em / size;
    node.scale.setScalar(scale);
    node.visible = enter > 0 && caseStudyStage.dim < 1;
    const title = twin.current;
    if (title) {
      if (title.hidden === node.visible) title.hidden = !node.visible;
      const transform = `scale(${scale})`;
      if (title.style.transform !== transform) title.style.transform = transform;
    }
  }, -2);

  return (
    <group ref={group} visible={false}>
      <Word size={size} x={0}>{first}</Word>
      <Word size={size} x={advance * size}>{last}</Word>
      <PortfolioHtml className="pointer-events-none">
        <h1 ref={twin} data-hero-title="" className="whitespace-nowrap font-karla font-extrabold text-transparent pointer-events-auto leading-none"
          style={{ fontSize: size / pxTo3DWidth, transformOrigin: "top left", letterSpacing: `${type.tracking}em` }}>
          {heroContent.title}
        </h1>
      </PortfolioHtml>
    </group>
  );
}

function Word({ x, size, children }: { x: number; size: number; children: string }) {
  const relay = useFolioStudy()!.relay!;
  const group = useRef<Group>(null);
  const ink = useRef<MeshBasicMaterial>(null);
  const color = useSweptColor("textPrimary", group, useCallback(hex => ink.current?.color.set(hex), []));
  const delay = x ? .05 : 0;
  useFrame(() => {
    if (ink.current) ink.current.opacity = smoothstep(relay.intro, delay, delay + .34) * (1 - caseStudyStage.dim);
  });
  return (
    <group ref={group} position-x={x}>
      <Text font={FONTS.karlaExtraBold} fontSize={size} letterSpacing={type.tracking} lineHeight={1}
        anchorX="left" anchorY="top" renderOrder={CONFIG.detailsCurl.ABOVE_EDGE_FADE_RENDER_ORDER}>
        {children}
        <meshBasicMaterial ref={ink} color={color} transparent depthWrite={false} />
      </Text>
    </group>
  );
}

type Label = "roles" | "hint" | "caption" | "sticky";

function Copy({ x, y, size, label, children }: { x: number; y: number; size: number; label: Label; children: string }) {
  const { pxTo3DWidth } = useHeroLayout();
  const { progressRef } = useHeroTransition();
  const relay = useFolioStudy()!.relay!;
  const group = useRef<Group>(null);
  const ink = useRef<MeshBasicMaterial>(null);
  const twin = useRef<HTMLParagraphElement>(null);
  const roles = { roles: "textBody", caption: "textSecondary", hint: "textHint", sticky: "textStacked" } as const;
  const color = useSweptColor(roles[label], group, useCallback(hex => ink.current?.color.set(hex), []));
  const right = label === "hint" || label === "sticky";
  const align = right ? "right" : "left";
  const spacing = CONFIG.professionLabel.LETTER_SPACING;
  useFrame(() => {
    if (!group.current || !ink.current) return;
    const p = progressRef.current;
    const exit = label === "sticky" ? smoothstep(p, type.fit * .7, .85) : 1 - smoothstep(p, 0, type.exit);
    ink.current.opacity = smoothstep(relay.intro, intro.copy, .78) * exit * (1 - caseStudyStage.dim);
    const visible = ink.current.opacity > 0;
    group.current.visible = visible;
    if (twin.current && twin.current.hidden === visible) twin.current.hidden = !visible;
  }, -2);

  return (
    <group position={[x, y, 0]} ref={group} visible={false}>
      <Text font={FONTS.karlaLight} anchorX={align} anchorY="middle" textAlign={align}
        lineHeight={1.16} letterSpacing={spacing} fontSize={size} renderOrder={CONFIG.detailsCurl.ABOVE_EDGE_FADE_RENDER_ORDER}>
        {children}
        <meshBasicMaterial ref={ink} transparent color={color} depthWrite={false} />
      </Text>
      <PortfolioHtml className="pointer-events-none">
        <p ref={twin} className="whitespace-pre font-karla font-light text-transparent pointer-events-auto"
          style={{ transform: `translate(${right ? "-100%" : "0"}, -50%)`, textAlign: align, lineHeight: 1.16,
            letterSpacing: `${spacing}em`, fontSize: size / pxTo3DWidth }}>
          {children}
        </p>
      </PortfolioHtml>
    </group>
  );
}
