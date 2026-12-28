import type { ComponentType, RefObject } from "react";
import type { PrefaceLayout, PrefaceMeasure } from "@/lib/detailsLayout";
import type { Frame } from "../Space/layout";

export interface NotesProps {
  frame: RefObject<Frame | null>;
}

export interface PrefaceProps {
  layout: PrefaceLayout;
  left: number;
  top: number;
  ready: boolean;
}

export interface Composition {
  minSize: number;
  header: (em: number) => readonly number[];
  footer?: boolean;
  Notes: ComponentType<NotesProps>;
  preface?: { measure: PrefaceMeasure; View: ComponentType<PrefaceProps>; align?: "body" };
}
