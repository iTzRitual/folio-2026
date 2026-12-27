import { CONFIG } from "@/config/constants";
import { projectsData } from "@/data/content";

const M = CONFIG.mobile;

export function mobileComposition(width: number, height: number) {
  const compact = width <= M.MAX_WIDTH || (width <= 1200 && width / height < 1.15);
  const horizontal = width > height * 1.22;
  const edge = width * M.EDGE;
  const content = width - edge * 2;
  const top = Math.min(M.TOP, height * .068);
  const masthead = top + Math.max(26, Math.min(42, height * .044));
  const signature = Math.min(content * .079, height * .055);
  const sheetTop = masthead + signature + Math.min(height * .092, 86);
  return { compact, horizontal, top, edge, content, masthead, signature, sheetTop };
}

export function portraitDesk(width: number, height: number) {
  return width < height && mobileComposition(width, height).compact;
}

export function projectReel(width: number, height: number) {
  const page = mobileComposition(width, height);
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
