export const entries = ["print", "wheel", "arrival", "aperture", "foil", "power", "dot"] as const;
export type EntryId = typeof entries[number];
