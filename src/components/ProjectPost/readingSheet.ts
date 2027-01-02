import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, VideoTexture, type Camera, type Texture } from "three";
import { POST_MOTION } from "@/config/projectPost";
import { CONFIG } from "@/config/constants";
import type { SweepRun } from "@/context/ThemeContext";
import { applyCurlShader, curlUniforms } from "@/lib/detailsCurl";
import { mixHex } from "@/lib/oklab";
import { sweepCoord, sweepProgress, sweepUniforms } from "@/lib/themeSweep";
import { createQuoteInk } from "../FolioStudies/Quote/ink";
import { createLineWipe, type WipeProgress } from "./lineWipe";
import type { Flight } from "./flight";
import { printFilm, printImage, printText, type Print } from "./print";

export function readingMaterial(map: Texture, fold: { value: number }, quote: boolean) {
  const material = new MeshBasicMaterial({
    map, transparent: true, toneMapped: false, depthWrite: false, depthTest: false,
  });
  const ink = quote ? createQuoteInk("byline") : null;
  material.onBeforeCompile = shader => {
    applyCurlShader(shader);
    ink?.compile(shader);
    shader.uniforms.uCurlFoldY = fold;
    shader.uniforms.uCurlDim = { value: 0 };
  };
  material.customProgramCacheKey = () => ink ? "article-quote" : "article-fold";
  return { material, ink };
}

function sheetGeometry(print: Print, unit: number) {
  const { width, height, radius = 0 } = print;
  const rows = Math.max(4, Math.ceil(height / POST_MOTION.rowPixels));
  const edge = radius ? POST_MOTION.cornerSteps : 0;
  const sheet = new PlaneGeometry(width * unit, height * unit, 1, rows + edge * 2);
  if (!radius) return sheet;
  const { position, uv } = sheet.attributes;
  for (let i = 0; i <= rows + 2 * edge; i++) {
    const turn = Math.max(edge - i, i - rows - edge, 0) * Math.PI / (2 * edge);
    const dx = radius * (1 - Math.cos(turn));
    const dy = radius * (1 - Math.sin(turn));
    const y = i < edge ? dy : i > rows + edge ? height - dy : radius + (i - edge) * (height - radius * 2) / rows;
    for (let side = 0; side <= 1; side++) {
      const x = side === 0 ? dx : width - dx;
      position.setXY(i * 2 + side, (x - width / 2) * unit, (height / 2 - y) * unit);
      uv.setXY(i * 2 + side, x / width, 1 - y / height);
    }
  }
  return sheet;
}

function makeLine(print: Print, unit: number, fold: { value: number }, mode?: string, progress?: WipeProgress) {
  const geometry = sheetGeometry(print, unit);
  const { material, ink } = readingMaterial(print.map, fold, mode === "quote");
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = POST_MOTION.textOrder;
  mesh.frustumCulled = false;
  const half = (print.width / 2 - (print.padding ?? 0)) * unit;
  ink?.span(-half, half);
  return {
    mesh, ink, height: print.height, y: print.top,
    wipe: progress ? createLineWipe(mesh, print, unit, fold, progress) : null,
    dispose() {
      this.wipe?.dispose();
      material.dispose();
      geometry.dispose();
      print.map.dispose();
    },
  };
}

export function createReadingSheet(dialog: HTMLDialogElement, fold: { value: number }) {
  const group = new Group();
  const article = dialog.querySelector("article")!;
  const reveal = dialog.dataset.reveal;
  const posters = new WeakMap<HTMLVideoElement, HTMLImageElement>();
  const masks = new WeakMap<HTMLElement, { text: string; rows: WipeProgress[] }>();
  const blocks = new Map<HTMLElement, { lines: ReturnType<typeof makeLine>[]; start: number; end: number }>();
  let dirty = true;
  let previousWidth = 0;
  let previousHeight = 0;
  const invalidate = () => { dirty = true; };
  let articleHeight = 0;
  const observer = new ResizeObserver(() => {
    if (article.offsetHeight !== articleHeight) invalidate();
  });
  observer.observe(article);
  const changes = new MutationObserver(records => {
    if (records.some(({ target }) => !(target instanceof HTMLButtonElement || target.parentElement instanceof HTMLButtonElement))) invalidate();
  });
  changes.observe(article, { childList: true, characterData: true, subtree: true });
  document.fonts.addEventListener("loadingdone", invalidate);

  function rowProgress(node: HTMLElement, row: number) {
    const text = node.textContent;
    let mask = masks.get(node);
    if (!mask || mask.text !== text) {
      mask = { text, rows: [] };
      masks.set(node, mask);
    }
    const { HEADING_DELAY, BODY_DELAY, BODY_STAGGER_STEP } = CONFIG.detailsTimings;
    const delay = (node.tagName === "H2" ? HEADING_DELAY : BODY_DELAY) + row * BODY_STAGGER_STEP;
    return mask.rows[row] ??= { elapsed: 0, delay };
  }

  function clear() {
    for (const [node, { lines }] of blocks) {
      node.removeAttribute("data-printed");
      if (node instanceof HTMLVideoElement && node.nextElementSibling instanceof HTMLElement) {
        node.nextElementSibling.style.removeProperty("opacity");
        node.nextElementSibling.style.removeProperty("pointer-events");
      }
      lines.forEach(line => line.dispose());
    }
    group.clear();
    blocks.clear();
  }

  return {
    group,
    sync(camera: Camera, width: number, height: number, delta: number, sweep: SweepRun, flight: Flight) {
      const z = CONFIG.scene.DETAILS_GROUP_Z;
      const unit = 2 * (camera.position.z - z) / (camera.projectionMatrix.elements[5] * height);
      const scroll = dialog.scrollTop;
      const reading = dialog.dataset.state === "reading";
      const revealReady = reading && !dialog.hasAttribute("data-turning");
      const atEnd = scroll + height >= dialog.scrollHeight - 1;
      const rebuild = dirty || previousWidth !== width || previousHeight !== height;
      if (rebuild) {
        clear();
        articleHeight = article.offsetHeight;
        previousHeight = height;
        previousWidth = width;
        dirty = false;
        const nodes = article.querySelectorAll<HTMLElement>("[data-post-title], [data-post-credit], [data-preview] img, h2, p, figcaption, figure img, figure video");
        for (const node of nodes) {
          const box = node.getBoundingClientRect();
          blocks.set(node, { lines: [], start: box.top + scroll, end: box.bottom + scroll });
        }
      }
      for (const [node, { lines, start, end }] of blocks) {
        if (!lines.length && (start > scroll + height * (1 + POST_MOTION.preload) || end < scroll - height * POST_MOTION.preload)) continue;
        const video = node instanceof HTMLVideoElement;
        const image = node instanceof HTMLImageElement || video;
        const heading = node.tagName === "H2";
        const title = node.hasAttribute("data-post-title");
        const credit = node.hasAttribute("data-post-credit");
        if ((title || credit) && !reading) {
          node.removeAttribute("data-printed");
          for (const line of lines) line.mesh.visible = false;
          continue;
        }
        const role = heading || title ? "textPrimary" : credit || node.tagName === "FIGCAPTION" ? "textSecondary" : "textBody";
        const playing = video && node.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
        if (video) {
          const controls = node.nextElementSibling;
          if (controls instanceof HTMLElement) {
            const distance = (end - scroll - height / 2) * unit + fold.value;
            const opacity = Math.max(0, Math.min(1, 1 + distance / curlUniforms.uCurlFadeEndRise.value));
            const alpha = opacity < 1 ? String(opacity) : "";
            if (controls.style.opacity !== alpha) {
              controls.style.opacity = alpha;
              controls.style.pointerEvents = opacity === 0 ? "none" : "";
            }
          }
          if (playing && lines.length && !(lines[0].mesh.material.map instanceof VideoTexture)) {
            const poster = lines.pop()!;
            group.remove(poster.mesh);
            poster.dispose();
          }
        }
        if (!lines.length) {
          let items: Print[];
          if (!image) items = printText(node, Math.max(2, devicePixelRatio));
          else if (playing) items = printFilm(node);
          else {
            let source = video ? posters.get(node) : node;
            if (!source) {
              if (!video || !node.poster) continue;
              source = new Image();
              source.src = node.poster;
              posters.set(node, source);
            }
            if (!source.complete) continue;
            items = printImage(node, Math.min(2, devicePixelRatio), source);
          }
          if (items.length === 0) {
            blocks.delete(node);
            continue;
          }
          const mode = image || title || credit ? undefined : reveal;
          for (const item of items) {
            const progress = mode === "block" ? rowProgress(node, lines.length) : undefined;
            const line = makeLine(item, unit, fold, mode, progress);
            line.y += scroll - flight.slide;
            line.mesh.position.set((item.left + item.width / 2 - width / 2) * unit, 0, z);
            lines.push(line);
            group.add(line.mesh);
          }
          node.setAttribute("data-printed", "");
        }
        for (const line of lines) {
          const y = line.y - scroll + flight.slide;
          line.mesh.visible = y < height && y + line.height > 0;
          if (!line.mesh.visible) continue;
          line.mesh.material.opacity = flight.ink;
          line.mesh.position.y = (height / 2 - y - line.height / 2) * unit;
          if (!image) {
            const uv = sweep.active ? sweepCoord(.5 + line.mesh.position.x / (width * unit), .5 + line.mesh.position.y / (height * unit)) : 0;
            line.mesh.material.color.set(sweep.active
              ? mixHex(sweep.from[role], sweep.to[role], sweepProgress(sweepUniforms.uSweepFront.value, uv))
              : sweep.to[role]);
          }
          const position = (y + line.height / 2) / height;
          if (line.ink) {
            const [start, finish] = POST_MOTION.illuminate;
            line.ink.expose(Math.min(1, Math.max(0, (start - position) / (start - finish))));
          }
          if (line.wipe?.update(delta, revealReady && (atEnd || position <= POST_MOTION.wipeAt), sweep.to.textHint)) {
            line.wipe.dispose();
            line.wipe = null;
          }
        }
      }
      return sweep.to.bg;
    },
    dispose() {
      observer.disconnect();
      changes.disconnect();
      document.fonts.removeEventListener("loadingdone", invalidate);
      group.removeFromParent();
      clear();
    },
  };
}
