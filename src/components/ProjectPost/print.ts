import { CanvasTexture, LinearFilter, SRGBColorSpace, VideoTexture } from "three";

export type Print = {
  map: CanvasTexture | VideoTexture;
  radius?: number;
  padding?: number;
  left: number;
  top: number;
  width: number;
  height: number;
};

function paper(width: number, height: number, density: number) {
  const scale = Math.min(density, 2048 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const pen = canvas.getContext("2d")!;
  pen.scale(canvas.width / width, canvas.height / height);
  return pen;
}

function ink(canvas: HTMLCanvasElement) {
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = LinearFilter;
  return map;
}

export function printImage(node: HTMLImageElement | HTMLVideoElement, density: number, image: HTMLImageElement): Print[] {
  const { top, left, width, height } = node.getBoundingClientRect();
  if (!width || !height || !image.naturalWidth || !image.currentSrc.startsWith(location.origin + "/")) return [];
  const pen = paper(width, height, density);
  const style = getComputedStyle(node);
  const radius = parseFloat(style.borderTopLeftRadius);
  const film = node instanceof HTMLVideoElement;
  if (radius && !film) {
    pen.beginPath();
    pen.roundRect(0, 0, width, height, radius);
    pen.clip();
  }
  const cover = style.objectFit === "cover";
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const w = cover ? image.naturalWidth * scale : width;
  const h = cover ? image.naturalHeight * scale : height;
  pen.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
  return [{ map: ink(pen.canvas), top, left, width, height, radius: film ? radius : 0 }];
}

export function printFilm(node: HTMLVideoElement): Print[] {
  if (!node.currentSrc.startsWith(location.origin + "/") || !node.videoWidth) return [];
  const { top, left, width, height } = node.getBoundingClientRect();
  const map = new VideoTexture(node);
  map.colorSpace = SRGBColorSpace;
  map.needsUpdate = true;
  return [{ map, top, left, width, height, radius: parseFloat(getComputedStyle(node).borderTopLeftRadius) }];
}

function lineRanges(text: Text) {
  const range = document.createRange();
  const lines: Range[] = [];
  let previousTop = -Infinity;
  for (const match of text.data.matchAll(/\S+/gu)) {
    const end = match.index + match[0].length;
    range.setStart(text, match.index);
    range.setEnd(text, end);
    const top = range.getBoundingClientRect().top;
    if (Math.abs(top - previousTop) > 1) lines.push(range.cloneRange());
    else lines[lines.length - 1].setEnd(text, end);
    previousTop = top;
  }
  return lines;
}

export function printText(element: HTMLElement, density: number): Print[] {
  const text = element.firstChild;
  if (!(text instanceof Text) || element.childNodes.length !== 1) return [];
  const style = getComputedStyle(element);
  const pad = Math.ceil(parseFloat(style.fontSize) * .17);
  const font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(" ");
  const lines: Print[] = [];
  for (const line of lineRanges(text)) {
    const value = line.toString().replace(/\s+/g, " ");
    const rect = line.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    const width = rect.width + pad * 2;
    const height = rect.height + pad * 2;
    const pen = paper(width, height, density);
    pen.fillStyle = "white";
    pen.font = font;
    pen.letterSpacing = style.letterSpacing;
    const metrics = pen.measureText(value);
    const baseline = (height + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
    pen.translate(pad, baseline);
    pen.scale(rect.width / metrics.width, 1);
    pen.fillText(value, 0, 0);
    lines.push({ map: ink(pen.canvas), top: rect.top - pad, left: rect.left - pad, width, height, padding: pad });
  }
  return lines;
}
