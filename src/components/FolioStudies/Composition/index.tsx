import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import { COMPOSITION as C } from "@/config/studyComposition";
import { SPACE } from "@/config/studySpace";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { headerContent, heroContent } from "@/data/content";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { Line } from "../Space/Line";
import type { Frame } from "../Space/layout";
import { carried, lead, pause, sentence } from "./measure";
import { Interlude, Paragraph, Trace } from "./Preface";
import type { Composition, NotesProps } from "./types";

const { lerp, smoothstep } = MathUtils;
const { close } = SPACE;
const [first, second] = heroContent.professions;
const sticky = (f: Frame) => f.y - f.size / 2;
const align = (f: Frame) => smoothstep(f.progress, close.alignRole, close.fit);

function useMetrics() {
  const { leftX, rightX, viewport, pxTo3DWidth: unit } = useHeroLayout();
  const width = rightX - leftX;
  const em = Math.max(C.roleMin * unit, width * SPACE.roles);
  const target = width * CONFIG.heroLayout.PROFESSION_FONT_SIZE;
  const small = Math.max(C.metadataMin * unit, width * CONFIG.header.FONT_SIZE);
  const lift = usePrefersReducedMotion() ? 0 : viewport.height * SPACE.captionTravel;
  return { leftX, rightX, width, viewport, em, target, small, lift };
}

function Spread({ frame, diagonal }: NotesProps & { diagonal: boolean }) {
  const caption = useFolioStudy()?.caption ?? sentence;
  const { leftX, rightX, width, viewport, em, target, lift } = useMetrics();
  const left = diagonal ? C.diagonalTop : -SPACE.roleDrop;
  const right = diagonal ? C.diagonalBottom : SPACE.roleDrop;
  const body = width * C.bottomText;
  return (
    <>
      <Line frame={frame} size={em} color="textStacked" place={f => [
        leftX, f.glassY + f.size * left + em / 2, em, 1 - smoothstep(f.progress, 0, close.labels),
      ]}>{first}</Line>
      <Line frame={frame} size={target} right color="textStacked" place={f => [
        rightX, sticky(f) + 1.1 * target, target, smoothstep(f.progress, close.stack, 1),
      ]}>{first}</Line>
      <Line frame={frame} size={em} right color="textStacked" place={f => [
        rightX, lerp(f.glassY - f.size * right + em / 2, sticky(f) - .1 * target, align(f)),
        lerp(em, target, f.closing), 1,
      ]}>{second}</Line>
      {diagonal && caption.map((row, i) => (
        <Line key={row} frame={frame} size={body} color="textSecondary" place={f => [
          leftX, viewport.height * (.5 - C.spread) - i * body * C.stack + f.progress * lift,
          body, 1 - smoothstep(f.progress, 0, close.labels),
        ]}>{row}</Line>
      ))}
    </>
  );
}

function Pair(props: NotesProps) {
  return <Spread {...props} diagonal={false} />;
}

function Diagonal(props: NotesProps) {
  return <Spread {...props} diagonal />;
}

function Stack({ frame }: NotesProps) {
  const { rightX, em, target } = useMetrics();
  const base = (f: Frame) => f.glassY - f.size * SPACE.roleDrop + em / 2;

  return (
    <>
      <Line frame={frame} size={em} right color="textStacked" place={f => [
        rightX, lerp(base(f), sticky(f) + 1.1 * target, align(f)), lerp(em, target, f.closing), 1,
      ]}>{first}</Line>
      <Line frame={frame} size={em} right color="textStacked" place={f => [
        rightX, lerp(base(f) - C.stack * em, sticky(f) - .1 * target, align(f)), lerp(em, target, f.closing), 1,
      ]}>{second}</Line>
      <Foot frame={frame} />
    </>
  );
}

function Foot({ frame }: NotesProps) {
  const { leftX, rightX, viewport, small } = useMetrics();
  const foot = viewport.height * (.5 - C.footer) + small / 2;
  const visible = (f: Frame) => 1 - smoothstep(f.progress, 0, .185);

  return (
    <>
      <Line frame={frame} size={small} place={f => [leftX, foot, small, visible(f)]}>
        {headerContent.coordinates}
      </Line>
      <Line frame={frame} size={small} right place={f => [rightX, foot, small, visible(f)]}>
        {headerContent.availability}
      </Line>
    </>
  );
}

export const signature: Composition = {
  minSize: C.metadataMin, header: C.pair, Notes: Pair, preface: { measure: lead, View: Paragraph },
};

export const interval: Composition = {
  minSize: C.metadataMin, header: C.corners, footer: true, Notes: Stack, preface: { measure: pause, View: Interlude },
};

export const counterpoint: Composition = { minSize: C.metadataMin, header: C.pair, Notes: Diagonal };

function Corners(props: NotesProps) {
  return <><Pair {...props} /><Foot {...props} /></>;
}

export const corners: Composition = {
  minSize: C.metadataMin, header: C.corners, footer: true, Notes: Corners,
};

export const trace: Composition = {
  ...corners,
  preface: { measure: carried, View: Trace, align: "body" },
};
