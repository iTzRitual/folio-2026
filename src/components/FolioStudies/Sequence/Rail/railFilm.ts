import { MathUtils, PlaneGeometry, SRGBColorSpace, TextureLoader, Vector2, Vector3, Vector4, type Texture } from "three";
import { RAIL, railModes, type RailMode } from "@/config/studyRail";
import { curlUniforms } from "@/lib/detailsCurl";
import { sweepUniforms } from "@/lib/themeSweep";
import { foldEdge } from "./fold";
import { reel, type Sample } from "./materials";
import { railOffset, type Transport } from "./transport";

function fit(sample: Sample, aspect: number) {
  const [left, top, w, h] = sample.box;
  const [x, y, zoom] = sample.focus;
  const width = w * aspect;
  const ratio = width / h / 1.6;
  const dx = Math.min(1, ratio) / zoom;
  const dy = Math.min(1, 1 / ratio) / zoom;
  return {
    uPlate: { value: new Vector4((left + .5 * w - .5) * aspect, .5 - top - .5 * h, width, h) },
    uCrop: { value: new Vector4(MathUtils.clamp(x, dx / 2, 1 - dx / 2), 1 - MathUtils.clamp(y, dy / 2, 1 - dy / 2), dx, dy) },
  };
}

export function railFilm(mode: RailMode) {
  const { aspect, gap, bend, depth } = railModes[mode];
  const defines = mode === "fold" ? { FOLDED: 1 } : undefined;
  const common = {
    ...sweepUniforms, ...curlUniforms,
    uAim: { value: new Vector2() },
    uLane: { value: new Vector3(aspect + gap, depth, bend) },
    uSpeed: { value: 0 },
  };
  const geometry = new PlaneGeometry(1, 1, ...RAIL.surface.segments);
  const items = reel.map(({ plates }, i) => plates.map(sample => ({
    sample,
    i,
    uniforms: {
      ...common, ...fit(sample, aspect),
      uPoster: { value: null as Texture | null },
      uOffset: { value: 0 },
      uFoldStart: { value: new Vector3() },
      uFoldEnd: { value: new Vector3() },
    },
  }))).flat();
  const sources = new Map<string, Texture>();

  function load() {
    const loader = new TextureLoader();
    let closed = false;
    const paths = new Set(items.map(item => item.sample.still));
    for (const path of paths) {
      loader.load(path, image => {
        if (closed) return image.dispose();
        image.colorSpace = SRGBColorSpace;
        sources.set(path, image);
      });
    }
    return () => {
      closed = true;
      for (const source of sources.values()) source.dispose();
      sources.clear();
      geometry.dispose();
    };
  }

  function render(motion: Transport) {
    common.uSpeed.value = motion.bend;
    common.uAim.value.set(motion.focusX, motion.focusY);
    for (const { i, uniforms, sample } of items) {
      uniforms.uPoster.value = sources.get(sample.still) ?? null;
      const offset = railOffset(i, motion.position, reel.length);
      uniforms.uOffset.value = offset;
      if (mode === "fold") {
        const a = foldEdge(offset - .5, motion.focusX, motion.bend);
        const b = foldEdge(offset + .5, motion.focusX, motion.bend);
        uniforms.uFoldStart.value.set(a.offset, a.scale, a.lift);
        uniforms.uFoldEnd.value.set(b.offset, b.scale, b.lift);
      }
    }
  }

  return { geometry, items, defines, render, load };
}
