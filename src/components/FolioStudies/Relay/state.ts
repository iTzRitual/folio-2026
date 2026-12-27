import { MathUtils, type Texture } from "three";
import { RELAY } from "@/config/studyRelay";

export function createRelay() {
  let intro = 0;
  let focus = 0;
  let reflection: Texture | null = null;
  return {
    get intro() { return intro; },
    get focus() { return focus; },
    get reflection() { return reflection; },
    enter(started: boolean, immediate: boolean, progress: number, dt: number, repeat: boolean) {
      const duration = repeat ? RELAY.intro.repeat : RELAY.intro.first;
      if (!started) intro = 0;
      else if (immediate) intro = 1;
      else intro = Math.min(1, Math.max(progress * 4, intro + Math.min(dt, .08) / duration));
    },
    illuminate(texture: Texture | null, hovered: boolean, follow: number) {
      focus = MathUtils.lerp(focus, Number(hovered), follow);
      reflection = texture;
    },
  };
}

export type RelayState = ReturnType<typeof createRelay>;
