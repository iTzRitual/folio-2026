import { MathUtils, type Group, type Texture } from "three";
import { CV_TURN } from "@/config/cvTurn";
import { paperWidth } from "@/components/RecordContact/letterPose";
import type { createPaperSurface } from "@/components/RecordContact/paper";
import { createTurningLeaf } from "./turningLeaf";

type Print = HTMLImageElement | null;
const pageIndex = (page: Print) => Number(page?.dataset.cvPage ?? 0);

function preview(kind: "wrist" | "leaf") {
  return (stock: Texture, first: Texture) => {
    const tuning = CV_TURN[kind];
    const leaf = kind === "leaf" ? createTurningLeaf(stock, first) : null;
    let from: Print = null, to: Print = null;
    let amount = 1;
    return {
      leaf: leaf?.mesh ?? null,
      advance(book: Group, paper: ReturnType<typeof createPaperSurface>, page: Print, dt: number, ready: boolean) {
        if (amount === 1 && pageIndex(page) === pageIndex(to)) return false;
        if (!ready) {
          from = to = page;
          amount = 1;
        } else if (amount === 1) {
          from = to;
          to = page;
          amount = 0;
        }
        const back = amount < 1 && pageIndex(page) === pageIndex(from);
        const speed = back ? -1 : pageIndex(page) === pageIndex(to) ? 1 : CV_TURN.catchUp;
        amount = MathUtils.clamp(amount + Math.min(dt, .05) * speed / tuning.duration, 0, 1);
        if (amount === 0 || amount === 1) {
          if (!amount) to = from;
          from = to;
          amount = 1;
          book.position.setScalar(0);
          book.quaternion.identity();
          if (leaf) leaf.mesh.visible = false;
          if (pageIndex(page) === pageIndex(to)) return false;
          paper.setPrint(to);
          paper.flex(0, 0);
          return true;
        }
        const forward = pageIndex(to) > pageIndex(from);
        const sign = forward ? 1 : -1;
        const beat = Math.sin(Math.PI * amount);
        const weight = beat * beat * (1 + .68 * Math.cos(Math.PI * amount));
        const trail = Math.sin(Math.PI * amount * 2) * beat;
        book.rotation.set(tuning.pitch * weight, tuning.yaw * sign * weight, tuning.roll * sign * weight);
        book.position.set(paperWidth / 2, 0, 0).applyQuaternion(book.quaternion);
        book.position.x -= paperWidth / 2;
        book.position.y -= tuning.dip * weight;
        book.position.z += tuning.dip * trail;
        if (leaf) {
          paper.flex(0, 0);
          const time = .16 * amount + .84 * MathUtils.smoothstep(amount, 0, 1);
          leaf.show(forward ? from : to, forward ? time : 1 - time);
          paper.setPrint(forward ? to : from);
        } else {
          paper.flex(tuning.bend * sign * trail, tuning.twist * trail);
          paper.setPrint(amount < .36 ? from : to);
        }
        return true;
      },
      dispose() { leaf?.dispose(); },
    };
  };
}

export const turnPreviews = { wrist: preview("wrist"), leaf: preview("leaf") };
