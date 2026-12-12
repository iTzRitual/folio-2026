import { CONFIG } from "@/config/constants";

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
  const previewWidth = side
    ? Math.min(page.content * .43, height * .63)
    : Math.min(page.content * .85, height * .46);
  const previewHeight = previewWidth / CONFIG.projectPreview.ASPECT;
  const heading = Math.min(42, width * .086, height * .071);
  const lead = heading * 1.65;
  const step = Math.max(100, Math.round(height * M.PROJECT_SCROLL_STEP));
  const pitch = Math.max(54, Math.min(height * .078, 76));
  const first = side ? lead + 14 : lead + previewHeight + pitch * .66;
  const previewTop = lead + previewHeight * .5;
  const rows = side ? 3 : 4;
  const block = Math.max(lead + previewHeight, first + pitch * (rows - 1));
  return { ...page, previewWidth, previewHeight, lead, heading, step, pitch, first, previewTop, rows, block };
}
