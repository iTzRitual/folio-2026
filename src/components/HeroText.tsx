import { mobileComposition } from "@/lib/mobileComposition";
import { MobileHero } from "./Mobile/Hero";
import { Title } from "./HeroScene/Title";
import { Subtitle } from "./HeroScene/Subtitle";
import { ProfessionLabel } from "./HeroScene/ProfessionLabel";
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Group } from "three";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useAnimationContext } from "@/context/AnimationContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { heroContent } from "@/data/content";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { CONFIG } from "../config/constants";
import { heroTextOffsets } from "@/lib/heroModelPlacement";

const LABEL_EXIT_START = CONFIG.heroText.LABEL_EXIT_START;
const LABEL_EXIT_END = CONFIG.heroText.LABEL_EXIT_END;

export function HeroText() {
  const { size } = useHeroLayout();
  const study = useFolioStudy();
  if (!study?.device && mobileComposition(size.width, size.height).compact) return <MobileHero />;
  const Hero = study?.Hero ?? DesktopHero;
  return <Hero />;
}

export function DesktopTitle({ ownLabels = false }: { ownLabels?: boolean }) {
  const { viewport, marginX, titleY, titleFontSize, pxTo3DWidth } = useHeroLayout();
  const { startTrigger } = useAnimationContext();
  const { progressRef } = useHeroTransition();
  const titleGroupRef = useRef<Group>(null);
  const titlePixelFontSize = titleFontSize / pxTo3DWidth;
  const professionFontSize = (viewport.width - 2 * marginX) * CONFIG.heroLayout.PROFESSION_FONT_SIZE;

  useFrame(() => {
    if (titleGroupRef.current) {
      titleGroupRef.current.position.y = heroTextOffsets(progressRef.current, viewport.height).title;
    }
  });

  return (
    <group position={[0, 0, 0]} ref={titleGroupRef}>
      <Title
        startTrigger={startTrigger}
        viewportWidth={viewport.width}
        marginX={marginX}
        y={titleY}
        calculatedFontSize={titleFontSize}
        pixelFontSize={titlePixelFontSize}
        scrollProgressRef={progressRef}
        transitionStart={LABEL_EXIT_START}
        transitionEnd={LABEL_EXIT_END}
        stackedFontSize={ownLabels ? undefined : professionFontSize}
      >
        {heroContent.title}
      </Title>
    </group>
  );
}

export function DesktopHero() {
  const {
    viewport,
    pxTo3DWidth,
    pxTo3DHeight,
    marginX,
    marginY,
    leftX,
    rightX,
    row3TopY,
    row3BottomY,
  } = useHeroLayout();
  const { startTrigger } = useAnimationContext();
  const { progressRef } = useHeroTransition();
  const subtitleGroupRef = useRef<Group>(null);
  const heroGroupRef = useRef<Group>(null);

  useFrame(() => {
    const heroExit = progressRef.current;
    const offsets = heroTextOffsets(heroExit, viewport.height);

    // A case study reached through its own URL opens over an unscrolled hero,
    // which the flight would otherwise magnify into the frame around the
    // opening image. The title looks after itself; the rest of the hero has
    // nothing to say up there either.
    const present = caseStudyStage.dim < 1;

    if (subtitleGroupRef.current) {
      subtitleGroupRef.current.position.y = offsets.subtitle;
      subtitleGroupRef.current.visible = present;
    }
    if (heroGroupRef.current) {
      heroGroupRef.current.position.y = offsets.hero;
      heroGroupRef.current.visible = present;
    }
  });

  const subtitleY = viewport.height / 2 - marginY;
  const contentWidth = viewport.width - 2 * marginX;
  const subtitleFontSize = contentWidth * CONFIG.heroLayout.SUBTITLE_FONT_SIZE;
  const subtitlePixelFontSize = subtitleFontSize / pxTo3DWidth;
  const professionFontSize = contentWidth * CONFIG.heroLayout.PROFESSION_FONT_SIZE;
  const professionPixelFontSize = professionFontSize / pxTo3DWidth;
  const professionPaddingY = CONFIG.heroLayout.PROFESSION_PADDING_Y * pxTo3DHeight;
  const professionLineThickness = CONFIG.heroLayout.PROFESSION_LINE_THICKNESS * pxTo3DHeight;
  const professionLineWidth = viewport.width * CONFIG.heroLayout.PROFESSION_LINE_WIDTH;
  const professionExitDistance = viewport.width * CONFIG.heroLayout.PROFESSION_EXIT_DISTANCE;
  return (
    <>
      <DesktopTitle />
      <group position={[0, 0, 0]} ref={subtitleGroupRef}>
        <Subtitle
          startTrigger={startTrigger}
          y={subtitleY}
          calculatedFontSize={subtitleFontSize}
          pixelFontSize={subtitlePixelFontSize}
        >
          {heroContent.subtitle}
        </Subtitle>
      </group>
      <group position={[0, 0, 0]} ref={heroGroupRef}>
        <ProfessionLabel
          position={[leftX, row3TopY, 0]}
          align="left"
          verticalPos="below"
          direction="leftToRight"
          startTrigger={startTrigger}
          viewportWidth={viewport.width}
          fontSize={professionFontSize}
          pixelFontSize={professionPixelFontSize}
          paddingY={professionPaddingY}
          lineThickness={professionLineThickness}
          lineWidth={professionLineWidth}
          scrollProgressRef={progressRef}
          exitStart={LABEL_EXIT_START}
          exitEnd={LABEL_EXIT_END}
          exitDistance={professionExitDistance}
        >
          {heroContent.professions[0]}
        </ProfessionLabel>

        <ProfessionLabel
          position={[rightX, row3BottomY, 0]}
          align="right"
          verticalPos="above"
          direction="rightToLeft"
          startTrigger={startTrigger}
          viewportWidth={viewport.width}
          fontSize={professionFontSize}
          pixelFontSize={professionPixelFontSize}
          paddingY={professionPaddingY}
          lineThickness={professionLineThickness}
          lineWidth={professionLineWidth}
          scrollProgressRef={progressRef}
          exitStart={LABEL_EXIT_START}
          exitEnd={LABEL_EXIT_END}
          exitDistance={professionExitDistance}
        >
          {heroContent.professions[1]}
        </ProfessionLabel>
      </group>
    </>
  );
}
