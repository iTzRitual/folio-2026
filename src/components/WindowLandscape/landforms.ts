export const eye = 16;
export const sun = -.604;
export const altitude = .086;
export const reach = 1152;
export const stride = 2 * reach;

export function cell(x: number, z: number) {
  return z * stride + x + reach;
}

export const ground = new Uint16Array(stride * reach);
export const canopy = new Uint16Array(ground.length);
export const foliage = new Uint8Array(ground.length);
export const trunk = new Uint8Array(ground.length);

export function clamp(n: number) {
  return Math.min(1, Math.max(0, n));
}

export function smooth(n: number) {
  const x = clamp(n);
  return x * x * (3 - 2 * x);
}

export function mix(a: number, b: number, n: number) {
  const t = clamp(n);
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

export function noise(x: number, z: number) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function field(x: number, z: number, size: number) {
  const u = x / size, v = z / size;
  const i = Math.floor(u), j = Math.floor(v);
  const a = smooth(u - i), b = smooth(v - j);
  return (noise(i, j) * (1 - a) + noise(i + 1, j) * a) * (1 - b)
    + (noise(i, j + 1) * (1 - a) + noise(i + 1, j + 1) * a) * b;
}
