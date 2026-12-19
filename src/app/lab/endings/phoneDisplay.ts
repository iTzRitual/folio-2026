import { CanvasTexture, SRGBColorSpace } from "three";

export function phoneDisplay() {
  const panel = document.createElement("canvas");
  panel.width = 552;
  panel.height = 1192;
  const ctx = panel.getContext("2d")!;
  ctx.fillStyle = "#ffc221";
  ctx.fillRect(0, 0, 552, 1192);
  ctx.strokeStyle = "#211d17";
  const size = 552 * .32;
  ctx.translate(276, 596);
  ctx.scale(size / 36, size / 36);
  ctx.translate(-18, -18);
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.stroke(new Path2D("M4 13v10M11 8v20M18 4v28M25 8v20M32 13v10"));
  const texture = new CanvasTexture(panel);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
