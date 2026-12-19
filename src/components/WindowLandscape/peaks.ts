import { cell, clamp, field, ground, reach, smooth } from "./landforms";

const summits = [
  [-1.4, 102], [-1, 142], [-.928, 85], [-.836, 119], [-.809, 102],
  [-.765, 128], [-.741, 116], [-.713, 101], [-.688, 112], [-.636, 51],
  [-.595, 39], [-.533, 79], [-.512, 68], [-.443, 132], [-.4, 113],
  [-.305, 176], [-.24, 107], [-.19, 124], [-.06, 68], [.064, 151],
  [.11, 120], [.161, 168], [.24, 130], [.32, 63], [.41, 98], [.53, 65],
  [.66, 131], [.748, 102], [.816, 163], [.88, 132], [.954, 173], [1.5, 85],
];

function ridge(theta: number) {
  let i = 1;
  while (summits[i][0] < theta) i++;
  const [a, h] = summits[i - 1], [b, k] = summits[i];
  return h + (k - h) * (theta - a) / (b - a);
}

function river(theta: number, r: number) {
  const west = -.662 + .059 * Math.sin((r - 236) / 42) + .032 * Math.cos(r / 23);
  const middle = -.193 + .14 * Math.sin((r - 202) / 54);
  const east = .508 - .153 * Math.cos((r - 242) / 36) + .051 * Math.sin(r / 18);
  return Math.min(
    r * Math.abs(theta - west) - 38 - 9 * Math.sin(r / 56),
    r * Math.abs(theta - middle) - 37 - 18 * Math.sin(r / 50),
    r * Math.abs(theta - east) - 44 - 17 * Math.cos(r / 47),
  );
}

export function terrain() {
  for (let z = 0; z < reach; z++) {
    for (let x = -reach; x < reach; x++) {
      const r = Math.hypot(x, z);
      if (r < 76 || r >= reach) continue;
      const theta = Math.atan2(x, z);
      if (theta < -1.16 || theta > 1.32) continue;
      const hill = field(x, z, 63);
      const rock = field(x, z, 21);
      const detail = 4 * field(x, z, 7) + 1.8 * field(x, z, 3) - 2.9;
      let y;
      if (r < 615) {
        const bank = river(theta, r) + (rock - .5) * 13 + detail * 2 + Math.max(0, r - 472);
        const rise = 4 + hill * 28 + rock * 8 + 12 * smooth((r - 400) / 170);
        y = Math.min(rise, bank * (.23 + .5 * hill)) + detail;
        y *= smooth((r - 76) / 75) * (1 - smooth((r - 540) / 80));
      } else {
        const fold = .052 * Math.sin(theta * 19) * (r - 785) / 130;
        const peak = ridge(theta + fold + (hill - .5) * .043);
        const spine = 817 + 44 * Math.sin(theta * 35) + 58 * (hill - .5);
        const face = peak - Math.abs(r - spine) * .78;
        const far = 66 + 61 * hill - 63 * Math.exp(-(((theta + .604) / .064) ** 2)) + 34 * Math.sin(theta * 41) - Math.abs(r - 1065) * .54;
        y = Math.max(face, far, 8) + (rock - .5) * 17 + detail * 2;
      }
      ground[cell(x, z)] = Math.round(220 * clamp(y / 220));
    }
  }
}
