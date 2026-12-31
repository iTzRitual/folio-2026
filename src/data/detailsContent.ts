import {
  achievementsData,
  courseTopics,
  educationData,
  experienceData,
  projectsData,
  skillsData,
} from "@/data/content";

export const DETAILS_SECTION_KEYS = [
  "experience",
  "projects",
  "achievements",
  "skills",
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
    ? item.story.map(part => `${part.lead} ${part.focus}${"year" in part ? ` (${part.year})` : ""}`).join(" ")
    : "note" in item ? `${item.position} ${item.note}` : item.position,
]);
const educationLines = educationData.map(
  (item) => `${item.field} (${item.degree}) @ ${item.institution}`,
);
const courseLines = courseTopics.flatMap(topic => [
  topic.name,
  ...topic.courses.map(course => course.title),
]);

export const DETAILS_SECTION_CONTENT = {
  experience: {
    heading: "Experience",
    wideLines: experienceLines,
  },
  projects: {
    heading: "Featured Projects",
    wideLines: projectsData.map((item) => item.name),
  },
  achievements: {
    heading: "Recognition",
    wideLines: achievementsData.map((item) => item.name),
  },
  skills: {
    heading: "What can I do?",
    wideLines: skillsData.map((item) => item.focus),
  },
  education: {
    heading: "Education",
    wideLines: educationLines,
  },
  courses: {
    heading: "Courses",
    wideLines: courseLines,
  },
} satisfies Record<DetailsListSectionKey, DetailsSectionContent>;

export const DETAILS_SECTION_HEADINGS: Record<DetailsSectionKey, string> = {
  experience: DETAILS_SECTION_CONTENT.experience.heading,
  projects: DETAILS_SECTION_CONTENT.projects.heading,
  achievements: DETAILS_SECTION_CONTENT.achievements.heading,
  skills: DETAILS_SECTION_CONTENT.skills.heading,
  education: DETAILS_SECTION_CONTENT.education.heading,
  courses: DETAILS_SECTION_CONTENT.courses.heading,
  bio: "About me",
};

export const WIDE_STACKED_SECTION_KEYS = [
  "experience",
  "projects",
  "achievements",
  "skills",
  "education",
  "courses",
] as const satisfies readonly DetailsListSectionKey[];
