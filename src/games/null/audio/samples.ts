export const syncMs = {
  "ui-focus": 0,
  "ui-confirm": 0,
  "ui-back": 0,
  "ui-denied": 0,
  "card-deal": 0,
  "card-select": 0,
  "card-play": 205,
  "card-burn": 0,
  guard: 0,
  fork: 0,
  "process-trigger": 160,
  "process-expire": 268,
  "cpu-refund": 235,
  "mult-step": 0,
  "mult-double": 400,
  overflow: 0,
  "payload-charge": 650,
  "payload-send": 400,
  "payload-impact": 0,
  "protocol-scan": 510,
  "protocol-hit": 0,
  "map-select": 54,
  "map-connect": 610,
  "market-buy": 0,
  "market-pack": 495,
  "market-install": 0,
  "compiler-build": 905,
  broadcast: 540,
  victory: 620,
  defeat: 1190,
} as const;

export type Cue = keyof typeof syncMs;
export const cues: readonly Cue[] = Object.freeze(Object.keys(syncMs) as Cue[]);

const maxLoads = 4;
const cacheLimit = 8 * 1024 * 1024;
const byteSize = (buffer: AudioBuffer) => buffer.length * buffer.numberOfChannels * Float32Array.BYTES_PER_ELEMENT;

export class Samples {
  private context?: AudioContext;
  private controller?: AbortController;
  private readonly queue: Cue[] = [];
  private readonly loading = new Set<Cue>();
  private readonly encoded = new Map<Cue, ArrayBuffer>();
  private readonly decoded = new Map<Cue, AudioBuffer>();
  private bytes = 0;
  private readonly complete: (id: Cue, ready: boolean) => void;

  constructor(complete: (id: Cue, ready: boolean) => void) {
    this.complete = complete;
  }

  attach(context: AudioContext) {
    this.context = context;
    this.queue.unshift(...this.encoded.keys());
    this.pump();
  }

  get(id: Cue) {
    const buffer = this.decoded.get(id);
    if (buffer) {
      this.decoded.delete(id);
      this.decoded.set(id, buffer);
    }
    return buffer;
  }

  request(id: Cue, priority = false) {
    if (!cues.includes(id) || this.loading.has(id) || this.get(id)) return;
    if (!this.context && this.encoded.has(id)) return;
    const index = this.queue.indexOf(id);
    if (index >= 0) {
      if (!priority) return;
      this.queue.splice(index, 1);
    }
    if (priority) this.queue.unshift(id);
    else this.queue.push(id);
    this.pump();
  }

  private pump() {
    while (this.queue.length && this.loading.size < maxLoads) {
      const id = this.queue.shift()!;
      this.loading.add(id);
      void this.load(id);
    }
  }

  private async load(id: Cue) {
    try {
      const { signal } = this.controller ??= new AbortController();
      let data = this.encoded.get(id);
      if (!data) {
        const response = await fetch(`/null/sfx/${id}.mp3`, { signal });
        if (!response.ok || signal.aborted) return;
        data = await response.arrayBuffer();
      }
      if (signal.aborted) return;
      if (!this.context) {
        this.encoded.set(id, data);
        return;
      }
      this.encoded.delete(id);
      const buffer = await this.context.decodeAudioData(data);
      if (signal.aborted || byteSize(buffer) > cacheLimit) return;
      this.decoded.set(id, buffer);
      this.bytes += byteSize(buffer);
      for (const [key, oldest] of this.decoded) {
        if (this.bytes <= cacheLimit) break;
        this.decoded.delete(key);
        this.bytes -= byteSize(oldest);
      }
    } catch {
      return;
    } finally {
      this.loading.delete(id);
      if (this.context) this.complete(id, this.decoded.has(id));
      this.pump();
    }
  }

  get metrics() {
    return { decodedBytes: this.bytes, cached: this.decoded.size, loading: this.loading.size + this.queue.length };
  }

  destroy() {
    this.context = undefined;
    this.controller?.abort();
    this.queue.length = 0;
    this.loading.clear();
    this.encoded.clear();
    this.decoded.clear();
    this.bytes = 0;
  }
}
