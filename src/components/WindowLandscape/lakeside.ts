import { type Landscape, mix, noise } from "./landforms";

const timber = 0x412232;
const cedar = 0x9c4430;
const honey = 0xff932d;
const lamp = 0xffef99;

function cabin(scene: Landscape) {
  scene.block(-39, 5, 116, 27, 13, 22, cedar, 0x58273b);
  for (let i = 0; i < 6; i++) {
    const y = 6 + i * 2;
    scene.front(-53, -25, y, y + .42, 104.93, 0x703036);
    scene.side(-25.45, 105, 127, y, y + .42, 0x432136);
  }
  for (const x of [-52, -26]) scene.block(x, 5, 105, 2, 13, 2, timber, 0x592738);
  scene.block(-39, 5, 104.5, 5, 10, 1, timber, 0x572534);
  scene.front(-40.5, -37.5, 10, 14, 103.9, honey, lamp);
  for (const x of [-46.5, -31.5]) {
    scene.block(x, 8, 104.5, 7, 7, 1, timber, 0x572534);
    for (const u of [x - 2.5, x + .4]) scene.front(u, u + 2.1, 9, 14, 103.9, honey, lamp);
    scene.block(x, 8, 103.5, 8, .7, 1, 0xe57538, 0x713341, 0xffb343);
    scene.front(x - 2, x + 2, -15, -9, 103.9, 0xe85a37, 0xffb33e);
  }
  for (const d of [111, 121]) {
    scene.block(-25.5, 8, d, 1, 7, 7, timber, timber);
    for (const near of [d - 2.5, d + .4]) scene.side(-24.9, near, near + 2.1, 9, 14, lamp);
    scene.side(-24.9, d - 2, d + 2, -14, -9, honey);
  }
  for (let i = 0; i < 7; i++) {
    const w = 13 - i * 2, y = 18 + i * 2;
    scene.front(-39 - w, -39 + w, y, y + 2, 105, i % 2 ? 0x783035 : cedar);
    scene.front(-39 - w, -39 + w, -y - 2, -y, 105, 0x443349);
    for (const sign of [-1, 1]) {
      const x = -39 + sign * (w + 1);
      const tile = i % 2 ? 0x30304a : 0x383653;
      scene.block(x, y - 1, 116, 2, 3, 28, timber, tile, 0x68516b);
      scene.front(x - 1, x + 1, y - 1, y, 101.95, 0xd15936);
    }
  }
  scene.block(-39, 31, 116, 2, 2, 28, timber, 0x403453, 0xb5655d);
  scene.block(-39, 21, 104.5, 6, 6, 1, timber, timber);
  scene.front(-41, -37, 22, 26, 103.9, honey, lamp);
  scene.front(-41, -37, -26, -22, 103.9, 0xffb54b);
  scene.front(-52.5, -25.5, -18, -5, 105, 0x663747);
  scene.side(-25.5, 105, 127, -18, -5, 0x4d324a);
  scene.block(-47, 22, 122, 4, 12, 4, 0x783744, timber, 0xbb6353);
  scene.block(-47, 33, 122, 5, 2, 5, 0x492c42, 0x35253c, 0x976053);
  for (let i = 0; i < 5; i++) {
    scene.front(-48 + i * i * .45, -46 + i * i * .45 + i * 1.2, 37 + i * 4, 40 + i * 4, 122,
      mix(0xdf9892, 0xffbc92, i / 5));
  }
}

function pier(scene: Landscape) {
  scene.block(-38, 4, 101, 34, 1.5, 7, 0x833932, timber, 0xcb733f);
  for (let i = 0; i < 11; i++) {
    const d = 96 - 2 * i;
    const wood = i % 2 ? 0xab5640 : 0xcc713d;
    scene.block(-33, 2, d, 7, 1, 1.94, timber, 0x6a3640, wood);
  }
  for (const x of [-37, -29]) {
    for (const d of [76, 85, 94]) {
      scene.block(x, -5, d, 1.4, 10, 1.4, timber, 0x71393c, 0xe58445);
    }
  }
  scene.block(-29, 5, 76, 1.8, 2, 1.8, lamp, honey, 0x4a2435);
  scene.front(-30, -28, -7, -5, 75.1, honey);
}

function sailboat(scene: Landscape) {
  scene.block(51, -2, 115, 21, 4, 6, 0x492b41, 0x2d233b, 0x513746);
  scene.block(51, 2, 115, 25, 1.5, 7, 0xb74331, 0x503042, 0xffb963);
  scene.block(50, -31, 115, .9, 62, .9, 0x43243b, 0x41233a);
  for (let i = 0; i < 9; i++) {
    const y = 5 + i * 2.7;
    const end = 62 - i * 1.3;
    scene.front(51, end, y, y + 2.7, 115, mix(0xffbf79, 0xfff4ce, i / 6));
    scene.front(51, end, -y - 2.7, -y, 115, mix(0xf88662, 0xffb998, i / 9));
    if (i < 6) {
      scene.front(40 + i * 1.5, 49, y, y + 2.7, 115, 0xe45739);
      scene.front(40 + i * 1.5, 49, -y - 2.7, -y, 115, 0xb4535e);
    }
  }
  scene.front(44, 50, 29, 31.5, 114, 0xff6142);
}

export function lakeside(scene: Landscape) {
  cabin(scene);
  pier(scene);
  sailboat(scene);
  for (let i = 0; i < 390; i++) {
    const depth = 22 + noise(i, 2) * 233;
    const x = (noise(i, 1) - .5) * 2.25 * (depth + 28);
    const color = [0x65577d, 0xc07b8f, 0xeba19a, 0x9480a1, 0x614d74][i % 5];
    scene.level(x, x + noise(i, 5) * 9 + 1, depth, depth + 1.4, 0, color);
  }
  for (let i = 0; i < 95; i++) {
    const depth = 48 + noise(i, 31) * 201;
    const x = 10 - depth * .596 + (noise(i, 30) - .5) * 46;
    scene.level(x, x + noise(i, 42) * 12 + 1, depth, depth + 1.8, .03, i % 3 ? 0xffdb75 : 0xffa853);
  }
}
