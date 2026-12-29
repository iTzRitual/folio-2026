import { CONFIG } from "@/config/constants";
import { projectsData } from "@/data/content";

const M = CONFIG.mobile;

export type StudioDevice = {
  variant: "a" | "b" | "pick";
  touch?: boolean;
  ribbon?: "soft" | "deep";
  safe: { top: number; side: number; bottom: number };
};

const S = M.STUDIO;

export function mobileComposition(width: number, height: number, device?: StudioDevice) {
  const compact = width <= M.MAX_WIDTH || (width <= 1200 && width / height < 1.15) ||
    (!!device && width <= S.LANDSCAPE_WIDTH && height <= S.LANDSCAPE_HEIGHT);
  const tablet = !compact && !!device?.touch && width <= S.VERTICAL_RAIL.TABLET_MAX_WIDTH && height >= S.VERTICAL_RAIL.TABLET_MIN_HEIGHT;
  const horizontal = width > height * 1.22;
  const studio: StudioDevice | undefined = !compact || !device ? undefined : device.variant !== "pick" ? device : {
    ...device, variant: width >= S.COLUMN_WIDTH && width < height ? "b" : "a",
  };
  const edge = Math.max(width * M.EDGE, studio ? studio.safe.side + S.SAFE_GAP : 0);
  const content = width - edge * 2;
  const top = Math.max(Math.min(M.TOP, height * .068), studio ? studio.safe.top + S.HEADER_TARGET / 2 + 2 : 0);
  const bottom = Math.max(Math.min(height * .068, 54), studio ? studio.safe.bottom + S.HEADER_TARGET / 2 : 0);
  const header = Math.max(S.HEADER_MIN, Math.min(S.HEADER_MAX, width * .039, height * .043));
  const body = Math.max(S.BODY_MIN, Math.min(S.BODY_MAX, content * .05, height * .043));
  const columns = studio?.variant === "b" && width >= S.COLUMN_WIDTH;
  const offset = studio?.variant === "b" ? content * (columns ? S.COLUMN : S.INDENT) : 0;
  const quote = Math.min(body, (content - offset) / 16.4);
  if (studio) {
    const masthead = top + Math.max(26, Math.min(50, height * .053));
    const signature = Math.min((content - 128) / 8.25, content * .07, height * .061, 48);
    const sheetTop = masthead + signature + Math.max(quote * 3.5, Math.min(height * S.QUOTE_ROOM, quote * 7));
    return { compact, tablet, horizontal, top, bottom, header, body, quote, columns, offset, edge, content, masthead, signature, sheetTop, studio };
  }
  const masthead = top + Math.max(26, Math.min(42, height * .044));
  const signature = Math.min(content * .079, height * .055);
  const sheetTop = masthead + signature + Math.min(height * .092, 86);
  return { compact, tablet, horizontal, top, bottom, header, body, quote, columns, offset, edge, content, masthead, signature, sheetTop, studio };
}

export function portraitDesk(width: number, height: number) {
  const phone = width > height && width <= S.LANDSCAPE_WIDTH && height <= S.LANDSCAPE_HEIGHT &&
    typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  return phone || (width < height && mobileComposition(width, height).compact);
}

export function projectReel(width: number, height: number, device?: StudioDevice) {
  const page = mobileComposition(width, height, device);
  const side = page.horizontal;
  const minPitch = CONFIG.detailsLayout.PROJECT_ROW_MIN_PX;
  const heading = Math.min(42, width * .086, height * .071);
  const lead = heading * 1.6;
  const available = height * .9 - page.sheetTop;
  const previewWidth = side
    ? Math.min(page.content * .46, available * 1.37)
    : Math.min(page.content * .94, height * .55);
  const previewHeight = previewWidth / CONFIG.projectPreview.ASPECT;
  const rowWidth = side ? page.content - previewWidth - width * .065 : page.content;
  const listTop = lead + (side ? 0 : previewHeight + heading * .52);
  const rows = Math.max(2, Math.min(projectsData.length, Math.floor((available - listTop) / minPitch)));
  const pitch = Math.max(minPitch, Math.min(76, height * .075, (available - listTop) / rows));
  const first = listTop + pitch / 2;
  const block = listTop + rows * pitch;
  const previewTop = side ? block / 2 : lead + previewHeight / 2;
  const previewX = side ? page.content - previewWidth / 2 : page.content / 2;
  const step = Math.max(100, Math.round(height * M.PROJECT_SCROLL_STEP));
  return { ...page, previewWidth, previewHeight, previewX, lead, heading, step, pitch, first, previewTop, rows, rowWidth, block };
}
