export const entries = ["print", "wheel", "arrival", "aperture", "foil", "power"] as const;
export type EntryId = typeof entries[number];
