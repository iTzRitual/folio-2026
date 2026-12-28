"use client";

import { useMemo, useState } from "react";
import { DetailsText } from "@/components/DetailsScene/DetailsText";
import type { FeaturedProjectsProps } from "@/components/ProjectDirections/types";
import { CONFIG, FONTS } from "@/config/constants";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { useFontsReady } from "@/hooks/useFontsReady";
import { useProjectScroll } from "../../Projection/useProjectScroll";
import { Name } from "./Name";
import { createTurn } from "./turn";
import { Solid } from "./Solid";
import { cornerLayout } from "./layout";

export default function Corner(props: FeaturedProjectsProps) {
  const { layout, top, startTrigger, leftX } = props;
  const { pxTo3DWidth: unit } = useHeroLayout();
  const [turn] = useState(createTurn);
  const ready = useFontsReady();
  const width = -2 * leftX / unit;
  const plan = useMemo(() => cornerLayout(layout, width, ready), [layout, width, ready]);
  const { rows, heading, height, x, bottom } = plan;
  const { group, ...state } = useProjectScroll(props, bottom);

  return (
    <group ref={group} position={[leftX, top, 0]}>
      <DetailsText text={DETAILS_SECTION_HEADINGS.projects} position={[0, 0, 0]}
        anchorX="left" anchorY="top" calculatedFontSize={heading * unit} pixelFontSize={heading}
        font={FONTS.karlaLight} fontWeightClass="font-light" role="textPrimary" startTrigger={startTrigger}
        delay={CONFIG.detailsTimings.HEADING_DELAY} letterSpacing={CONFIG.detailsLayout.LETTER_SPACING} />
      {rows.map(row => <Name turn={turn} key={row.item.slug} {...state} plan={plan} row={row} startTrigger={startTrigger} />)}
      <group position={[x * unit, -bottom * unit / 2, 0]}>
        <Solid turn={turn} {...state} height={height * unit} />
      </group>
    </group>
  );
}
