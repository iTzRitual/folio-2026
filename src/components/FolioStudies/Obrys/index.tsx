"use client";

import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { GreaterDepth, MathUtils, type Group, type MeshBasicMaterial } from "three";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { CONFIG, FONTS } from "@/config/constants";
import { OBRYS } from "@/config/studyObrys";
import { useAnimationContext } from "@/context/AnimationContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useSweptColor } from "@/context/ThemeContext";
import { heroContent } from "@/data/content";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { caseStudyStage } from "@/lib/caseStudyStage";
import type { OutlinedText } from "@/lib/troikaText";
import { IS_REPEAT_VISIT } from "@/lib/visitSession";
import { Caption } from "../Prism/Caption";
import { Sculpture } from "./Sculpture";

type Name = OutlinedText & { outlineOpacity: number; strokeColor: string; fillOpacity: number };
const { lerp, smoothstep } = MathUtils;
const { name, entry, exit } = OBRYS;
const duration = IS_REPEAT_VISIT ? entry.repeat : entry.first;

export default function Obrys() {
  const { leftX, titleFontSize, titleSettledBottomY, titleSettledFontSize, viewport, pxTo3DWidth } = useHeroLayout();
  const { progressRef, loopProgressRef } = useHeroTransition();
  const { startTrigger } = useAnimationContext();
  const reduced = usePrefersReducedMotion();
  const phase = useRef({ intro: 0, progress: 0, presence: 0, center: 0, size: 0 });
  const title = useRef<Group>(null);
  const solid = useRef<Name>(null);
  const line = useRef<Name>(null);
  const ink = useRef<MeshBasicMaterial>(null);
  const edge = useRef<MeshBasicMaterial>(null);
  const twin = useRef<HTMLHeadingElement>(null);
  const color = useSweptColor("textPrimary", title, hex => {
    ink.current?.color.set(hex);
    edge.current?.color.set(hex);
    if (solid.current) solid.current.outlineColor = hex;
    if (line.current) {
      line.current.strokeColor = hex;
    }
  });
  const startY = viewport.height * (.5 - name.center) + titleFontSize / 2;
  const endY = titleSettledBottomY + titleSettledFontSize;
  const x = leftX - CONFIG.title.VISUAL_FONT_CORRECTION_X * titleFontSize;

  useFrame((_, delta) => {
    const node = title.current;
    const glyphs = solid.current;
    const stroke = line.current;
    if (!node || !glyphs || !stroke || !ink.current || !edge.current) return;
    const f = phase.current;
    const p = progressRef.current;
    f.progress = p;
    f.presence = startTrigger ? 1 - caseStudyStage.dim : 0;
    if (!startTrigger) f.intro = 0;
    else if (reduced || loopProgressRef.current > 0) f.intro = 1;
    else if (f.intro < 1) f.intro = Math.min(1, Math.max(p * 4, f.intro + Math.min(delta, .07) / duration));
    const show = smoothstep(f.intro, entry.type, entry.ink);
    const alpha = f.presence * show;
    node.visible = alpha > 0;
    if (twin.current && twin.current.hidden === node.visible) twin.current.hidden = !node.visible;
    if (!node.visible) return;
    const fit = smoothstep(p, 0, name.fit);
    const scale = lerp(1, titleSettledFontSize / titleFontSize, fit);
    const distance = lerp(p, smoothstep(p, 0, 1), .4);
    node.position.set(x, lerp(startY, endY, distance) - (1 - show) ** 2 * titleFontSize * entry.lift, 0);
    f.size = titleFontSize * scale / viewport.height;
    f.center = .5 + node.position.y / viewport.height - f.size * .5;
    if (twin.current && (node.scale.x !== scale || !twin.current.style.transform)) {
      twin.current.style.transform = `scale(${scale})`;
    }
    node.scale.setScalar(scale);
    glyphs.outlineOpacity = alpha;
    ink.current.opacity = edge.current.opacity = alpha;
    stroke.visible = p < (reduced ? exit.reduced : exit.end);
    stroke.fillOpacity = reduced ? smoothstep(p, 0, exit.reduced) : smoothstep(p, exit.ink, exit.solid);
  }, -3);

  const glyphs = {
    font: FONTS.karlaExtraBold,
    fontSize: titleFontSize,
    letterSpacing: name.tracking,
    lineHeight: 1,
    anchorX: "left" as const,
    anchorY: "top" as const,
    outlineWidth: name.outline,
    outlineColor: color,
    renderOrder: CONFIG.detailsCurl.ABOVE_EDGE_FADE_RENDER_ORDER,
  };
  return (
    <>
      <Sculpture reduced={reduced} phase={phase} />
      <group ref={title} visible={false}>
        <Text ref={solid} {...glyphs}>
          {heroContent.title}
          <meshBasicMaterial ref={ink} transparent color={color} depthWrite={false} />
        </Text>
        <Text
          ref={line}
          {...glyphs}
          outlineWidth={0}
          strokeWidth={Math.max(name.minimumStroke * pxTo3DWidth, titleFontSize * name.stroke)}
          strokeColor={color}
        >
          {heroContent.title}
          <meshBasicMaterial ref={edge} transparent color={color} depthWrite={false} depthFunc={GreaterDepth} />
        </Text>
        <PortfolioHtml className="pointer-events-none">
          <h1
            hidden
            ref={twin}
            data-hero-title=""
            className="m-0 origin-top-left whitespace-nowrap font-karla font-extrabold leading-none text-transparent pointer-events-auto"
            style={{ fontSize: titleFontSize / pxTo3DWidth, letterSpacing: `${name.tracking}em` }}
          >
            {heroContent.title}
          </h1>
        </PortfolioHtml>
      </group>
      <Caption item="roles" phase={phase} reduced={reduced} />
      <Caption item="subtitle" phase={phase} reduced={reduced} />
      <Caption item="hint" phase={phase} reduced={reduced} />
    </>
  );
}
