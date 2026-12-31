import { profileHeight, type Rail } from "./course";

export type Tube = {
  x1: number; x2: number; z: number; y1: number; y2: number;
  width: number; height: number; post: boolean;
};

export function railSections(rail: Rail, ground: (x: number, z: number) => number) {
  const { profile, width, bars, posts, z1: z } = rail;
  const tubes: Tube[] = [];
  if (!profile || !bars || posts === undefined || !width) return tubes;
  for (let k = 1; k < profile.length; k++) {
    const [x1, y1] = profile[k - 1], [x2, y2] = profile[k];
    for (let i = 0; i < bars; i++) {
      const w = i === 0 ? width : width * .68;
      const height = i === 0 && bars === 1 ? width * 1.65 : w;
      const offset = width * i * 2.45 + height / 2;
      tubes.push({ x1, x2, y1: y1 - offset, y2: y2 - offset, z, width: w, height, post: false });
    }
  }
  for (let k = 0; k < posts; k++) {
    const t = k / (posts - 1);
    const x = rail.x1 + width / 2 + t * (rail.x2 - rail.x1 - width);
    const y = Math.max(rail.base, ground(x, z));
    const top = profileHeight(profile, x) - width * .5;
    const w = width * (bars === 1 ? .66 : .87);
    tubes.push({ x1: x - w / 2, x2: x + w / 2, y1: (top + y) / 2, y2: (top + y) / 2,
      z, width: w, height: top - y, post: true });
  }
  return tubes;
}
