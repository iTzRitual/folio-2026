import { contactMessages, contactSheet, educationData, projectsData } from "@/data/content";

export const locations = {
  portfolio: "Portfolio",
  projects: "Projects",
  documents: "Documents",
  pictures: "Pictures",
  applications: "Applications",
};
export const favorites = Object.keys(locations) as (keyof typeof locations)[];
export const finderHome: string = "portfolio";

type Project = (typeof projectsData)[number];
export type DocumentFile =
  | { kind: "Image" | "PDF document"; label: string; src: string; preview: string }
  | { kind: "Markdown"; label: string; project: Project };

type Entry = DocumentFile | { folder: string } | { app: string; label: string };
const illustrations: Record<Project["slug"], string[]> = {
  magscan: [],
  "galactic-reborn": ["flight", "chart"],
  "folio-2026": ["story/skull", "story/ribbon", "story/room", "story/phone"],
  "vinyl-collection": ["story/shelf", "story/pressings", "story/inside", "story/turntable"],
  fingerboard: ["story/park", "story/tricks", "story/crt", "story/builder"],
  sparkball: ["orbit", "ring"],
  "gears-of-war-edits": [],
};

function image(label: string, src: string): DocumentFile {
  return { kind: "Image", label, src, preview: src };
}

export const documents: DocumentFile[] = [
  { label: "Natan’s CV.pdf", src: contactSheet.pdf, preview: contactSheet.pages[0], kind: "PDF document" },
  ...educationData.map(thesis => ({
    label: thesis.field + ".pdf", src: "/theses/" + thesis.file + ".pdf",
    preview: "/theses/" + thesis.id + ".webp", kind: "PDF document" as const,
  })),
];
const pictures = [
  image("Natan.jpg", contactMessages.portrait),
  image("Michael Jackson.webp", "/media/workstation/artwork-portrait.webp"),
  image("Ronaldo signature.webp", "/media/workstation/artwork-ronaldo.webp"),
];
const applications = [
  { app: "music", label: "Apple Music" },
  { app: "finder", label: "Finder" },
  { app: "skate", label: "Fingerboard" },
  { app: "mail", label: "Mail" },
  { app: "gaming", label: "NULL_" },
  { app: "safari", label: "Safari" },
  { app: "vscode", label: "Visual Studio Code" },
];

export const folders = new Map<string, { title: string; parent: string; entries: Entry[] }>();
for (const project of projectsData) {
  folders.set(project.slug, {
    title: project.title, parent: "projects",
    entries: [
      { kind: "Markdown", label: "README.md", project },
      image("Cover.webp", project.preview),
      ...illustrations[project.slug].map(name => image(name.split("/").pop() + ".webp",
        "/media/projects/" + project.slug + "/" + name + ".webp")),
    ],
  });
}
const contents = {
  portfolio: [
    { folder: "projects" }, { folder: "documents" }, { folder: "pictures" },
    { folder: "applications" }, documents[0], pictures[0],
  ],
  projects: projectsData.map(({ slug }) => ({ folder: slug })),
  documents, pictures, applications,
};
for (const key of favorites) {
  folders.set(key, { title: locations[key], parent: finderHome, entries: contents[key] });
}
