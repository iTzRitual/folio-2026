import { FOIL } from "@/config/studyFoil";
import type { SignatureLayout } from "../Entrance/signature";
import { reflection, type FoilSignal, type FoilStart, type FoilView } from "./reflection";

export function createReflection(host: HTMLElement, image: HTMLImageElement) {
  let canvas = document.createElement("canvas");
  let local: ReturnType<typeof reflection> = null;
  let worker: Worker | null = null;
  let previous: FoilView | undefined;
  let progress = -1;
  let closed = false;

  function dispose() {
    if (closed) return;
    closed = true;
    canvas.remove();
    worker?.terminate();
    worker = null;
    local?.dispose();
    local = null;
  }

  function show() {
    if (closed || canvas.isConnected) return;
    if (progress >= FOIL.startBefore) return dispose();
    canvas.dataset.reflection = worker ? "worker" : "local";
    host.appendChild(canvas);
  }

  function fallback() {
    if (closed || local) return;
    if (canvas.isConnected || progress >= FOIL.startBefore) return dispose();
    worker?.terminate();
    worker = null;
    canvas = document.createElement("canvas");
    local = reflection(canvas, image);
    if (!local) return dispose();
    canvas.addEventListener("webglcontextlost", dispose, { once: true });
  }

  async function start() {
    if (!canvas.transferControlToOffscreen || !window.Worker || !window.createImageBitmap) return fallback();
    try {
      worker = new Worker(new URL("./foil.worker.ts", import.meta.url), { name: "foil" });
      worker.onmessage = event => event.data === "paint" ? show() : fallback();
      worker.onerror = fallback;
      const imageData = await createImageBitmap(image, { colorSpaceConversion: "none" });
      if (!worker || closed) return imageData.close();
      const surface = canvas.transferControlToOffscreen();
      const start: FoilStart = { canvas: surface, image: imageData };
      worker.postMessage(start, [surface, imageData]);
    } catch {
      fallback();
    }
  }

  void start();
  return {
    draw(layout: SignatureLayout, value: number, elapsed: number) {
      if (closed) return;
      const light = document.documentElement.dataset.theme === "light";
      const changed = !previous || previous.layout !== layout || previous.light !== light || previous.density !== devicePixelRatio;
      if (!previous || changed) previous = { layout, density: devicePixelRatio, light };
      if (worker && (value !== progress || changed)) {
        const signal: FoilSignal = { progress: value, view: changed ? previous : undefined };
        worker.postMessage(signal);
      }
      progress = value;
      if (local) {
        local.draw(previous, value, elapsed);
        show();
      }
    },
    dispose,
  };
}
