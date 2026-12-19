import { type Landscape, mix, noise } from "./landforms";

const sky = [
  [-650, 0x18283f, 0x253149], [-250, 0x30496a, 0x505675],
  [-154, 0x52769a, 0x996c8a], [-100, 0x9683a1, 0xffaf70],
  [-58, 0xe59a98, 0xffd286], [0, 0xffb392, 0xffeaad],
  [58, 0xff9b83, 0xffde87], [98, 0xf58383, 0xffb55e],
  [146, 0xc37998, 0xff956b], [208, 0x776a9c, 0xed8395],
  [295, 0x425787, 0x786ba3], [420, 0x243b6b, 0x394776], [585, 0x182b51, 0x273b63],
];

function dusk(scene: Landscape) {
  const columns = [-1250, -720, -600, -500, -430, -389, -364, -339, -300, -240, -170, -55, 180, 1520];
  for (let i = 1; i < columns.length; i++) {
    const x = columns[i - 1], end = columns[i];
    for (let j = 1; j < sky.length; j++) {
      const [y, a, b] = sky[j - 1], [top, c, d] = sky[j];
      const glow = (u: number, v: number) => Math.exp(-(((u + 364) / (v < 0 ? 88 : 215)) ** 2));
      scene.front(x, end, y, top, 635, mix(a, b, glow(x, y)), mix(c, d, glow(x, top)),
        mix(a, b, glow(end, y)), mix(c, d, glow(end, top)));
    }
  }
  for (let row = -3; row <= 3; row++) {
    const radius = [28, 28, 23, 15][Math.abs(row)];
    const y = 105 + row * 8;
    scene.front(-352 - radius, -352 + radius, y - 4, y + 4, 614, mix(0xffdf83, 0xfffce1, (row + 3) / 5));
    scene.front(-352 - radius, -352 + radius, -y - 4, -y + 4, 614, mix(0xffeb9a, 0xffac69, (row + 3) / 6));
  }
}

function cloud(scene: Landscape, x: number, y: number, depth: number, size: number) {
  const high = Math.min(1, (y - 72) / 130);
  const gold = mix(0xffd28b, 0xff967e, high);
  const shadow = mix(0xff8e72, 0x65598e, high);
  const pink = mix(0xffad81, 0xe28198, high);
  for (let i = -5; i <= 5; i++) {
    const h = Math.ceil((1 - Math.abs(i / 6)) * (1.5 + 2.8 * noise(x, Math.floor(i / 2))));
    const left = x + i * size * 2;
    const bottom = y + (i < -3 || i > 3 ? size : 0);
    scene.front(left, left + 2 * size, bottom, bottom + size * .5, depth, gold);
    scene.front(left, left + 2 * size, bottom + size * .5, bottom + size * h, depth, pink, shadow);
  }
  scene.front(x - size * 15, x - size * 6, y - size, y - size * .5, depth, gold);
  scene.front(x + size * 9, x + size * 16, y + size * 3, y + size * 4, depth, pink);
}

export function sunset(scene: Landscape) {
  dusk(scene);
  for (const [x, y, depth, size] of [
    [-532, 174, 528, 7], [-427, 79, 566, 4], [-256, 123, 536, 5],
    [-145, 177, 530, 7], [47, 86, 540, 4], [144, 113, 523, 5],
    [287, 155, 541, 6], [493, 88, 536, 4], [538, 191, 528, 8], [682, 144, 544, 6], [854, 208, 530, 9],
    [-206, 166, 335, 5], [-64, 234, 352, 8], [112, 149, 343, 4], [302, 209, 328, 7],
  ]) cloud(scene, x, y, depth, size);
  for (const [x, y, size] of [[-196, 72, 1], [-188, 78, .8], [-175, 83, .55], [86, 62, 1], [99, 68, 1.35], [112, 65, .72]]) {
    scene.front(x - size, x + size, y, y + size, 256, 0x693c57);
    for (const n of [-2, 2]) {
      scene.front(x + (n - 1) * size, x + (n + 1) * size, y + size, y + 2 * size, 256, 0x693c57);
    }
  }
}
