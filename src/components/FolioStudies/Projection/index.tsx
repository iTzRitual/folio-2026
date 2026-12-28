"use client";

import { useFrame } from "@react-three/fiber";
import { type ComponentType, useMemo, useRef } from "react";
import { type Group } from "three";
import { DetailsText } from "@/components/DetailsScene/DetailsText";
import type { FeaturedProjectsProps } from "@/components/ProjectDirections/types";
import { CONFIG, FONTS } from "@/config/constants";
import { PROJECTION as P } from "@/config/studyProjection";
import type { IndexType } from "@/config/studyIndexType";
import type { ListStudy } from "@/config/studyLists";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { projectsData } from "@/data/content";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { advanceCvSelection, createCvSelection } from "@/lib/cvPreview";
import { curlUniforms } from "@/lib/detailsCurl";
import { projectScroll } from "@/lib/projectScroll";
import { Lens, type ProjectionView } from "./Lens";
import { Row } from "./Row";
import { projectSpacing, sectionColumn, type SectionRow } from "./spacing";
import type { ProjectionState } from "./types";

export interface PictureProps extends ProjectionState {
  height: number;
  width: number;
}

type Picture = ProjectionView | ComponentType<PictureProps>;

export interface ListProps extends ProjectionState {
  type?: IndexType;
  body?: SectionRow;
  width: number;
  first: number;
  pitch: number;
  startTrigger: boolean;
}

export function ProjectRows({ first, ...props }: ListProps) {
  const { pxTo3DWidth: unit } = useHeroLayout();
  return projectsData.map((item, index) => (
    <group key={item.slug} position={[0, -(first + index * props.pitch) * unit, 0]}>
      <Row index={index} {...props} />
    </group>
  ));
}

export function useProjectScroll({ layout, top, startTrigger }: FeaturedProjectsProps, bottom: number,
  drive?: (distance: number, dt: number, reduced: boolean) => number) {
  const { pxTo3DWidth: unit, viewport } = useHeroLayout();
  const { detailsScrollRef, progressRef, revealProgressRef } = useHeroTransition();
  const reduced = usePrefersReducedMotion();
  const group = useRef<Group>(null);
  const selection = useRef(createCvSelection());
  const { projectStage: stage, projectLineHeight: pitch } = layout;
  const gate = useRef({ visible: false, position: 0 });

  useFrame((_, dt) => {
    const node = group.current;
    if (!node) return;
    const distance = detailsScrollRef.current - layout.sections.projects.headingY;
    const state = selection.current;
    const count = projectsData.length;
    const scroll = projectScroll(distance, stage, pitch, count - 1, state.candidate);
    const origin = viewport.height / 2 - (stage.topInset - distance + scroll.offset) * unit;
    node.position.y = top - scroll.offset * unit;
    node.visible = startTrigger && progressRef.current >= .99 && revealProgressRef.current <= .001 &&
      origin > -viewport.height / 2 && origin - bottom * unit < curlUniforms.uCurlFoldY.value;
    gate.current.visible = node.visible;
    if (!node.visible) {
      if (state.active >= 0) selection.current = createCvSelection();
      return;
    }
    const position = stage.travel ? distance / stage.step : distance / pitch + (count - 1) / 2;
    gate.current.position = scroll.progress;
    if (drive) state.active = drive(distance, dt, reduced);
    else advanceCvSelection(state, position, count, dt);
  }, -2);

  return { group, gate, selection, reduced };
}

type Props = FeaturedProjectsProps & { view: Picture; listing?: ComponentType<ListProps>; type?: IndexType; section?: ListStudy };

export function Projection(props: Props) {
  const { layout, leftX, top, startTrigger, view: Preview, listing: Listing = ProjectRows, type, section } = props;
  const { pxTo3DWidth: unit, size } = useHeroLayout();
  const { projectStage: stage, projectLineHeight: pitch } = layout;
  const width = -2 * leftX / unit;
  const flow = useMemo(() => section ? sectionColumn(layout, width, section) : null, [layout, width, section]);
  const column = useMemo(() => flow ?? projectSpacing(stage.first, pitch, layout.headingFontSize, type),
    [stage.first, pitch, layout.headingFontSize, type, flow]);
  const height = Math.min(stage.block * P.head.fit, size.height * P.head.maxHeight, flow?.limit ?? width * P.head.maxWidth);
  const centerY = flow?.pictureY ?? stage.block * P.head.y;
  const { group, gate, selection, reduced } = useProjectScroll(props, centerY + height * .54);

  return (
    <group ref={group} position={[leftX, top, 0]}>
      <DetailsText text={DETAILS_SECTION_HEADINGS.projects} position={[0, -column.inset * unit, 0]}
        anchorX="left" anchorY="top" calculatedFontSize={column.heading * unit} pixelFontSize={column.heading}
        font={FONTS.karlaLight} fontWeightClass="font-light" role="textPrimary" startTrigger={startTrigger}
        delay={CONFIG.detailsTimings.HEADING_DELAY} letterSpacing={CONFIG.detailsLayout.LETTER_SPACING} />
      <group position={[(flow?.left ?? 0) * unit, 0, 0]}>
        <Listing width={width} first={column.first} pitch={column.pitch} selection={selection} gate={gate}
          type={column.type} body={flow?.body} reduced={reduced} startTrigger={startTrigger} />
      </group>
      <group position={[(flow?.pictureX ?? width * P.head.x) * unit, -centerY * unit, 0]}>
        {typeof Preview === "string" ? (
          <Lens view={Preview} height={height * unit} selection={selection} gate={gate} reduced={reduced} />
        ) : (
          <Preview width={width * unit} height={height * unit} selection={selection} gate={gate} reduced={reduced} />
        )}
      </group>
    </group>
  );
}

export default function Core(props: FeaturedProjectsProps) {
  return <Projection {...props} view="core" />;
}

export function Through(props: FeaturedProjectsProps) {
  return <Projection {...props} view="glass" />;
}

export function Focus(props: FeaturedProjectsProps) {
  return <Projection {...props} view="focus" />;
}

export function Spectrum(props: FeaturedProjectsProps) {
  return <Projection {...props} view="spectrum" />;
}
