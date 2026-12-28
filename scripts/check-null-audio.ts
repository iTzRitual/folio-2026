import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { setImmediate } from "node:timers/promises";
import { cues, NullAudio } from "../src/games/null/audio/index";
import { syncMs } from "../src/games/null/audio/samples";

const directory = "public/null/sfx";
assert.equal(cues.length, 30);
assert.deepEqual(readdirSync(directory).sort(), cues.map(id => `${id}.mp3`).sort());
let bytes = 0;
let samples = 0;
const lengths = new Map<string, number>();
for (const id of cues) {
  const file = readFileSync(`${directory}/${id}.mp3`);
  assert.equal(file.toString("ascii", 36, 40), "Xing", id);
  const frames = file.readUInt32BE(44);
  const padding = file.readUIntBE(177, 3);
  const length = frames * 1152 - (padding >> 12) - (padding & 4095);
  assert.ok(length > syncMs[id] * 48, id);
  lengths.set(`/null/sfx/${id}.mp3`, length);
  samples += length;
  bytes += file.length;
}
assert.equal(samples, 20814 * 48);
assert.ok(bytes < 400_000);

class Param {
  value = 1;
  setTargetAtTime(value: number) { this.value = value; }
  setValueAtTime(value: number) { this.value = value; }
  linearRampToValueAtTime(value: number) { this.value = value; }
  cancelScheduledValues() {}
}

class TestNode {
  gain = new Param();
  playbackRate = new Param();
  pan = new Param();
  curve?: Float32Array;
  startAt = -1;
  offset = -1;
  stopAt = -1;
  disconnected = false;
  onended?: () => void;
  connect() {}
  disconnect() { this.disconnected = true; }
  start(at: number, offset: number) { this.startAt = at; this.offset = offset; }
  stop(at = 0) { this.stopAt = at; }
}

const contexts: TestContext[] = [];
const buffer = (length: number) => ({ duration: length / 48000, numberOfChannels: 2, length });
class TestContext {
  state = "suspended";
  currentTime = 3;
  limiter = new TestNode();
  sources: TestNode[] = [];
  levels: TestNode[] = [];
  panners: TestNode[] = [];
  decodeAudioData = async (data: ArrayBuffer) => buffer(new Uint32Array(data)[0]);
  constructor() { contexts.push(this); }
  async resume() { this.state = "running"; }
  async close() { this.state = "closed"; }
  createWaveShaper() { return this.limiter; }
  createGain() { const node = new TestNode(); this.levels.push(node); return node; }
  createBufferSource() { const node = new TestNode(); this.sources.push(node); return node; }
  createStereoPanner() { const node = new TestNode(); this.panners.push(node); return node; }
}

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
const empty = { decodedBytes: 0, cached: 0, loading: 0, pending: 0, voices: 0 };

async function check() {
  const server = new NullAudio();
  server.unlock();
  server.preload(cues);
  server.play("ui-focus");
  server.destroy();
  assert.deepEqual(server.metrics, empty);

  let now = 1000;
  let failed = false;
  const fetches: string[] = [];
  const signals: AbortSignal[] = [];
  Object.assign(globalThis, {
    AudioContext: TestContext,
    performance: { now: () => now },
    fetch: async (url: string, { signal }: { signal: AbortSignal }) => {
      fetches.push(url);
      signals.push(signal);
      return { ok: !failed, arrayBuffer: async () => new Uint32Array([lengths.get(url)!]).buffer };
    },
  });

  const audio = new NullAudio();
  audio.play("ui-confirm");
  audio.preload(["card-play", "card-play"]);
  await setImmediate();
  assert.equal(contexts.length, 0);
  assert.deepEqual(fetches, ["/null/sfx/card-play.mp3"]);
  audio.unlock();
  audio.unlock();
  audio.play("card-play", { delayMs: 300, rate: 2, gain: 0.6, sync: true, pan: -0.5 });
  now += 80;
  await setImmediate();
  assert.equal(contexts.length, 1);
  const context = contexts[0];
  const { sources, levels, panners } = context;
  assert.equal(levels[0].gain.value, 0.5);
  const curve = context.limiter.curve!;
  const midpoint = (curve.length - 1) / 2;
  assert.equal(curve[midpoint], 0);
  assert.equal(curve[midpoint + midpoint * levels[1].gain.value / 2], 0.5);
  assert.ok(Math.max(...curve) < 1 && Math.min(...curve) > -1);
  assert.equal(levels[2].gain.value, 0.6);
  assert.equal(panners[0].pan.value, -0.5);
  assert.equal(sources[0].playbackRate.value, 2);
  near(sources[0].startAt, 3 + (300 - 80 - 205 / 2) / 1000);
  near(sources[0].offset, 0);
  audio.play("card-play", { delayMs: 500, rate: 2 });
  near(sources[1].startAt, 3.5);
  audio.play("card-play", { delayMs: 50, rate: 2, sync: true });
  near(sources[2].startAt, 3);
  near(sources[2].offset, 0.105);
  audio.play("victory");
  audio.cancel();
  await setImmediate();
  assert.equal(sources.length, 3);
  assert.ok(sources[0].disconnected && panners[0].disconnected && sources[1].disconnected);
  assert.ok(sources[2].stopAt > 3 && sources[2].stopAt < 3.03);
  assert.equal(levels[4].gain.value, 0);
  sources[2].onended?.();
  assert.equal(audio.metrics.voices, 0);

  audio.play("mult-step");
  now += 500;
  await setImmediate();
  assert.equal(sources.length, 3);
  for (let i = 0; i < 36; i++) audio.play("mult-step", { delayMs: 100 + i * 80 });
  assert.equal(audio.metrics.voices, 36);
  audio.setVolume(0.7, true);
  audio.play("card-play");
  assert.equal(audio.metrics.voices, 0);
  audio.setVolume(1.5, false);
  assert.equal(levels[0].gain.value, 1);
  for (let i = 0; i < 20; i++) audio.play("card-play", { delayMs: 500, pan: i / 20 });
  assert.equal(audio.metrics.voices, 8);
  audio.cancel();
  for (const delayMs of [60, 120, 125]) audio.play("card-play", { delayMs, sync: true });
  assert.equal(audio.metrics.voices, 2);
  audio.cancel();
  for (const source of sources.slice(-2)) source.onended?.();

  failed = true;
  audio.play("ui-denied");
  await setImmediate();
  assert.equal(audio.metrics.pending, 0);
  failed = false;
  audio.play("ui-denied");
  await setImmediate();
  assert.equal(audio.metrics.voices, 1);
  const gate = Promise.withResolvers<ReturnType<typeof buffer>>();
  context.decodeAudioData = () => gate.promise;
  const before = fetches.length;
  audio.preload(cues);
  await setImmediate();
  assert.equal(fetches.length - before, 4);
  audio.play("defeat");
  audio.destroy();
  gate.resolve(buffer(48000));
  await setImmediate();
  audio.unlock();
  audio.preload(cues);
  audio.play("guard");
  audio.destroy();
  assert.deepEqual(audio.metrics, empty);
  assert.ok(signals.every(signal => signal.aborted));
  assert.ok(sources.every(source => source.disconnected));
  assert.ok(levels.every(level => level.disconnected) && context.limiter.disconnected);
  assert.equal(context.state, "closed");
  assert.equal(contexts.length, 1);
  assert.equal(fetches.length - before, 4);

  const highRate = new NullAudio();
  highRate.unlock();
  contexts[1].decodeAudioData = async data => buffer(4 * new Uint32Array(data)[0]);
  highRate.preload(cues);
  await setImmediate();
  assert.ok(highRate.metrics.decodedBytes <= 8 * 1024 * 1024);
  assert.ok(highRate.metrics.cached > 0 && highRate.metrics.cached < cues.length);
  highRate.destroy();

  const interrupted = new NullAudio();
  const network = Promise.withResolvers<Response>();
  const blocked = new AbortController();
  Object.assign(globalThis, {
    AudioContext: class extends TestContext {
      async resume() { throw new Error("Playback unavailable"); }
    },
    fetch: (_: string, { signal }: { signal: AbortSignal }) => {
      signal.addEventListener("abort", () => blocked.abort());
      return network.promise;
    },
  });
  interrupted.unlock();
  interrupted.play("ui-back");
  await setImmediate();
  assert.equal(interrupted.metrics.pending, 0);
  interrupted.destroy();
  assert.ok(blocked.signal.aborted);
  network.reject(new Error("Aborted"));
  await setImmediate();
  assert.deepEqual(interrupted.metrics, empty);
}

const original = { AudioContext: globalThis.AudioContext, performance, fetch };
check().finally(() => Object.assign(globalThis, original)).then(() => {
  console.log(`PASS: ${cues.length} NULL_ effects, ${bytes} bytes, timing, voice limits and teardown.`);
});
