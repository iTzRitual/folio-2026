"use client";

import { type ComponentType, useMemo } from "react";
import { DetailsText } from "@/components/DetailsScene/DetailsText";
import type { FeaturedProjectsProps } from "@/components/ProjectDirections/types";
import { CONFIG, FONTS } from "@/config/constants";
import { PROJECTION as P } from "@/config/studyProjection";
import type { IndexType } from "@/config/studyIndexType";
import type { ListStudy } from "@/config/studyLists";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { projectsData } from "@/data/content";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { Lens, type ProjectionView } from "./Lens";
import { Row } from "./Row";
import { projectSpacing, sectionColumn, type SectionRow } from "./spacing";
import type { ProjectionState } from "./types";
import { useProjectScroll } from "./useProjectScroll";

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
