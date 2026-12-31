"use client";

import { createContext, useContext } from "react";

export const WorkPreviewContext = createContext(false);
export const useWorkPreview = () => useContext(WorkPreviewContext);
