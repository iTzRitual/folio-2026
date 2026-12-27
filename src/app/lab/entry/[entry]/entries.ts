export const entries = ["print", "wheel", "arrival", "aperture", "foil"] as const;
export type EntryId = typeof entries[number];
