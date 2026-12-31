import { createContext } from "react";
import { MathUtils, type Group, type Mesh, type Texture } from "three";
import { CV_TURN } from "@/config/cvTurn";
import type { createPaperSurface } from "./paper";

type Print = HTMLImageElement | null;
type PaperSurface = ReturnType<typeof createPaperSurface>;
type PageEffect = {
  leaf: Mesh | null;
  grip: number;
  swapAt?: number;
  move(book: Group, paper: PaperSurface, from: Print, to: Print, amount: number, height: number, forward: boolean): void;
  dispose?(): void;
};

const pageIndex = (page: Print) => Number(page?.dataset.cvPage ?? 0);

export function createPageMotion(duration: number, effect: PageEffect) {
  let from: Print = null, to: Print = null;
  let amount = 1;
  return {
    leaf: effect.leaf,
    get grip() { return effect.grip; },
    advance(book: Group, paper: PaperSurface, page: Print, dt: number, ready: boolean, height: number) {
      if (amount === 1 && pageIndex(page) === pageIndex(to)) return false;
      if (!ready) {
        from = to = page;
        amount = 1;
      } else if (amount === 1) {
        from = to;
        to = page;
        amount = 0;
      }
      if (effect.swapAt !== undefined && amount < effect.swapAt) to = page;
      const back = effect.swapAt === undefined && amount < 1 && pageIndex(page) === pageIndex(from);
      const speed = back ? -1 : pageIndex(page) === pageIndex(to) ? 1 : CV_TURN.catchUp;
      amount = MathUtils.clamp(amount + Math.min(dt, .05) * speed / duration, 0, 1);
      if (amount === 0 || amount === 1) {
        if (!amount) to = from;
        from = to;
        amount = 1;
        book.position.setScalar(0);
        book.quaternion.identity();
        if (effect.leaf) effect.leaf.visible = false;
        if (pageIndex(page) === pageIndex(to)) return false;
        paper.setPrint(to);
        paper.flex(0, 0);
        return true;
      }
      const forward = pageIndex(to) > pageIndex(from);
      effect.move(book, paper, from, to, amount, height, forward);
      return true;
    },
    dispose() { effect.dispose?.(); },
  };
}

type MotionFactory = (stock: Texture, ink: Texture) => ReturnType<typeof createPageMotion>;
export const PageMotionContext = createContext<MotionFactory | null>(null);
