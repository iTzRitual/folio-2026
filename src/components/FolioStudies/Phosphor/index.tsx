"use client";

import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import { MathUtils, type Group, type MeshBasicMaterial } from "three";
import { DesktopTitle } from "@/components/HeroText";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { CONFIG, FONTS } from "@/config/constants";
import { PHOSPHOR } from "@/config/studyPhosphor";
import { useAnimationContext } from "@/context/AnimationContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useSweptColor } from "@/context/ThemeContext";
import { heroContent } from "@/data/content";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { IS_REPEAT_VISIT } from "@/lib/visitSession";
import { Head } from "./Head";

const duration = IS_REPEAT_VISIT ? PHOSPHOR.repeatIntro : PHOSPHOR.intro;
const copy = heroContent.subtitle.replace(" performance", "\nperformance").replace(" high-end", "\nhigh-end");
const tracking = CONFIG.professionLabel.LETTER_SPACING;
const lineHeight = 1.2;

function Label({ roles, intro, reduced }: { roles?: boolean; intro: RefObject<number>; reduced: boolean }) {
  const { leftX, rightX, viewport, pxTo3DWidth, titleSettledBottomY, titleSettledFontSize } = useHeroLayout();
  const { progressRef } = useHeroTransition();
  const group = useRef<Group>(null);
  const twin = useRef<HTMLParagraphElement>(null);
  const ink = useRef<MeshBasicMaterial>(null);
  const color = useSweptColor(roles ? "textStacked" : "textSecondary", group, hex => {
    ink.current?.color.set(hex);
  });
  const size = (rightX - leftX) * (roles ? PHOSPHOR.roleSize : PHOSPHOR.captionSize);
  const end = titleSettledBottomY + titleSettledFontSize * .5;
  const start = viewport.height * (.5 - PHOSPHOR.frame.center);
  const text = roles ? heroContent.professions.join("\n") : copy;
  const anchor = roles ? "right" : "left";
  useFrame(() => {
    const node = group.current;
    const label = twin.current;
    if (!node || !ink.current) return;
    const inTime = PHOSPHOR.copyIn + (roles ? .12 : 0);
    const reveal = MathUtils.smoothstep(intro.current, inTime, inTime + .45);
    const exit = MathUtils.smoothstep(progressRef.current, 0, PHOSPHOR.copyEnd);
    const alpha = reveal * (roles ? 1 : 1 - exit) * (1 - caseStudyStage.dim);
    node.visible = alpha > 0;
    ink.current.opacity = alpha;
    if (label && label.hidden === node.visible) label.hidden = !node.visible;
    if (roles) {
      const t = progressRef.current;
      const travel = MathUtils.smoothstep(t, 0, PHOSPHOR.roleJoin);
      const target = end - viewport.height * CONFIG.heroLayout.TITLE_Y_MULTIPLIER * (1 - t);
      node.position.y = MathUtils.lerp(start, target, reduced ? t : travel);
      node.scale.setScalar(MathUtils.lerp(1, CONFIG.heroLayout.PROFESSION_FONT_SIZE / PHOSPHOR.roleSize, travel));
      if (label) {
        const transform = `translate(-100%, -50%) scale(${node.scale.x})`;
        if (label.style.transform !== transform) label.style.transform = transform;
      }
    } else {
      node.position.y = start + (reduced ? 0 : exit * size * 1.25);
    }
    if (!reduced) node.position.y -= (1 - reveal) * size * 1.3;
  }, -1);
  return (
    <group ref={group} position={[roles ? rightX : leftX, start, 0]}>
      <Text
        font={FONTS.karlaLight}
        fontSize={size}
        anchorX={anchor}
        anchorY="middle"
        textAlign={anchor}
        lineHeight={lineHeight}
        letterSpacing={tracking}
        renderOrder={CONFIG.detailsCurl.ABOVE_EDGE_FADE_RENDER_ORDER}
      >
        {text}
        <meshBasicMaterial ref={ink} transparent color={color} depthWrite={false} />
      </Text>
      <PortfolioHtml className="pointer-events-auto">
        <p
          ref={twin}
          className="m-0 whitespace-pre font-karla font-light text-transparent"
          style={{
            transform: roles ? "translate(-100%, -50%)" : "translateY(-50%)",
            transformOrigin: "right center",
            fontSize: size / pxTo3DWidth,
            lineHeight,
            letterSpacing: `${tracking}em`,
            textAlign: anchor,
          }}
        >
          {text}
        </p>
      </PortfolioHtml>
    </group>
  );
}

export default function Phosphor() {
  const { startTrigger } = useAnimationContext();
  const { progressRef, loopProgressRef } = useHeroTransition();
  const reduced = usePrefersReducedMotion();
  const intro = useRef(0);

  useFrame((_, delta) => {
    if (!startTrigger) intro.current = 0;
    else if (reduced || loopProgressRef.current > 0) intro.current = 1;
    else if (intro.current < 1) {
      intro.current = Math.min(1, Math.max(progressRef.current * 4, intro.current + Math.min(delta, .075) / duration));
    }
  }, -3);

  return (
    <>
      <Head intro={intro} reduced={reduced} />
      <Label intro={intro} reduced={reduced} />
      <Label intro={intro} reduced={reduced} roles />
      <DesktopTitle ownLabels />
    </>
  );
}
