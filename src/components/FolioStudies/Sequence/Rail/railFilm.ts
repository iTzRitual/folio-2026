import { MathUtils, PlaneGeometry, SRGBColorSpace, TextureLoader, Vector2, Vector3, Vector4, type Texture } from "three";
import { curvedRail, RAIL, railModes, type RailMode } from "@/config/studyRail";
import { curlUniforms } from "@/lib/detailsCurl";
import { sweepUniforms } from "@/lib/themeSweep";
import { clip } from "../../Optic/reel";
import { foldEdge } from "./fold";
import { createInversion } from "./inversion";
import { joinPlate, reel, type Sample } from "./materials";
import { railOffset, type Transport } from "./transport";

function fit(sample: Sample, aspect: number, inset?: readonly [number, number]) {
  const [left, top, w, h] = sample.box;
  const [x, y, zoom] = sample.focus;
  const width = w * aspect;
  const ratio = width / h / 1.6;
  const dx = inset ? 1 + inset[0] + inset[1] : Math.min(1, ratio) / zoom;
  const dy = Math.min(1, dx / ratio, 1 / zoom);
  const cx = inset ? .5 + (inset[1] - inset[0]) / 2 : MathUtils.clamp(x, dx / 2, 1 - dx / 2);
  return {
    uPlate: { value: new Vector4((left + .5 * w - .5) * aspect, .5 - top - .5 * h, width, h) },
    uCrop: { value: new Vector4(cx, 1 - MathUtils.clamp(y, dy / 2, 1 - dy / 2), dx, dy) },
  };
}

export const railDefines: Partial<Record<RailMode, Record<string, number>>> = {
  fold: { FOLDED: 1 }, tide: { TIDE: 1 }, invert: { INVERT: 1 },
};

export function railFilm() {
  const inversion = createInversion();
  const common = {
    ...sweepUniforms, ...curlUniforms,
    uAim: { value: new Vector2() },
    uLane: { value: new Vector3() },
    uSpeed: { value: 0 },
    uMix: { value: 0 },
  };
  const geometry = new PlaneGeometry(1, 1, ...RAIL.surface.segments);
  const items = reel.map(({ project, plates }, i) => plates.map(sample => ({
    slug: project.slug,
    sample,
    i,
    uniforms: {
      ...common,
      uPlate: { value: new Vector4() },
      uCrop: { value: new Vector4() },
      uPoster: { value: null as Texture | null },
      uLoop: { value: null as Texture | null },
      uPlay: { value: 0 },
      uOffset: { value: 0 },
      uJoined: { value: fit(joinPlate(sample), railModes.tide.aspect).uPlate.value },
      uFoldStart: { value: new Vector3() },
      uFoldEnd: { value: new Vector3() },
    },
  }))).flat();
  const sources = new Map<string, Texture>();
  let playing: ReturnType<typeof clip> | undefined;

  function stopVideo() {
    playing?.dispose();
    playing = undefined;
  }

  function stop() {
    inversion.reset();
    stopVideo();
  }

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
      stop();
      for (const source of sources.values()) source.dispose();
      sources.clear();
      geometry.dispose();
    };
  }

  let style: RailMode | undefined;

  function resize(mode: RailMode) {
    style = mode;
    inversion.reset();
    const { aspect, gap, depth, bend } = railModes[mode];
    common.uLane.value.set(aspect + gap, depth, bend);
    for (const { sample, slug, uniforms } of items) {
      const plate = mode === "tide" ? joinPlate(sample) : sample;
      const fitted = fit(plate, aspect, curvedRail(mode) ? RAIL.arc.insets.get(slug) : undefined);
      uniforms.uPlate.value.copy(fitted.uPlate.value);
      uniforms.uCrop.value.copy(fitted.uCrop.value);
    }
  }

  function render(mode: RailMode, motion: Transport, dt: number, reduced: boolean) {
    if (style !== mode) resize(mode);
    if (mode === "invert") common.uMix.value = inversion.update(motion.speed, dt, reduced);
    common.uSpeed.value = motion.bend;
    common.uAim.value.set(motion.focusX, motion.focusY);
    if (playing && (reduced || Math.abs(railOffset(playing.index, motion.position, reel.length)) >= RAIL.arc.fade)) stopVideo();
    for (const { i, uniforms, sample } of items) {
      uniforms.uPoster.value = sources.get(sample.still) ?? null;
      const offset = railOffset(i, motion.position, reel.length);
      uniforms.uOffset.value = offset;
      if (curvedRail(mode)) {
        const poster = uniforms.uPoster.value;
        const project = reel[i];
        const still = project.project.slug === "magscan" || project.plates.length > 1;
        if (!reduced && !still && !playing && poster && Math.abs(offset) < RAIL.arc.edge) playing = clip(i, poster);
        const current = playing?.index === i ? playing : undefined;
        uniforms.uLoop.value = current?.sample(Math.min(dt, RAIL.motion.maxDt)) ?? poster;
        uniforms.uPlay.value = current ? current.live * (1 - MathUtils.smoothstep(Math.abs(offset), RAIL.arc.edge, RAIL.arc.fade)) : 0;
      }
      if (mode === "fold") {
        const a = foldEdge(offset - .5, motion.focusX, motion.bend);
        const b = foldEdge(offset + .5, motion.focusX, motion.bend);
        uniforms.uFoldStart.value.set(a.offset, a.scale, a.lift);
        uniforms.uFoldEnd.value.set(b.offset, b.scale, b.lift);
      }
    }
  }

  return { geometry, items, render, load, stop };
}
