import { type Landscape, mix, noise } from "./landforms";

function ridge(profile: number[][], x: number) {
  const end = profile.findIndex(p => p[0] > x);
  const [a, h] = profile[end - 1], [b, k] = profile[end];
  return h + (k - h) * (x - a) / (b - a);
}

const distant = [
  [-680, 65], [-485, 133], [-408, 76], [-372, 99], [-317, 43],
  [-268, 74], [-213, 52], [-117, 137], [-54, 75], [26, 107],
  [111, 54], [187, 94], [256, 65], [389, 146], [469, 59], [570, 126], [674, 70], [817, 128], [960, 59],
];

const alpine = [
  [-720, 47], [-470, 98], [-430, 67], [-394, 103], [-378, 93], [-342, 147],
  [-325, 117], [-312, 113], [-270, 47], [-250, 32], [-208, 68], [-178, 59],
  [-138, 113], [-99, 69], [-55, 134], [-42, 121], [-20, 162],
  [26, 91], [59, 108], [97, 52], [132, 38], [163, 63], [173, 54],
  [212, 125], [231, 111], [252, 154], [279, 116], [288, 120], [319, 81],
  [369, 45], [418, 97], [445, 82], [500, 140], [538, 82], [600, 117], [658, 41], [715, 103], [749, 83], [805, 136], [1040, 68],
];

export function mountains(scene: Landscape) {
  for (let x = -630; x < 900; x += 9) {
    const h = Math.round(ridge(distant, x) / 7 + noise(x, 1) * 2) * 7;
    const glow = Math.exp(-(((x + 314) / 120) ** 2));
    scene.front(x, x + 9, 0, h, 505, 0xffb895, mix(0x916a98, 0xf99572, glow));
    scene.front(x, x + 9, -h, 0, 505, mix(0x916d95, 0xeb8d76, glow), 0xfda38c);
  }

  const previous = new Float32Array(172);
  const terraceStart = new Float32Array(previous.length);
  for (let row = 0; row <= 10; row++) {
    const depth = 322 + 12 * row;
    let left = 0;
    for (let col = 0; col < previous.length; col++) {
      const x = (col - 70) * 8;
      const offset = (10 - row) * (x / 48 + Math.sin(x * .046) * 2.2);
      const crest = ridge(alpine, x + offset);
      const crag = noise(col, row);
      const top = 7 * Math.round((crest - (10 - row) * 10 + crag * 11) / 7);
      const base = previous[col];
      const y = Math.max(base, top, 14);
      previous[col] = y;
      const lit = (ridge(alpine, x + offset + 8) > crest) === (x > -270);
      const warmth = Math.exp(-(((x + 270) / 100) ** 2));
      const haze = mix(0xd58a98, 0xffae79, warmth);
      const snow = y > 85 + Math.sin(col * .92 + row * .5) * 11 + crag * 17;
      const rock = lit ? mix(0x965c81, 0xe58976, crag) : mix(0x393e6d, 0x625987, crag);
      const ice = lit ? mix(0xffbf94, 0xfff0cc, crag) : mix(0x858ac3, 0xc3b9dd, crag);
      const color = mix(snow ? ice : rock, haze, .78 - y * .008);
      if (y > base) {
        scene.front(x, x + 8, base, y, depth, color);
        if (row > 0 && base < 64) scene.level(x, x + 8, terraceStart[col], depth, base, mix(color, 0xffbd9c, .35));
        terraceStart[col] = depth;
      }
      if (left !== y) {
        const side = mix(color, x < -270 ? 0xffb285 : 0x464373, .28);
        if (left > y) scene.side(x, depth, depth + 12, y, left, side);
        else scene.side(x, depth + 12, depth, left, y, side);
      }
      left = y;
      if (row === 10) {
        scene.front(x, x + 8, -y, 0, depth, mix(color, 0x4b6594, .52), mix(haze, 0x765980, .6));
      }
    }
  }
}
