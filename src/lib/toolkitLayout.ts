import { CONFIG } from "@/config/constants";
import { skillsData } from "@/data/content";
import { measureTextWidth, wrapText } from "./textMetrics";

const S = CONFIG.toolkit;
const { COLUMNS, GRID_WIDTH, RIM, TILT } = S;
const pitch = GRID_WIDTH / (COLUMNS + 2 * RIM);
const advance = pitch * Math.cos((TILT * Math.PI) / 180);
const boundary = RIM * pitch;
const rows = (skillsData.length - 1) / COLUMNS;

export const keyboard = {
  width: GRID_WIDTH + pitch,
  height: rows * advance + 2 * boundary,
  keys: skillsData.map((item, index) => {
    const enter = item.label === "AI";
    return {
      left: boundary + (enter ? COLUMNS : index % COLUMNS) * pitch,
      top: boundary + (enter ? 0 : Math.floor(index / COLUMNS)) * advance,
      width: pitch,
      height: (enter ? rows : 1) * advance,
    };
  }),
};

export const keyStrip = {
  width: skillsData.length * pitch + 2 * boundary,
  height: advance + 2 * boundary,
  keys: skillsData.map((_, i) => ({ left: boundary + i * pitch, top: boundary, width: pitch, height: advance })),
};

type Run = {
  text: string;
  x: number;
  y: number;
  size: number;
  role: "textPrimary" | "textBody";
};

function balancedLines(text: string, width: number, size: number, ready: boolean) {
  const lines = wrapText(text, width, size, S.TRACK, ready);
  if (lines.length < 2) return lines;
  const target = measureTextWidth(text, size, S.TRACK, ready) / lines.length;
  for (let limit = target; limit < width; limit += size * 0.35) {
    const test = wrapText(text, limit, size, S.TRACK, ready);
    if (test.length === lines.length) return test;
  }
  return lines;
}

export function measureTools(
  width: number, em: number, ready: boolean,
  { availableHeight = Infinity, allowLowRow = false } = {},
) {
  const lowRow = allowLowRow && availableHeight < S.LOW_ROW.HEIGHT && width >= em * S.LOW_ROW.MIN_WIDTH_EM;
  const side = lowRow || width > em * S.SPLIT;
  const normal = Math.min(S.MAX_WIDTH, Math.max(S.MIN_WIDTH, em * S.WIDTH));
  const grid = !side && availableHeight < S.SHORT_VIEW ? S.SHORT_WIDTH : normal;
  const padWidth = Math.min(lowRow ? width * S.LOW_ROW.PAD_SHARE : width, (grid * keyboard.width) / GRID_WIDTH);
  const pad = { width: padWidth, height: (padWidth * keyboard.height) / keyboard.width };
  const x = side ? Math.max(pad.width + em * S.GAP, width * CONFIG.qualifications.COLUMN) : 0;
  const top = side ? 0 : pad.height + em * S.MOBILE_GAP;
  const textWidth = Math.min(width - x, em * S.MAX_COPY);
  const size = em * S.TITLE;
  const body = Math.max(16, em * 1.04);
  let height = pad.height;
  const content = skillsData.map(({ focus, line }) => {
    const title = Math.min(
      size * 1.1,
      (textWidth * size) / measureTextWidth(focus, size, S.TRACK, ready),
    );
    const runs: Run[] = [{ text: focus, x, y: top, size: title, role: "textPrimary" }];
    let y = top + size * 1.64;
    for (const text of balancedLines(line, textWidth, body, ready)) {
      runs.push({ text, x, y, size: body, role: "textBody" });
      y += body * 1.35;
    }
    height = Math.max(height, y);
    return runs;
  });
  return { height, content, pad };
}
