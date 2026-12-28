import { useMemo } from "react";
import { DetailsText } from "@/components/DetailsScene/DetailsText";
import type { FeaturedProjectsProps } from "@/components/ProjectDirections/types";
import { CONFIG, FONTS } from "@/config/constants";
import type { IndexSequence } from "@/config/studySequence";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { useFontsReady } from "@/hooks/useFontsReady";
import { useProjectScroll } from "../Projection/useProjectScroll";
import { IndexWord } from "./IndexWord";
import { sequenceLayout } from "./layout";
import { Panorama } from "./Panorama";
import { Match } from "./Match";

export function SequenceStage(props: FeaturedProjectsProps & { mode: IndexSequence }) {
  const { layout, top, startTrigger, leftX, mode } = props;
  const { pxTo3DWidth: unit } = useHeroLayout();
  const width = -2 * leftX / unit;
  const ready = useFontsReady();
  const geometry = useMemo(() => sequenceLayout(layout, width, ready, mode), [layout, width, ready, mode]);
  const { group, ...state } = useProjectScroll(props, geometry.bottom);
  const { heading, rows, x, top: filmTop, filmHeight } = geometry;
  const View = mode === "match" ? Match : Panorama;
  return (
    <group ref={group} position={[leftX, top, 0]}>
      <DetailsText text={DETAILS_SECTION_HEADINGS.projects} position={[0, 0, 0]}
        anchorX="left" anchorY="top" calculatedFontSize={heading * unit} pixelFontSize={heading}
        font={FONTS.karlaLight} fontWeightClass="font-light" role="textPrimary" startTrigger={startTrigger}
        delay={CONFIG.detailsTimings.HEADING_DELAY} letterSpacing={CONFIG.detailsLayout.LETTER_SPACING} />
      {rows.map(row => (
        <IndexWord key={row.item.slug} {...state} layout={geometry} row={row} startTrigger={startTrigger} />
      ))}
      <group position={[x * unit, -(filmTop + filmHeight * .5) * unit, 0]}>
        <View {...state} height={filmHeight * unit} />
      </group>
    </group>
  );
}
