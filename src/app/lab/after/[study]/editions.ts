export const editions = ["core", "glass", "signature", "interval", "counterpoint", "trace", "halo", "raster"] as const;
export type EditionId = (typeof editions)[number];
