"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { CONFIG } from "@/config/constants";
import { OFFSET } from "@/config/studyOffset";
import { useAnimationContext } from "@/context/AnimationContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { heroContent } from "@/data/content";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { IS_REPEAT_VISIT } from "@/lib/visitSession";
import { createReflection } from "./crystal";
import { Line } from "./Line";
import { Skull } from "./Skull";

const [first, last] = heroContent.title.split(" ");
const words = heroContent.subtitle.split(" ");
const caption = [words.slice(0, 5).join(" "), words.slice(5).join(" ")];
const duration = IS_REPEAT_VISIT ? OFFSET.intro.repeatDuration : OFFSET.intro.duration;

export default function Offset() {
  const { leftX, rightX, viewport, titleFontSize, titleSettledFontSize, titleSettledBottomY } = useHeroLayout();
  const { startTrigger } = useAnimationContext();
  const { progressRef, loopProgressRef } = useHeroTransition();
  const reduced = usePrefersReducedMotion();
  const reflection = useMemo(() => createReflection(), []);
  const intro = useRef(0);
  const publication = useFolioStudy()?.entryProgress;

  useFrame((_, delta) => {
    if (!startTrigger) intro.current = 0;
    else if (intro.current < 1) {
      const advance = Math.min(delta, .07) / duration;
      intro.current = reduced || loopProgressRef.current > 0
        ? 1 : Math.min(1, Math.max(progressRef.current * 4, intro.current + advance));
      publication?.publish(intro.current);
    }
  }, -3);

  const props = { reduced, intro };
  const width = rightX - leftX;
  const firstSize = width * OFFSET.firstSize;
  const lastSize = width * OFFSET.lastSize;
  const firstBase = viewport.height * (.5 - OFFSET.firstBaseline);
  const lastBase = firstBase - lastSize * OFFSET.linePitch;
  const roleSize = width * OFFSET.roleSize;
  const roleY = lastBase + lastSize * .31;
  const footer = viewport.height * (.5 - OFFSET.footer);
  const captionSize = width * OFFSET.captionSize;
  const hintSize = width * OFFSET.hintSize;
  const stickySize = width * CONFIG.heroLayout.PROFESSION_FONT_SIZE;
  const stickyX = leftX - titleFontSize * CONFIG.title.VISUAL_FONT_CORRECTION_X;
  const stickyY = titleSettledBottomY + titleSettledFontSize;
  const stickyMiddle = stickyY - titleSettledFontSize / 2;
  const firstAdvance = OFFSET.karlaFirstAdvance + OFFSET.karlaSpace + (first.length + 1) * OFFSET.tracking;

  return (
    <>
      <Skull {...props} reflection={reflection} surnameY={lastBase + lastSize * OFFSET.karlaBaseline} />
      <Line {...props} kind="first"
        from={[leftX - firstSize * OFFSET.karlaBearing, firstBase + firstSize * OFFSET.karlaBaseline, firstSize]}
        to={[stickyX, stickyY, titleSettledFontSize]}>
        {first}
      </Line>
      <Line {...props} kind="last" reflection={reflection.apply}
        from={[leftX + width * OFFSET.inset - lastSize * OFFSET.karlaBearing, lastBase + lastSize * OFFSET.karlaBaseline, lastSize]}
        to={[stickyX + titleSettledFontSize * firstAdvance, stickyY, titleSettledFontSize]}>
        {last}
      </Line>
      {heroContent.professions.map((role, i) => (
        <Line key={role} {...props} kind="role" from={[leftX, roleY + (1.1 - i * 1.2) * roleSize, roleSize]}>
          {role}
        </Line>
      ))}
      {heroContent.professions.map((role, i) => (
        <Line key={role} {...props} kind="sticky"
          from={[rightX, stickyMiddle + (1.1 - i * 1.2) * stickySize, stickySize]}>
          {role}
        </Line>
      ))}
      {caption.map((line, i) => (
        <Line key={line} {...props} kind="caption" from={[leftX, footer + (1.1 - i * 1.2) * captionSize, captionSize]}>
          {line}
        </Line>
      ))}
      <Line {...props} kind="hint" from={[rightX, footer + hintSize / 2, hintSize]}>
        {`( ${heroContent.scrollHint} )`}
      </Line>
    </>
  );
}
