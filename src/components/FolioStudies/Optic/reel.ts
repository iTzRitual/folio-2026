import { SRGBColorSpace, Vector2, VideoTexture, type Texture } from "three";
import { OPTIC } from "@/config/studyOptic";
import { projectsData } from "@/data/content";

export function createPlayer(source: string) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.loop = true;
  video.src = source;
  return video;
}

export function releasePlayer(video: HTMLVideoElement) {
  video.pause();
  video.removeAttribute("src");
  video.load();
}

function startLoop(source: string, prepared?: HTMLVideoElement, cue = 0) {
  const video = prepared ?? createPlayer(source);
  if (cue) video.currentTime = cue;
  const texture = new VideoTexture(video);
  texture.colorSpace = SRGBColorSpace;

  let held = false;
  function playback() {
    if (held || document.hidden) video.pause();
    else void video.play().catch(() => {});
  }

  playback();
  document.addEventListener("visibilitychange", playback);
  return {
    texture,
    hold(pause: boolean) {
      if (pause === held) return;
      held = pause;
      playback();
    },
    dispose() {
      document.removeEventListener("visibilitychange", playback);
      texture.dispose();
      if (prepared) video.pause();
      else releasePlayer(video);
    },
  };
}

type PreparedPlayer = { index: number; video: HTMLVideoElement };

export function clip(index: number, poster: Texture, elapsed = 0, cue = 0, source: string = projectsData[index].loop) {
  let loop: ReturnType<typeof startLoop> | undefined;
  return {
    index,
    poster,
    live: 0,
    get time() { return loop?.texture.image.currentTime ?? 0; },
    hold(pause: boolean) {
      loop?.hold(pause);
    },
    sample(dt: number, prepared?: PreparedPlayer) {
      elapsed += dt;
      if (!loop && elapsed >= OPTIC.PLAY_AFTER) {
        loop = startLoop(source, prepared?.index === index ? prepared.video : undefined, cue);
      }
      if (loop?.texture.image.error) this.live = 0;
      else if (loop && this.live < 1 && loop.texture.image.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        if (this.live === 0) loop.texture.needsUpdate = true;
        this.live = Math.min(1, this.live + dt / OPTIC.DEVELOP_SECONDS);
      }
      return this.live && loop ? loop.texture : poster;
    },
    dispose() {
      loop?.dispose();
    },
  };
}

export function createReel() {
  const uniforms = {
    uFrom: { value: null as Texture | null },
    uTo: { value: null as Texture | null },
    uPrintA: { value: null as Texture | null },
    uPrintB: { value: null as Texture | null },
    uVideos: { value: new Vector2() },
    uChange: { value: 0 },
    uDirection: { value: 1 },
  };
  let current: ReturnType<typeof clip> | undefined;
  let next: ReturnType<typeof clip> | undefined;
  let change = 0;
  let requested = -1;
  let held = 0;
  let prepared: PreparedPlayer | undefined;

  function preload(index: number) {
    const video = createPlayer(projectsData[index].loop);
    video.preload = "auto";
    prepared = { index, video };
    return () => {
      if (prepared?.video === video) prepared = undefined;
      releasePlayer(video);
    };
  }

  function hold(pause: boolean) {
    current?.hold(pause);
    next?.hold(pause);
  }

  function clear() {
    current?.dispose();
    next?.dispose();
    current = next = undefined;
    requested = -1;
    held = 0;
    uniforms.uFrom.value = uniforms.uTo.value = null;
    uniforms.uPrintA.value = uniforms.uPrintB.value = null;
    uniforms.uChange.value = change = 0;
    uniforms.uVideos.value.set(0, 0);
  }

  function dominant() {
    return next && change >= .5 ? next : current;
  }

  function advance(
    active: number, poster: Texture | undefined, dt: number, reduced: boolean, pressed: boolean, scrollAdvance = 0,
  ) {
    if (pressed && current) return dominant()?.index ?? null;

    if (reduced) {
      const shown = dominant();
      if (requested !== -1) clear();
      if (poster && current?.index !== active) current = clip(active, poster);
      if (!current && shown) current = clip(shown.index, shown.poster);
      uniforms.uFrom.value = uniforms.uTo.value = current?.poster ?? null;
      return current?.index ?? null;
    }

    if (!current) {
      if (!poster) return null;
      current = clip(active, poster);
    }
    held = requested === active ? held + dt : 0;
    requested = active;
    if (!next && current.index !== active && poster && (scrollAdvance > 0 || held >= OPTIC.PLAY_AFTER)) {
      next = clip(active, poster, held);
      uniforms.uDirection.value = Math.sign(active - current.index);
    }
    if (next) {
      const retarget = current.index !== active && next.index !== active;
      const reverse = current.index === active || (retarget && change < .5);
      const duration = retarget ? OPTIC.RETARGET_SECONDS : OPTIC.CHANGE_SECONDS;
      change += (reverse ? -1 : 1) * Math.max(dt / duration, scrollAdvance);
      if (change >= 1 || change <= 0) {
        if (reverse) next.dispose();
        else {
          current.dispose();
          current = next;
        }
        next = undefined;
        change = 0;
      }
    }

    uniforms.uFrom.value = current.sample(dt, prepared);
    uniforms.uTo.value = next?.sample(dt, prepared) ?? null;
    uniforms.uPrintA.value = current.live > 0 && current.live < 1 ? current.poster : null;
    uniforms.uPrintB.value = next && next.live > 0 && next.live < 1 ? next.poster : null;
    uniforms.uVideos.value.set(current.live, next?.live ?? 0);
    uniforms.uChange.value = change;
    return dominant()?.index ?? null;
  }

  return { uniforms, advance, clear, hold, preload };
}
