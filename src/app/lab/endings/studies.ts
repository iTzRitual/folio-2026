export const studies = [
  { id: "arcade", label: "Love Line" },
  { id: "phone", label: "Roomtone" },
  { id: "window", label: "Sky Pond" },
  { id: "keys", label: "Carbon Copy" },
  { id: "bag", label: "Carry-On" },
] as const;
export type StudyId = typeof studies[number]["id"];
