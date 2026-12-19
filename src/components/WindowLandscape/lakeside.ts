import { canopy, clamp, eye, field, ground, mix, noise, stride, sun } from "./landforms";
import { leaves } from "./forest";
import { air, glint } from "./sky";

const shadowSteps = [1, 2, 4, 7, 11, 16, 23, 31, 42, 56, 73].map(distance => ({
  offset: Math.round(distance * Math.cos(sun)) * stride + Math.round(distance * Math.sin(sun)),
  rise: distance * .34,
}));

function shade(key: number, height: number) {
  let light = 1;
  for (const { offset, rise } of shadowSteps) {
    const k = key + offset;
    const cover = Math.max(ground[k], canopy[k]) - height - rise;
    if (cover >= 1) return 0;
    light = Math.min(light, 1 - cover);
  }
  return light;
}

export function paint(key: number, x: number, z: number, theta: number, r: number, tree: boolean, side: boolean) {
  const h = tree ? canopy[key] : ground[key];
  const lit = shade(key, h);
  const scatter = noise(x, z);
  const gold = Math.exp(-Math.abs(theta - sun) * 4);
  const sideLight = side && x > 0 ? .8 : .09;
  let wall, roof;
  if (tree) {
    const [dark, green, tip] = leaves(key);
    wall = mix(dark, green, .18 + scatter * .48 + lit * (sideLight + .31));
    roof = mix(green, tip, lit * (.62 + scatter * .38));
    roof = mix(wall, roof, .37 + lit * .63);
    roof = mix(roof, 0xffb83a, lit * (.22 + gold * .4));
  } else if (r > 612) {
    const slope = ground[key - 6] - ground[key + 6];
    const albedo = clamp(.36 - slope * .065 + .11 * scatter + .26 * (lit - .6));
    const snow = h > 84 + field(x, z, 32) * 30 + 6 * scatter;
    wall = snow ? mix(0x807ebe, 0xffdda7, albedo) : mix(0x342f62, 0xe87562, albedo);
    roof = mix(wall, snow ? 0xfff0cc : 0xff9a62, .2 + lit * .45);
  } else {
    const beach = h <= 2;
    const grass = mix(0x508245, 0xcda93e, field(x, z, 12));
    wall = mix(0x32253a, 0x874432, scatter * .53 + lit * sideLight);
    roof = mix(0x234146, beach ? 0xffbf72 : grass, .27 + lit * .73);
    if (h > 35 && scatter < .5) roof = mix(roof, 0x956464, .53);
    if (beach) wall = mix(wall, 0xc47a55, .54);
  }
  return [air(theta, r, h, wall), air(theta, r, h, roof)];
}

export function pixel(color: number, u: number, v: number, tree: boolean, wall: boolean) {
  const i = Math.floor(u * 8), j = Math.floor(v * 8);
  const n = .54 * noise(i, j) + .46 * noise(i >> 1, j >> 1);
  const edge = wall && (j & 7) === 7;
  const branch = tree && wall && Math.floor(v) % 3 === 0;
  const amount = (n - .51) * (tree ? .29 : .17) + (edge ? .055 : 0) - (branch ? .092 : 0);
  return mix(color, amount > 0 ? 0xffdb91 : 0x06102b, Math.abs(amount));
}

export function water(theta: number, slope: number, mirror: Uint32Array, resolution: number) {
  const n = glint(theta, slope);
  const streak = glint(theta * .36, slope * .84);
  const ripple = (n - .5) * .029 + (streak - .5) * .012;
  const sample = Math.floor((slope + ripple) * resolution);
  const d = Math.abs(theta - sun);
  const glow = Math.exp(-d * 14);
  const blue = mix(0x4595af, 0x153961, (slope - .11) * 3);
  const tint = mix(blue, 0xffad59, glow * .85);
  const reflected = mirror[sample] ?? tint;
  let color = mix(reflected, tint, .31 + slope * .8);
  const path = Math.exp(-d / (.017 + slope * .053));
  color = mix(color, 0xff9641, path * .94);
  if (path * 1.5 + n > 1.09) color = mix(0xffac38, 0xfff6ad, n * .7 + path * .5);
  else if (n > .936) color = mix(color, 0xffb790, .41 * streak);
  else if (streak < .2) color = mix(color, 0x344c78, .13);
  return mix(color, 0xffbd8a, .26 * clamp(1 - eye / (slope * 480)));
}
