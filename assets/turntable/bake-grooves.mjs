import sharp from "sharp";
import { fileURLToPath } from "node:url";

const width = 4096;
const rpm = 100 / 3;
const tau = Math.PI * 2;
const step = 149 / width;
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const band = (r, a, b, edge) => smooth(a - edge, a + edge, r) * (1 - smooth(b - edge, b + edge, r));
const byte = v => Math.round(Math.max(0, Math.min(1, v)) * 255);

function cut(r, start, end, seconds) {
  const t = (start - r) / (start - end);
  const turn = t * seconds * rpm / 60;
  const envelope = .45 * Math.sin(turn * .38 + 1.4 * Math.sin(turn * .113)) + .32 * Math.cos(turn * .97) + .23 * Math.sin(turn * 2.71);
  const signal = Math.sin(tau * (turn + .19 * envelope + .23 * Math.sin(t * 36)));
  const level = .66 + .24 * envelope + .1 * Math.cos(t * 19);
  return { height: .58 - level * (.24 + .21 * signal), roughness: .35 + .09 * envelope + .025 * signal };
}

function sample(r) {
  const outer = band(r, 96.2, 144, .32);
  const inner = band(r, 63.5, 94.2, .26);
  const lead = band(r, 144.3, 147, .14);
  const outerTrack = cut(r, 144, 96.2, 360);
  const innerTrack = cut(r, 94.2, 63.5, 236);
  const lock = band(r, 53.1, 53.46, .14) + band(r, 62.5, 62.86, .15);
  const rim = band(r, 147.6, 148.65, .34);
  const stamp = band(r, 16.4, 17.45, .32) + band(r, 47.1, 48, .3);
  const tracks = outer + inner;
  const land = .34 - .19 * lock + .43 * rim + .12 * stamp + .09 * lead * Math.sin(tau * r / .59);
  return {
    height: (1 - tracks) * land + outer * outerTrack.height + inner * innerTrack.height,
    roughness: (1 - tracks) * (.145 + .13 * lead + .11 * lock) + outer * outerTrack.roughness + inner * innerTrack.roughness,
    tracks,
  };
}

const pixels = Buffer.alloc(width * 4);
for (let i = 0; i < width; ++i) {
  const r = (i + .5) * step;
  const profile = sample(r);
  const slope = sample(r - step).height - sample(r + step).height;
  pixels[i * 4] = byte(profile.height);
  pixels[i * 4 + 1] = byte(profile.roughness);
  pixels[i * 4 + 2] = byte(.5 + slope);
  pixels[i * 4 + 3] = byte(.15 + .85 * profile.tracks);
}

const output = new URL("../../public/textures/music-cabinet/xlt21-grooves.png", import.meta.url);
await sharp(pixels, { raw: { width, height: 1, channels: 4 } }).png({ compressionLevel: 9 }).toFile(fileURLToPath(output));
