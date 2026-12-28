import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Group, MeshBasicMaterial } from "three";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { CONFIG, FONTS } from "@/config/constants";
import { BYLINE, type BylineStudy } from "@/config/studyQuote";
import { SPACE } from "@/config/studySpace";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useSweptColor } from "@/context/ThemeContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { desktopSheetTop, desktopTypeSizes } from "@/lib/detailsLayout";
import { mobileComposition } from "@/lib/mobileComposition";
import { corners } from "../Composition";
import type { Composition, NotesProps } from "../Composition/types";
import { createQuoteInk } from "./ink";
import { bylineGap, bylineInk, bylineLines, bylineOpacity } from "./motion";

const baseline = SPACE.karla.baseline;
const spacing = CONFIG.detailsLayout.LETTER_SPACING;
const htmlSpacing = spacing + CONFIG.detailsLayout.HTML_LETTER_SPACING_OFFSET;

interface RowProps extends NotesProps {
  row: number;
  em: number;
  gap: number;
}

function Row({ frame, row, em, gap }: RowProps) {
  const { leftX, size, pxTo3DWidth: unit } = useHeroLayout();
  const { detailsScrollRef } = useHeroTransition();
  const reduced = usePrefersReducedMotion();
  const group = useRef<Group>(null);
  const material = useRef<MeshBasicMaterial>(null);
  const twin = useRef<HTMLDivElement>(null);
  const ink = useMemo(() => createQuoteInk("byline"), []);
  const color = useSweptColor("textPrimary", group, hex => material.current?.color.set(hex));
  const text = bylineLines[row];

  useFrame(() => {
    const f = frame.current;
    const node = group.current;
    if (!node || !f || !material.current) return;
    const alpha = f.alpha * bylineOpacity(f.progress, detailsScrollRef.current / size.height);
    node.visible = alpha > 0;
    if (twin.current && twin.current.hidden === node.visible) twin.current.hidden = !node.visible;
    if (!node.visible) return;
    node.position.y = f.y - f.size * baseline - gap - row * em * BYLINE.leading;
    material.current.opacity = alpha;
    ink.expose(reduced ? 1 : bylineInk(row, f.progress));
  }, -2);

  return (
    <group ref={group} visible={false} position={[leftX, 0, CONFIG.scene.DETAILS_GROUP_Z]}>
      <Text
        font={FONTS.karlaLight}
        fontSize={em}
        letterSpacing={spacing}
        lineHeight={1}
        anchorX="left"
        anchorY="top"
        renderOrder={CONFIG.detailsCurl.ABOVE_EDGE_FADE_RENDER_ORDER}
        onSync={mesh => ink.measure(mesh, text)}
      >
        {text}
        <meshBasicMaterial
          ref={material}
          transparent
          depthTest={false}
          depthWrite={false}
          color={color}
          onBeforeCompile={ink.compile}
        />
      </Text>
      <PortfolioHtml className="left-0">
        <div
          ref={twin}
          hidden
          data-quote-line={row}
          className="whitespace-nowrap pointer-events-auto font-karla text-transparent leading-none font-light"
          style={{ fontSize: em / unit, letterSpacing: `${htmlSpacing}em` }}
        >
          {text}
        </div>
      </PortfolioHtml>
    </group>
  );
}

function Byline({ study, frame }: NotesProps & { study: BylineStudy }) {
  const { size, leftX, rightX, viewport, marginY, titleSettledBottomY, titleSettledFontSize, pxTo3DWidth: unit } = useHeroLayout();
  if (mobileComposition(size.width, size.height).compact) return null;
  const { bodyFontSize } = desktopTypeSizes((rightX - leftX) / unit);
  const em = bodyFontSize * unit;
  const title = titleSettledBottomY + titleSettledFontSize * (1 - baseline);
  const sheet = desktopSheetTop(viewport.height, marginY) + CONFIG.detailsLayout.TARGET_BASE_Y_MULT * viewport.height;
  const gap = bylineGap(study, title - sheet, em);
  return bylineLines.map((text, row) => <Row key={text} frame={frame} row={row} em={em} gap={gap} />);
}

export function bylineLayout(study: BylineStudy): Composition {
  return {
    ...corners,
    Notes: props => <><corners.Notes {...props} /><Byline {...props} study={study} /></>,
  };
}
