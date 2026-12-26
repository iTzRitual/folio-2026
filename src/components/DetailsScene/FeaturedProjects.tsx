"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { Group } from "three";
import { FONTS } from "@/config/constants";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useProjectHoverActions } from "@/context/ProjectHoverContext";
import { projectsData } from "@/data/content";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { curlUniforms } from "@/lib/detailsCurl";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { projectScroll } from "@/lib/projectScroll";
import { DetailsText } from "./DetailsText";
import { ProjectRow } from "./ProjectRow";

interface FeaturedProjectsProps {
  layout: DetailsLayout;
  top: number;
  leftX: number;
  rightX: number;
  startTrigger: boolean;
}

export function FeaturedProjects({ layout, leftX, rightX, top, startTrigger }: FeaturedProjectsProps) {
  const { viewport, pxTo3DWidth: unit } = useHeroLayout();
  const { detailsScrollRef, progressRef, revealProgressRef } = useHeroTransition();
  const { reelRef, selectProject, resetHoveredPreview } = useProjectHoverActions();
  const group = useRef<Group>(null);
  const previous = useRef(-1);
  const stage = layout.projectStage;
  const pitch = layout.projectLineHeight;
  const height = projectsData.length * pitch;
  const heading = layout.headingFontSize;

  useEffect(() => resetHoveredPreview, [resetHoveredPreview]);

  useFrame(() => {
    if (!group.current || !stage) return;
    const distance = detailsScrollRef.current - layout.sections.projects.headingY;
    const { offset, index } = projectScroll(distance, stage, pitch, projectsData.length - 1, previous.current);
    const y = top - offset * unit;
    group.current.position.y = y;
    const cursor = reelRef.current;
    cursor.width = stage.previewWidth * unit;
    cursor.x = rightX - cursor.width / 2;
    cursor.y = viewport.height / 2 - (stage.topInset + height / 2 - distance + offset) * unit;
    const active = startTrigger && progressRef.current >= .99 && revealProgressRef.current <= .001 &&
      cursor.y + height * unit / 2 > -viewport.height / 2 &&
      cursor.y - height * unit / 2 < curlUniforms.uCurlFoldY.value;
    previous.current = active ? index : -1;
    selectProject("scroll", previous.current);
  }, -2);

  if (!stage) return null;
  return (
    <group ref={group} position={[0, top, 0]}>
      <DetailsText text={DETAILS_SECTION_HEADINGS.projects} position={[leftX, -pitch * unit / 2, 0]}
        anchorX="left" anchorY="middle" calculatedFontSize={heading * unit} pixelFontSize={heading}
        font={FONTS.karlaLight} fontWeightClass="font-light" role="textPrimary" startTrigger={startTrigger} />
      {projectsData.map((item, index) => (
        <group key={item.slug} position={[leftX + layout.bodyColumnOffset * unit, -(index + .5) * pitch * unit, 0]}>
          <ProjectRow index={index} width={stage.rowWidth} pitch={pitch} fontSize={stage.fontSize}
            startTrigger={startTrigger} />
        </group>
      ))}
    </group>
  );
}
