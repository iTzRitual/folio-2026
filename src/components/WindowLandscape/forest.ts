import { canopy, cell, field, foliage, ground, noise, trunk } from "./landforms";

const trees = [
  [0x102239, 0x346357, 0x90ad53],
  [0x141d36, 0x285257, 0x679758],
  [0x162e39, 0x537645, 0xe7be43],
  [0x4d2536, 0xba5125, 0xffac27],
  [0x192334, 0x3e7354, 0xb9c644],
];

export function forest() {
  let count = 0;
  for (let i = -585; i < 585; i += 5) {
    for (let j = 36; j < 608; j += 5) {
      const x = i + Math.floor(noise(i, j) * 4);
      const z = j + Math.floor(noise(j, i) * 4);
      const key = cell(x, z);
      const y = ground[key];
      const chance = field(x - 100, z, 27);
      if (y < 3 || y > 54 || noise(x, z + 36) > .3 + chance * .95) continue;
      const n = noise(x - 6, z);
      const species = field(x + 33, z, 31) + .36 * (noise(z, x) - .5);
      const kind = species > .81 ? 3 : species > .67 ? 2 : species > .49 ? 4 : Number(n < .61);
      const fir = kind < 2;
      const height = Math.round(fir ? 8 + n * 13 + 4 * chance : 5 + n * 6);
      trunk[key] = height;
      count++;
      for (let u = -4; u <= 4; u++) {
        for (let v = -4; v <= 4; v++) {
          const d = Math.max(Math.abs(u), Math.abs(v)) + .3 * Math.min(Math.abs(u), Math.abs(v));
          const grain = noise(x + u, z + v);
          const radius = (fir ? height * .169 : 2 + n * 1.65) + grain * 1.1;
          if (d >= radius) continue;
          const inset = fir ? Math.floor(d * 2.8 + grain * 2) : Math.floor(d * d * .21 + grain * 2);
          const tip = y + height - (d === 0 ? 0 : inset);
          const k = cell(x + u, z + v);
          if (tip <= canopy[k] || tip <= ground[k]) continue;
          canopy[k] = tip;
          foliage[k] = kind;
        }
      }
    }
  }
  return count;
}

export function leaves(key: number) {
  return trees[foliage[key]];
}
