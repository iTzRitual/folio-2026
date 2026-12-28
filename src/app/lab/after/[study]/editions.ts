export const editions = ["core", "glass"] as const;
export type EditionId = (typeof editions)[number];
