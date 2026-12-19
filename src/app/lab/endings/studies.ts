export const studies = [
  { id: "arcade", label: "Love Line" },
  { id: "phone", label: "Roomtone" },
  { id: "window", label: "Sky Pond" },
  { id: "keys", label: "Keys" },
] as const;
export type StudyId = typeof studies[number]["id"];
