export const editions = ["core", "glass", "signature", "interval", "counterpoint"] as const;
export type EditionId = (typeof editions)[number];
