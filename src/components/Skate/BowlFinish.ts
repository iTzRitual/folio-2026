import { SKATE_BOWL as bowl } from "@/config/skateBowl";
import { KLODZKO as site } from "@/config/skateKlodzko";
import { outlines } from "@/lib/skate/alamosa";
import { H, X, Z } from "@/lib/skate/klodzkoPlan";
import { orientBowl } from "@/lib/skate/pipePlan";

const { finish, pipe, drainage } = bowl;
const worldX = (u: number) => X(pipe.x + u);
const worldZ = (w: number) => Z(pipe.z + w);

export function bowlFinish(pen: CanvasRenderingContext2D) {
  pen.save();
  orientBowl(pen);
  for (const outline of outlines) {
    const band = outline.map(([u, w], i, path) => {
      const [a, b] = path[Math.max(0, i - 1)];
      const [c, d] = path[Math.min(i + 1, path.length - 1)];
      const scale = H(1) / Math.hypot(d - b, c - a);
      const at = (offset: number) =>
        [worldX(u) + scale * (d - b) * offset, worldZ(w) - scale * (c - a) * offset] as const;
      return { lip: at(finish.reveal), edge: at(finish.rim) };
    });
    let length = 0;
    pen.beginPath();
    for (const { lip } of band) pen.lineTo(...lip);
    for (let i = band.length - 1; i >= 0; i--) pen.lineTo(...band[i].edge);
    pen.closePath();
    pen.fillStyle = "rgba(70,67,62,.13)";
    pen.fill();
    pen.strokeStyle = "rgba(42,40,44,.46)";
    pen.lineWidth = H(site.joint * .66);
    pen.beginPath();
    for (const { edge } of band) pen.lineTo(...edge);
    for (let i = 1; i < band.length; i++) {
      const { edge, lip } = band[i];
      const [u, w] = band[i - 1].edge;
      length += Math.hypot(edge[0] - u, edge[1] - w);
      if (length < H(finish.joint)) continue;
      length -= H(finish.joint);
      pen.moveTo(...edge);
      pen.lineTo(...lip);
    }
    pen.stroke();
    pen.beginPath();
    for (const [, , u, w] of outline) pen.lineTo(worldX(u), worldZ(w));
    pen.strokeStyle = "rgba(34,32,31,.009)";
    for (let i = 16; i > 0; i--) {
      pen.lineWidth = H(pipe.radius * (i / 16) ** 2);
      pen.stroke();
    }
    pen.strokeStyle = "rgba(39,37,43,.23)";
    pen.lineWidth = H(site.joint * .57);
    pen.stroke();
  }
  pen.beginPath();
  pen.moveTo(worldX(-pipe.length / 2), worldZ(0));
  pen.lineTo(worldX(pipe.length / 2), worldZ(0));
  pen.stroke();
  for (const [u, w] of [drainage.west, drainage.east]) {
    const x = worldX(u), z = worldZ(w), r = H(finish.drain);
    pen.fillStyle = site.concrete.edge;
    pen.fillRect(x - r, z - r, r * 2, r * 2);
    pen.strokeStyle = site.concrete.tread;
    pen.lineWidth = H(site.joint * .55);
    pen.beginPath();
    for (const t of [-.7, -.35, 0, .35, .7]) {
      pen.moveTo(x + t * r, z - r * .9);
      pen.lineTo(x + t * r, z + r * .9);
    }
    pen.stroke();
  }
  pen.restore();
}
