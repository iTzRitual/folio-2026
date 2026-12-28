import { DetailsText } from "@/components/DetailsScene/DetailsText";
import { FONTS } from "@/config/constants";
import { COMPOSITION } from "@/config/studyComposition";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import type { PrefaceProps } from "./types";

function Preface({ layout, left, top, ready, wide }: PrefaceProps & { wide: boolean }) {
  const { pxTo3DWidth: unit } = useHeroLayout();
  const timing = wide ? COMPOSITION.interlude : COMPOSITION.note;

  return (
    <group position={[left, top, 0]}>
      {layout.lines.map((line, i) => (
        <DetailsText key={line} text={line} position={[0, -(layout.top + layout.line * i) * unit, 0]}
          anchorX="left" anchorY="top" calculatedFontSize={layout.em * unit} pixelFontSize={layout.em}
          font={FONTS.karlaLight} fontWeightClass="font-light" role="textPrimary" startTrigger={ready}
          delay={i * timing.stagger} duration={timing.duration} letterSpacing={layout.spacing} />
      ))}
    </group>
  );
}

export function Paragraph(props: PrefaceProps) {
  return <Preface {...props} wide={false} />;
}

export function Interlude(props: PrefaceProps) {
  return <Preface {...props} wide />;
}
