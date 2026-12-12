"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { mobileComposition } from "@/lib/mobileComposition";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useTheme } from "@/context/ThemeContext";
import { useAnimationContext } from "@/context/AnimationContext";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { CONFIG } from "@/config/constants";
import { headerContent } from "@/data/content";
import { HeaderItem } from "./HeaderScene/HeaderItem";
import { Clock } from "./HeaderScene/Clock";
import { ThemeToggle } from "./HeaderScene/ThemeToggle";

export function Header() {
  const { fontSize } = useDebugSettings().header;
  const { size, viewport, marginX, pxTo3DWidth, pxTo3DHeight, leftX, rightX } =
    useHeroLayout();
  const { startTrigger } = useAnimationContext();
  const { theme, setTheme } = useTheme();

  const contentWidth = viewport.width - 2 * marginX;
  const mobile = mobileComposition(size.width, size.height);
  const calculatedFontSize = mobile.compact
    ? Math.max(13, Math.min(18, size.width * .0365)) * pxTo3DWidth
    : contentWidth * fontSize;
  const pixelFontSize = calculatedFontSize / pxTo3DWidth;
  const y = viewport.height / 2 - (mobile.compact ? mobile.top : CONFIG.header.MARGIN_Y_PX) * pxTo3DHeight;

  const root = useRef<Group>(null);
  useFrame(() => {
    if (root.current) root.current.visible = !mobile.compact || caseStudyStage.dim < .1;
  });

  const slots = CONFIG.header.SLOT_TS.map(
    (t) => leftX + (rightX - leftX) * t,
  );
  const delayAt = (index: number) =>
    CONFIG.header.REVEAL_DELAY + index * CONFIG.header.REVEAL_STAGGER;

  return (
    <group ref={root} position={[0, y, 0]}>
      {!mobile.compact && <HeaderItem
        text={headerContent.coordinates}
        position={[slots[0], 0, 0]}
        anchorX="left"
        calculatedFontSize={calculatedFontSize}
        pixelFontSize={pixelFontSize}
        startTrigger={startTrigger}
        delay={delayAt(0)}
      />}
      <HeaderItem
        text={headerContent.availability}
        position={[mobile.compact ? leftX : slots[1], 0, 0]}
        anchorX="left"
        calculatedFontSize={calculatedFontSize}
        pixelFontSize={pixelFontSize}
        startTrigger={startTrigger}
        delay={delayAt(1)}
      />
      <ThemeToggle
        position={[mobile.compact ? leftX + contentWidth * .467 : slots[2], 0, 0]}
        calculatedFontSize={calculatedFontSize}
        pixelFontSize={pixelFontSize}
        startTrigger={startTrigger}
        delay={delayAt(2)}
        theme={theme}
        onSelect={setTheme}
      />
      {!mobile.compact && <Clock
        position={[slots[3], 0, 0]}
        calculatedFontSize={calculatedFontSize}
        pixelFontSize={pixelFontSize}
        startTrigger={startTrigger}
        delay={delayAt(3)}
      />}
      <HeaderItem
        text={headerContent.contact.label}
        position={[slots[4], 0, 0]}
        anchorX="right"
        calculatedFontSize={calculatedFontSize}
        pixelFontSize={pixelFontSize}
        startTrigger={startTrigger}
        delay={delayAt(4)}
        href={headerContent.contact.href}
      />
    </group>
  );
}
