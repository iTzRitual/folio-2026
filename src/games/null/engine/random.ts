export type Stream = "draw" | "map" | "shop" | "intent";
export type Streams = Record<Stream, number>;

function seedValue(key: string) {
  let bits = 2166136261;
  for (let i = 0; i < key.length; i++) bits = Math.imul(bits ^ key.charCodeAt(i), 16777619);
  return bits >>> 0;
}

export function streams(seed: string): Streams {
  return {
    draw: seedValue(seed + "/draw"),
    map: seedValue(seed + "/map"),
    shop: seedValue(seed + "/shop"),
    intent: seedValue(seed + "/intent"),
  };
}

export function roll(rng: Streams, stream: Stream, count: number) {
  let x = rng[stream] = (rng[stream] + 0x6d2b79f5) >>> 0;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return Math.floor((((x ^ (x >>> 14)) >>> 0) / 4294967296) * count);
}

export function shuffle<T>(values: readonly T[], rng: Streams, stream: Stream) {
  const arr = values.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = roll(rng, stream, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
