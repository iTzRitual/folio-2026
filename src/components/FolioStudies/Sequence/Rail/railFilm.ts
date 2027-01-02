import { MathUtils, PlaneGeometry, SRGBColorSpace, TextureLoader, Vector2, Vector3, Vector4, type Texture, type WebGLRenderer } from "three";
import { CONFIG } from "@/config/constants";
import type { ProjectPost } from "@/context/WorkPreviewContext";
import { coastRail, curvedRail, RAIL, railModes, type RailMode } from "@/config/studyRail";
import { curlUniforms } from "@/lib/detailsCurl";
import { sweepUniforms } from "@/lib/themeSweep";
import { clip, createPlayer, releasePlayer } from "../../Optic/reel";
import { foldEdge } from "./fold";
import { createInversion } from "./inversion";
import { joinPlate, reel, type Sample } from "./materials";
import { coastOffset, createSpine } from "@/lib/rail/spine";
import { railOffset, type Transport } from "@/lib/rail/transport";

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

type VerticalPlayback = {
  path: Float32Array;
  visible: boolean[];
  keep: boolean[];
};

export function railFilm(vertical?: VerticalPlayback) {
  const inversion = createInversion();
  const spine = createSpine();
  const common = {
    ...sweepUniforms, ...curlUniforms,
    ...(vertical && { uVerticalPath: { value: vertical.path } }),
    uAim: { value: new Vector2() },
    uLane: { value: new Vector3() },
    uSpeed: { value: 0 },
    uMix: { value: 0 },
    uSpine: { value: spine.values },
    uMirror: spine.mirror,
    uLevel: spine.level,
    uFinish: { value: 0 },
  };
  const segments = vertical ? CONFIG.mobile.STUDIO.VERTICAL_RAIL.SEGMENTS : RAIL.surface.segments;
  const geometry = new PlaneGeometry(1, 1, ...segments);
  const items = reel.map(({ project, plates }, i) => plates.map(sample => ({
    slug: project.slug,
    sample,
    i,
    base: new Vector4(),
    framing: sample.motion && {
      from: fit({ ...sample, focus: sample.motion.from }, railModes.finite.aspect).uCrop.value,
      to: fit({ ...sample, focus: sample.motion.to }, railModes.finite.aspect).uCrop.value,
    },
    uniforms: {
      ...common,
      uPlate: { value: new Vector4() },
      uCrop: { value: new Vector4() },
      uLoopCrop: { value: new Vector4() },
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
  const loops = new Map<number, ReturnType<typeof clip>>();
  const prepared = new Map<number, { index: number; video: HTMLVideoElement }>();
  let playing: ReturnType<typeof clip> | undefined;

  function stopVideo() {
    playing?.dispose();
    playing = undefined;
  }

  function stop() {
    for (const { uniforms } of items) {
      uniforms.uPlay.value = 0;
      uniforms.uLoop.value = uniforms.uPoster.value;
    }
    inversion.reset();
    for (const loop of loops.values()) loop.dispose();
    loops.clear();
    stopVideo();
  }

  function load(gl?: WebGLRenderer, complete?: () => void, prepareLoops = false) {
    const loader = new TextureLoader();
    let closed = false;
    const paths = new Set(items.map(item => item.sample.still));
    const posters = Array.from(paths, async path => {
      const image = await loader.loadAsync(path);
      if (closed) return image.dispose();
      image.colorSpace = SRGBColorSpace;
      gl?.initTexture(image);
      sources.set(path, image);
    });
    void Promise.allSettled(posters).then(() => {
      if (closed) return;
      if (prepareLoops) {
        for (const [index, { project, plates }] of reel.entries()) {
          const video = createPlayer(plates[0].motion?.src ?? project.loop);
          video.preload = "auto";
          prepared.set(index, { index, video });
        }
      }
      complete?.();
    });
    return () => {
      closed = true;
      stop();
      for (const { video } of prepared.values()) releasePlayer(video);
      prepared.clear();
      for (const source of sources.values()) source.dispose();
      sources.clear();
      geometry.dispose();
    };
  }

  let style: RailMode | undefined;

  function resize(mode: RailMode) {
    style = mode;
    stop();
    const { aspect, gap, depth, bend } = railModes[mode];
    common.uLane.value.set(aspect + gap, depth, bend);
    for (const { sample, slug, uniforms, base } of items) {
      const plate = mode === "tide" ? joinPlate(sample) : sample;
      const fitted = fit(plate, aspect, curvedRail(mode) ? RAIL.arc.insets.get(slug) : undefined);
      base.copy(fitted.uPlate.value);
      uniforms.uPlate.value.copy(base);
      uniforms.uCrop.value.copy(fitted.uCrop.value);
      uniforms.uLoopCrop.value.copy(fitted.uCrop.value);
    }
  }

  function render(mode: RailMode, motion: Pick<Transport, "speed" | "bend" | "focusX" | "focusY" | "position" | "active">, dt: number, reduced: boolean, finish: number, compact = false, post?: ProjectPost | null) {
    if (style !== mode) resize(mode);
    common.uFinish.value = finish;
    if (mode === "invert") common.uMix.value = inversion.update(motion.speed, dt, reduced);
    common.uSpeed.value = motion.bend;
    common.uAim.value.set(motion.focusX, motion.focusY);
    const coast = coastRail(mode);
    const reading = post?.active() ? post.reader.project : -1;
    const { edge: start, fade } = RAIL.arc;
    if (playing && (reduced || Math.abs(railOffset(playing.index, motion.position, reel.length)) >= fade)) stopVideo();
    for (const { i, uniforms, sample, base, framing } of items) {
      uniforms.uPoster.value = sources.get(sample.still) ?? null;
      const offset = mode === "finite" ? i - motion.position : (coast ? coastOffset : railOffset)(i, motion.position, reel.length);
      uniforms.uOffset.value = offset;
      if (curvedRail(mode)) {
        const poster = uniforms.uPoster.value;
        const project = reel[i];
        const still = project.project.slug === "magscan" || project.plates.length > 1;
        if (coast) {
          const settings = RAIL.coast;
          if (project.plates.length > 1) {
            const fit = settings.gutter * (1 - MathUtils.smoothstep(Math.abs(offset), .07, .83));
            const row = sample.box[3] < 1;
            const w = fit * railModes.coast.aspect;
            const h = row ? fit * 1.75 : 0;
            uniforms.uPlate.value.set(base.x + (row ? -.5 : .5) * w, base.y - .5 * Math.sign(base.y) * h,
              base.z + w, base.w + h);
          }
          if (sample !== project.plates[0]) {
            uniforms.uPlay.value = 0;
            uniforms.uLoop.value = poster;
            continue;
          }
          let player = loops.get(i);
          const keep = i === reading || (vertical ? vertical.keep[i] : spine.visible(offset) && (!compact || motion.active === i));
          if (reduced || !keep) {
            player?.dispose();
            loops.delete(i);
            uniforms.uPlay.value = 0;
            uniforms.uLoop.value = poster;
            continue;
          }
          const hot = i === reading || (vertical ? vertical.visible[i] : mode === "finite" ? spine.inView(i) : Math.abs(offset) < settings.endLoop);
          const start = mode === "finite" ? hot : !still && Math.abs(offset) < settings.startLoop;
          if (!player && poster && start) {
            player = clip(i, poster, 0, 0, sample.motion?.src);
            loops.set(i, player);
          }
          player?.hold(!hot || post?.play(i) === false);
          if (player && hot) {
            uniforms.uLoop.value = player.sample(Math.min(dt, RAIL.motion.maxDt), prepared.get(i));
            if (framing && sample.motion) {
              const time = player.time;
              const pan = MathUtils.smoothstep(time, ...sample.motion.forward) - MathUtils.smoothstep(time, ...sample.motion.reverse);
              uniforms.uLoopCrop.value.lerpVectors(framing.from, framing.to, pan);
            }
          }
          uniforms.uPlay.value = player?.live ?? 0;
          continue;
        }
        if (!reduced && !still && !playing && poster && Math.abs(offset) < start) playing = clip(i, poster);
        const current = playing?.index === i ? playing : undefined;
        uniforms.uLoop.value = current?.sample(Math.min(dt, RAIL.motion.maxDt)) ?? poster;
        uniforms.uPlay.value = current ? current.live * (1 - MathUtils.smoothstep(Math.abs(offset), start, fade)) : 0;
      }
      if (mode === "fold") {
        const a = foldEdge(offset - .5, motion.focusX, motion.bend);
        const b = foldEdge(offset + .5, motion.focusX, motion.bend);
        uniforms.uFoldStart.value.set(a.offset, a.scale, a.lift);
        uniforms.uFoldEnd.value.set(b.offset, b.scale, b.lift);
      }
    }
  }

  const plates = reel.map(({ plates }, i) => ({ start: items.findIndex(item => item.i === i), count: plates.length }));
  const offsets = plates.map(({ start }) => items[start].uniforms.uOffset);
  return { geometry, items, plates, render, load, stop, spine, offsets };
}

export type RailFilm = ReturnType<typeof railFilm>;
