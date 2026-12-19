export const studies = [
  { id: "arcade", label: "Love Line" },
] as const;
export type StudyId = typeof studies[number]["id"];
