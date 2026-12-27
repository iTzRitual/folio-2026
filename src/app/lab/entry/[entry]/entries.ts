export const entries = ["print", "wheel", "arrival"] as const;
export type EntryId = typeof entries[number];
