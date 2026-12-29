import { CONFIG } from "@/config/constants";
import type { LocalTransport, RecordPlayer } from "./recordPlayer";

export function attachLocalPlayback(deck: RecordPlayer, audio: HTMLAudioElement, blocked: () => void) {
  let started = false;
  const play = () => {
    void audio.play().catch(() => {
      if (deck.audio === transport && audio.error === null && audio.paused) blocked();
    });
  };
  const transport: LocalTransport = {
    get started() { return started; },
    get paused() { return audio.paused; },
    get volume() { return audio.muted ? 0 : audio.volume; },
    set volume(value: number) {
      if (!Number.isFinite(value)) return;
      audio.volume = Math.max(0, Math.min(1, value));
      audio.muted = audio.volume === 0;
    },
    toggle() {
      if (audio.paused) play();
      else audio.pause();
    },
  };
  const playing = () => { started = true; deck.setPlaying(true); };
  const paused = () => deck.setPlaying(false);
  const inactive = () => { started = false; paused(); };
  deck.audio = transport;
  audio.volume = CONFIG.workstation.VINYL.INITIAL_VOLUME;
  audio.addEventListener("playing", playing);
  audio.addEventListener("pause", paused);
  audio.addEventListener("ended", inactive);
  audio.addEventListener("error", inactive);
  audio.addEventListener("emptied", inactive);
  return () => {
    audio.removeEventListener("playing", playing);
    audio.removeEventListener("pause", paused);
    audio.removeEventListener("ended", inactive);
    audio.removeEventListener("error", inactive);
    audio.removeEventListener("emptied", inactive);
    if (deck.audio === transport) {
      deck.audio = null;
      deck.setPlaying(false);
    }
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  };
}
