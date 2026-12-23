import { MathUtils } from "three";

export class RecordPlayer {
  button: HTMLButtonElement | null = null;
  attach = (node: HTMLButtonElement | null) => { this.button = node; };
  private context?: AudioContext;
  private buffer?: AudioBuffer;
  private source?: AudioBufferSourceNode;
  private volume?: GainNode;
  private loading?: Promise<AudioBuffer>;
  private playing = false;
  private readonly listeners = new Set<() => void>();
  isPlaying = () => this.playing;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private travel = 0;
  private spin = 0;
  private elapsed = 0;
  rotation = 0;
  pitch = 0;
  yaw = 0;

  private setPlaying(next: boolean) {
    this.playing = next;
    this.button?.setAttribute("aria-pressed", String(next));
    this.button?.setAttribute("aria-label", next ? "Stop Afterglow" : "Play Afterglow");
    for (const listener of this.listeners) listener();
  }

  toggle = async () => {
    if (this.playing) return this.stop();
    this.setPlaying(true);
    try {
      const ctx = this.context ??= new AudioContext();
      await ctx.resume();
      if (!this.playing || ctx !== this.context) return;
      this.loading ??= fetch("/media/workstation/afterglow.mp3")
        .then(response => {
          if (!response.ok) throw new Error("Track unavailable");
          return response.arrayBuffer();
        })
        .then(bytes => ctx.decodeAudioData(bytes));
      const buffer = await this.loading;
      if (ctx === this.context) this.buffer = buffer;
    } catch {
      this.loading = undefined;
      this.stop();
      this.button?.setAttribute("aria-label", "Try playing Afterglow again");
    }
  };

  stop = () => {
    if (!this.playing) return;
    this.setPlaying(false);
    const ctx = this.context;
    if (ctx && this.source && this.volume) {
      this.volume.gain.setTargetAtTime(0, ctx.currentTime, .036);
      this.source.stop(ctx.currentTime + .18);
    }
    this.source = undefined;
    this.volume = undefined;
    this.elapsed = 0;
  };

  dispose = () => {
    this.stop();
    void this.context?.close();
    this.context = undefined;
    this.loading = undefined;
    this.buffer = undefined;
  };

  advance(dt: number, reduced: boolean) {
    if (!this.playing && !this.travel && !this.spin) return;
    const target = this.playing ? this.buffer ? 1 : .68 : 0;
    this.travel = reduced ? target : this.travel + MathUtils.clamp(target-this.travel, -dt/1.26, dt/1.62);
    this.spin = MathUtils.damp(this.spin, this.playing ? 1 : 0, this.playing ? 5 : 2.8, dt);
    if (this.spin < .0001 && !this.playing) this.spin = 0;
    if (!reduced) this.rotation = (this.rotation - this.spin * dt * Math.PI * 10 / 9) % (2*Math.PI);
    const lift = MathUtils.smootherstep(this.travel, 0, .23);
    const swing = MathUtils.smootherstep(this.travel, .19, .72);
    const drop = MathUtils.smootherstep(this.travel, .70, 1);
    this.pitch = -.156 * lift + .097 * drop;
    this.yaw = -swing * (.158 + (reduced ? 0 : .235 * Math.min(this.elapsed / 110,1)));
    const ctx = this.context;
    if (this.travel === 1 && ctx && this.buffer && !this.source) {
      this.source = ctx.createBufferSource();
      this.source.buffer = this.buffer;
      this.source.loop = true;
      this.volume = ctx.createGain();
      this.volume.gain.setValueAtTime(0,ctx.currentTime);
      this.volume.gain.linearRampToValueAtTime(.72,ctx.currentTime+.12);
      this.source.connect(this.volume).connect(ctx.destination);
      this.source.start();
    }
    if (this.source) this.elapsed += dt;
  }
}
