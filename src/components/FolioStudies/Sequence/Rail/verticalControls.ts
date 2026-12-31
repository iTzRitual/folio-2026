import { projectProjection } from "@/lib/projectGallery";
import { sampleVertical } from "./verticalPath";

const px = (value: number) => Math.round(value * projectProjection * 10) / 10 + "px";

function outline(path: Float32Array, top: number, bottom: number, width: number, fold: number, span: number) {
  const edge: string[] = [];
  const point = (y: number, x: number) => {
    const row = sampleVertical(path, (y - fold) / span, x);
    const at = Math.max(fold, Math.min(fold + span, y - row.lift * width));
    edge.push(px((row.x + .5) * width) + " " + px(at - top));
  };
  const upper = Math.max(fold, top);
  const lower = Math.min(fold + span, bottom);
  const step = (lower - upper) / 8;
  for (let k = 0; k < 4; k++) point(upper, -.5 + k / 4);
  for (let k = 0; k < 8; k++) point(upper + k * step, .5);
  for (let k = 0; k < 4; k++) point(lower, .5 - k / 4);
  for (let k = 0; k < 8; k++) point(lower - k * step, -.5);
  return "polygon(" + edge.join(",") + ")";
}

export function positionLink(link: HTMLAnchorElement, path: Float32Array, width: number, start: number, end: number,
  title: number, fold: number, floor: number, active: boolean, mirror?: HTMLElement, caption?: { offset: number; height: number }, inset = 0) {
  const span = floor - fold;
  const label = sampleVertical(path, (end - fold) / span, -.5);
  const x = width * label.x;
  const y = title - width * label.baseline;
  if (mirror && caption) {
    mirror.hidden = y + caption.height < fold || y + caption.offset > floor;
    if (!mirror.hidden) mirror.style.transform = "translate3d(" + px(x + inset) + "," + px(y + caption.offset) + ",0)";
  }
  const inView = y >= fold && y <= floor;
  const image = end > fold && start < floor;
  link.toggleAttribute("data-folded", !inView && !image);
  if (link.dataset.active !== String(active)) {
    link.dataset.active = String(active);
    link.setAttribute("aria-current", String(active));
  }
  if (!inView && !image) return;
  link.style.pointerEvents = inView ? "auto" : "none";
  link.style.transform = "translate3d(" + px(x) + "," + px(y) + ",0) translateY(-50%)";
  const strip = link.firstElementChild as HTMLSpanElement;
  strip.hidden = !image;
  if (image) {
    strip.style.transform = "translate3d(" + px(-width * .5 - x) + "," + px(start - y) + ",0)";
    strip.style.clipPath = outline(path, start, end, width, fold, span);
  }
}
