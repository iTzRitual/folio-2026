"use client";

import { useFrame } from "@react-three/fiber";
import { useRef, useState } from "react";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { CONFIG } from "@/config/constants";
import { OPTIC } from "@/config/studyOptic";
import { projectsData } from "@/data/content";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { detailsEntryOffset } from "@/lib/detailsLayout";
import { curlUniforms } from "@/lib/detailsCurl";
import {
  advanceCvSelection,
  createCvSelection,
  cvLead,
  pointAtProject,
  releaseProjectFocus,
} from "@/lib/cvPreview";
import type { FeaturedProjectsProps } from "./types";
import { DetailsSection } from "../DetailsScene/DetailsSection";
import { CvFilm } from "./CvFilm";

export default function CvProjects({ layout, leftX, top, startTrigger, headingGroupRef }: FeaturedProjectsProps) {
  const { size, viewport, pxTo3DWidth: unit } = useHeroLayout();
  const study = useFolioStudy();
  const Film = (layout.portrait && study?.portrait ? study.portrait.Film : study?.Film) ?? CvFilm;
  const { detailsScrollRef, progressRef, revealProgressRef } = useHeroTransition();
  const { projectStage: stage, projectLineHeight: pitch } = layout;
  const [active, setActive] = useState(-1);
  const selection = useRef(createCvSelection());
  const origin = useRef(0);
  const film = useRef<HTMLAnchorElement>(null);
  const from = useRef<HTMLAnchorElement>(null);
  const lead = cvLead(stage, size.height);

  useFrame((_, dt) => {
    const scroll = detailsScrollRef.current - detailsEntryOffset(size.height, progressRef.current);
    const distance = scroll - layout.sections.projects.headingY;
    const topY = viewport.height / 2 + (distance - stage.topInset) * unit;
    origin.current = topY;
    const bottomY = topY - stage.block * unit;
    const visible = startTrigger && revealProgressRef.current <= 0
      && topY > curlUniforms.uCurlBottomY.value
      && bottomY < curlUniforms.uCurlFoldY.value + curlUniforms.uCurlFadeEndRise.value;
    if (!visible) {
      if (selection.current.active !== -1) {
        selection.current = createCvSelection();
        setActive(-1);
      }
      return;
    }
    const previous = selection.current.active;
    const next = advanceCvSelection(selection.current, (distance + lead) / pitch, stage.rows, dt);
    if (previous !== next) setActive(next);
  }, -2);

  const items = projectsData.map((item, index) => ({
    text: layout.sectionLines.projects[index],
    href: item.link,
    preview: {
      slug: item.slug,
      active: active === index,
      inactiveOpacity: study?.Film ? OPTIC.INACTIVE_OPACITY : undefined,
      onPointerMove(event: PointerEvent) {
        if (event.eventPhase === 0 || event.pointerType !== "mouse" || event.buttons) return;
        const before = selection.current.active;
        pointAtProject(selection.current, index, false);
        if (before !== index) setActive(index);
      },
      focusFilm(anchor: HTMLAnchorElement) {
        from.current = anchor;
        film.current?.focus({ preventScroll: true });
      },
      onFocusChange(focused: boolean) {
        if (focused) setActive(pointAtProject(selection.current, index, true));
        else releaseProjectFocus(selection.current);
      },
    },
  }));

  return (
    <group position={[leftX, top, 0]}>
      <DetailsSection
        heading={DETAILS_SECTION_HEADINGS.projects}
        items={items}
        headingX={0}
        headingY={0}
        headingGroupRef={headingGroupRef}
        bodyX={layout.bodyColumnOffset * unit}
        bodyY={-layout.bodyTopOffset * unit}
        bodyAnchorX="left"
        direction="leftToRight"
        startTrigger={startTrigger}
        staggerStep={CONFIG.detailsTimings.BODY_STAGGER_STEP}
        headingFontSize={layout.headingFontSize * unit}
        bodyFontSize={layout.bodyFontSize * unit}
        bodyLineHeight={pitch * unit}
        pxTo3DWidth={unit}
      />
      <Film layout={layout} stage={stage} active={active} selection={selection} link={film} from={from} origin={origin} />
    </group>
  );
}
