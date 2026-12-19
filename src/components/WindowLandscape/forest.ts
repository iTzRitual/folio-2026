import { type Landscape, mix, noise } from "./landforms";

function farShore(scene: Landscape) {
  for (let x = -384; x < 528; x += 4) {
    const hill = 4 + 19 * Math.abs(Math.sin((x + 176) * .021)) + Math.sin(x * .063) * 5;
    const y = Math.max(3, Math.round(hill / 3 + noise(x, 8)) * 3);
    const tree = 4 + noise(x, 9) * 14;
    const gold = Math.exp(-(((x + 173) / 58) ** 2));
    const base = mix(0x916a8b, 0xf59671, gold);
    const tip = mix(0x474974, 0xb15f69, gold);
    scene.front(x, x + 4, 0, y + tree * .46, 280, base, tip);
    scene.front(x + .6, x + 3.4, y + tree * .46, y + tree * .73, 280, tip);
    scene.front(x + 1.4, x + 2.6, y + tree * .73, y + tree, 280, tip);
    scene.front(x, x + 4, -y - tree * .6, 0, 280, mix(tip, 0x71648f, .4), base);
  }
}

const fir = [0x102039, 0x22615b, 0xffb258];
const spruce = [0x191c35, 0x3e4264, 0xb99387];
const larch = [0x9a3340, 0xf66b27, 0xffcf59];

function pine(scene: Landscape, x: number, y: number, depth: number, height: number, palette: number[]) {
  const size = height / 16;
  const air = Math.max(0, (depth - 90) / 260);
  const [shade, green, light] = palette.map(c => mix(c, 0x876b93, air));
  const bark = mix(0x392136, 0x926481, air);
  scene.block(x, y, depth, size, size * 4, size, bark, mix(bark, light, .34));
  const close = height > 27 && depth < 150;
  const tiers = close ? [5, 4, 6, 4, 5, 3, 4, 2, 1] : [5, 3, 4, 2];
  const rise = 12 * size / tiers.length;
  for (let i = 0; i < tiers.length; i++) {
    const bottom = y + 4 * size + rise * i;
    const width = tiers[i] * size;
    const sun = (i / tiers.length + noise(x, i)) * .39;
    const color = mix(shade, green, sun);
    const edge = mix(green, light, palette === larch ? .75 : .19);
    const cap = tiers[i] > (tiers[i + 1] ?? 0) ? edge : undefined;
    scene.block(x, bottom, depth, width, rise, width, color, mix(color, green, .48), cap);
    if (!close || i % 2 !== 0 || i === tiers.length - 1) continue;
    for (const sign of [-1, 1]) {
      const offset = (noise(x + sign, i) - .5) * size;
      const branch = x + sign * (width + size) / 2;
      const tint = sign === (x < -55 ? 1 : -1) ? edge : color;
      scene.block(branch, bottom + offset, depth, size, rise, width * .55, tint, color, edge);
      scene.block(x + sign * size, bottom - offset, depth - (width + size) / 2,
        size, rise, size, mix(color, tint, .42), shade, edge);
    }
  }
  scene.front(x - 2.4 * size, x + 2.4 * size, -y - 10 * size, -y, depth,
    mix(green, 0x484873, .53), shade);
  scene.front(x - size, x + size, -y - height, -y - 10 * size, depth, mix(green, 0x7d6693, .46));
}

type Shore = {
  x: number;
  depth: number;
  width: number;
  length: number;
  step: number;
  height: number;
  trees?: boolean;
};

function island(scene: Landscape, { x, depth, width, length, step, height, trees }: Shore) {
  const cols = Math.ceil(width / step), rows = Math.ceil(length / step);
  const rim = new Float32Array(cols + 1);
  const air = Math.max(0, (depth - 60) / 300);
  const stone = mix(0x392b43, 0x696693, air);
  const soil = mix(0x703949, 0xa26469, air);
  const stratum = step / 3;
  for (let j = 0; j < rows; j++) {
    let prev = 0;
    for (let i = 0; i <= cols; i++) {
      const dx = (i + .5 - cols * .5) * step;
      const dz = (j + .5 - rows * .5) * step;
      const u = x + dx, d = depth + dz;
      const grain = noise(u * 2, d * 2);
      const falloff = 1 - (2 * dx / width) ** 2 - (2 * dz / length) ** 2;
      const y = falloff + grain * .26 < .13 || i === cols ? 0
        : Math.ceil(Math.min(1, falloff * 1.6) * height / stratum) * stratum;
      const left = u - step / 2, right = u + step / 2;
      const near = d - step / 2, far = d + step / 2;
      const grass = mix(0x9e4541, 0xf6a744, grain * .8);
      const rock = mix(stone, soil, grain);
      if (y > 0) {
        scene.level(left, right, near, far, y, mix(grass, 0x645070, air));
        if (y > rim[i]) {
          scene.front(left, right, rim[i], y, near, stone, rock);
          if (!rim[i]) scene.front(left, right, -y, 0, near, rock, stone);
        }
        if (depth < 90 && grain > .66) {
          const tuft = .7 + noise(u, d) * 2.4;
          scene.block(u, y, d, 2.6, tuft, 2.6, 0x894337, 0xc65329, 0xf78833);
          scene.block(u + 1.4, y, d - 1.3, 1.2, tuft * 1.4, 1.2, 0xe36328, 0xff9530, 0xffca4f);
        }
        if (trees && falloff > .18 && noise(u * 7, d * 3) < .65 && (j + i) % 2 === 0) {
          const palette = grain > .83 ? larch : grain > .45 ? spruce : fir;
          pine(scene, u, y, d, (1.5 + noise(d, u) * 2) * step, palette);
        }
      }
      if (y > prev) {
        scene.side(left, far, near, prev, y, soil);
        if (!prev) scene.side(left, far, near, -y, 0, stone);
      }
      if (prev > y) {
        scene.side(left, near, far, y, prev, soil);
        if (!y) scene.side(left, near, far, -prev, 0, stone);
      }
      prev = y;
      rim[i] = y;
    }
  }
}

export function forest(scene: Landscape) {
  farShore(scene);
  island(scene, { x: -232, depth: 205, width: 163, length: 60, step: 10, height: 18, trees: true });
  island(scene, { x: -51, depth: 218, width: 139, length: 54, step: 9, height: 9, trees: true });
  island(scene, { x: 65, depth: 176, width: 104, length: 51, step: 8, height: 8, trees: true });
  island(scene, { x: 210, depth: 199, width: 139, length: 71, step: 10, height: 18, trees: true });
  island(scene, { x: 343, depth: 229, width: 111, length: 64, step: 10, height: 13, trees: true });
  island(scene, { x: -29, depth: 120, width: 67, length: 57, step: 5, height: 5 });
  for (const [x, d, h, kind] of [
    [-53, 134, 31, fir], [-38, 139, 43, spruce], [-25, 137, 54, fir], [-9, 127, 39, spruce],
    [-18, 123, 32, larch], [-7, 113, 24, fir], [-15, 108, 16, larch],
  ] as const) pine(scene, x, 4, d, h, kind);
  island(scene, { x: -92, depth: 72, width: 61, length: 49, step: 6, height: 11, trees: true });
  island(scene, { x: 76, depth: 74, width: 60, length: 46, step: 6, height: 8, trees: true });
  island(scene, { x: -67, depth: 36, width: 50, length: 39, step: 5, height: 8 });
  island(scene, { x: 56, depth: 40, width: 46, length: 40, step: 5, height: 7 });
  for (const [x, d, width] of [
    [-47, 52, 6], [-43, 58, 3], [-52, 58, 8], [-54, 91, 4], [-59, 96, 7],
    [-12, 95, 4], [-5, 96, 7], [29, 50, 5], [38, 64, 9], [32, 63, 3], [45, 70, 4],
  ]) {
    scene.block(x, -width * .5, d, width, width, width, 0x382b43, 0x544157, 0x926072);
    scene.level(x - width, x + width, d - width * .8, d - width * .65, .05, 0xf7a587);
  }
  for (const [x, d, h, kind] of [
    [-69, 49, 48, spruce], [-73, 42, 72, fir], [-59, 33, 39, larch], [-53, 42, 22, fir],
    [47, 46, 31, larch], [57, 42, 62, fir], [66, 54, 51, spruce], [39, 34, 20, spruce],
  ] as const) pine(scene, x, 6, d, h, kind);
}
