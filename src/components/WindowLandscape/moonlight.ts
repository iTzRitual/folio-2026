import { clamp, field, mix, noise, smooth, sun } from "./landforms";
import { glint } from "./sky";

const elevation = .124;
const radius = .034;

function disc(u: number, v: number) {
  const x = Math.floor(u * 570);
  const y = Math.floor(v * 570);
  const r = Math.hypot(x + .5, y + .5) / (radius * 570);
  if (r > 1) return 0;
  const relief = field(x - 420, y, 5) * .54 + field(x, y, 11) * .3 + noise(x, y) * .16;
  const sea = smooth((relief - .5) * 6);
  const ray = smooth(1 - Math.hypot(x - 4, y + 11) / 4);
  return mix(0xfff7dc, 0x7590ba, r ** 4 * .37 + sea * .45 - .2 * ray);
}

function stars(x: number, y: number) {
  const i = Math.floor(x * 670), j = Math.floor(y * 670);
  const n = noise(i, j);
  if (n > .9974) return .22 + (n - .9974) * 290;
  const spoke = Math.max(noise(i - 1, j), noise(i + 1, j), noise(i, j - 1), noise(i, j + 1));
  return spoke > .99972 ? .4 : 0;
}

export function moonSky(theta: number, y: number) {
  const x = theta - sun;
  const v = y - elevation;
  const lunar = disc(x, v);
  if (lunar) return lunar;
  const r = Math.hypot(x, v);
  const bloom = Math.exp(-r * 11);
  const a = Math.floor((theta + 1) * 470);
  const b = Math.floor(y * 470);
  const clouds = (i: number, j: number) => field(i, j * 3, 43) * .66 + field(i, j * 2, 15) * .34;
  const density = clouds(a, b);
  const skyline = mix(0xbd7795, 0x425795, smooth(y / .088));
  let sky = mix(skyline, 0x090d2b, smooth((y - .026) / .31));
  sky = mix(sky, 0x78baff, bloom * .76);
  const star = stars(theta, y) * smooth((y - .04) / .12);
  sky = mix(sky, noise(a, b) < .3 ? 0xffe6be : 0xc3ebff, star);
  const cutoff = .57 + .39 * (1 - smooth((r - .025) / .086));
  if (density > cutoff && y > .045) {
    const silver = clouds(a, b - 1) <= cutoff || clouds(a - Math.sign(x), b) <= cutoff;
    const cloud = mix(0x151f45, 0x544771, clamp((.28 - y) * 4.1 + (density - .65) * 2));
    sky = mix(cloud, 0x9fccff, (silver ? .3 : .025) + bloom * (silver ? 1.15 : .47));
  }
  return mix(sky, 0xd7e9ff, .41 * Math.exp(-Math.max(0, r - radius) * 70));
}

export function moonTerrain(color: number, theta: number, y: number) {
  const r = color >> 16;
  const g = (color >> 8) & 255;
  const b = color & 255;
  const value = (r * .26 + g * .62 + b * .12) / 255;
  const rock = smooth((value - .26) * 2.25);
  const forest = mix(0x050b1a, 0x174e61, value * 1.77);
  const peak = mix(0x20244c, 0x938ccc, smooth((value - .36) * 1.9));
  const mist = Math.exp(-Math.abs(theta - sun) * 4) * smooth((y + .06) / .17);
  return mix(mix(forest, peak, rock), 0x91caff, mist * rock * .33);
}

export function moonLake(theta: number, slope: number, mirror: Uint32Array, resolution: number) {
  const ripple = glint(theta, slope);
  const wave = glint(theta * .33, slope * .91);
  const blur = (ripple - .5) * .032 + (wave - .5) * .017;
  const reflected = mirror[Math.floor((slope + blur) * resolution)];
  const deep = mix(0x1e3670, 0x070d2f, smooth(slope * 2.8));
  let lake = mix(reflected || deep, deep, .43 + slope * .56);
  const track = Math.exp(-Math.abs(theta - sun) / (.021 + .073 * slope));
  lake = mix(lake, 0x90d6f7, track * .38);
  if (track + .9 * ripple > 1.02) lake = mix(0x699dd9, 0xfdf6dc, track * ripple * 1.3);
  else if (wave < .19) lake = mix(lake, 0x070e30, .28);
  else if (ripple > .94) lake = mix(lake, 0x76b7e5, .47 * wave);
  return lake;
}
