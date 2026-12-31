import { MathUtils, type Texture } from "three";
import { CV_TURN } from "@/config/cvTurn";
import { paperWidth } from "@/components/RecordContact/letterPose";
import { createPageMotion } from "@/components/RecordContact/pageMotion";
import { createWristFlick } from "@/components/RecordContact/wristFlick";
import { createTurningLeaf } from "./turningLeaf";

function preview(kind: "wrist" | "leaf") {
  return (stock: Texture, first: Texture) => {
    const tuning = CV_TURN[kind];
    const leaf = kind === "leaf" ? createTurningLeaf(stock, first) : null;
    return createPageMotion(tuning.duration, {
      leaf: leaf?.mesh ?? null,
      grip: 1,
      move(book, paper, from, to, amount, _height, forward) {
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
      },
      dispose() { leaf?.dispose(); },
    });
  };
}

export const turnPreviews = { wrist: preview("wrist"), leaf: preview("leaf"), flick: createWristFlick };
