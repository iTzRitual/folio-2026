import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { DetailsText } from "@/components/DetailsScene/DetailsText";
import { FONTS } from "@/config/constants";
import { COMPOSITION } from "@/config/studyComposition";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { detailsEntryOffset } from "@/lib/detailsLayout";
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

export function Trace(props: PrefaceProps) {
  const { progressRef } = useHeroTransition();
  const { viewport } = useHeroLayout();
  const reduced = usePrefersReducedMotion();
  const group = useRef<Group>(null);

  useFrame(() => {
    const node = group.current;
    if (!node) return;
    const p = progressRef.current;
    const travel = detailsEntryOffset(viewport.height, p);
    node.position.y = reduced ? 0 : travel * (1 - (1 - p) ** COMPOSITION.trail.speed);
  }, -1);

  return <group ref={group}><Paragraph {...props} /></group>;
}
