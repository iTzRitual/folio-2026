import { virus } from "../content/glyphs";
import { clamp, hash, lerp, out, type Painter, type Point } from "./painter";

const alphabet: Record<string, number[]> = {
  A: [14,17,17,31,17,17,17], B: [30,17,17,30,17,17,30], C: [15,16,16,16,16,16,15],
  D: [30,17,17,17,17,17,30], E: [31,16,16,30,16,16,31], F: [31,16,16,30,16,16,16],
  G: [15,16,16,19,17,17,15], H: [17,17,17,31,17,17,17], I: [31,4,4,4,4,4,31],
  J: [7,2,2,2,2,18,12], K: [17,18,20,24,20,18,17], L: [16,16,16,16,16,16,31],
  M: [17,27,21,21,17,17,17], N: [17,25,25,21,19,19,17], O: [14,17,17,17,17,17,14],
  P: [30,17,17,30,16,16,16], Q: [14,17,17,17,21,18,13], R: [30,17,17,30,20,18,17],
  S: [15,16,16,14,1,1,30], T: [31,4,4,4,4,4,4], U: [17,17,17,17,17,17,14],
  V: [17,17,17,17,17,10,4], W: [17,17,17,21,21,21,10], X: [17,17,10,4,10,17,17],
  Y: [17,17,10,4,4,4,4], Z: [31,1,2,4,8,16,31], _: [0,0,0,0,0,0,31],
};

const titles = new Map<string, string[]>();

export function banner(p: Painter, value: string, x: number, y: number, width: number, progress = 1) {
  const { mint, white, faint } = p.colors;
  let rows = titles.get(value);
  if (!rows) {
    rows = Array.from({ length: 7 }, (_, i) =>
      [...value].map(letter => (alphabet[letter]?.[i] ?? 0).toString(2).padStart(5, "0")).join("0").replaceAll("0", " ").replaceAll("1", "#"));
    titles.set(value, rows);
  }
  const step = width / rows[0].length;
  rows.forEach((row, i) => {
    const cursor = Math.floor((progress * 1.17 - hash(i * 4) * .17) * (row.length + 3));
    const ink = row.slice(0, Math.max(0, cursor)).padEnd(row.length);
    const line = ink.replaceAll("#", "##").replaceAll(" ", "  ");
    const size = step / 1.204;
    const cy = y + (i - 3) * step;
    p.center(line.replaceAll("#", ":"), x + step * .2, cy + step * .2, size, faint);
    p.center(line, x, cy, size, i < 2 ? white : mint);
    if (cursor >= 0 && cursor < row.length) p.center(">#", x - width / 2 + cursor * step, cy, size, white);
  });
}

export function phage(p: Painter, x: number, y: number, scale: number, energy = 0, distortion = 0, alive = 1) {
  const { mint, white, dim, normal } = p.colors;
  const t = p.time;
  p.at(x, y, scale * (1 + energy * .045), () => {
    const rows = virus.adult;
    for (let i = 0; i < rows.length; i++) {
      if (alive < 1 && i >= rows.length * alive) break;
      const row = rows[i];
      const shift = distortion && hash(i + Math.floor(t * 21)) > .63 ? distortion * 100 * (hash(i + Math.floor(t * 17)) - .5) : 0;
      const wave = i > 12 ? Math.sin(t * 4.1 + i * .44) * (i - 12) * .7 : 0;
      const dy = (i - 9) * 19.6 + Math.sin(t * 2.1) * 2;
      const ink = ((t * .65 - i / 21 + 2) % 1 < .14) || energy > .4 ? mint : normal;
      const dx = (row.length - 1 - 32) * 6.62 + shift;
      p.center(row, dx + wave, dy, 22, ink, false);
      if (i < 15) {
        const core = row.replace(/[^#@X]/g, " ");
        if (core.includes("#") || core.includes("@") || core.includes("X")) p.center(core, dx + wave, dy, 22, energy > .35 ? white : mint);
      }
    }
    if (alive >= 1 && energy > 0) {
      p.fade(energy, () => {
        for (let i = 0; i < 3; i++) {
          const d = 102 + i * 19;
          p.corners(0, -104, d * 1.75, d, i ? dim : white, 8);
        }
      });
    }
  });
}

export function sparks(p: Painter, x: number, y: number, u: number, radius: number, n = 20, seed = 12, size = 18) {
  if (p.reduced || u <= 0 || u >= 1.2) return;
  const { white, mint, normal, dim } = p.colors;
  const count = p.low ? Math.ceil(n / 2) : n;
  for (let i = 0; i < count; i++) {
    const k = seed + i * 71;
    const age = clamp((u - .1 * hash(k + 1)) / (.55 + .5 * hash(k + 2)));
    if (!age || age === 1) continue;
    const a = hash(k) * Math.PI * 2;
    const d = radius * (.26 + hash(k + 5) * .74) * out(age);
    const ink = age < .24 ? white : age < .5 ? mint : age < .8 ? normal : dim;
    p.center(age > .82 ? "." : "*+.:01#"[Math.floor(hash(k + 3) * 7)],
      x + Math.cos(a) * d, y + Math.sin(a) * d * .8 + age * age * radius * .4, size, ink);
  }
}

export function pointAlong(path: Point[], t: number): Point {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  let d = clamp(t) * total;
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i - 1], [xx, yy] = path[i];
    const dist = Math.hypot(xx - x, yy - y);
    if (d <= dist && dist) return [lerp(x, xx, d / dist), lerp(y, yy, d / dist)];
    d -= dist;
  }
  return path.at(-1)!;
}

export function pulse(p: Painter, path: Point[], t: number, size = 18, density = 1) {
  const { white, mint, normal, dim } = p.colors;
  for (let i = p.low ? 6 : 11; i >= 0; i--) {
    const u = t - i * .046 / density;
    if (u < 0 || u > 1) continue;
    const [x, y] = pointAlong(path, u);
    const [nx, ny] = pointAlong(path, u + .02);
    const tip = Math.abs(nx - x) > Math.abs(ny - y) ? nx > x ? ">" : "<" : ny > y ? "v" : "^";
    p.center(i === 0 ? tip : i < 4 ? "#" : i < 7 ? "+" : ".", x, y, i ? size : size * 1.35,
      i <= 1 ? white : i < 5 ? mint : i < 8 ? normal : dim);
  }
}

export function grid(p: Painter, x: number, y: number, w: number, h: number, step = 62) {
  for (let i = 0; i < w; i += step) for (let j = 0; j < h; j += step) {
    const mark = hash(i * 15 + j * 2);
    p.center(mark < .16 ? "+" : ".", x + i, y + j, p.portrait ? 10 : 14, p.colors.line, false);
  }
}
