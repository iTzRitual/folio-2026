import {
  achievementsData,
  coursesData,
  educationData,
  experienceData,
  projectsData,
  skillsData,
} from "@/data/content";

export const SHOW_SKILLS = false;

export const DETAILS_SECTION_KEYS = [
  "experience",
  "skills",
  "projects",
  "achievements",
  "education",
  "courses",
  "bio",
] as const;

export type DetailsSectionKey = (typeof DETAILS_SECTION_KEYS)[number];
export type DetailsListSectionKey = Exclude<DetailsSectionKey, "bio">;

type DetailsSectionContent = {
  heading: string;
  wideLines: readonly string[];
};

const experienceLines = experienceData.flatMap(item => [
  `${item.company} ${item.duration}`,
  "story" in item
    ? item.story.map(part => `${part.lead} ${part.focus} (${part.year})`).join(" ")
    : "note" in item ? `${item.position} ${item.note}` : item.position,
]);
const educationLines = educationData.map(
  (item) => `${item.field} (${item.degree}) @ ${item.institution}`,
);
const courseLines = coursesData.map(
  (item) =>
    `${item.date} / ${item.title}${"description" in item ? ` – ${item.description}` : ""} @ ${item.issuer}`,
);

export const DETAILS_SECTION_CONTENT = {
  experience: {
    heading: "Experience",
    wideLines: experienceLines,
  },
  skills: {
    heading: "Skills",
    wideLines: SHOW_SKILLS ? skillsData : [],
  },
  projects: {
    heading: "Featured Projects",
    wideLines: projectsData.map((item) => item.name),
  },
  achievements: {
    heading: "Achievements",
    wideLines: achievementsData.map((item) => item.name),
  },
  education: {
    heading: "Education",
    wideLines: educationLines,
  },
  courses: {
    heading: "Courses\n& Certifications",
    wideLines: courseLines,
  },
} satisfies Record<DetailsListSectionKey, DetailsSectionContent>;

export const DETAILS_SECTION_HEADINGS: Record<DetailsSectionKey, string> = {
  experience: DETAILS_SECTION_CONTENT.experience.heading,
  skills: DETAILS_SECTION_CONTENT.skills.heading,
  projects: DETAILS_SECTION_CONTENT.projects.heading,
  achievements: DETAILS_SECTION_CONTENT.achievements.heading,
  education: DETAILS_SECTION_CONTENT.education.heading,
  courses: DETAILS_SECTION_CONTENT.courses.heading,
  bio: "About me",
};

export const WIDE_STACKED_SECTION_KEYS = [
  "experience",
  "projects",
  "achievements",
  "education",
  "courses",
] as const satisfies readonly DetailsListSectionKey[];
