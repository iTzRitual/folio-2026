"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { MathUtils, type Group } from "three";
import { CONFIG, FONTS } from "@/config/constants";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useProjectHoverActions } from "@/context/ProjectHoverContext";
import { projectsData } from "@/data/content";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { curlUniforms } from "@/lib/detailsCurl";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { projectScroll } from "@/lib/projectScroll";
import { DetailsText } from "./DetailsText";
import { ProjectRow } from "./ProjectRow";

interface FeaturedProjectsProps {
  layout: DetailsLayout;
  top: number;
  leftX: number;
  startTrigger: boolean;
}

export function FeaturedProjects({ layout, leftX, top, startTrigger }: FeaturedProjectsProps) {
  const { viewport, pxTo3DWidth: unit } = useHeroLayout();
  const { detailsScrollRef, progressRef, revealProgressRef } = useHeroTransition();
  const { reelRef, selectProject, resetHoveredPreview } = useProjectHoverActions();
  const reduced = usePrefersReducedMotion();
  const group = useRef<Group>(null);
  const rows = useRef<(Group | null)[]>([]);
  const previous = useRef(-1);
  const { projectStage: stage, projectLineHeight: pitch, headingFontSize: heading } = layout;
  const last = projectsData.length - 1;

  useEffect(() => resetHoveredPreview, [resetHoveredPreview]);

  useEffect(() => {
    const clear = () => selectProject("pointer", -1);
    const move = (event: PointerEvent) => {
      const cursor = reelRef.current;
      if (!cursor.manual || event.pointerType !== "mouse") return;
      if (event.target instanceof Element && event.target.closest("[data-project-film]")) return;
      const margin = CONFIG.projectFlight.HOVER_MARGIN_PX;
      const y = (viewport.height / 2 - cursor.y) / unit - stage.previewTop;
      const x = (viewport.width / 2 + leftX) / unit;
      if (event.clientY < y - margin || event.clientY > y + stage.block + margin ||
        event.clientX < x - margin || event.clientX > viewport.width / unit - x + margin) clear();
    };
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", clear);
    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", clear);
    };
  }, [leftX, reelRef, selectProject, stage, unit, viewport]);

  useFrame(() => {
    if (!group.current) return;
    const distance = detailsScrollRef.current - layout.sections.projects.headingY;
    const { offset, index, progress } = projectScroll(distance, stage, pitch, last, previous.current);
    const origin = viewport.height / 2 - (stage.topInset - distance + offset) * unit;
    group.current.position.y = top - offset * unit;
    const cursor = reelRef.current;
    cursor.width = stage.previewWidth * unit;
    cursor.x = leftX + stage.previewX * unit;
    cursor.y = origin - stage.previewTop * unit;
    cursor.progress = progress;

    const active = startTrigger && progressRef.current >= .99 && revealProgressRef.current <= .001 &&
      origin > -viewport.height / 2 && origin - stage.block * unit < curlUniforms.uCurlFoldY.value;
    previous.current = active ? index : -1;
    selectProject("scroll", previous.current);

    const start = MathUtils.clamp((reduced ? index : progress) - Math.floor((stage.rows - 1) / 2),
      0, last + 1 - stage.rows);
    const shift = Math.floor(start) + MathUtils.smootherstep(start % 1, .16, .84);
    rows.current.forEach((row, i) => {
      if (!row) return;
      const slot = i - shift;
      const presence = MathUtils.smoothstep(Math.min(slot + 1, stage.rows - slot), .3, 1);
      row.visible = presence > .05;
      row.position.y = row.visible ? -(stage.first + pitch * slot) * unit : -1000;
      row.scale.y = presence;
    });
  }, -2);

  return (
    <group ref={group} position={[0, top, 0]}>
      <DetailsText text={DETAILS_SECTION_HEADINGS.projects} position={[leftX, 0, 0]}
        anchorX="left" anchorY="top" calculatedFontSize={heading * unit} pixelFontSize={heading}
        font={FONTS.karlaLight} fontWeightClass="font-light" role="textPrimary" startTrigger={startTrigger}
        delay={CONFIG.detailsTimings.HEADING_DELAY} letterSpacing={CONFIG.detailsLayout.LETTER_SPACING} />
      {projectsData.map((item, index) => (
        <group key={item.slug} ref={node => { rows.current[index] = node; }}
          position={[leftX, -(stage.first + index * pitch) * unit, 0]}>
          <ProjectRow index={index} stage={stage} pitch={pitch} startTrigger={startTrigger} />
        </group>
      ))}
    </group>
  );
}
