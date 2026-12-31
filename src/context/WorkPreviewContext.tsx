"use client";

import { createContext, useContext } from "react";

export type WorkVariant = "A" | "B" | "C" | "D" | "E";
export const WorkPreviewContext = createContext<WorkVariant | null>(null);
export const useWorkPreview = () => useContext(WorkPreviewContext);
export const useWorkVariant = () => useWorkPreview() ?? "D";
