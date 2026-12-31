"use client";

import { WorkPreviewContext } from "@/context/WorkPreviewContext";
import Home from "../../page";

export function WorkPreview() {
  return <WorkPreviewContext.Provider value><Home /></WorkPreviewContext.Provider>;
}
