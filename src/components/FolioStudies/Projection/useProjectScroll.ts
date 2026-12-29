import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { type Group } from "three";
import type { FeaturedProjectsProps } from "@/components/ProjectDirections/types";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { projectsData } from "@/data/content";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { advanceCvSelection, createCvSelection } from "@/lib/cvPreview";
import { curlUniforms } from "@/lib/detailsCurl";
import { detailsEntryOffset } from "@/lib/detailsLayout";
import { projectScroll } from "@/lib/projectScroll";

export function useProjectScroll({ layout, top, startTrigger }: FeaturedProjectsProps, bottom: number,
  drive?: (distance: number, dt: number, reduced: boolean, origin: number) => number, visibleTop?: () => number) {
  const { pxTo3DWidth: unit, viewport } = useHeroLayout();
  const { detailsScrollRef, progressRef, revealProgressRef } = useHeroTransition();
  const reduced = usePrefersReducedMotion();
  const group = useRef<Group>(null);
  const selection = useRef(createCvSelection());
  const { projectStage: stage, projectLineHeight: pitch } = layout;
  const gate = useRef({ visible: false, position: 0, origin: 0 });

  useFrame((_, dt) => {
    const node = group.current;
    if (!node) return;
    const entry = detailsEntryOffset(viewport.height, progressRef.current);
    const distance = detailsScrollRef.current - layout.sections.projects.headingY - entry / unit;
    const state = selection.current;
    const count = projectsData.length;
    const scroll = projectScroll(distance, stage, pitch, count - 1, state.candidate);
    const origin = viewport.height / 2 - (stage.topInset - distance + scroll.offset) * unit;
    node.position.y = top - scroll.offset * unit;
    const edge = visibleTop?.() ?? curlUniforms.uCurlFoldY.value;
    node.visible = startTrigger && revealProgressRef.current <= .001 &&
      origin > -viewport.height / 2 && origin - bottom * unit < edge;
    gate.current.visible = node.visible;
    if (!node.visible) {
      if (state.active >= 0) selection.current = createCvSelection();
      return;
    }
    const position = stage.travel ? distance / stage.step : distance / pitch + (count - 1) / 2;
    gate.current.position = scroll.progress;
    gate.current.origin = origin;
    if (drive) state.active = drive(distance, dt, reduced, origin);
    else if (!stage.rail?.flow) advanceCvSelection(state, position, count, dt);
  }, -2);

  return { group, gate, selection, reduced };
}
