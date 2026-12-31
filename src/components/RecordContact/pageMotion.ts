import { createContext } from "react";
import type { Group, Mesh, Texture } from "three";
import type { createPaperSurface } from "./paper";

type PageMotion = {
  leaf: Mesh | null;
  advance(book: Group, paper: ReturnType<typeof createPaperSurface>, page: HTMLImageElement | null, dt: number, ready: boolean): boolean;
  dispose(): void;
};

export const PageMotionContext = createContext<((stock: Texture, ink: Texture) => PageMotion) | null>(null);
