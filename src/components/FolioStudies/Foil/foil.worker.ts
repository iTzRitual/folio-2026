import { reflection, type FoilSignal, type FoilStart, type FoilView } from "./reflection";

let paint: ReturnType<typeof reflection> = null;
let view: FoilView | undefined;
let progress = 0;
let presented = false;

function finish() {
  paint?.dispose();
  paint = null;
  self.postMessage("stop");
}

function tick(now: number) {
  if (!paint || !view) return;
  paint.draw(view, progress, now);
  if (!presented) {
    presented = true;
    self.postMessage("paint");
  }
  self.requestAnimationFrame(tick);
}

self.onmessage = ({ data }: MessageEvent<FoilStart | FoilSignal>) => {
  if ("canvas" in data) {
    const { canvas, image } = data;
    paint = reflection(canvas, image);
    image.close();
    if (!paint || !self.requestAnimationFrame) return finish();
    canvas.addEventListener("webglcontextlost", finish, { once: true });
    if (view) self.requestAnimationFrame(tick);
    return;
  }
  progress = data.progress;
  const firstView = !view && data.view;
  if (data.view) view = data.view;
  if (firstView && paint) self.requestAnimationFrame(tick);
};
