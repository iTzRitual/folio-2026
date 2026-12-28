import { MathUtils, PlaneGeometry, SRGBColorSpace, TextureLoader, Vector3, Vector4, type Texture } from "three";
import { RAIL, railModes, type RailMode } from "@/config/studyRail";
import { curlUniforms } from "@/lib/detailsCurl";
import { sweepUniforms } from "@/lib/themeSweep";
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
  const common = {
    ...sweepUniforms, ...curlUniforms,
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
    for (const { i, uniforms, sample } of items) {
      uniforms.uPoster.value = sources.get(sample.still) ?? null;
      uniforms.uOffset.value = railOffset(i, motion.position, reel.length);
    }
  }

  return { geometry, items, render, load };
}
