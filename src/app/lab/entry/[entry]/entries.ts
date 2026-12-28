export const entries = ["print", "wheel", "arrival", "aperture", "foil", "power", "power-meter", "dot", "film"] as const;
export type EntryId = typeof entries[number];
