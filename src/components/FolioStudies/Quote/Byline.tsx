import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Group, MeshBasicMaterial } from "three";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { CONFIG, FONTS } from "@/config/constants";
import { BYLINE, type BylineStudy } from "@/config/studyQuote";
import { SPACE } from "@/config/studySpace";
import { MathUtils } from "three";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useSweptColor } from "@/context/ThemeContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { desktopSheetTop, desktopTypeSizes } from "@/lib/detailsLayout";
import { mobileComposition } from "@/lib/mobileComposition";
import { headerContent, heroContent } from "@/data/content";
import { Line } from "../Space/Line";
import { hasStudioTitle, studioTitle } from "../Space/layout";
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
  inset?: number;
  leave?: number;
}

function Row({ frame, row, em, gap, inset = 0, leave = 1 }: RowProps) {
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
    const alpha = f.alpha * bylineOpacity(f.progress, detailsScrollRef.current / size.height / leave);
    node.visible = alpha > 0;
    if (twin.current && twin.current.hidden === node.visible) twin.current.hidden = !node.visible;
    if (!node.visible) return;
    node.position.y = f.y - f.size * baseline - gap - row * em * BYLINE.leading;
    material.current.opacity = alpha;
    ink.expose(reduced ? 1 : bylineInk(row, f.progress));
  }, -2);

  return (
    <group ref={group} visible={false} position={[leftX + inset, 0, CONFIG.scene.DETAILS_GROUP_Z]}>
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

function PocketNotes({ frame, title, study }: NotesProps & { title: ReturnType<typeof studioTitle>; study: BylineStudy }) {
  const { page, left, right, roleY, role, axis } = title;
  const { viewport, size, leftX, rightX, pxTo3DWidth: unit } = useHeroLayout();
  const top = viewport.height / 2;
  const font = role * unit;
  const meta = page.header * unit;
  const footer = -top + page.bottom * unit + meta / 2;
  const sticky = page.tablet ? (rightX - leftX) * CONFIG.heroLayout.PROFESSION_FONT_SIZE
    : Math.max(13, Math.min(page.content * .038, size.height * .042, 20)) * unit;
  const [first, second] = heroContent.professions;
  const space = page.sheetTop - page.masthead - page.signature * baseline;
  const gap = bylineGap(study, space, page.quote);
  const leave = Math.min(1, gap / (size.height * BYLINE.leave[1]));
  const fade = (p: number) => 1 - MathUtils.smoothstep(p, 0, .18);
  return (
    <>
      <Line frame={frame} size={font} color="textStacked" place={f => [
        left * unit - viewport.width / 2, top - roleY * unit + font / 2, font, fade(f.progress),
      ]}>{first}</Line>
      <Line frame={frame} size={font} color="textStacked" right={axis} place={f => [
        (axis ? right : left) * unit - viewport.width / 2, top - roleY * unit + font * (axis ? .5 : -.68), font, fade(f.progress),
      ]}>{second}</Line>
      {heroContent.professions.map((label, index) => (
        <Line key={label} frame={frame} size={sticky} right color="textBody" place={f => [
          rightX, f.y - f.size / 2 + sticky * (index ? -.1 : 1.1), sticky, MathUtils.smoothstep(f.progress, SPACE.close.stack, 1),
        ]}>{label}</Line>
      ))}
      <Line frame={frame} size={meta} place={f => [leftX, footer, meta, fade(f.progress)]}>
        {headerContent.coordinates}
      </Line>
      <Line frame={frame} size={meta} right place={f => [rightX, footer, meta, fade(f.progress)]}>
        {headerContent.availability}
      </Line>
      {page.compact && bylineLines.map((text, row) => (
        <Row key={text} frame={frame} row={row} em={page.quote * unit} gap={gap * unit} inset={page.offset * unit} leave={leave} />
      ))}
    </>
  );
}

function Byline({ study, frame }: NotesProps & { study: BylineStudy }) {
  const { size, leftX, rightX, viewport, marginY, titleSettledBottomY, titleSettledFontSize, pxTo3DWidth: unit } = useHeroLayout();
  const device = useFolioStudy()?.device;
  const title = useMemo(() => device && hasStudioTitle(size.width, size.height, device)
    ? studioTitle(size.width, size.height, device) : null, [size, device]);
  const notes = title ? <PocketNotes frame={frame} title={title} study={study} /> : null;
  const { compact, tablet } = mobileComposition(size.width, size.height, device);
  if (compact) return notes;
  const { bodyFontSize } = desktopTypeSizes((rightX - leftX) / unit);
  const em = bodyFontSize * unit;
  const baselineY = titleSettledBottomY + titleSettledFontSize * (1 - baseline);
  const sheet = desktopSheetTop(viewport.height, marginY, tablet) + CONFIG.detailsLayout.TARGET_BASE_Y_MULT * viewport.height;
  const gap = bylineGap(study, baselineY - sheet, em);
  return <>{notes ?? <corners.Notes frame={frame} />}{bylineLines.map((text, row) => <Row key={text} frame={frame} row={row} em={em} gap={gap} />)}</>;
}

export function bylineLayout(study: BylineStudy): Composition {
  return {
    ...corners,
    Notes: props => <Byline {...props} study={study} />,
  };
}
