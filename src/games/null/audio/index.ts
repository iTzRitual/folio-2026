import { cues, Samples, syncMs, type Cue } from "./samples";

export { cues, type Cue };

type PlayOptions = {
  delayMs?: number;
  rate?: number;
  gain?: number;
  sync?: boolean;
  pan?: number;
};

type Request = {
  id: Cue;
  atMs: number;
  offsetMs: number;
  rate: number;
  gain: number;
  pan: number;
};

type Interval = {
  id: Cue;
  pan: number;
  start: number;
  impact: number;
  end: number;
};

type Voice = Interval & {
  source: AudioBufferSourceNode;
  level: GainNode;
  panner?: StereoPannerNode;
};

const maxVoices = 8;
const maxScheduled = 64;
const maxLateMs = 100;
const fadeSeconds = 0.015;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const finite = (value: number | undefined, fallback: number) =>
  value !== undefined && Number.isFinite(value) ? value : fallback;

function createOutput(context: AudioContext, volume: number) {
  const master = context.createGain();
  master.gain.value = volume;
  if (!context.createWaveShaper) {
    master.connect(context.destination);
    return { context, master };
  }
  const headroom = context.createGain();
  headroom.gain.value = 1 / maxVoices;
  const limiter = context.createWaveShaper();
  const midpoint = 1024;
  const knee = 0.8;
  const margin = 0.98 - knee;
  limiter.curve = Float32Array.from({ length: 2 * midpoint + 1 }, (_, index) => {
    const level = (index / midpoint - 1) * maxVoices;
    const excess = Math.abs(level) - knee;
    return excess <= 0 ? level : Math.sign(level) * (knee + margin * Math.tanh(excess / margin));
  });
  master.connect(headroom);
  headroom.connect(limiter);
  limiter.connect(context.destination);
  return { context, master, headroom, limiter };
}

export class NullAudio {
  private output?: ReturnType<typeof createOutput>;
  private volume = 0.5;
  private destroyed = false;
  private pending: Request[] = [];
  private readonly voices = new Set<Voice>();
  private readonly samples = new Samples((id, ready) => {
    if (ready) this.flush();
    else this.pending = this.pending.filter(request => request.id !== id);
  });

  private readonly onStateChange = () => {
    if (this.output?.context.state === "running") this.flush();
    else this.cancel();
  };

  unlock(): void {
    if (this.destroyed || typeof AudioContext === "undefined") return;
    let context = this.output?.context;
    try {
      if (!context) {
        context = new AudioContext({ latencyHint: "interactive" });
        this.output = createOutput(context, this.volume);
        context.onstatechange = this.onStateChange;
        this.samples.attach(context);
      }
      if (context.state !== "running") {
        void context.resume().then(this.onStateChange, this.onStateChange);
      }
    } catch {
      if (!this.output) void context?.close().catch(() => undefined);
      this.cancel();
    }
  }

  setVolume(volume: number, muted: boolean): void {
    if (this.destroyed) return;
    const next = muted ? 0 : clamp(finite(volume, 0), 0, 1);
    if (next === this.volume) return;
    this.volume = next;
    if (!this.output) return;
    const { context, master } = this.output;
    master.gain.setTargetAtTime(next, context.currentTime, fadeSeconds / 3);
    if (!next) this.cancel();
  }

  preload(ids: readonly Cue[]): void {
    if (this.destroyed || typeof AudioContext === "undefined") return;
    for (const id of ids) this.samples.request(id);
  }

  play(id: Cue, options: PlayOptions = {}): void {
    if (!this.output || !this.volume || !cues.includes(id)) return;
    if (this.voices.size + this.pending.length >= maxScheduled) return;
    const now = performance.now();
    const gain = clamp(finite(options.gain, 1), 0, 2);
    if (!gain) return;
    const request = {
      id,
      atMs: now + Math.max(0, finite(options.delayMs, 0)),
      offsetMs: options.sync ? syncMs[id] : 0,
      rate: clamp(finite(options.rate, 1), 0.25, 4),
      pan: clamp(finite(options.pan, 0), -1, 1),
      gain,
    };
    const buffer = this.samples.get(id);
    if (buffer && this.output.context.state === "running") {
      this.schedule(request, buffer, now);
      return;
    }
    this.pending.push(request);
    if (!buffer) this.samples.request(id, true);
  }

  private flush() {
    if (this.output?.context.state !== "running" || !this.pending.length) return;
    const now = performance.now();
    this.pending = this.pending.filter(request => {
      if (request.atMs + maxLateMs < now) return false;
      const buffer = this.samples.get(request.id);
      if (!buffer) return true;
      this.schedule(request, buffer, now);
      return false;
    });
  }

  private canPlay({ id, start, impact, end, pan }: Interval) {
    const overlaps: Voice[] = [];
    for (const voice of this.voices) {
      if (voice.end <= start || voice.start >= end) continue;
      if (voice.id === id && voice.pan === pan && Math.abs(voice.impact - impact) < 0.02) return false;
      overlaps.push(voice);
    }
    if (overlaps.length < maxVoices) return true;
    for (const voice of overlaps) {
      const time = Math.max(start, voice.start);
      let count = 0;
      for (const other of overlaps) {
        if (other.start <= time && time < other.end && ++count >= maxVoices) return false;
      }
    }
    return true;
  }

  private schedule(request: Request, buffer: AudioBuffer, now: number) {
    const { context, master } = this.output!;
    const { id, rate, gain, pan, offsetMs, atMs } = request;
    const remaining = Math.max(0, atMs - now);
    const start = context.currentTime + Math.max(0, remaining - offsetMs / rate) / 1000;
    const offset = Math.max(0, offsetMs - remaining * rate) / 1000;
    const impact = start + (syncMs[id] / 1000 - offset) / rate;
    const end = start + (buffer.duration - offset) / rate;
    const interval = { id, pan, start, impact, end };
    if (offset >= buffer.duration || !this.canPlay(interval)) return;
    let voice: Voice | undefined;
    try {
      const source = context.createBufferSource();
      const level = context.createGain();
      const panner = pan && context.createStereoPanner ? context.createStereoPanner() : undefined;
      voice = { ...interval, source, level, panner };
      source.buffer = buffer;
      source.playbackRate.value = rate;
      level.gain.value = gain;
      if (offset > 0) {
        level.gain.setValueAtTime(0, start);
        level.gain.linearRampToValueAtTime(gain, start + 0.002);
      }
      source.connect(level);
      if (panner) {
        panner.pan.value = pan;
        level.connect(panner);
        panner.connect(master);
      } else {
        level.connect(master);
      }
      source.onended = () => this.release(voice!);
      source.start(start, offset);
      this.voices.add(voice);
    } catch {
      if (voice) this.release(voice);
    }
  }

  private release(voice: Voice) {
    this.voices.delete(voice);
    voice.source.onended = null;
    voice.source.disconnect();
    voice.level.disconnect();
    voice.panner?.disconnect();
  }

  cancel(): void {
    this.pending.length = 0;
    if (!this.output) return;
    const { context } = this.output;
    const now = context.currentTime;
    for (const voice of this.voices) {
      try {
        if (!this.destroyed && context.state === "running" && voice.start <= now && now < voice.end) {
          voice.level.gain.cancelScheduledValues(now);
          voice.level.gain.setTargetAtTime(0, now, fadeSeconds / 5);
          voice.end = Math.min(voice.end, now + fadeSeconds);
          voice.source.stop(voice.end);
        } else {
          voice.source.stop();
          this.release(voice);
        }
      } catch {
        this.release(voice);
      }
    }
  }

  get metrics() {
    return { ...this.samples.metrics, pending: this.pending.length, voices: this.voices.size };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cancel();
    this.samples.destroy();
    if (!this.output) return;
    const { context, master, headroom, limiter } = this.output;
    this.output = undefined;
    context.onstatechange = null;
    master.disconnect();
    headroom?.disconnect();
    limiter?.disconnect();
    void context.close().catch(() => undefined);
  }
}
