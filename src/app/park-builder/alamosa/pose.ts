import { SKATE_PIPE } from "@/config/skatePipe";

export type Pose = { x: number; z: number; r: number };

const round = (n: number) => Math.round(n * 100) / 100;
export function limit(p: Pose): Pose {
  return {
    x: round(Math.min(50, Math.max(-65, p.x))),
    z: round(Math.min(55, Math.max(-40, p.z))),
    r: round(p.r >= -180 && p.r <= 180 ? p.r : ((p.r + 180) % 360 + 360) % 360 - 180),
  };
}

export const original = limit({
  x: SKATE_PIPE.x, z: SKATE_PIPE.z, r: SKATE_PIPE.clockwise * 180 / Math.PI,
});

export function readPosition(hash: string) {
  const values = new URLSearchParams(hash.replace(/^#/, ""));
  function read(k: keyof Pose) {
    const n = values.get(k);
    return n?.trim() && Number.isFinite(Number(n)) ? Number(n) : original[k];
  }
  return limit({ x: read("x"), z: read("z"), r: read("r") });
}

export function positionHash({ x, z, r }: Pose) {
  return `#x=${x}&z=${z}&r=${r}`;
}
