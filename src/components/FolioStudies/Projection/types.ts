import type { RefObject } from "react";
import type { CvSelection } from "@/lib/cvPreview";

export interface ProjectionState {
  selection: RefObject<CvSelection>;
  gate: RefObject<{ visible: boolean; position: number }>;
  reduced: boolean;
}
