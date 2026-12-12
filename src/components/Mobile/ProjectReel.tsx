import { Html, Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { MathUtils, type Group, type MeshBasicMaterial } from "three";
import { FONTS } from "@/config/constants";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useProjectHoverActions } from "@/context/ProjectHoverContext";
import { useCaseStudyActions } from "@/context/CaseStudyContext";
import { useTheme } from "@/context/ThemeContext";
import { projectsData } from "@/data/content";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { projectReel } from "@/lib/mobileComposition";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { DetailsLink } from "../DetailsScene/DetailsLink";
import { DetailsText } from "../DetailsScene/DetailsText";

export function ProjectReel({ top, offset, startTrigger }: { top: number; offset: number; startTrigger: boolean }) {
  const { size, leftX, rightX, pxTo3DWidth: unit } = useHeroLayout();
  const { palette } = useTheme();
  const { progressRef, detailsScrollRef } = useHeroTransition();
  const { setHoveredPreview, resetHoveredPreview, reelRef } = useProjectHoverActions();
  const { open } = useCaseStudyActions();
  const reduced = usePrefersReducedMotion();
  const group = useRef<Group>(null);
  const rows = useRef<(Group | null)[]>([]);
  const numberInk = useRef<(MeshBasicMaterial | null)[]>([]);
  const target = useRef<HTMLButtonElement>(null);
  const reel = projectReel(size.width, size.height);
  const { heading, step, pitch, first, horizontal, previewHeight, previewWidth, previewTop } = reel;
  const thumbX = horizontal ? leftX + unit * previewWidth / 2 : 0;
  const listX = horizontal ? unit * size.width * .018 : leftX;
  const listWidth = (rightX - listX) / unit;
  const body = Math.max(14, Math.min(22, pitch * .296, listWidth * .052));
  const last = projectsData.length - 1;

  useEffect(() => () => {
    reelRef.current.index = -1;
    resetHoveredPreview();
  }, [reelRef, resetHoveredPreview]);

  useFrame(() => {
    if (!group.current) return;
    const distance = detailsScrollRef.current - offset;
    const turn = MathUtils.clamp(distance / step, 0, last);
    const shift = distance - turn * step;
    const center = reel.sheetTop + previewTop - shift;
    const active = progressRef.current >= .99 && center > reel.masthead + reel.signature &&
      center < size.height * .91 && startTrigger;
    const index = active ? Math.round(turn) : -1;
    group.current.position.y = top - turn * step * unit;
    const cursor = reelRef.current;
    cursor.x = thumbX;
    cursor.y = (size.height / 2 - center) * unit;
    if (cursor.index !== index) {
      cursor.index = index;
      if (index < 0) resetHoveredPreview();
      else setHoveredPreview(projectsData[index].preview);
    }
    const button = target.current;
    if (button) {
      const hidden = index < 0 || caseStudyStage.progress > .001;
      if (button.hidden !== hidden) button.hidden = hidden;
      const title = projectsData[index]?.title;
      if (title && button.dataset.project !== title) {
        button.dataset.project = title;
        button.setAttribute("aria-label", `Open preview of ${title}`);
      }
    }
    rows.current.forEach((row, i) => {
      if (!row) return;
      const phase = turn % 1;
      const delta = i - (Math.floor(turn) + MathUtils.smootherstep(phase, .15, .85));
      const d = Math.max(0, -delta);
      const visibility = (1 - MathUtils.smoothstep(d, .08, .9)) *
        (1 - MathUtils.smoothstep(delta, reel.rows - 1, reel.rows));
      row.visible = visibility > .16;
      row.position.y = row.visible ? -(first + pitch * delta * (delta < 0 ? .7 : 1)) * unit : -1000;
      row.rotation.x = reduced ? 0 : d * -1.32;
      row.scale.setScalar(reduced ? 1 : .86 + .14 * (1 - MathUtils.smoothstep(Math.abs(delta), 0, 1)));
      row.scale.y *= visibility;
      const ink = numberInk.current[i];
      if (ink) {
        const y = reel.sheetTop + first + delta * pitch - shift;
        const fade = MathUtils.smoothstep(y, reel.masthead + reel.signature, reel.sheetTop) *
          (1 - MathUtils.smoothstep(y, size.height * .88, size.height));
        ink.opacity = visibility * fade * (1 - caseStudyStage.dim) * (index === i ? 1 : .56);
      }
    });
  }, -2);

  return (
    <group ref={group} position={[0, top, 0]}>
      <DetailsText text={DETAILS_SECTION_HEADINGS.projects} position={[leftX, 0, 0]} anchorX="left" anchorY="top"
        calculatedFontSize={heading * unit} pixelFontSize={heading} font={FONTS.karlaLight}
        fontWeightClass="font-light" role="textPrimary" startTrigger={startTrigger} />
      <Html position={[thumbX, -previewTop * unit, 0]} center className="pointer-events-none">
        <button ref={target} type="button" className="scene-focus pointer-events-auto cursor-pointer bg-transparent"
          style={{ width: previewWidth, height: previewHeight }}
          onClick={() => { if (reelRef.current.index >= 0) open(reelRef.current.index); }} />
      </Html>
      {projectsData.map((item, index) => (
        <group key={item.slug} ref={node => { rows.current[index] = node; }} position={[listX, -1000, 0]}>
          <Text anchorX="left" anchorY="top" font={FONTS.karlaLight} fontSize={body * unit * .82} lineHeight={1}>
            {String(index + 1).padStart(2, "0")}
            <meshBasicMaterial ref={node => { numberInk.current[index] = node; }} transparent color={palette.textSecondary} depthWrite={false} />
          </Text>
          <DetailsLink text={item.title} position={[body * unit * 2.15, 0, 0]} anchorX="left" anchorY="top"
            calculatedFontSize={body * unit} pixelFontSize={body} href={item.link} caseStudyIndex={index}
            startTrigger={startTrigger} delay={.16 + index * .06} role="bg" blockRole="textPrimary"
            fontWeightClass="font-light" font={FONTS.karlaLight} rowPitchEm={pitch / body} direct />
        </group>
      ))}
    </group>
  );
}
