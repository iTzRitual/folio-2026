import { createContext } from "react";

export const ScenePreparationContext = createContext<{
  pending: Set<object>;
  fail(error: unknown): void;
} | null>(null);
