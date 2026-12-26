import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { MathUtils, type Group } from "three";
import { FONTS } from "@/config/constants";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useProjectHoverActions } from "@/context/ProjectHoverContext";
import { projectsData } from "@/data/content";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { projectReel } from "@/lib/mobileComposition";
import { ProjectRow } from "../DetailsScene/ProjectRow";
import { DetailsText } from "../DetailsScene/DetailsText";

export function ProjectReel({ top, offset, startTrigger }: { top: number; offset: number; startTrigger: boolean }) {
  const { size, leftX, rightX, pxTo3DWidth: unit } = useHeroLayout();
  const { progressRef, detailsScrollRef } = useHeroTransition();
  const { selectProject, resetHoveredPreview, reelRef } = useProjectHoverActions();
  const reduced = usePrefersReducedMotion();
  const group = useRef<Group>(null);
  const rows = useRef<(Group | null)[]>([]);
  const reel = projectReel(size.width, size.height);
  const { heading, step, pitch, first, horizontal, previewWidth, previewTop } = reel;
  const thumbX = horizontal ? leftX + unit * previewWidth / 2 : 0;
  const listX = horizontal ? unit * size.width * .018 : leftX;
  const listWidth = (rightX - listX) / unit;
  const body = Math.max(14, Math.min(22, pitch * .296, listWidth * .052));
  const last = projectsData.length - 1;

  useEffect(() => resetHoveredPreview, [resetHoveredPreview]);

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
    cursor.width = previewWidth * unit;
    selectProject("scroll", index);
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
      row.scale.y = visibility;
    });
  }, -2);

  return (
    <group ref={group} position={[0, top, 0]}>
      <DetailsText text={DETAILS_SECTION_HEADINGS.projects} position={[leftX, 0, 0]} anchorX="left" anchorY="top"
        calculatedFontSize={heading * unit} pixelFontSize={heading} font={FONTS.karlaLight}
        fontWeightClass="font-light" role="textPrimary" startTrigger={startTrigger} />
      {projectsData.map((item, index) => (
        <group key={item.slug} ref={node => { rows.current[index] = node; }} position={[listX, -1000, 0]}>
          <ProjectRow index={index} width={listWidth} pitch={pitch} fontSize={body} startTrigger={startTrigger} compact />
        </group>
      ))}
    </group>
  );
}
