export const editions = [
  "core", "glass", "signature", "interval", "counterpoint", "trace", "halo", "raster", "studio", "ride",
] as const;
export type EditionId = (typeof editions)[number];
