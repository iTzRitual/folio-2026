import { MathUtils, type Matrix4, type Vector4 } from "three";
import { IMPRINT } from "@/config/studyImprint";

export function projectImprint(
  plate: Vector4, paper: Vector4, projection: Matrix4,
  size: { width: number; height: number }, t: number, page: number,
) {
  const { corner, spread, overscan } = IMPRINT;
  const e = projection.elements;
  const unit = e[15] * size.height;
  paper.set(e[12] / unit, e[13] / unit, e[0] / unit, e[1] / unit);
  const px = Math.hypot(paper.z, paper.w);
  const aspect = size.width / size.height;
  const grow = MathUtils.smoothstep(t, ...IMPRINT.unfold);
  const open = MathUtils.smoothstep(t, ...IMPRINT.expand);
  const width = MathUtils.lerp(corner.width * px, spread.width * aspect, grow) + aspect * overscan.width * open;
  const height = MathUtils.lerp(corner.height * px, spread.height, grow) + overscan.height * open;
  const x = MathUtils.lerp(paper.x, (1 - spread.width) * aspect / 2, grow) - overscan.width * aspect * open / 2;
  const y = MathUtils.lerp(paper.y, (1 - spread.height) / 2, grow) - overscan.height * open / 2;
  plate.set(x, y, width, height);

  if (t <= IMPRINT.transfer[0]) return "";
  const first = 1 - MathUtils.smoothstep(t, ...IMPRINT.firstName);
  const pickup = MathUtils.smoothstep(t, ...IMPRINT.transfer);
  const lift = MathUtils.smoothstep(t, IMPRINT.unfold[0], .136);
  const margin = MathUtils.smoothstep(t, .105, .29);
  const right = (width + x - paper.x) / px + 26 * lift - corner.width * (1 - pickup);
  const bottom = (height + y - paper.y) / px + 16 * lift + margin * (Math.abs(paper.w / px) * 595 + .029 / px);
  if (page) {
    const top = 1 - MathUtils.smoothstep(t, IMPRINT.transfer[0], .05);
    return `linear-gradient(to bottom, rgb(0 0 0 / ${top}) ${bottom - 15}px, black ${bottom}px)`;
  }
  return `linear-gradient(to right, transparent ${right - corner.fade}px, black ${right}px),
    linear-gradient(to bottom, rgb(0 0 0 / ${first}) 33px, transparent 35px, transparent ${bottom - 15}px, black ${bottom}px)`;
}
