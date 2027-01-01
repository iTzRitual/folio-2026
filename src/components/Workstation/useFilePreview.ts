import { useEffect, useRef } from "react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import type { AppSession, CanvasApp } from "@/lib/crtApps/state";

export function useFilePreview(app: CanvasApp, session: AppSession) {
  const view = app === "finder" ? session.preview : null;
  const source = view?.file.kind === "PDF document" ? view.file.src : null;
  const current = useRef<Promise<PDFDocumentProxy | undefined> | null>(null);
  const number = view?.page;
  useEffect(() => {
    if (!source) return;
    let disposed = false;
    let task: PDFDocumentLoadingTask | undefined;
    current.current = import("pdfjs-dist/legacy/build/pdf.mjs").then(api => {
      if (disposed) return;
      api.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
      task = api.getDocument({ url: source, isEvalSupported: false, useWasm: false, disableAutoFetch: true, disableStream: true });
      return task.promise;
    });
    return () => {
      current.current = null;
      disposed = true;
      void task?.destroy();
    };
  }, [source]);

  useEffect(() => {
    if (!source || !number || !view || !current.current) return;
    let disposed = false;
    let rendering: RenderTask | undefined;
    current.current.then(async pdf => {
      if (!pdf || disposed) return;
      view.count = pdf.numPages;
      session.version++;
      const page = await pdf.getPage(number);
      if (disposed) return;
      const canvas = document.createElement("canvas");
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(1620 / size.width, 2400 / size.height) });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      rendering = page.render({ canvas, viewport });
      await rendering.promise;
      if (disposed) return;
      view.bitmap = canvas;
      view.failed = false;
      page.cleanup();
      session.version++;
    }).catch(() => {
      if (disposed) return;
      view.failed = true;
      session.version++;
    });
    return () => {
      disposed = true;
      rendering?.cancel();
      if (view.page === number) view.bitmap = null;
    };
  }, [number, source, view, session]);
}
