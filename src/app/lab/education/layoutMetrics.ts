import { CONFIG } from "@/config/constants";
import { COMPOSITION } from "@/config/studyComposition";
import { calculateDetailsLayout } from "@/lib/detailsLayout";
import { calculateHeroSafeZone } from "@/lib/heroSafeZone";
import { mobileComposition, type StudioDevice } from "@/lib/mobileComposition";

export function educationMetrics(surface: HTMLElement) {
  const width = document.documentElement.clientWidth;
  const height = window.innerHeight;
  const css = getComputedStyle(surface);
  const device: StudioDevice = {
    variant: "pick",
    touch: matchMedia("(any-pointer: coarse)").matches,
    safe: {
      top: parseFloat(css.getPropertyValue("--safe-top")),
      side: Math.max(parseFloat(css.getPropertyValue("--safe-left")), parseFloat(css.getPropertyValue("--safe-right"))),
      bottom: parseFloat(css.paddingBottom),
    },
  };
  const viewport = { viewportWidth: width, viewportHeight: height };
  const { marginX, marginY } = calculateHeroSafeZone(viewport);
  const mobile = mobileComposition(width, height, device);
  const layout = calculateDetailsLayout({ ...viewport, fontsReady: true, device, projectStops: "all" });
  const { compact, tablet } = mobile;
  const { heroLayout, header, title, qualifications, detailsCurl } = CONFIG;
  const edge = compact ? mobile.edge : marginX;
  const span = width - 2 * edge;
  const size = span * heroLayout.TITLE_FONT_SIZE;
  const scale = tablet ? CONFIG.mobile.STUDIO.VERTICAL_RAIL.TABLET_SIGNATURE : 1;
  const signature = compact ? mobile.signature : size * title.TARGET_SCALE * scale;
  const masthead = compact ? mobile.masthead : height * (1 - heroLayout.TITLE_Y_MULTIPLIER)
    - marginY - size * heroLayout.TITLE_FONT_VISUAL_OFFSET;
  const halfTarget = CONFIG.mobile.STUDIO.HEADER_TARGET / 2;
  const top = Math.max(compact ? mobile.top : header.MARGIN_Y_PX, device.safe.top + halfTarget);
  const nameTop = Math.max(top + halfTarget, masthead);
  const fold = nameTop + signature + height * detailsCurl.RADIUS_MULT * detailsCurl.FADE_ANGLE_END;
  const em = layout.bodyFontSize;
  const inline = layout.bodyMaxWidth >= em * qualifications.INLINE_WIDTH;
  const { education } = layout.qualifications;
  const rowGap = em * (inline ? qualifications : qualifications.COMPACT).ROW_GAP;
  const { headingY, bodyY } = layout.sections.education;

  return {
    compact, edge, top, nameTop, signature, em, inline, rowGap,
    header: compact ? mobile.header : Math.max(COMPOSITION.metadataMin, span * header.FONT_SIZE),
    role: compact ? Math.max(13, Math.min(mobile.content * .038, height * .042, 20))
      : span * heroLayout.PROFESSION_FONT_SIZE,
    start: Math.min(fold, layout.projectStage.topInset),
    column: layout.bodyColumnOffset,
    inset: bodyY - headingY - (layout.bodyColumnOffset ? 0 : layout.headingFontSize),
    heading: layout.headingFontSize,
    width: layout.bodyMaxWidth,
    education,
  };
}

export type Metrics = ReturnType<typeof educationMetrics>;
