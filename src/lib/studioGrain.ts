import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from "three";
import { CONFIG } from "@/config/constants";

const size = CONFIG.workstation.SURFACES.tileSize;
const ease = (t: number) => t * t * (3 - 2 * t);
const byte = (value: number) => Math.round(255 * Math.max(0, Math.min(1, .5 + value)));

export function studioGrain() {
  let seed = 1153;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296 - .5;
  };
  const heights = Float32Array.from({ length: size * size }, () => random() * .34);
  for (const [step, strength] of [[32, .45], [8, .52], [2, .54]]) {
    const n = size / step;
    const grid = Float32Array.from({ length: n * n }, random);
    for (let y = 0; y < size; y++) {
      const row = Math.floor(y / step);
      const v = ease((y % step) / step);
      const a = row * n;
      const b = (row + 1) % n * n;
      for (let x = 0; x < size; x++) {
        const i = Math.floor(x / step);
        const j = (i + 1) % n;
        const u = ease((x % step) / step);
        const top = grid[a + i] * (1 - u) + grid[a + j] * u;
        const bottom = grid[b + i] * (1 - u) + grid[b + j] * u;
        heights[y * size + x] += (top * (1 - v) + bottom * v) * strength;
      }
    }
  }
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const row = size * y;
    const prev = size * ((y + size - 1) % size);
    const next = size * ((y + 1) % size);
    for (let x = 0; x < size; x++) {
      const k = row + x;
      data[4 * k] = byte(heights[row + (x + size - 1) % size] - heights[row + (x + 1) % size]);
      data[4 * k + 1] = byte(heights[prev + x] - heights[next + x]);
      data[4 * k + 2] = byte(heights[k]);
      data[4 * k + 3] = byte(random() * .34 - heights[k] * .83);
    }
  }
  const texture = new DataTexture(data, size, size);
  texture.name = "Studio grain";
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
