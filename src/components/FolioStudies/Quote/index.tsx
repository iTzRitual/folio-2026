import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import { MathUtils, type Group, type MeshBasicMaterial } from "three";
import { useCurlFade } from "@/components/DetailsScene/useCurlFade";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { CONFIG, FONTS } from "@/config/constants";
import { QUOTE, type QuoteStudy } from "@/config/studyQuote";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useSweptColor } from "@/context/ThemeContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { corners } from "../Composition";
import type { Composition, PrefaceProps } from "../Composition/types";
import { createQuoteInk } from "./ink";
import { quoteDistance, quoteInk, quoteLift, quoteMeasure, strongLine } from "./motion";

interface RowProps {
  study: QuoteStudy;
  layout: PrefaceProps["layout"];
  row: number;
  offset: number;
  distance: RefObject<number>;
  ready: boolean;
}

function Row({ study, layout, row, offset, ready, distance }: RowProps) {
  const { pxTo3DWidth: unit } = useHeroLayout();
  const { em, line, spacing, lines } = layout;
  const text = lines[row];
  const strong = strongLine(study, row);
  const center = study === "axis";
  const material = useRef<MeshBasicMaterial>(null);
  const ink = useMemo(() => createQuoteInk(study), [study]);
  const { groupRef, twinRef } = useCurlFade(() => {
    ink.expose(quoteInk(study, row, distance.current));
  });
  const color = useSweptColor("textPrimary", groupRef, hex => material.current?.color.set(hex));

  return (
    <group ref={groupRef} position={[offset, -row * line * unit, 0]}>
      <Text
        font={strong ? FONTS.karlaExtraBold : FONTS.karlaLight}
        fontSize={em * unit}
        letterSpacing={spacing}
        lineHeight={1}
        anchorX={center ? "center" : "left"}
        anchorY="top"
        glyphGeometryDetail={CONFIG.detailsCurl.GLYPH_DETAIL}
        onSync={mesh => ink.measure(mesh, text)}
      >
        {text}
        <meshBasicMaterial
          ref={material}
          transparent
          opacity={ready ? 1 : 0}
          depthWrite={false}
          color={color}
          onBeforeCompile={ink.compile}
        />
      </Text>
      <PortfolioHtml className={center ? "-translate-x-1/2" : "left-0"}>
        <div
          data-quote-line={row}
          ref={twinRef}
          className={`whitespace-nowrap pointer-events-auto font-karla text-transparent leading-none ${strong ? "font-extrabold" : "font-light"}`}
          style={{ fontSize: em, letterSpacing: `${spacing}em` }}
        >
          {text}
        </div>
      </PortfolioHtml>
    </group>
  );
}

function Quote({ study, layout, left, top, ready }: PrefaceProps & { study: QuoteStudy }) {
  const { progressRef, detailsScrollRef } = useHeroTransition();
  const { viewport, size, leftX, rightX, pxTo3DHeight: unit } = useHeroLayout();
  const reduced = usePrefersReducedMotion();
  const group = useRef<Group>(null);
  const distance = useRef(0);
  const y = top - layout.top * unit;

  function offset(row: number) {
    if (study === "axis") return (leftX + rightX) / 2;
    if (study === "cascade") return MathUtils.lerp(leftX, left, row / (layout.lines.length - 1));
    return left;
  }

  useFrame(() => {
    if (!group.current) return;
    const p = progressRef.current;
    distance.current = reduced ? QUOTE[study].to : quoteDistance(p, detailsScrollRef.current / size.height);
    const lift = reduced ? -QUOTE[study].hold / 2 : quoteLift(study, p, distance.current);
    group.current.position.y = y + lift * viewport.height;
  }, -1);

  return (
    <group ref={group} position={[0, y, 0]}>
      {layout.lines.map((text, row) => (
        <Row
          key={text}
          study={study}
          layout={layout}
          row={row}
          ready={ready}
          distance={distance}
          offset={offset(row)}
        />
      ))}
    </group>
  );
}

export function quoteLayout(study: QuoteStudy): Composition {
  return {
    ...corners,
    preface: {
      measure: quoteMeasure(study),
      align: study === "column" || study === "cascade" ? "body" : undefined,
      View: props => <Quote {...props} study={study} />,
    },
  };
}
