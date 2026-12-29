"use client";

import { useFrame } from "@react-three/fiber";
import { useContext, useRef } from "react";
import type { Group } from "three";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { mobileComposition } from "@/lib/mobileComposition";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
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
  const study = useFolioStudy();
  const mobile = mobileComposition(size.width, size.height, study?.device);
  const journey = useContext(SceneJourneyContext);
  const visit = study?.portrait && !mobile.compact && journey?.visit;
  const composition = mobile.compact && !mobile.studio ? undefined : study?.composition;
  const pending = useRef<{ from: Element; until: number } | null>(null);
  const openPaper = () => {
    if (!visit) return;
    const from = document.activeElement;
    pending.current = from?.matches(":focus-visible")
      ? { from, until: performance.now() + CONFIG.workstation.REST.VISIT_SECONDS * 2000 }
      : null;
    visit("cv");
  };
  const calculatedFontSize = mobile.compact
    ? (mobile.studio ? mobile.header : Math.max(13, Math.min(18, size.width * .0365))) * pxTo3DWidth
    : Math.max(contentWidth * fontSize, (composition?.minSize ?? 0) * pxTo3DWidth);
  const pixelFontSize = calculatedFontSize / pxTo3DWidth;
  const y = viewport.height / 2 - (mobile.compact ? mobile.top : CONFIG.header.MARGIN_Y_PX) * pxTo3DHeight;

  const root = useRef<Group>(null);
  useFrame(() => {
    if (root.current) root.current.visible = !mobile.compact || caseStudyStage.dim < .1;
    if (!pending.current) return;
    const { from, until } = pending.current;
    const links = journey?.contact?.links.current;
    if (!visit || performance.now() > until || (document.activeElement !== from && document.activeElement !== document.body)) {
      pending.current = null;
    } else if (links && !links.hidden && !links.inert) {
      pending.current = null;
      links.querySelector<HTMLAnchorElement>("a[download]")?.focus({ preventScroll: true });
    }
  });

  const slots = (composition?.header(calculatedFontSize / contentWidth) ?? CONFIG.header.SLOT_TS).map(
    (t) => leftX + (rightX - leftX) * t,
  );
  const delayAt = (index: number) =>
    CONFIG.header.REVEAL_DELAY + index * CONFIG.header.REVEAL_STAGGER;

  return (
    <group ref={root} position={[0, y, 0]}>
      {!mobile.compact && !composition?.footer && <HeaderItem
        text={headerContent.coordinates}
        position={[slots[0], 0, 0]}
        anchorX="left"
        calculatedFontSize={calculatedFontSize}
        pixelFontSize={pixelFontSize}
        startTrigger={startTrigger}
        delay={delayAt(0)}
      />}
      {!composition?.footer && <HeaderItem
        text={headerContent.availability}
        position={[mobile.compact ? leftX : slots[1], 0, 0]}
        anchorX="left"
        calculatedFontSize={calculatedFontSize}
        pixelFontSize={pixelFontSize}
        startTrigger={startTrigger}
        delay={delayAt(1)}
      />}
      <ThemeToggle
        position={[mobile.studio ? leftX : mobile.compact ? leftX + contentWidth * .467 : slots[2], 0, 0]}
        calculatedFontSize={calculatedFontSize}
        pixelFontSize={pixelFontSize}
        startTrigger={startTrigger}
        delay={delayAt(2)}
        theme={theme}
        onSelect={setTheme}
      />
      {(!mobile.compact || mobile.studio) && <Clock
        position={[mobile.studio ? -calculatedFontSize * 3 : slots[3], 0, 0]}
        calculatedFontSize={calculatedFontSize}
        pixelFontSize={pixelFontSize}
        startTrigger={startTrigger}
        delay={delayAt(3)}
      />}
      <HeaderItem
        text={visit ? headerContent.contact.cvLabel : headerContent.contact.label}
        position={[slots[4], 0, 0]}
        anchorX="right"
        calculatedFontSize={calculatedFontSize}
        pixelFontSize={pixelFontSize}
        startTrigger={startTrigger}
        delay={delayAt(4)}
        href={visit ? undefined : headerContent.contact.href}
        onActivate={visit ? openPaper : undefined}
      />
    </group>
  );
}
