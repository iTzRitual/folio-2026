import { CONFIG } from "@/config/constants";
import { skillsData } from "@/data/content";
import { keyIcons } from "./keyIcons";
import { keyboard } from "./toolkitLayout";
import { getFontFamily } from "./textMetrics";

type Context = CanvasRenderingContext2D;
const settings = CONFIG.toolkit;

function layers(base: string, selected: string) {
  return [base, selected, "tangerine"].flatMap((tone) =>
    [0, 1].map((row) => `/toolkit/lsa-${tone}-${row}.webp`),
  );
}

export const profileMaps = {
  dark: layers("basalt", "ash"),
  light: layers("salt", "oyster"),
};

function frame(c: Context, light: boolean, layout: typeof keyboard) {
  const { width: w, height: h } = layout;
  c.save();
  const edge = c.createLinearGradient(0, 0, w * 0.32, h);
  edge.addColorStop(0, light ? "#bbbcc1" : "#46464a");
  edge.addColorStop(0.19, light ? "#a5a6a8" : "#2d2d2e");
  edge.addColorStop(0.65, light ? "#868688" : "#19191a");
  edge.addColorStop(1, light ? "#949597" : "#101011");
  c.fillStyle = edge;
  c.beginPath();
  c.roundRect(0.017, 0.017, w - 0.034, h - 0.034, 0.315);
  c.fill();
  c.fillStyle = light ? "#929294" : "#121212";
  c.beginPath();
  c.roundRect(0.058, 0.055, w - 0.116, h - 0.124, 0.274);
  c.fill();
  c.restore();
}

const tallKeys = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
function enterCap(cap: HTMLImageElement) {
  const cached = tallKeys.get(cap);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  const w = cap.naturalWidth;
  const h = cap.naturalHeight;
  const edge = Math.round(w * settings.CAP_EDGE);
  canvas.width = w;
  canvas.height = h * 2;
  const c = canvas.getContext("2d")!;
  c.drawImage(cap, 0, 0, w, edge, 0, 0, w, edge);
  c.drawImage(cap, 0, edge, w, h - 2 * edge, 0, edge, w, canvas.height - 2 * edge);
  c.drawImage(cap, 0, h - edge, w, edge, 0, canvas.height - edge, w, edge);
  tallKeys.set(cap, canvas);
  return canvas;
}

function face(
  c: Context,
  cap: HTMLImageElement | HTMLCanvasElement,
  y: number,
  height: number,
  opacity: number,
) {
  if (opacity <= 0.001) return;
  c.globalAlpha = opacity;
  c.drawImage(cap, 0, y, 1, height);
}

export function paintProfile(
  c: Context,
  art: HTMLImageElement[],
  depth: readonly number[],
  active: number,
  phase: number,
  light: boolean,
  accent: number,
  layout = keyboard,
) {
  const { width, height, keys } = layout;
  const font = getFontFamily();
  c.clearRect(0, 0, c.canvas.width, c.canvas.height);
  c.save();
  c.scale(c.canvas.width / width, c.canvas.height / height);
  frame(c, light, layout);
  for (const [i, key] of keys.entries()) {
    const rows = key.height / keys[0].height;
    const row = key.top > keys[0].top || rows > 1 ? 1 : 0;
    const layer = (offset: number) => {
      const cap = art[offset + row];
      return rows > 1 ? enterCap(cap) : cap;
    };
    const t = depth[i];
    const y = settings.TRAVEL * t - 0.025;
    const h = rows - settings.SINK * t;
    const on = i === active;
    const glow = on ? t * accent : 0;
    c.save();
    c.translate(key.left, key.top);
    c.scale(keys[0].width, keys[0].width);
    c.save();
    face(c, layer(0), y, h, 1);
    face(c, layer(2), y, h, t);
    face(c, layer(4), y, h, glow);
    c.restore();
    c.translate(0.5, y + h / 2 - 0.057);
    c.scale(0.01, 0.01);
    c.strokeStyle = c.fillStyle = glow > 0.53 ? "#ffffff" : light ? "#29292b" : "#f5f5f6";
    c.lineCap = c.lineJoin = "round";
    c.lineWidth = 2.87;
    c.save();
    c.translate(0, -12);
    c.scale(0.59, 0.59);
    keyIcons[i](c, on ? phase : 1);
    c.restore();
    c.textAlign = "center";
    c.font = `300 18px ${font}`;
    c.letterSpacing = "-.6px";
    c.fillText(skillsData[i].label, 0, 20, 78);
    c.lineWidth = 0.44;
    c.strokeText(skillsData[i].label, 0, 20, 78);
    c.restore();
  }
  c.restore();
}
