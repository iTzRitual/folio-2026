import { altitude, clamp, field, mix, noise, smooth, sun } from "./landforms";

function cloud(x: number, y: number, size: number, glow: number) {
  const u = Math.floor(x * size), v = Math.floor(y * size);
  const a = field(u, v * 3, 29);
  const b = field(u, v * 2, 8);
  const density = a * .74 + b * .26;
  if (density < .56 + .4 * (1 - smooth(Math.hypot(x, y - altitude) / .062)) || y < .025) return;
  const edge = field(u, (v - 1) * 3, 29) * .74 + field(u, (v - 1) * 2, 8) * .26 < .56;
  const high = smooth((y - .045) / .16);
  const pink = mix(0xff9467, 0xd96e86, high);
  const shadow = mix(0xe17475, 0x655587, high);
  const body = mix(pink, shadow, (density - .55) * 3);
  return mix(edge ? 0xffc475 : body, edge ? 0xffef99 : 0xffab5b, glow);
}

export function sky(theta: number, y: number) {
  const x = theta - sun;
  const distance = Math.hypot(x, y - altitude);
  const glow = Math.exp(-distance * 6);
  const sunset = mix(0xff997d, 0xffcb59, glow);
  const band = mix(sunset, 0xd27494, smooth(y / .19));
  const blue = mix(0x65598c, 0x263e71, smooth((y - .19) * 4));
  let color = mix(band, blue, smooth((y - .095) / .151));
  color = mix(color, 0xff9951, glow * .85);
  color = cloud(x, y, 400, glow) ?? cloud(x + .52, y - .048, 212, glow) ?? color;
  color = mix(color, 0xfff391, 1.2 * Math.exp(-distance * 22));
  const px = Math.floor(x * 320) + .5;
  const py = Math.floor((y - altitude) * 320) + .5;
  if (Math.hypot(px, py) < 6.9) return mix(0xffef96, 0xfffee1, .6 + py / 11);
  return color;
}

export function air(theta: number, r: number, h: number, color: number) {
  const glow = Math.exp(-Math.abs(theta - sun) * 7);
  const mist = Math.exp(-Math.abs(h - 26) * .029);
  const haze = mix(0x9d81b1, 0xff9967, glow);
  const horizon = mix(0xff958b, 0xffd073, glow);
  const fog = mix(haze, horizon, mist * .77 + .25 * smooth((r - 700) / 340));
  const amount = .48 * smooth((r - 105) / 667) + .37 * smooth((r - 895) / 135)
    + .47 * mist * smooth((r - 246) / 375) + glow * .3 * smooth(r / 530);
  return mix(color, fog, clamp(amount));
}

export function glint(u: number, v: number) {
  return noise(Math.floor(u * 73 + Math.floor(v * 371) * 4), Math.floor(v * 371));
}
