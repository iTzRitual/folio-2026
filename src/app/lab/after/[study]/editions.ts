export const editions = ["core", "glass", "signature", "interval", "counterpoint", "trace"] as const;
export type EditionId = (typeof editions)[number];
